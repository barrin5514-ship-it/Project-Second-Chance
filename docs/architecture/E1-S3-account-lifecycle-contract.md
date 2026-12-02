# E1-S3 account lifecycle, recovery and encrypted-backup security contract (proposal for independent review)

Status: **contract proposal — implementation is NOT authorized until this document receives independent review and all material findings are resolved.** Owner policy authorization: OD-27…OD-34 (register, 2026-12-02). This document does not replace the PRD, ADRs or the existing persistence/API contract. Synthetic-only demonstration; no real records, live provider, hosted access, push, merge or deployment.

## 1. Scope and invariants

In scope: authenticated account deletion request, recent re-authentication, 30-day recovery, immediate permanent deletion alternative, complete data/permission/session deletion, global revocation, stale-operation cancellation, deletion ledger/tombstones, encrypted backup creation/expiration/access, restore-time suppression of permanently deleted accounts, privacy disclosures, and verification.

Out of scope: real-user production launch, guaranteed physical erasure, off-site provider-managed backups, live email/SMS recovery delivery, multi-node coordination, account merging, provider activation, and any legal-advice capability.

Invariants (all are mandatory):

- I1 **No normal access after deletion request.** Immediately after a valid request (recovery or immediate), normal login/API/session access fails; only the recovery verifier flow may operate while recovery is pending.
- I2 **Global revocation.** Every session for the account is destroyed; Myra document permission is revoked; pending extraction/Myra/other mutations are canceled or safely invalidated before the response is returned.
- I3 **No resurrection.** A backup restore can never recreate a permanently deleted account or its data. The authoritative deletion ledger, not the backup, decides.
- I4 **Recovery data is inaccessible.** Recovery-pending data stays encrypted, is not served by any normal read/API, and is accessible only to the recovery verifier after secure identity proof.
- I5 **Stale writes cannot recreate state.** Every mutation for the account, and every late extraction/Myra completion, checks the account lifecycle state/epoch and is rejected after deletion request. No lock, retry or replay may recreate deleted rows.
- I6 **Authority separation.** Backups are accessible only through an authorized recovery operation using a separate backup key; ordinary users/APIs cannot enumerate, read or restore backups.
- I7 **Truthful termination.** Repeated storage failures leave data encrypted and inaccessible, with disclosure; the system never claims physical erasure, successful expiration or restoration prevention when the cleanup/ledger operation has not completed.
- I8 **Minimum security records.** Beyond the account's encrypted private data, retain only non-identifying recovery/security records strictly needed to prevent resurrection, enforce deletion deadlines and audit the operation.

## 2. Identity verification and request contract

### 2.1 Recent secure re-authentication

- The deletion request requires a **recent** verification no more than **5 minutes old**.
- Verification is the current password checked with the existing Argon2id password verifier plus the current session being authenticated by the existing server/session libraries. No hand-rolled authentication.
- A successful verification sets a server-side per-session `reauthenticatedAt` timestamp; it is not stored in browser storage and is invalidated by sign-out/session change.
- Failed verification is generic (`403 forbidden`), rate-limited, does not reveal whether the account/email exists, and does not disable the account.

### 2.2 Deletion request

`POST /api/account/deletion` (authenticated, loopback, exact Origin, CSRF, recent re-auth):

```
{
  "password": "<current password>",
  "confirmText": "DELETE",
  "mode": "recovery" | "immediate",
  "acknowledgeConsequences": true
}
```

- `confirmText` must be exactly `DELETE`; UI requires typed entry and displays consequences before submit.
- `mode=recovery` (default) starts the 30-day recovery period. `mode=immediate` permanently deletes without a recovery period, after extra confirmation in the UI.
- The response must be non-sensitive and must not include email, account id, document names or case content. It may include:
  - random `deletionReceipt` (not derived from account id);
  - `mode`, `requestedAt`, `recoverBy` (recovery only), `permanentDeletionAt`, `backupExpiresBy`;
  - a client-generated high-entropy recovery secret (saved by the user before submission; only an Argon2id verifier is stored; never logged or re-served). The server never returns a recovery secret.
- No deletion receipt/recovery code may be usable as a normal session.

### 2.3 Recovery verification

`POST /api/account/recovery/verify` (unauthenticated but loopback/exact Origin/CSRF/rate-limited, generic errors):

```
{ "email": "...", "password": "...", "recoverySecret": "..." }
```

- Only while state is `recovery_pending` and before `recoverBy`; after the deadline the account is permanently purged and verification returns generic failure.
- Requires password + client-generated recovery secret; failures are generic and rate-limited. No account existence disclosure.
- A successful verification creates a fresh authenticated session; all prior sessions remain dead. The account is returned to `active` with the same encrypted data, but **Myra document permission stays revoked** and must be granted again. A new recovery code is not issued for the same deletion request.
- Recovery is not available for `mode=immediate` or after permanent deletion. Permanently deleted users must register a new account; no in-place resurrection.

## 3. Account lifecycle state machine

States and transitions:

| From | Event | To | Required effects |
|---|---|---|---|
| `active` | verified recovery deletion request | `recovery_pending` | Disable normal access; destroy all sessions; revoke Myra consent; cancel/invalidate pending operations; encrypt/retain private data; set `recover_until = now+30d`, `backup_expires_by = now+30d`; append deletion ledger entry; issue non-sensitive receipt; store client-secret verifier. |
| `active` | verified immediate deletion request | `deleting` → `deleted` | Same immediate revocation; then complete purge synchronously (or safe durable purge queue with truthful pending state). No recovery. |
| `recovery_pending` | successful recovery verification before deadline | `active` | Fresh session only; access restored; Myra consent remains revoked; ledger entry updated `recovered` (retain only minimum security record). |
| `recovery_pending` | deadline reached | `deleting` → `deleted` | Automatic permanent purge; delete client-secret verifier; no normal access. |
| `deleting` | purge completes | `deleted` | Data deleted; sessions/permissions absent; retain only ledger record/receipt minimal security info. |
| `deleting` | storage failure | `deleting` (failure disclosed) | Data remains encrypted/inaccessible; retries; no false completion claim; backup expiration/deletion still attempted truthfully. |
| `deleted` | any normal request / re-registration | new account only | No restoration of old identity/data; email may be reused only for a new account with a new id. |

`account_lifecycle` (server-side, encrypted where sensitive) must include state, requestedAt, recoverUntil, permanentDeletionAt, backupExpiresBy, recovery code hash, deletion receipt hash, lifecycle epoch, last error class/time. State transitions are compare-and-set and idempotent.

## 4. Complete deletion scope

On permanent deletion, delete or cryptographically invalidate:

- account/user row and credentials; all sessions for the account;
- Myra document-guidance consent/permissions; any persisted Myra conversation/messages (currently none are server-persisted; verify at implementation and delete if added);
- cases, documents, encrypted blobs, extraction results, reviews/corrections, manual assertions, upgrade/retention/acknowledgement rows, extraction processing/attempt rows;
- action plans/checklists and any associated persisted private data (the current generic action plan is a client demo aid with no saved ticks; verify no persistence and document);
- pending in-flight operations/attempts, rate-limit/abort registry entries, deletion queue entries, and any private data copies in the managed runtime;
- email and identifiers needed only for normal account access; the old account id must not remain linkable to a new account.

Retained only: an append-only **deletion ledger** record and, if needed, a non-sensitive deletion receipt/confirmation. The ledger must not contain email, name, plaintext account id, document content, IP address or user-agent. It may contain a keyed/HMAC pseudonymous account token, state, timestamps and failure class, with the HMAC key stored outside backups under separate custody. Security logs must not become a hidden copy of deleted content.

## 5. Global revocation and stale-operation handling

- Session store must destroy **all** sessions for the account, not only the current session. Account auth checks state on every request; `recovery_pending/deleting/deleted` accounts fail normal auth.
- Every mutation captures the account lifecycle `epoch` at request start and rechecks it in the same transaction/precondition before committing. A stale request (old epoch/state) returns generic 401/409 and writes nothing.
- Pending extraction work is aborted; finalization compares account epoch/state and must not insert rows for a deleted/deleting account. Late Myra guidance responses are discarded client-side by session/consent generation and server-side by session/account checks.
- Deletion must be serialized with other account mutations (single-process lock/DB transaction) and idempotent: concurrent delete requests cannot produce conflicting states or resurrect data.
- Stale reads after deletion return generic not-found/unauthorized; no deleted case/document ids/content are echoed.

## 6. Encrypted backup contract

### 6.1 Backup format and keys

