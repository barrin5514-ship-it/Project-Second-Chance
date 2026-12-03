# EXP-05 deletion control records — security design proposal

Date: 2026-12-03
Status: **proposal for owner and independent security review. Architecture direction approved; final design and implementation authorization remain pending. This document does not authorize removing the raw tombstone or changing restore behavior.**
Scope: Project Second Chance synthetic-only MVP, E1-S3 deletion/recovery/no-resurrection controls. Existing builder checkpoint: `412d7a9` (pseudonymous append-only ledger and separate ledger HMAC key file). Existing independent finding EXP-05 is still **OPEN/HIGH** because raw `account_lifecycle` tombstones remain and restore-time suppression is not implemented.

## 1. Plain-language summary

The system must be able to prove, after an account is permanently deleted, that **no backup restore may bring that account back**. The proof must not keep the deleted person's email, name or raw account id. Today we already write a keyed pseudonymous event to a small append-only ledger, using a separate HMAC key. The missing piece is that the lifecycle tombstone still contains the raw account id, and no restore path applies the ledger.

Recommended approach: **tokenize the lifecycle itself**, so every lifecycle row and every ledger event is keyed by an HMAC-derived account token rather than the raw account id. Keep the ledger's HMAC key in a separate, owner-controlled key file (not in database backups or application snapshots). Restore reads the ledger through that key, suppresses any `deleted` token before serving data, and **fails closed** if the ledger or key is missing, unreadable or inconsistent.

The ledger is deliberately tiny: key id, token, state, generation, timestamps, failure class. It contains no email, name, document content, IP address, user agent or plaintext account id.

## 2. Recommended design

### 2.1 Key generation, storage, separation and rotation

**Generation**
- Generate a 32-byte random key with the operating system CSPRNG at first initialization.
- Assign a random non-secret **key id** (8 bytes hex) used to select the verification key later.
- Never derive the ledger HMAC key from a data-encryption key, backup key, session secret, password or `.env` value.

**Storage**
- Store as `ledger-keys/<keyId>.json` inside the existing private key directory, outside all database/backup/snapshot paths.
- File contains version, key id and base64 key; create atomically with `0600` permissions on POSIX and owner-only ACLs on Windows. Do not put the key in environment variables, logs, browser code, the repository or any archive.
- Backups explicitly exclude both the ledger table and the `ledger-keys` directory. A restore without the external ledger/key must be impossible.

**Separation**
- Keep the ledger HMAC key separate from the private-data master key and the future backup key. Compromise of one must not reveal the other.
- The ledger key is held under owner custody for the synthetic MVP. Production needs a documented custodian/KMS decision (for example an external KMS or split-custody envelope); that is future work, not part of this proposal's MVP implementation.

**Rotation**
- Maintain a small key ring: one **active** key for new events and read-only **retired** keys for verifying old tokens.
- Rotation: create a new key id, make it active, keep old key available for verification, and optionally rewrite tokens in a controlled migration (not required for safety, but it bounds old-key exposure).
- Every ledger event stores `key_id`; lifecycle rows store the token and `key_id` used to derive it.
- Never reuse a key id. Retired keys are retained only as long as any ledger token using them is retained.
- Losing a key is a **fail-closed** event: deletion cannot complete and restore cannot proceed until the key is recovered or an audited recovery decision is made. This is preferable to silently guessing.

### 2.2 Deletion ledger retention and expiration

- **What is retained:** append-only events with `key_id`, pseudonymous token, state (`active`, `recovery_pending`, `deleting`, `deleted`), lifecycle generation, timestamps and a bounded failure class. No PII or content.

**90-day minimum — justification**
The maximum recovery window is 30 days. An encrypted backup can be created at any time and must expire within 30 days of creation under the contract. A backup made immediately before a deletion request can therefore remain eligible for restore until about 30 days after deletion, and a recovery-pending account can remain until day 30. A 30-day audit/clock-skew margin makes **90 days after permanent deletion** the minimum period in which the ledger must still be able to suppress every backup the approved contract permits. The minimum is a floor, not a claim that 90 days is always sufficient when backup cleanup fails.

**Indefinite retention — justification and limits**
The tombstone contains no email, name, content or plaintext account id; it is a small HMAC token plus bounded state. Retaining it indefinitely is the safest no-resurrection default because a backup-cleanup failure, an old archive, a clock error or a missing deletion proof must not create a resurrection window. Indefinite retention is **not approved by this proposal**. It is a fail-safe fallback only when restore/backup eligibility cannot be proven, and it has privacy and key-compromise costs described below.

**Finite retention tied to backup expiration and restoration eligibility**
A finite policy is safe only if the system can prove that:
1. every backup that could contain the account has a durable manifest and an absolute `expiresAt` no later than 30 days after creation;
2. the backup is actually destroyed or cryptographically made unusable by the retention worker, with verified evidence;
3. the restore path has a durable ledger high-water mark and fails closed for missing or truncated tokens;
4. no older copy, unmanaged snapshot or provider-managed export can still be restored;
5. deletion of the ledger token itself is recorded by an auditable retention event.

Without all five, a finite expiry date is a guess and can permit resurrection. **Recommended policy:** retain deleted tokens for at least **90 days**, then retain them until the backup subsystem provides verified restoration-ineligibility evidence; prune only through an audited, reversible-by-policy retention job. If that evidence is unavailable, **retain indefinitely as a documented fail-safe**, subject to explicit owner approval and periodic review.

**Privacy implications**
- The retained record is pseudonymous, but it is still linkability metadata: someone with the HMAC key and a candidate email/account id could confirm that the account was deleted.
- Longer retention increases the period in which a compromised key enables such confirmation, and increases metadata volume. Mitigate with key separation, owner-only custody, rotation, minimal fields, no free-text failure detail and no access for normal application users.
- Privacy disclosures must state that a minimal non-identifying security record is retained to prevent resurrection, why it is needed, whether a retention end date is known, and that physical erasure of historical copies cannot be guaranteed.

**Key-compromise risks**
- HMAC is not encryption: a compromised ledger key does not reveal deleted content, but it can let an attacker test candidate account identifiers against tokens and link ledger events.
- Key compromise must trigger ledger key rotation, a freeze on pruning, an incident review, and a decision on whether re-keying old tokens is safe. Old tokens must remain verifiable during a dual-read window or restore/deletion fails closed.
- Losing a key is also a fail-closed event: deletion/restoration cannot be proven; it must not be silently reconstructed from account data.
- Keys must never enter backups, logs, browser code or ordinary snapshots. A separate custody decision is required for production (KMS/HSM or split custody).

**Recommended decision for owner review**
Adopt **90 days minimum**, with **verified-backup-ineligibility-based continuation** and **indefinite retention only as an explicitly approved fail-safe**. Reject automatic 90-day deletion until the backup/restore evidence in points 1–5 is implemented and independently verified. The owner's separate request for justification is satisfied above; indefinite retention is not presented as approved.

**Alternatives**
- **Fixed 30 days after deletion:** matches recovery plus maximum backup life only in the ideal case, but cannot survive cleanup failures or clock issues; too risky.
- **Fixed 90 days then delete:** simple and privacy-friendly, but unsafe without verified backup destruction/high-water evidence.
- **Indefinite always:** safest no-resurrection, but more linkability metadata and key-retention burden; not recommended as an unconditional policy.
- **Recommendation:** 90-day floor + verified eligibility + documented indefinite fail-safe, with independent restore tests before any pruning.

### 2.3 Migration and cleanup of existing raw tombstones

The existing `account_lifecycle` table is keyed by raw `owner_id`. Migration must be transactional, tested against synthetic legacy rows and independently reviewed.