- A backup is a single archive encrypted with AES-256-GCM using a dedicated **backup key**; random salt/nonce per archive; authenticated metadata (version, createdAt, expiry, manifest digest).
- The backup key is not included in the archive or the restored runtime. It is held under separate custody (for synthetic MVP: owner-authorized local key file with restrictive permissions; production requires a documented custodian/key-management decision). Missing/wrong key fails closed with no partial restore.
- The archive may contain only encrypted managed runtime data needed for recovery; it excludes the deletion ledger, live sessions and any plaintext private content. Data keys needed to decrypt restored data are themselves encrypted/held under the existing key-custody rules; no key material is placed in ordinary data directories or backups.
- Backups are created only by an authorized recovery operation; no user/API route can create, list, download or restore them.

### 6.2 Retention and expiration

- Every encrypted backup has an absolute `expiresAt`, no more than **30 days** after creation under normal operation.
- An automatic routine deletes expired backups and verifies deletion where possible. Failure to delete is recorded; the backup remains encrypted and inaccessible except to authorized recovery; the UI/owner disclosure says cleanup is incomplete. No claim of successful expiration or physical erasure during unresolved failures.
- Backup retention (`backup_expires_by`) is separately disclosed from the 30-day account recovery window; an account can be permanently deleted before its backups expire.

### 6.3 Restore and no-resurrection

- Restore is a privileged, logged recovery operation requiring the backup key and a valid, current deletion ledger. It runs on an isolated synthetic/demo runtime for verification; production restore authorization is out of scope.
- Before serving a restored account, the restore procedure applies every ledger tombstone:
  - `deleted`: remove/suppress the account and all its data; do not recreate credentials, sessions or permissions; record a non-sensitive reconciliation result.
  - `recovery_pending`: restore only into disabled/inaccessible state with the original deadline; no normal login.
  - `active`/`recovered`: restore normally, with all sessions invalidated (sessions are not restored).
- If the ledger is missing, unreadable or mismatched, restore **fails closed** or enters quarantine with no account served; it must not guess.
- A restored active account must not resurrect an old session/Myra permission; users re-authenticate and re-grant Myra access.
- Backups from before a deletion request may still exist until expiry; they are encrypted/access-restricted and restore suppresses the deleted account via ledger.

## 7. Privacy disclosures and UI

Before confirmation, plain-language text must explain:

- exactly what will be deleted (account, cases/documents, extracted information and corrections, conversations/Myra permission, action plans and private data);
- sessions/devices will be signed out; pending operations cancelled; no stale request can recreate deleted data;
- recovery: immediate disable, 30-day recovery deadline, secure verification, automatic permanent deletion at the deadline, immediate-deletion alternative;
- backup retention: encrypted backups may remain up to 30 days and are access-restricted; restoration will not resurrect a permanently deleted account; cleanup failures may delay expiration and will be disclosed;
- what minimal non-identifying security records remain;
- no false physical-erasure claim;
- Myra permission is revoked and must be granted again after recovery.

Display: scheduled permanent-deletion date, recovery deadline, separate backup-expiration date, current state, failure/degraded cleanup disclosure, and a non-sensitive receipt. UI must not show email/account ids after deletion; use the random receipt only.

## 8. API and error contract (summary)

| Route | Auth | Success | Failure |
|---|---|---|---|
| `POST /api/auth/reauthenticate` | session+CSRF+Origin | 204 recent-verification marker | generic 403/429 |
| `POST /api/account/deletion` | recent re-auth+CSRF+Origin | 200 non-sensitive receipt/state/dates (client secret saved before submit) | generic 400/403/409/429/503 |
| `POST /api/account/recovery/verify` | loopback+CSRF+Origin, generic | 200 fresh session or 204 | generic 403/410/429 (never reveal account existence/state) |
| `POST /api/account/deletion/status` | recovery credentials (non-consuming, rate-limited) | non-sensitive state/dates for matching pending request | generic 400/429 |
| internal backup create/restore/expire | privileged operation only | auditable result | fail closed, no user-visible data |

No route returns deleted content, email, account id or recovery code after initial display. All responses `Cache-Control: no-store` and existing security headers. Deletion/recovery endpoints are rate-limited and bounded.

## 9. Verification and acceptance criteria (must become TDD tests)

Mandatory invariants/negative paths:

- A1 Reauth older than 5 minutes or missing → deletion rejected; valid password + confirmation + recent reauth → accepted.
- A2 Wrong password/wrong `confirmText` → generic rejection, no state change, no account enumeration.
- A3 Request in recovery mode → all sessions dead, Myra consent absent/off, normal login/API 401, cases/docs unavailable, recovery code only shown once.
- A4 Recovery with password+code before deadline → fresh session, data intact/decryptable, all old sessions still dead, Myra consent off, must re-grant.
- A5 Recovery after deadline/for immediate deletion → generic failure; no data restored.
- A6 Immediate deletion → data/sessions/permissions gone without recovery window; new account required; re-registration yields a new id and no old data.
- A7 Permanent purge removes account, cases/docs/blobs, extractions/reviews/manual/action-plan data, consent, sessions, pending attempts; raw DB/file scans show no plaintext canaries; no false physical-erasure assertion.
- A8 Global revocation from multiple synthetic sessions/devices; a request already in flight before deletion cannot persist extraction/review/manual/Myra state after deletion (epoch/CAS tests).
- A9 Stale extraction finalization/Myra response after deletion cannot recreate rows or be rendered; abort registry/session generation checks hold.
- A10 Concurrent delete requests/years of retries are idempotent; no resurrection; state remains truthful under injected storage failures.
- A11 Recovery deadline auto-purge runs with clock control; deadline displays correctly; failure leaves encrypted/inaccessible data and truthful degraded disclosure.
- A12 Backup archive is encrypted; missing/wrong key fails closed; no plaintext canaries in archive; access only via privileged recovery path.
- A13 Backup expiration ≤30 days; injected deletion failure leaves encrypted/restricted backup and truthful disclosure; no successful-expiration claim during unresolved failure.
- A14 Restore of a backup containing a permanently deleted account suppresses it; restore of recovery-pending account yields disabled/inaccessible state with original deadline; missing ledger/key fails closed/quarantine; sessions/permissions are never restored.
- A15 Privacy text/dates/options are present, accurate and not overstated; no “physical erasure guaranteed” language; Myra permission/revocation explanation present.
- A16 Cross-tab/in-flight/initial-session/out-of-order races in Myra are closed by session/consent generations and server revalidation.

## 10. Threat model / risks

- Account takeover/loss of recovery code → secure recent password+code verification, generic errors, rate limits; no email provider.
- Backup theft → encrypted archive + separate key/access controls; no key in archive.
- Deleted-account resurrection via old backup or stale retry → deletion ledger + restore reconciliation + epoch/CAS + fail closed.
- In-flight extraction/Myra writes after delete → abort + epoch precondition + transaction.
- Storage/cleanup failure → encrypted/inaccessible retention, failure detection, truthful disclosure, retry; no physical-erasure claim.
- Ledger loss/corruption → restore fails closed/quarantine; owner/authorized recovery review required.
- Session fixation/revocation bypass → server session store destruction, account state checks, no client-only delete.
- Residual metadata → minimal non-identifying ledger only; logs must not contain deleted content.
- R12/R14 integrity/tail rollback, R16 grounding/prompt injection, R18 deletion residue, R19 recovery remain OPEN until independent implementation verification; R13 remains real-upload blocker.

## 11. Historical open questions (resolved by §14–§15; retained for provenance)

1. Ledger HMAC key custody and backup-key custody for the synthetic local demo: owner-selected local file vs owner-supplied key? Contract proposes separate restrictive local files for synthetic only; production custody is out of scope.
2. Recovery-code delivery: owner has not authorized email/SMS/provider; contract proposes one-time display only. Is that acceptable for the synthetic demo?
3. Backup creation trigger: automatic per-deletion recovery operation vs manual authorized operation? Contract proposes privileged operation; scheduling decision needed.
4. “Strictly necessary non-identifying security records” exact retention duration for the deletion ledger/receipt (contract proposes ledger retained only until backup expiry + 30 days, then minimized/deleted; owner confirmation needed).
5. Whether the 30-day recovery window starts immediately at request (proposed) and whether recovery code can be reissued (proposed no).
6. Exact UI placement/wording and accessibility review of deletion/recovery disclosures (design/UX pending).

Implementation may not begin until this contract receives independent review and the open questions are resolved or explicitly deferred without weakening an invariant.

## 12. Revision 2 — independent review findings and resolutions (2026-12-02)

Independent Codex review of `35e47e1` returned **CHANGES_REQUIRED** with F01–F12. This revision resolves the technical items and narrows owner decisions; implementation remains blocked. Review evidence is retained outside this contract; this is a proposal, not a reviewed/approved contract.

### 12.1 Ledger identity, authenticity, freshness and append-only recovery (F01)

- A separate **deletion-control ledger** lives outside ordinary backups and the data directory. It is an append-only, ordered event log. Each event contains: schema version; ledger id; monotonic sequence; previous-event hash; event type (`delete_requested`, `recovered`, `purge_started`, `purge_completed`, `backup_retired`, resource tombstone); opaque account/resource HMAC token; lifecycle generation; recovery-attempt id (opaque); UTC timestamps; archive ids affected; no email, plaintext account id, document content, IP or user-agent.
- Event authentication: canonical JSON hash chain with SHA-256 `prevEventHash`, plus `HMAC-SHA256(ledgerAuthKey, keyVersion || canonicalEventWithoutMac)`. Unknown/missing key version → fail closed; key rotation adds a new version, old events remain verifiable with retained old public verification/key-custody record.
- **Account token**: `HMAC-SHA256(ledgerTokenKey, keyVersion || constant || accountId)`. It is pseudonymous, not anonymous; never reversible without the key. Resource tokens use the same construction with a `case`/`document` domain separator.
- **Freshness anchor** outside backups: `{ledgerId, latestSequence, latestHash, activeKeyVersion, anchorMac}` stored in a separate security directory/file with restrictive ACL, updated only after the ledger event is durably written. The ledger must extend the anchor head exactly. Any mismatch, gap, regressed sequence, unknown ledger id/key version or missing anchor → restore, recovery and deletion completion fail closed; no auth/private route may become available.
- Recovery is recorded as a new append-only `recovered` event, never an UPDATE of an earlier event. Latest authenticated event per token determines its state. A stale but structurally valid ledger cannot authorize restore because its head does not match the external anchor; a truncated/altered chain is rejected before extraction/activation.
- Ledger/control-store key and anchor custody are owner decisions (O-2); until approved, only the synthetic test/prototype may use separate local files.

### 12.2 Tombstone retirement without resurrection (F02)

- A tombstone is retired only when **all** of the following are verifiably true: no backup generation that could contain the resource/account remains recoverable (all copies disposed or cryptographically excluded), the authenticated ledger/anchor confirms the permanent-deletion completion, and the owner-approved minimum security-record retention has elapsed.
- If expiration/deletion of any backup fails or its state is unknown, tombstones and the affected account-exclusion records are retained **indefinitely while the risk persists**. Calendar expiry of a backup timestamp alone is never proof.
- Unknown/copied archives discovered later must be access-restricted and cannot be restored without the current ledger; if the ledger/anchor is unavailable, restore fails closed/quarantine. Tombstone retirement conditions and disclosures are owner decisions (O-1); no unconditional calendar cutoff is implemented.

### 12.3 Durable deletion ordering and crash recovery (F03)

Deletion is linearized by a main-DB transaction, then durable external effects, then purge; no external effect precedes the committed intent:

1. `BEGIN`: CAS account state to `recovery_pending` or `deleting`, increment the lifecycle generation, create a durable purge/recovery inventory and intent id, and commit. Normal auth already fails after this commit.
2. Revoke all sessions, Myra consent, and cancel/invalidate pending operations; persist a revocation-complete marker. If this fails, account remains disabled/`deleting`, normal access stays blocked, and the operation retries; it never returns success.
3. Append the signed/fresh delete-intent ledger event and update the freshness anchor. If this fails, no purge completion is claimed; the account stays disabled and retry/repair is disclosed (503).
4. Purge data in the reviewed FK/table order; append `purge_completed` only after verified completion. If purge fails, retain encrypted/inaccessible data, a durable retry inventory and truthful degraded status.
5. Recovery uses a new `recovered` event and generation; old sessions/generation remain invalid.

**Startup reconciliation** checks lifecycle states before mounting auth/private routes: `deleting` resumes purge; overdue `recovery_pending` becomes permanent deletion; valid pending remains disabled; unknown/inconsistent lifecycle or ledger/anchor mismatch → quarantine/fail closed. **Restore** treats `deleting` as permanently suppressed with purge resumption, suppresses `deleted`, disables overdue/valid `recovery_pending` per deadline, and quarantines unknown/conflicting records before authentication. Truthful 503/degraded responses are required when ledger persistence or global revocation cannot be completed.

### 12.4 Consistent, authenticated snapshots and restore validation (F04)

Backups use a quiescent snapshot, never a live mixed DB/blob copy:

- Stop accepting mutations and wait for/abort in-flight work under the existing single-process lock; checkpoint WAL; use the SQLite backup API (or a verified quiescent file copy) and copy encrypted blobs/keys into a staging directory.
- Build a manifest with archive id, format/schema versions, data-key generation/ids, extractor version, creation/expiry UTC, deletion-ledger head sequence/hash at snapshot, and a SHA-256 inventory for every file. Encrypt the archive with AES-256-GCM using the backup key; authenticate header/manifest before extraction.
- Extract to a clean destination with bounds (files, bytes, path traversal/symlink/device-file rejection). Validate every hash, schema/key compatibility, blob-document correspondence, ownership/provenance bindings and restore-policy compatibility **before** activating or running the existing reconciler. Mixed, tampered, truncated, unsupported or mismatched data is quarantined; no destructive reconciliation or serving occurs.
- Activation is atomic via staged destination/rename after validation; interrupted activation must leave the live destination untouched. Sessions are never restored; restored active accounts require fresh authentication; Myra permission stays revoked.

### 12.5 Key custody and privileged operations (F05)

- Three independent key classes:
  1. **Existing private-data master key** (ADR-0003): shared across accounts. Account deletion MUST NOT destroy or rotate this key; it removes the account's ciphertext and data. Key loss consequences remain as ADR-0003.
  2. **Backup encryption key**: separate from the data key, never stored in runtime/backup/archive; used only by the authorized recovery tool. Missing/wrong key → restore fails closed, no partial recovery.
  3. **Ledger authentication/token key + anchor**: separate from backup/data keys, outside backups, key-versioned; missing/wrong/unknown key → restore/recovery fail closed, never regenerate over an existing ledger.
- Synthetic-local custody (pending O-2): dedicated files outside repository/runtime under an owner-designated Windows principal, restrictive effective ACL verified before use, no key in command line/environment/logs, no browser/API access. Only an owner-authorized local recovery tool/principal may create, decrypt, expire, inspect or restore backups; ordinary account APIs cannot.
- Owner must accept unrecoverable-loss consequences before implementation; production custody remains out of scope. This revision does not claim that restrictive file permissions alone equal effective security.

### 12.6 Session/epoch binding and late writes (F06)

- `account_lifecycle.generation` is a monotonically increasing per-account integer; it increments on every deletion request, recovery, repeated deletion and permanent purge. It is never reused.
- Authenticated session data records account id + lifecycle generation. On every request, auth reloads the account state/generation; any non-active state or mismatch → 401, session destroyed, no data.
- Login password verification is followed by a fresh account-state/generation re-read before session creation; a stale pre-deletion login snapshot cannot publish a session. Session-store save/insert validates the account lifecycle generation and state; late saves are rejected. The account-wide session index allows destroying all sessions by account/generation.
- Protected mutations and upload publication capture the generation at authentication and CAS on it before commit; stale requests write nothing. This covers uploads, reviews, manual assertions, Myra consent/guidance, reauth and recovery. Recovery creates a **new generation**; all old sessions/cookies remain invalid. Cross-tab/session signals still revalidate on the server.

### 12.7 Authoritative recovery-control records (F07)

- Recovery attempts, code hashes, consumption state and deletion-attempt ids are authoritative **outside snapshots**, in the same separately keyed control/ledger store or an equally protected adjacent store. They contain no email/content; the recovery verifier is an Argon2id hash bound to account token + generation + attempt id.
- A code is bound to exactly one account generation/attempt; consumption is atomic CAS (one concurrent success). Recovery/permanent deletion invalidates the code; a restored snapshot can neither recreate a consumed code nor roll back consumption. Clearing/loss of a control record means recovery fails closed; it is not reissued by restore.
- Restore of a pre-issuance snapshot without matching authoritative control state → recoverable account remains permanently disabled until owner-authorized recovery review, or is suppressed; no invented verifier.
- Session creation failure during recovery leaves `recovery_pending`, not active; the response fails, and no partial usable session is published.

### 12.8 Lost responses, idempotency and status access (F08)