1. **Preflight:** verify the ledger key is available; back up the database and key directory under the existing operational rules; stop accepting lifecycle mutations for the migration window (single-process local runtime).
2. **Add columns/table:** create a new `account_lifecycle_v2` keyed by `owner_token` + `key_id`; keep state/generation/timestamps but no raw owner id.
3. **Populate:** for every existing lifecycle row, compute `token = HMAC(key_id, domain || owner_id)`, insert a corresponding ledger event if missing, and write the v2 row with token/key id.
4. **Reconcile:** verify every v1 row has exactly one v2 row; verify every token has a ledger event; compare counts/checksums; abort and restore on any mismatch.
5. **Switch and remove raw tombstone:** atomically rename v2 into place; for deleted/deleting/recovery rows, delete the raw v1 rows. For active accounts, the normal `users`/account record remains the authoritative identity; lifecycle lookups derive the token from owner id at runtime.
6. **Cleanup:** run `VACUUM`/checkpoint where supported, remove transient migration files, and record the migration result. Historical database copies/WAL files that contain the old raw value must be handled under the existing data-retention rules; this proposal does not claim physical erasure of old copies.
7. **Failure recovery:** any step failure leaves v1 authoritative, records no completion claim, and is retried only after operator review. The migration is idempotent and has a dry-run mode.

### 2.4 Prevention of deleted-account resurrection from backups

- Backups **exclude** the deletion ledger and ledger keys; they contain only encrypted managed runtime data.
- A restore must require the external ledger key and a ledger that validates (schema, key id, high-water mark).
- Before serving any restored account, for each account in the restore:
  - derive/lookup token from the ledger data available to the restore process (never from plaintext email after deletion);
  - if the latest ledger state is `deleted`, drop/suppress the account and all data; do not recreate credentials, sessions or permissions;
  - if `recovery_pending`, restore only into disabled/inaccessible state with its original deadline; no normal login;
  - if `active`/recovered, restore normally but invalidate all sessions and require Myra consent again.
- If the ledger is missing, unreadable, fails HMAC/key validation, is truncated or is older than the ledger high-water mark, **fail closed or quarantine**; do not guess.
- A missing token for a `deleted` account must not silently restore; the restore manifest/ledger scheme must make that case detectable.
- Never restore sessions, Myra permissions or backup-encryption keys from the archive.

### 2.5 Failure handling and recovery

| Failure | Behavior |
|---|---|
| Ledger key missing/malformed/wrong | Block delete/recovery/restore; fail closed with generic error and sanitized operator alert; no PII in logs. |
| Ledger write fails before deletion mutation | Abort request before revocation/purge; account remains accessible under normal auth; retry is safe. |
| Ledger write fails after some revocation | Account remains inaccessible/deleting; no deletion-complete claim; startup reconciliation retries idempotently. |
| Purge/storage failure | State stays `deleting`; automatic sweep retries with fairness/backoff; truthful degraded disclosure; no false physical-erasure claim. |
| Ledger/key corruption | Restore fails closed/quarantine; operator/owner decision required; do not rebuild tokens by guessing. |
| Key rotation | Active key signs new events; retired keys verify old tokens; dual-key window tested; no event loses a key id. |
| Database migration failure | Roll back to v1; no v2 partial state served; retain migration evidence. |
| Ledger backup excluded/lost | Restore impossible/fails closed; this is intentional. |

All failure paths must be **truthful**: never report deletion complete, backup expiration, or restore suppression when the ledger step did not complete.

### 2.6 Independent security verification and acceptance criteria

Independent Codex verification plus owner/security review must test, at minimum:

1. **Key custody** — CSPRNG/key id, permissions, separate file, not in repo/backups/logs/env; missing/malformed/wrong key fails closed.
2. **Token privacy** — database, WAL/backup samples and logs contain no email/name/raw owner id for deleted/deleting/recovery tokens; known HMAC test vectors stable.
3. **Append-only correctness** — events are immutable and latest-state reads are deterministic; no duplicate completion; failure classes bounded.
4. **Lifecycle tokenization/migration** — legacy synthetic rows migrate with matching ledger events; no orphan/duplicate; raw tombstones removed from live DB; dry-run/rollback work; migration is idempotent.
5. **Deletion/recovery integration** — deletion fails closed if ledger/key unavailable; recovery records active; expiry records deleting/deleted; no false completion on failure; concurrency/retry races remain safe.
6. **No-resurrection restore** — deleted token suppresses account/data/credentials/sessions/permissions; recovery_pending restores disabled with original deadline; missing/corrupt/truncated ledger fails closed/quarantine.
7. **Retention** — tombstones survive at least the policy window; pruning only after verified backup destruction/high-water checks; disclosure matches behavior.
8. **Rotation** — new events use active key; old tokens verify with retired key; wrong/missing key fails closed; no ambiguous key selection.

Acceptance requires: exact committed snapshot, independent Codex PASS/CHANGES_REQUIRED report, owner security review, no HIGH/MEDIUM open in scope, and a documented residual limitation for historical copies/physical erasure. Builder tests alone are not acceptance.

## 3. Alternatives considered

| Alternative | Pros | Cons / decision |
|---|---|---|
| **A. Current ledger only, keep raw lifecycle tombstone** | Already partly built | Raw owner id remains linkable; fails EXP-05/privacy intent. Rejected. |
| **B. Token-keyed lifecycle + HMAC ledger/key ring + restore suppression (recommended)** | Removes raw tombstone, no-resurrection authoritative, minimal retained data, fail closed | Migration effort; key loss is fatal by design; needs independent security review. Recommended. |
| **C. Encrypt lifecycle owner id with a data key, keep ledger separate** | Smaller migration | Raw id still recoverable with data key; key compromise links identity; restore complexity. Not preferred. |
| **D. External KMS/HSM now** | Strong custody/rotation | Paid/operational/vendor dependency; not needed for synthetic MVP and not authorized. Future production option. |
| **E. No ledger, rely on backups expiring** | Simplest | Cannot prove no-resurrection; backup failure or stale restore can resurrect; rejected. |

## 4. Risks and mitigations

- **Key loss** → restore/deletion unavailable; documented owner custody, backup of key under separate custody, rotation/runbook, fail closed.
- **Migration data loss/corruption** → transactional/idempotent migration, preflight backup, dry run, count/checksum reconciliation, rollback.
- **Token collision** → HMAC-SHA-256 collision risk negligible; key id separation and length checks.
- **Raw legacy copies** → old DB/WAL/snapshots may retain raw ids; disclose, do not claim physical erasure; apply existing retention and cleanup rules.
- **Backup/ledger mismatch** → high-water mark, manifest validation, fail closed/quarantine; independent restore test.
- **Operator error during rotation** → key ring + activation state, dual-read tests, audit log without PII.
- **Scope creep** → implement only after owner approves this design; do not alter backup/key architecture beyond approved contract.

## 5. Implementation estimate

- Tokenized lifecycle schema + migration/rollback/dry-run: **10–16 h**
- Key ring/rotation/active-retired handling + tests: **6–10 h**
- Ledger retention/pruning rules + high-water/completeness checks: **4–8 h**
- Restore-time suppression/validation: **8–14 h**
- Cross-layer tests, migration rehearsals, independent verification: **10–16 h**
- Owner/security review and corrections: **4–8 h**

**Total: ~42–72 h**, before any backup implementation. The existing ledger/key checkpoint reduces the starting point; it does **not** satisfy EXP-05.

## 6. Decision requested

The owner has selected **Option B** on 2026-12-03 and requested this refined retention analysis plus independent Codex review before final approval. Owner/security approval is requested for:
- the **Option B** token-keyed lifecycle + HMAC ledger architecture;
- the recommended **90-day minimum**, verified-backup-ineligibility continuation, and **indefinite only as an explicitly approved fail-safe**;
- the **local owner-custody key file/key ring** for the synthetic MVP;
- implementation and restore-suppression authorization only after this exact proposal receives independent Codex review and any findings are resolved.

Indefinite retention is **not approved** and must not be treated as authorized. Production KMS/HSM custody remains a separate future decision.