- Deletion request includes a client-generated `deletionRequestId` (UUID) and idempotency semantics: duplicates return the same non-sensitive lifecycle result for a bounded window; conflicting mode/confirmation is rejected. A lost response cannot be repaired by re-serving a one-time code.
- **Proposed recovery-secret delivery (O-3)**: generate the high-entropy recovery secret on the client before submission, display it for the user to save, require explicit “I saved this” acknowledgement, and send only a hash to the server. Then a lost deletion response does not lose the recovery secret. If owner instead chooses server-generated one-time display, the owner must explicitly accept that a lost response/code can permanently prevent recovery (unless a secure support path is approved).
- Status is not a receipt-only unauthenticated oracle. Use the recovery verifier (email + password + recovery code) to return non-sensitive state/dates while pending; expired/used/unknown all return the same generic response. Rate-limit and CSRF-bootstrap requirements apply. After purge the status is generically unavailable; normal access is never restored for status.
- Recovery codes are sensitive credentials: memory-only display, no logs/URLs/cache/analytics, masked input, constant-time verification; receipt is random and non-sensitive.

### 12.9 Recovery-pending identity, account-owned table purge and residue (F09)

- On deletion request, normal users-row email/password are replaced (email with a unique opaque non-routable value; password hash with an unusable random value) in the same transaction. The original email/password verification material needed for recovery is stored encrypted under the account's private data key in a dedicated recovery-identity record, with a blind-email HMAC lookup under a separate recovery index key. No plaintext email is retained for a recovery-pending account. Purge removes the encrypted identity and blind index.
- Account-owned tables and artifacts are enumerated and purged in dependency order: sessions; Myra consent; persisted Myra conversation/action-plan tables (currently none server-persisted; verify); manual revisions then assertions; extraction reviews, processing attempts/finalizations, retention/upgrade/acknowledgement and invalidation rows; extraction rows; documents and encrypted blobs; cases; recovery identity/control; user row last. Staging files, orphan blobs, abort/rate-limit registries and pending-operation queues are cleaned/invalidated. A durable purge inventory is retained until verified completion; retries and failure status are truthful.
- Contract assertions distinguish (a) logical purge of rows/blobs/references, (b) absence of plaintext canaries, and (c) ciphertext/free-page residue; no physical-erasure claim is made. Backup inclusion/transformation rules for recovery identity are explicit in the manifest; restored sessions/permissions are never resurrected.

### 12.10 UTC deadlines, overdue guards and backup-bound semantics (F10)

- All lifecycle timestamps are server UTC. Recovery deadline is exactly `requestedAt + 30 days`; recovery at/after deadline is rejected and permanent purge is required. Auth/private reads and restore apply overdue guards from the clock independently of timer execution; startup processes overdue states.
- Account-specific backup bound: any archive containing deletion-pending/deleted account data must expire no later than `min(archive.createdAt + 30d, deletionRequestedAt + 30d)` under normal operation. Backups created after the request must exclude that account's data or carry the earlier bound. The disclosed `backupExpiresBy` is the latest known possible expiry; if expiry/deletion fails or copies/state are unknown, disclose “unknown/degraded, cleanup incomplete”, never a false successful date.
- Account recovery deadline and backup retention are displayed separately. Account permanent deletion does not wait for backup expiration. Failure to retire backups extends only the truthful disclosure/ledger retention, not normal access or recovery.
- Any change to the approved 30-day periods requires owner escalation.

### 12.11 Resource-level deletion suppression (F11)

- The ledger also records opaque, authenticated resource tombstones for individual case/document deletion while the account remains active. Restore suppresses matching rows, blobs and derived extraction/review/manual data before activation, even for an active account. Resource tombstones are retained under the same conditional retirement rule as account tombstones (while any backup may contain the resource).
- Existing persistence-contract provenance is preserved. Manual assertions are **excluded from backups** under the existing F-09 rule; a restored account from a backup cannot recover manual assertions, and the deletion/backup UI must disclose that recovery loss. Any proposal to include them is a contract change requiring owner resolution (O-4), not silently implemented.
- The backup manifest enumerates included tables/artifacts; no broad “managed data” promise.

### 12.12 Exact API, CSRF, error equivalence and privacy wording (F12)

- Exact routes/schemas (implementation must follow this table and existing middleware order):
  - `POST /api/auth/reauthenticate`: authenticated loopback/exact Origin/CSRF; body `{password}` max 256 chars, no unknown keys, JSON ≤2 KiB; 204 on success; generic 400/403/429; recent marker 5 min.
  - `POST /api/account/deletion`: authenticated+recent reauth+loopback/exact Origin/CSRF; body max 4 KiB: `{password≤256, confirmText=="DELETE", mode:"recovery"|"immediate", acknowledgeConsequences:true, deletionRequestId:UUID}`; 200 non-sensitive lifecycle body (never email/account id/content); 400 invalid, 403 generic auth/verification, 409 conflicting idempotent mode, 429, 503 truthful degraded.
  - `POST /api/account/recovery/verify`: loopback/exact Origin/CSRF-bootstrapped; JSON ≤2 KiB `{email≤254,password≤256,recoverySecret≤43}`; unknown/expired/used/wrong all return identical generic 400 `recovery-failed` (same body/timing class where practical), 429 throttled; success returns a fresh session cookie + fresh CSRF token + no sensitive content.
  - Status uses the same recovery verifier; no receipt-only route. GET/status by sensitive credential only; after purge returns generic failure.
  - Internal backup/ledger operations are local privileged tooling only, not HTTP user routes.
- CSRF: anonymous `/api/auth/csrf` bootstrap allowed before recovery verify; session regeneration after recovery provides a fresh CSRF token in the success body; session-provenance headers/behaviors continue to apply to recovered sessions. Scope “no ids/email” to lifecycle responses; authorized recovered-account APIs may return the account id as before after reauthentication.
- No-store headers, bounded parsers, rate limits, exact Origin/Host checks and generic errors apply to every lifecycle route. Recovery code/receipt handling follows §12.8.

### 12.13 Review finding disposition

| Finding | Disposition |
|---|---|
| F01 ledger authenticity/freshness | Resolved in §12.1 (authenticated chained ledger + external freshness anchor; fail closed) |
| F02 tombstone retirement | Resolved technically in §12.2; **owner approval O-1 required** for minimum retained record/disclosure |
| F03 crash consistency | Resolved in §12.3 (intent linearization, ordering, startup/restore reconciliation) |
| F04 backup consistency | Resolved in §12.4 (quiescence, manifest/hash validation, quarantine, atomic activation) |
| F05 key custody/privilege | Resolved technically in §12.5; **owner approval O-2 required** for local custodian/loss acceptance |
| F06 session/epoch races | Resolved in §12.6 (generation-bound sessions, login/save revalidation, CAS mutations, global index) |
| F07 recovery control plane | Resolved in §12.7 (authoritative outside backups, bound/atomic code, restore fail-closed) |
| F08 lost response/status | Resolved technically in §12.8; **owner approval O-3 required** for recovery-secret delivery/loss |
| F09 encrypted retention/schema | Resolved in §12.9 (opaque/encrypted recovery identity, full purge inventory, residue distinctions) |
| F10 deadline/backup semantics | Resolved in §12.10 (UTC, overdue guards, account-specific backup bound, truthful unknown) |
| F11 resource restore/manual assertions | Resolved in §12.11 (resource tombstones, manual exclusion); **owner confirmation O-4 required** |
| F12 API/CSRF/privacy | Resolved in §12.12 (exact routes, equivalent errors, CSRF/session behavior, sensitive code handling) |

## 13. Remaining owner decisions before implementation

- **O-1 Minimum retained security records / tombstone retirement.** Approve indefinite conditional retention while any backup/cleanup is unverified, the exact non-identifying fields/access, and disclosure that retention may extend beyond 30 days for security. Recommendation: retain minimal ledger records until all affected backups are verifiably retired, then review/deletion under an owner-approved schedule.
- **O-2 Key custody and privileged local operator.** Approve separate local key files for backup/ledger (outside runtime/backups), the owner-designated Windows principal/tool authorized to recover, and acceptance that key loss makes backups/recovery unrecoverable. Recommendation: synthetic-only local files under a dedicated owner principal with effective-ACL verification; production custody deferred.
- **O-3 Recovery-secret delivery/loss.** Approve client-generated recovery secret saved before submission (recommended; lost response does not lose it), or accept server-generated one-time display with permanent recovery loss if the response/code is lost. Recommendation: client-generated secret + explicit saved acknowledgement.
- **O-4 Backup trigger/scope and manual assertions.** Approve backup trigger/frequency and expected recoverable scope; confirm that manual assertions are excluded from backups (existing F-09 rule), so recovery from backup loses them; disclose this. Recommendation: owner-authorized manual backup operation for the synthetic demo; exclude manual assertions; no silent expansion.

No implementation may begin until these four owner decisions are resolved and this revision receives independent re-review with all material findings closed. Technical mechanics in §12 do not reopen the approved 30-day recovery/backup policy.

## 14. Owner decisions on O-1…O-4 (2026-12-02)

The owner selected all four recommended synthetic-local options; these are now binding for the E1-S3 contract:

- **O-1 resolved — conditional tombstone retention.** Retain minimal authenticated pseudonymous tombstones while any affected backup may exist or cleanup is unverified; after verified retirement and owner-approved review, delete/minimize. Disclose possible retention beyond 30 days. No unconditional calendar deletion that could enable resurrection.
- **O-2 resolved — dedicated local key files/owner principal.** Backup key, ledger authentication/token key+anchor, and existing shared data key are separate. The synthetic recovery tool runs only under the owner-designated local Windows principal with effective-ACL verification. Key loss means the corresponding backups/recovery are unrecoverable. Account deletion never destroys the shared data key; production key custody remains deferred/out of scope.
- **O-3 resolved — client-generated recovery secret.** The client generates and displays a high-entropy recovery secret before submission, requires explicit saved acknowledgement, and sends only its hash. A lost deletion response does not lose recovery ability. The secret is sensitive and memory-only (no logging/cache/URL/analytics).
- **O-4 resolved — owner-authorized manual backups; manual assertions excluded.** Only a privileged local owner-authorized operation creates backups for the synthetic demo; no automatic scheduled backup implementation. Manual assertions remain excluded from backups under the existing F-09 rule; backup recovery of those assertions is not promised and the loss must be disclosed. Any later change to include them or automate backup scheduling requires owner/contract approval.

Implementation remains **blocked** pending (a) independent re-review of this revised contract with material findings closed, (b) prospective RED→GREEN→REFACTOR implementation and (c) exact-commit independent verification. All R13/R19/publication/accessibility/security/owner gates remain OPEN.

## 15. Revision 3 — resolution of second independent review (2026-12-02)

Independent re-review of `42781f4` accepted F02/F06/F10 and returned RR01–RR10. O-1…O-4 owner decisions are authoritative and recorded in OD-35…OD-38 (register commit `976ea44`); the re-review snapshot predated those register rows. Revision 3 resolves the remaining technical/crash/API points below. **Where earlier sections conflict, this revision supersedes them** (notably client-generated recovery secret instead of server-returned code, sanitized key-free backups, and POST rather than GET status). Implementation stays blocked until a new independent review of this committed revision passes.

### 15.1 Freshness authority and threat boundary (RR01/RR02)

- The **freshness authority** is the security anchor directory (`ledger.head` plus a monotonic anchor sequence and ledger id) under the owner-designated local principal. The restore tool never reads the anchor/ledger from a backup; it must be supplied the current authoritative security store. The backup archive itself contains only the ledger head sequence/hash captured at snapshot, never the ledger contents or anchor.
- Normal restore/startup requires anchor head == authenticated ledger head and both at least the head declared in the archive. Ledger ahead + authentic chain extending anchor → an authenticated append-only repair may advance the anchor monotonically (verified chain, fsync, then anchor update); anchor ahead of ledger, gap, unknown ledger id, or coordinated regressions → **quarantine/fail closed** and disclose that freshness cannot be established. The anchor is never advanced by restoring a backup.
- **Threat boundary (explicit):** this local synthetic design protects against stale/partial backups, a stale ledger without its anchor, altered/truncated ledgers, and accidental rollback of one store. It does **not** protect against an owner-authorized administrator who coordinates rollback of both the ledger and its anchor, nor against OS-level compromise of the security directory. No external monotonic timestamp/TPM/service is available or authorized. This limitation must be disclosed; a production freshness authority is required before real-user use and is out of scope here.
- Key versioning: the synthetic MVP **does not rotate** ledger/token keys at runtime. Unknown key versions are rejected; only the current version is accepted. Old account/resource tokens are not looked up across versions. If rotation is later introduced it requires a contract amendment, retained verification-key custody and cross-version lookup rules; no signature/public-key scheme is invented.

### 15.2 Intent-first deletion and crash reconciliation (RR03)

Revised ordering makes the authoritative control durable **before** the main-DB transition:

1. Append an authenticated `delete_requested` ledger event containing opaque account/resource token, mode, generation-to-be, request id and UTC timestamp; fsync; advance the external anchor. This is the durable deletion intent and exists outside snapshots.
2. Main-DB transaction CAS active→`recovery_pending`/`deleting`, increment generation, persist intent/request id, durable purge/recovery inventory. Commit. If commit fails, the ledger intent remains; startup reconciliation applies it (disable/complete) and the request does not report success.
3. Revoke sessions/consent/pending operations; persist completion marker. Failure keeps normal access blocked; retry/degraded response.
4. Purge; append authenticated `purge_completed`; update state/anchor. Failure retains encrypted/inaccessible data/inventory and truthful status.

Startup reconciliation scans both stores before auth/private routes: a ledger intent without a matching DB state is applied (disable/continue); DB active with ledger intent is never served; ledger missing anchor/chain or vice versa → quarantine/fail closed. Crash between append and anchor update is repaired only by the authenticated monotonic advance rule above, never by truncating history or blindly advancing the anchor. Restore of a pre-intent snapshot plus the current ledger applies the intent (suppression/disabled), so a pre-intent backup cannot lose the committed deletion.

### 15.3 Sanitized backup snapshot and key exclusion (RR04/RR05)

- Snapshot only encrypted managed data needed for recovery; **never copy key files, ledger, anchor, recovery-control records, sessions, or manual assertions/revisions** into the archive. Use a quiescent SQLite snapshot/staging copy, then explicitly delete `auth_sessions`, manual assertion tables/revisions, recovery-control tables and any unapproved tables from the staging DB before encryption. Blobs are copied only for allowed documents. The archive manifest lists included tables/files and counts; the restore test scans decrypted contents for key material, session canaries, recovery controls and manual-assertion canaries to prove exclusion, not just manifest intent.
- Data keys are acquired separately from the O-2 custody store, never included in the archive. Backup key/ledger key remain separate. Restore requires all three inputs (archive, backup key, data key/custody, freshness-authoritative ledger/anchor as applicable); missing/wrong any → fail closed.
- Snapshot/manifest/validation/quarantine/atomic activation rules from §12.4 remain.

### 15.4 Recovery-attempt state machine (RR05/RR07)

External authoritative control store (outside snapshots) records attempts: attempt id, account token, generation, client-secret verifier hash, state (`verified`→`activating`→`completed` / `failed`), created/expiry, consumed marker, continuation token hash. Protocol:

1. `POST /api/account/recovery/verify` with email/password/client-secret: generic verification; on success CAS code binding to **one** attempt (`verified`), return a fresh session only after the completion protocol; if client needs to retry, it re-presents the same credentials and the existing unexpired `verified` attempt may resume (no code burn on transient failure). Concurrent verify → at most one active attempt; conflicting/used states generic.
2. Completion: CAS attempt `verified`→`activating`; append authenticated `recovery_attempt_started` ledger event (if this fails, revert attempt to verified and return retryable generic error); update main DB recovery_pending→active generation+1 with attempt id; commit. Append `recovery_completed` (if this fails, authoritative state stays activating; startup reconciles: DB active + activating → retry completion, or if unrecoverable → quarantine; it never reverts to pending while serving data).
3. Create a **fresh** session bound to the new generation and fresh CSRF; on session-save failure, account remains active but no session is published. The client may retry using the same client-secret/attempt within a bounded window; old sessions remain dead. A lost success response cannot restore a code, but the identity was verified and normal password login is permitted after recovery (with a fresh session); this is disclosed.
4. Once `completed`, the client-secret verifier cannot start another attempt; it may be used for non-consuming status while the original request is pending. Permanent deletion/mode=immediate rejects recovery fields and never creates an attempt.

This orders consumption/activation deterministically; no failure can leave a partially usable old session.

### 15.5 Closed API schemas and status (RR06/RR07)

- `POST /api/auth/reauthenticate` as §12.12.
- `POST /api/account/deletion` body max 4 KiB, exact closed shape:
  - recovery mode: `{password:string(1..256), confirmText:"DELETE", mode:"recovery", acknowledgeConsequences:true, acknowledgeSecretSaved:true, deletionRequestId:UUID, recoverySecret:string(base64url 43 chars, 32 random bytes)}`.
  - immediate mode: `{password, confirmText:"DELETE", mode:"immediate", acknowledgeConsequences:true, deletionRequestId:UUID}`; recovery fields must be absent.
  - Server derives an Argon2id verifier for the client secret with a server salt bound to the attempt; never stores/logs the raw secret. Invalid encoding/length/base64url → generic 400.
- `POST /api/account/deletion/status` (not GET; no credentials in URLs): bounded JSON `{email≤254,password≤256,deletionRequestId:UUID,recoverySecret≤43}`; generic errors for unknown/mismatched/expired/used/wrong; returns only `{state:"recovery_pending"|"deleting"|"deleted", requestedAt, recoverBy?, permanentDeletionAt?, backupExpiresBy?, cleanup:"ok"|"unknown"}` for a matching pending request; does not consume or re-serve secrets and does not restore normal access. Rate-limited; no account enumeration.
- `POST /api/account/recovery/status` uses the same recovery credentials and returns the same bounded non-consuming state while pending; after completion/expiry generic failure. `POST /api/account/recovery/verify` returns only generic success/error; success body includes fresh CSRF token and no account identifiers beyond the authenticated recovered session.
- `POST /api/account/recovery/complete` is not needed; completion is part of verify's same request with the state machine above (client retries verify with same credentials for transient failures). If implementation needs two phases, it must preserve the same verifier/attempt binding and closed schemas.
- All lifecycle bodies are closed schemas (reject unknown keys); errors `{error:<generic-code>}`; no content/email/account id/timestamps that reveal existence. CSRF bootstrap before recovery; after recovery fresh session + fresh CSRF; session-provenance headers apply. Recovery secret is sensitive; receipt remains non-sensitive.

### 15.6 Identity residue and truthful disclosure (RR08)

- Logical deletion replaces the live plaintext email/password material; historical SQLite free pages, WAL, journals, OS caches, backups and copies may retain prior plaintext identity/ciphertext until physically overwritten/expired. The contract does **not** claim plaintext-identity physical erasure.
- Feasible synthetic mitigation: checkpoint/truncate WAL, best-effort `VACUUM` after logical deletion, and deletion of staging files; these are best effort and do not cover backups/OS/journal copies. The privacy disclosure explicitly separates (a) logical access/data deletion, (b) encrypted/ciphertext residue, (c) possible historical plaintext identity residue, and (d) backup retention; it never claims guaranteed physical erasure. Tests assert logical/API absence and scan accessible canaries, not a guaranteed byte-erasure claim.

### 15.7 Resource deletion intent and restore suppression (RR09)

- Individual case/document deletion uses the same intent-first protocol: append authenticated opaque resource tombstone (`case`/`document` domain) + generation/request id to the external ledger and anchor **before** the main-DB deleting transaction; if ledger publication fails, return failure/no success and keep the resource accessible. On commit failure, startup applies/repairs the tombstone; on crash after intent, startup completes or safely resumes the deletion.
- An acknowledged case/document deletion must always be suppressed when restoring any older snapshot: restore removes/suppresses the resource token, its rows and derived data before activation. Partial case cascades use a durable intent/inventory so restore cannot revive a partially deleted document. Fail-closed on ledger/freshness mismatch.
- Manual assertions are excluded from backups per O-4; resource tombstones cover manual rows/derived data within their document/case scope.

### 15.8 Register and review disposition

- OD-35…OD-38 are now in the owner register (`976ea44`); no missing-decision fabrication. The re-review snapshot's RR10 is thereby resolved; a new review must use the final contract commit plus register.
- RR01 resolved as an explicit local threat boundary/disclosure (coordinated administrator rollback out of scope; production freshness authority required before real use); RR02 resolved by no-rotation/unknown-version fail-closed.
- RR03/RR05/RR07 resolved by intent-first ordering and the recovery-attempt state machine; RR04/RR09 by sanitized snapshot/resource intent; RR06/RR08 by closed schemas and residue disclosure.
- Implementation remains **BLOCKED**. Next gates: independent review of this revision + register, then prospective RED→GREEN→REFACTOR for the approved E1-S3 scope. No E1-S3 code has been written. R18/R19 and every owner/publication/security gate remain OPEN.

## 16. Revision 4 — resolution of third independent review CR01–CR05 (2026-12-02)

Third independent review of `9372448` closed RR01/RR02/RR04/RR08/RR09/RR10 and returned CR01–CR05. Revision 4 supersedes §15.2, §15.4 and §15.5 where they conflict. Implementation remains blocked pending a further independent review.

### 16.1 Hash-only client-secret submission (CR01)

- The raw client-generated secret remains client-side only: 32 random bytes, base64url-encoded (43 chars), generated by the browser, displayed for the user to save, never sent.
- The client transmits only a domain-separated derivative: `recoverySecretHash = base64url(SHA-256(UTF8("psc-recovery-secret-v1\\0") || secretBytes))` (43 chars). Exact length/encoding validated; invalid → generic 400.
- The server never receives the raw secret. It stores an Argon2id verifier of the transmitted `recoverySecretHash`, with a server-generated per-attempt salt and the attempt id/account generation binding; it never logs/caches the hash as a credential in URLs, and clears request buffers where practical.
- Verification recomputes the derivative client-side and submits the same hash; server Argon2id-verifies it against the bound attempt. The user-facing “saved” acknowledgement confirms the raw secret was stored by the user; losing the raw secret is unrecoverable and disclosed.
- OD-37 is therefore satisfied exactly: **only the hash is transmitted**; no owner decision is reopened.

### 16.2 Authoritative security-control store and recovery transitions (CR02)

The security-control store is one SQLite transaction domain, outside snapshots/backups, containing the authenticated deletion-ledger events and recovery attempts. Ledger events and attempt-state changes commit atomically in that store; the external freshness anchor is advanced after commit under §15.1. This removes cross-store ambiguity for recovery.

Recovery attempt states: `verified` → `activating` → `completed` (terminal) / `failed` (terminal, retryable only as a new verification if policy permits, but no code reuse after completion). Attempt records include account token, generation, deletion-attempt binding, transmitted-hash verifier, state, created/expiry, completion marker and non-sensitive error class.

Durable ordering:

1. **Verify:** validate generic credentials; CAS-create one `verified` attempt bound to the client hash and current recovery_pending generation. If no account/attempt or credentials mismatch → identical generic failure; no state change. Crash after commit leaves a verified attempt; the same credentials may retry.
2. **Start:** one transaction sets attempt `verified`→`activating` and appends `recovery_attempt_started`; commit; advance anchor. Crash before commit leaves verified (retryable). Crash after commit/ledger before anchor is repaired by the authenticated monotonic anchor advance; no auth is enabled.
3. **Complete authority:** one transaction sets attempt `activating`→`completed` and appends `recovery_completed`; commit; advance anchor. From this point old sessions remain dead; DB is not yet active. Crash after commit → startup applies DB activation; no normal auth until DB active.
4. **Activate DB:** CAS main DB `recovery_pending`→`active`, increment lifecycle generation and record attempt id; commit. Auth gate requires **DB active AND control attempt completed**; a pending/activating attempt makes normal auth fail even if a stale/partial DB state says active. Crash after DB commit → startup verifies control completed; no discrepancy served.
5. **Fresh session:** create session bound to the new generation and fresh CSRF; return exact success body. Session-save failure returns 503; account remains active after authoritative completion; no partially usable session is published. The user may use normal password login (fresh session) or retry the recovery request only to recreate a session; the control attempt is already terminal and cannot be replayed into a new attempt.

Startup/live reconciliation:
- Control completed + DB pending/activating → apply activation (no user data served until commit).
- DB active + control not completed → **deny normal auth/private access**, quarantine/fail closed; resume/complete only if the authenticated attempt/ledger permits; never infer completion from DB alone.
- Control activating + ledger event present → resume; control activating without event (only possible before transaction commit) → not visible due atomicity.
- Orphan attempts older than the recovery deadline/failed classification are cleaned; verifiers never reissued.
- Completed attempt retries: generic failure/no new attempt; a credential-bound status request may report recovered; normal sign-in is the path.

### 16.3 Recovery-mode deletion intent preparation and branching (CR03)

Before a recovery-mode deletion intent is published, the security store transaction atomically stores the client-hash verifier and the idempotent deletion attempt binding together with the `delete_requested` event; if this transaction/commit fails, no irreversible intent exists and no success is returned. The account identity/credential material needed for recovery remains in the main account row until the main DB transaction replaces it with the encrypted recovery identity; a crash after the security intent but before that DB transaction is repaired at startup from the still-present account row under the authenticated intent, then the row is encrypted/disabled before serving.

Deletion ordering branches explicitly:

- **Recovery mode:** after intent/DB transition to `recovery_pending`, data remains encrypted and inaccessible until `recoverUntil`; no purge step occurs before the deadline. At the deadline, startup/guards transition to permanent purge; recovery is rejected at/after the deadline regardless of scheduler timing.
- **Immediate mode:** after intent/DB transition to `deleting`, synchronous purge or a durable purge queue runs; no recovery attempt/secret is accepted.
- **Crash before DB commit:** authenticated security intent + verifier remain; startup applies the disable/transition and encrypts the identity; recovery remains possible if the original deadline has not passed.
- **Orphan/failed preparation:** an uncommitted security transaction leaves nothing; a committed security intent without a DB transition is applied; no silent cleanup of deletion intent is allowed. No early purge.

### 16.4 Normative lifecycle route matrix (CR04)

All routes are JSON-only, closed schemas (unknown keys rejected), bounded, loopback/Host/exact-Origin checked, CSRF-protected where an authenticated/anonymous session exists (anonymous CSRF bootstrap allowed), `Cache-Control: no-store`, rate-limited, generic errors without account existence/content.

| Route | Auth/CSRF | Exact request | Success | Generic errors |
|---|---|---|---|---|
| `POST /api/auth/reauthenticate` | authenticated session+CSRF+Origin | `{password:string(1..256)}` (≤2 KiB) | `204` no body; recent marker 5 min | 400 `invalid-request`, 403 `forbidden`, 429 `rate-limited`, 503 `unavailable` |
| `POST /api/account/deletion` | authenticated+recent reauth+CSRF+Origin | recovery: `{password,confirmText:"DELETE",mode:"recovery",acknowledgeConsequences:true,acknowledgeSecretSaved:true,deletionRequestId:UUID,recoverySecretHash:string(43)}`; immediate: `{password,confirmText:"DELETE",mode:"immediate",acknowledgeConsequences:true,deletionRequestId:UUID}` (≤4 KiB) | `200 {mode,state,requestedAt,recoverBy,null,permanentDeletionAt,backupExpiresBy}` (no account id/email/content) | 400 `invalid-request`/`secret-not-saved`, 403 `forbidden`, 409 `conflict`, 429 `rate-limited`, 503 `unavailable` |
| `POST /api/account/deletion/status` | no normal session; CSRF bootstrap+Origin; credentials in body | `{email≤254,password≤256,deletionRequestId:UUID,recoverySecretHash:43}` (≤2 KiB) | `200 {state:"recovery_pending"|"deleting"|"deleted",requestedAt,recoverBy|null,permanentDeletionAt,backupExpiresBy,cleanup:"ok"|"unknown"}` | 400 `invalid-request` or generic `recovery-failed` (indistinguishable unknown/mismatch/expired), 429, 503 |
| `POST /api/account/recovery/verify` | CSRF bootstrap+Origin | `{email≤254,password≤256,recoverySecretHash:43}` (≤2 KiB) | `200 {status:"recovered",sessionRestored:true,user:{id,email},csrfToken:string}` with fresh session cookie; no old sessions | 400 generic `recovery-failed` for unknown/mismatch/expired/used/wrong; 429 `rate-limited`; 503 `unavailable` (retry same attempt only while not terminal) |
| `POST /api/account/recovery/status` | CSRF bootstrap+Origin; non-consuming | `{email≤254,password≤256,recoverySecretHash:43}` | `200 {state:"recovery_pending"|"recovery_activating"|"recovered",requestedAt,recoverBy,permanentDeletionAt,backupExpiresBy,cleanup}`; no content/ids | same generic failures/429/503; does not consume or create attempts |
| internal backup/ledger | privileged local tool only | not HTTP | auditable result | no user route |

- These exact shapes supersede the permissive/older summaries in §2.2/§8 and any `recoveryCode`/GET-status language. No other two-phase recovery endpoint is permitted without a contract amendment. `deletionRequestId` is required for deletion/status; recovery verify/status use email+password+hash bound to the account's pending deletion attempt (not an arbitrary request id). Response status markers for verify/status are fixed; no 204 for recovery success.
- A fresh recovered session carries a fresh CSRF token in the success body and normal session-provenance behavior. Authorized recovered APIs may return the account id/email after this point; lifecycle responses before recovery never do.
- All failure bodies are `{error:<one of the specified codes>}`; no state-specific distinct codes that reveal whether the account exists, is pending, expired or already used.

### 16.5 Idempotency, lost responses and retry bounds (CR05)

- Before revocation, a duplicate deletion request with the same `deletionRequestId`, same mode and same secret hash may return the same non-sensitive lifecycle result while authenticated/recently verified; a conflicting mode/hash/confirmation returns 409 or generic 400; a request UUID alone grants nothing.
- After the requesting session is revoked, use `POST /api/account/deletion/status` with the approved email/password/recoverySecretHash; it is non-consuming, rate-limited, generic on mismatch and returns only the bounded lifecycle body. It never re-serves a secret or restores normal access. If the deletion response was lost, this is the reconciliation path.
- Recovery retry: same email/password/client-hash may resume the one non-terminal attempt (`verified` or `activating`) until the recovery deadline; exactly one attempt can be `activating`/`completed`. Once completed, no new attempt or recovery session is created by this route; generic failure, and the user uses normal password login (fresh session) or credential-bound status. A lost success response is resolved by normal login/status; no secret reissue.
- Recovery status is non-consuming and does not create an attempt; after permanent deletion/expiry all recovery/status responses are generic and no data/dates are returned. Session-save failure after authoritative completion returns 503; the account is active, but no partially usable session exists; retry/status/normal login are bounded and audited.
- No retry can reopen a consumed/completed attempt, reuse a secret after permanent deletion, create multiple successful recoveries, or create a session from a stale generation.

### 16.6 Review disposition

- CR01 resolved by hash-only submission (§16.1); CR02 by single security-store transactions, terminal attempt state and auth gating (§16.2); CR03 by atomic verifier/intent preparation and recovery/immediate/expiry branches (§16.3); CR04 by the normative matrix (§16.4); CR05 by bounded status/retry semantics (§16.5).
- No owner decision is reopened; OD-27…OD-38 remain authoritative. **Implementation remains BLOCKED** pending independent review of this revision. No E1-S3 code has been written. R18/R19 and all publication/security/accessibility/owner gates remain OPEN.

## 17. Revision 5 — resolution of fourth independent review R4-01–R4-05 (2026-12-02)

This revision supersedes §15.2, §15.4, §15.5, §16.2 and §16.5 where they conflict. No owner decision is reopened. Implementation remains blocked pending independent review.

### 17.1 Recovery linearization point and deadline race (R4-01)

- The **recovery linearization point** is the atomic security-store transaction that writes the authenticated `recovery_completed` ledger event and sets the attempt state to `completed`. The transaction includes the UTC deadline predicate: it may commit only if the server-estimated transition time is strictly before `recoverUntil` and the attempt has a valid `verified`/`activating` history. A completion that loses the race or occurs at/after the deadline fails generically and cannot create an active account.
- Once that transaction commits with a valid pre-deadline timestamp, recovery wins permanently over later wall-clock expiry: startup/activation must consult the authoritative control/ledger record and complete DB activation/access even if restart happens after `recoverUntil`. The deadline purge must consult the same authoritative record under the same security-store lock; if completion won, purge transitions to normal permanent deletion only for a future deletion cycle, never destroys the recovered account in that cycle.
- Verified/activating attempts that reach `recoverUntil` without a valid pre-deadline completion event are **terminal-expired**: further completion is rejected; cleanup marks them failed/expired and the account proceeds to permanent purge. A completion transaction racing purge is serialized by the security store; the first authoritative commit wins, and the other observes a terminal state and must not override.
- Authoritative timestamps come from the server UTC clock under the single-process lock; no client timestamps are trusted. The disclosed `recoverBy` is the authoritative deadline; clock anomalies are logged sanitized and fail closed if the deadline predicate cannot be evaluated safely.
- This is the only rule needed for the apparent conflict: pre-deadline authoritative completion is durable proof; post-deadline absence of that proof means purge.

### 17.2 Single completed-recovery retry rule (R4-02)

- After the authoritative completion transaction, a recovery verify retry **never creates or recreates a session**. It returns generic `recovery-failed` (or, if the user has not yet authenticated, directs them to normal sign-in only after DB activation via startup/status).
- The initial verify request creates the fresh session only after completion and DB activation; if session creation fails, response is 503 and the account is active (authoritative completion), but no partial/recovery session can be created by retrying verify. The user signs in normally with their password, which creates a fresh session bound to the new generation.
- Credential-bound status remains non-consuming while pending/activating; after completion or permanent deletion it returns a generic failure. There is no second session-recreation path.

### 17.3 Immediate-mode lost response (R4-03)

- Immediate deletion sends no recovery secret and retains no post-request credential/status channel. If its response is lost, the outcome is **not recoverable/queryable** after revocation; the contract does not promise a status path for immediate mode. The user is told in advance to complete the request in one session and that immediate deletion has no recovery; they may attempt normal sign-in/new-account registration, which will fail or create a new account according to whether the deletion completed. This uncertain-outcome behavior is disclosed; no extra identity/credential record is retained to support reconciliation.
- Recovery-mode lost responses use the client-saved hash + `POST /api/account/deletion/status` as specified; that path is explicitly not available for immediate mode.

### 17.4 Exact closed schemas and middleware statuses (R4-04)

All ISO timestamps are UTC `YYYY-MM-DDTHH:mm:ss.sssZ` strings. Null is explicit; fields are required unless marked `?`. All bodies are closed schemas, JSON ≤ the stated limit, unknown/malformed fields rejected with generic 400.

**POST /api/auth/reauthenticate**
- Request ≤2 KiB: `{password:string(1..256)}`
- 204 no body.
- Errors: 400 `invalid-request`, 401 `unauthenticated`, 403 `forbidden`, 429 `rate-limited`, 503 `unavailable`.

**POST /api/account/deletion** (authenticated, recent reauth)
- Request ≤4 KiB:
  - recovery: `{password:string(1..256), confirmText:"DELETE", mode:"recovery", acknowledgeConsequences:true, acknowledgeSecretSaved:true, deletionRequestId:uuid, recoverySecretHash:string(43, unpadded base64url)}`
  - immediate: `{password:string(1..256), confirmText:"DELETE", mode:"immediate", acknowledgeConsequences:true, deletionRequestId:uuid}`; any recovery field is rejected.
- 200 exact body:
```
{
  deletionRequestId: uuid,
  mode: "recovery"|"immediate",
  state: "recovery_pending"|"deleting",
  requestedAt: isoTimestamp,
  recoverBy: isoTimestamp|null,          // null only for immediate
  permanentDeletionAt: isoTimestamp,     // deadline for recovery; current/queued purge target for immediate
  backupExpiresBy: isoTimestamp,         // truthful upper bound; if unknown cleanup, cleanup=unknown
  backupCleanup: "ok"|"unknown"|"not-applicable"
}
```
- Errors: 400 `invalid-request`/`secret-not-saved`, 401 `unauthenticated`, 403 `forbidden`, 409 `conflict`, 413 `request-too-large`, 415 `unsupported-media-type`, 429 `rate-limited`, 503 `unavailable`.

**POST /api/account/deletion/status** (credential-bearing body, no normal session)
- Request ≤2 KiB: `{email:string(1..254), password:string(1..256), deletionRequestId:uuid, recoverySecretHash:string(43)}`; raw secret field rejected.
- 200 only while a matching recovery-mode deletion is pending/activating:
```
{
  state: "recovery_pending"|"recovery_activating",
  requestedAt: isoTimestamp,
  recoverBy: isoTimestamp,
  permanentDeletionAt: isoTimestamp,
  backupExpiresBy: isoTimestamp,
  backupCleanup: "ok"|"unknown"
}
```
- Any unknown/mismatch/expired/used/invalid credential or after permanent deletion → identical 400 `recovery-failed` (no dates/distinction); 401 only if middleware lacks a required bootstrap? Deletion/status has no session; CSRF bootstrap required. Other errors: 403 `forbidden` for Host/Origin/CSRF, 413, 415, 429, 503.
- Deletion/status never returns `deleted` success and never restores access.

**POST /api/account/recovery/verify** (CSRF bootstrap, no normal session)
- Request ≤2 KiB: `{email:string(1..254), password:string(1..256), recoverySecretHash:string(43)}`
- 200 exact success:
```
{
  status: "recovered",
  sessionRestored: true,
  user: { id: string, email: string },
  csrfToken: string
}
```
with fresh session cookie bound to the new generation. No old session is valid.
- All credential failures (unknown, wrong, expired, used, wrong generation, malformed hash) → identical 400 `recovery-failed`; 401 only not applicable (no auth required); 403 `forbidden` for Host/Origin/CSRF; 413, 415, 429, 503. A completed attempt retry is a generic 400, not a session.

**POST /api/account/recovery/status** (CSRF bootstrap, no normal session; non-consuming)
- Request ≤2 KiB: same as verify.
- 200 only pending/activating:
```
{
  state: "recovery_pending"|"recovery_activating",
  requestedAt: isoTimestamp,
  recoverBy: isoTimestamp,
  permanentDeletionAt: isoTimestamp,
  backupExpiresBy: isoTimestamp,
  backupCleanup: "ok"|"unknown"
}
```
- Completed/expired/deleted/unknown/mismatch → identical 400 `recovery-failed`; no attempt creation/consumption; 403/413/415/429/503 as above.

Middleware precedence: loopback Host → exact Origin → (for session routes) session/auth → CSRF → content-type → size/parser → route. Failures use the fixed generic codes/status above; no route reveals account existence/state beyond a valid credential-bound pending body. All responses `Cache-Control: no-store`.

**Common middleware statuses (apply to every route unless a route explicitly narrows them):**

| Condition | Status/code |
|---|---|
| Non-loopback/invalid Host | 403 `forbidden` |
| Missing/wrong Origin | 403 `forbidden` |
| Missing/invalid CSRF bootstrap or CSRF token | **403 `forbidden` consistently for all lifecycle routes, including deletion/status, recovery/verify and recovery/status; these routes do not require a normal signed-in session** |
| Missing/expired normal session on authenticated routes (reauthenticate, deletion) | 401 `unauthenticated` |
| Content type not JSON | 415 `unsupported-media-type` |
| Body exceeds route limit | 413 `request-too-large` |
| Parser/malformed/unknown fields | 400 `invalid-request` |
| Rate limit | 429 `rate-limited` |
| Internal/storage unavailable | 503 `unavailable` |

`POST /api/auth/reauthenticate` therefore also returns 413/415; every lifecycle route enumerates the common middleware statuses even where the route-specific credential failure is generic `recovery-failed`. §17.4 explicitly supersedes conflicting §16.4 statuses and any earlier claim that missing bootstrap is 401. This revision is the normative route contract.

### 17.5 Known-answer recovery-hash vector (R4-05)

The concrete vector is fixed before implementation:

- Raw secret hex: `000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f`
- Raw secret unpadded base64url: `AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8` (43 chars)
- Domain: UTF-8 `psc-recovery-secret-v1`, then one NUL byte (`00`), then the 32 raw bytes.
- Expected transmitted hash: `5XAgqJ22yZF2i8_Mv8SmBaE2QeHXwOBc6WhG9b30AbM` (43 unpadded base64url chars, SHA-256).
- Server verifier: Argon2id over that transmitted hash with per-attempt random salt/binding; verification constant-time.

A test must assert this exact vector, reject raw-secret fields, and ensure the raw secret/hash are absent from logs, URLs and caches. This closes R4-05's missing-vector prerequisite.

### 17.6 Attempt failure transitions, retry bounds, status and verifier lifetime (R4-05)

- `verified`: valid for the earlier of 10 minutes from creation or `recoverUntil`; a transient failure may be retried with the same credentials (at most 3 consecutive attempts in that window) and cannot create a session.
- `activating`: valid until `recoverUntil`; completion can commit only through the deadline predicate; startup reconciles every activating attempt before auth/private routes. If authoritative completion is valid, activate; otherwise mark `expired/failed` and purge at deadline.
- `failed`: terminal for that attempt. A transient failure (defined non-sensitive classes: storage unavailable, anchor write failure before completion, session store unavailable) may permit a **new attempt** with a fresh client verification while the account is still `recovery_pending` and before the deadline, subject to rate limits and a maximum of 3 attempts per deletion cycle. A non-transient/credential failure never permits a new attempt and returns generic failure. No failed attempt can be resumed or converted to completed.
- `completed`: terminal; no new attempt, no session from verify; normal password login only. Per-deletion uniqueness scope is account id + lifecycle generation; concurrent verify attempts are serialized and only one can be active/complete.
- Cleanup: verified attempts expire after 10 minutes/no later than deadline; failed attempts retained only for rate-limit/audit minimum then deleted; activating attempts are never cleaned before reconciliation; completed attempt verifier/status material is deleted immediately after successful DB activation (status becomes generic; no credential-bound status after completion), and in all cases by permanent deletion/account cleanup. No authority needed for pending activation is removed.
- Password change rotates the account credential and invalidates any client-hash status/retry binding; a new deletion generation requires a new attempt/hash. After permanent deletion no status/attempt record links to the old account beyond the minimal tombstone/ledger record permitted by O-1.

### 17.7 Disposition

R4-01 resolved by the single deadline-predicate linearization rule (§17.1); R4-02 by no post-completion session recreation (§17.2); R4-03 by explicit immediate-mode uncertain-outcome disclosure (§17.3); R4-04 by the closed matrix and common middleware statuses (§17.4); R4-05 by bounded attempt transitions/lifetimes (§17.6) plus the concrete known-answer hash vector (§17.5). §17.4 explicitly supersedes conflicting §16.4 status entries, including missing-bootstrap = 403 `forbidden`. **Implementation remains BLOCKED** pending independent re-review of this revision. No E1-S3 code has been written. R18/R19 and all gates remain OPEN.
