# EXP-05 Option B — Revision 2 design response to independent Codex review

Date: 2026-12-03
Status: **proposal revision for independent Codex re-review and owner final approval. No implementation, restore, migration or pruning is authorized by this document.**
Supersedes conflicting portions of `EXP-05-deletion-control-record-design-proposal-2026-12-03.md` at `05460bf`. The approved contract `41b81f7` controls where this revision is silent. EXP-05 remains OPEN/HIGH.

## 1. Review findings addressed

This revision responds to Codex R01–R10 against `05460bf`. It adopts the contract's authenticated ledger/anchor design rather than the simpler token-only ledger; removes runtime key rotation from the MVP; defines a complete restore decision table; makes intent publication precede lifecycle changes; specifies crash-safe migration/authority; narrows retention claims; and expands acceptance tests and estimates.

## 2. Authenticated external control store (R01, R07–R09)

**Ledger location and purpose**
- Relocate the deletion-control ledger out of the ordinary account database into a dedicated **security-control store** under the owner-designated local principal, outside runtime data, backups, application repository and browser access.
- The control store contains: authenticated event log; freshness anchor; key-version metadata/fingerprints; no email, name, content, IP or plaintext account id.
- The existing `deletion_ledger_events` SQLite table is a transitional prototype, not the final authenticated ledger. Migration must not claim EXP-05 closure until the external authenticated store exists.

**Canonical event**
Each append-only event is canonical JSON with:
- `schemaVersion`, `ledgerId`, `sequence` (strictly monotonic integer, starts at 1), `eventType` (`delete_requested`, `recovered`, `purge_started`, `purge_completed`, `backup_retired`, `resource_tombstone`, `retention_compaction`), `token`/`resourceToken`, `keyVersion`, `generation`, `recoveryAttemptId` (opaque, nullable), UTC timestamp, affected archive IDs, canonical payload, `prevEventHash`, `eventHash`, `eventMac`.
- `prevEventHash = SHA-256(previous event hash)`; `eventHash = SHA-256(canonical event without hashes)`; `eventMac = HMAC-SHA256(ledgerAuthKey[keyVersion], keyVersion || canonicalEventWithoutMac)`.
- Tokens: `HMAC-SHA256(ledgerTokenKey[keyVersion], keyVersion || domain || accountOrResourceId)`. Account/resource domains separated; token is pseudonymous, **not anonymous**.

**Freshness anchor**
- External anchor file/directory: `{ledgerId, latestSequence, latestHash, activeKeyVersion, anchorMac}` with restrictive effective ACL under the same owner principal.
- Append protocol: durably append the event, fsync, then atomically advance the anchor; startup verifies anchor head exactly matches the authenticated ledger head and is at least any archive-declared head.
- Reject and quarantine on: wrong ledger id, unknown/missing key version, unknown/missing anchor, sequence gap/regression, mutated event/hash/MAC, truncated history, anchor ahead of ledger, or inability to authenticate the chain. No normal auth/private route or restore activation occurs in quarantine.
- Ledger ahead with a fully authenticated extension may repair by verified monotonic anchor advancement only; never truncate or guess.
- **Threat boundary:** coordinated rollback of both ledger and anchor, or OS/administrator compromise of the security directory, is not protected by this synthetic-local design. Production freshness authority is out of scope. This limitation is disclosed and prevents an unconditional “tamper-proof” claim.

**Key versions (R04)**
- The MVP follows the contract's **single-version** restriction: exactly one active `keyVersion`; no runtime rotation. Unknown key versions are rejected; there is no cross-version lookup or token rewrite.
- Rotation is deferred and requires a contract amendment covering cross-version identity, event ordering, anchor/key-custody migration and atomic activation. Rotation cannot undo linkability from a compromised retained key or copied old ledger.
- Tokens already stored under a retired key cannot be re-tokenized after raw identifiers are erased; the proposal does not pretend otherwise.

## 3. Restore and no-resurrection (R02, R11)

The restore tool must read the **current authoritative external control store/anchor**, never the archive's ledger copy. It validates the full chain/anchor and archive manifest before serving anything.

| Latest authenticated state | Restore behavior |
|---|---|
| `deleted` | Suppress account and all rows/blobs/derived data; no credentials, sessions or Myra permission; record non-sensitive reconciliation result. |
| `deleting` | Treat as permanently suppressed; resume purge with durable inventory; never serve. |
| `recovery_pending`, deadline not passed | Restore only into disabled/inaccessible state with original deadline; no login; recovery authority only. |
| `recovery_pending`, deadline passed | Treat as expired; suppress and resume permanent purge; no recovery. |
| `active`/`recovered` | Restore normally but invalidate all sessions; Myra consent must be re-granted; apply all resource tombstones. |
| Unknown/missing/conflicting authority, absent token where the manifest proves prior account existence, anchor mismatch, stale/truncated ledger | Quarantine/fail closed; do not devise a state. |

- A restored archive is not proof of legitimacy: the external authenticated ledger/anchor is authoritative.
- Authenticated backup manifests enumerate account/resource coverage so “no deletion history” can be distinguished from “missing deletion evidence.” Missing evidence for a present account/resource is quarantine, not active.
- Resource tombstones suppress individual cases/documents/blobs/derived extraction/review/manual data even when the account is active.
- All suppression decisions are validated before atomic activation/authentication. Restore never restores sessions, permissions, recovery verifiers or key material.
- Pre-deadline recovery completion is authoritative only through the recovery control record/attempt; restore cannot reissue or reset a consumed code.

## 4. Intent-first ordering and crash recovery (R03, R06)

Required sequence for deletion:

1. **Publish intent first** in the authenticated external ledger: `delete_requested` with token, mode, expected generation, request id, UTC. fsync event, advance anchor.
2. Main-DB transaction CAS active→`recovery_pending`/`deleting`, increment generation, persist intent/request id and durable purge/recovery inventory. Commit. If commit fails, the authenticated ledger intent remains and startup reconciliation applies it; never report success.
3. Revoke all sessions/Myra/pending operations; write revocation-completion evidence.
4. Purge data in reviewed dependency order; append `purge_completed` only after verified completion; then lifecycle `deleted`.
5. Recovery appends a new `recovered` event with a new generation/attempt; never updates/deletes an earlier event. A completion publication failure remains durably retryable; the account cannot return to normal service until ledger/anchor completion is durable.

**Crash windows**
- Crash after intent/fsync/anchor but before DB commit → startup applies intent (disable/continue), no normal access.
- Crash after DB commit before revocation → still-disabled DB state, retry revocation; no normal auth.
- Crash during purge → lifecycle remains `deleting`; durable inventory retry; no completion claim.
- Crash after purge before completion event → deleting row/inventory retained, reconciliation appends completion; never remove the sole retry-discovery record.
- Crash after completion event before anchor update → authenticated monotonic repair only; if unrepaired, fail closed.

**Startup reconciliation** runs before auth/private routes: apply ledger intent without DB state; continue deleting; expire overdue pending; quarantine mismatches; no route is mounted that could serve an inconsistent account.

**Recovery ordering:** validate attempt/control record and ledger authority; atomically consume attempt; append `recovered`; transition healthily; only then establish a session. A ledger failure after partial recovery cannot return normal access as if successful; account stays fail-closed/pending and a truthful 503/degraded status is returned.

## 5. Key custody and initialization (R05)

- Two independent key classes for this control plane: `ledgerTokenKey` and `ledgerAuthKey` (or a single key with explicit domain-separated derivations, owner-approved), separate from private-data and backup keys.
- Key material is created only by an owner-authorized local initialization/restore tool under the designated principal; effective ACL/permissions verified before use; no key in command line, environment, logs, browser or ordinary archives.
- **Never auto-create or replace a key when authenticated ledger/anchor history exists.** Missing key with existing history → fail closed and require owner recovery/review; distinguish proven first initialization from loss.
- Publication is exclusive/atomic: temp file with owner-only ACL, fsync, exclusive rename/no clobber, verify destination ACL, remove temporary copy; interrupted creation is recovered or quarantined, never silently overwritten.
- Ordinary backups exclude keys and the ledger/anchor. Emergency key custody, if desired, must be separately controlled and explicitly approved; the proposal does not silently add a key backup. The owner must accept that loss makes restore/deletion-proof recovery unrecoverable.
- Effective Windows ACL verification is required; Unix mode bits alone are not sufficient evidence. Sharing a directory or OS principal with data keys does not provide isolation from compromise of that principal.
- Runtime rotation is deferred per §2; key-version metadata is recorded now so a future contract amendment can migrate deliberately.

## 6. Crash-safe migration from raw tombstones (R06)

**Phases with explicit authority**
1. **Preflight (v1 authoritative):** verify key/anchor, block lifecycle mutations, snapshot under operational rules, record inventory/counts/checksums and dry-run token mapping.
2. **Prepare v2 (v1 authoritative):** create tokenized lifecycle/control-store schema; populate tokens/events in bounded batches; record migration id and per-row status; ledger events may be appended under the migration id.
3. **Verify:** reconcile every v1 lifecycle row to exactly one token and ledger chain entry; verify sequences/hashes/MACs/anchor; no orphan/duplicate; abort before cutover on any mismatch.
4. **Cutover (explicit atomic marker):** write a durable migration state `cutover`; after this point **v2 is authoritative**. Any failure is resumed from durable per-row status, not claimed as universal rollback.
5. **Retire v1:** delete raw lifecycle representation including active-row owner mappings when safe; retain only non-identifying records; never leave a raw mapping that can later become a tombstone.
6. **Cleanup/quarantine:** inventory and bounded-clean migration DB, WAL/journal files, temporary databases, staging files and legacy snapshots. Unverifiable historical copies are quarantined/reported truthfully; logical live-row absence is not mislabeled as physical erasure of every historical copy.
7. **Post-cutover reconciliation:** compare counts/checksums/anchors; resume purge/recovery inventories; release feature only after independent verification.

**Rollback boundary:** before cutover, v1 remains authoritative and rollback is allowed. After a committed cutover, the system does not claim universal rollback; it resumes v2 safely. A failed cleanup after cutover is a degraded state, not a rollback.

## 7. Retention (R07–R09)

- **90-day minimum:** treat this as a **discretionary operational floor**, not a contract-derived safety necessity. Examples:
  - Immediate deletion at `T0`: max backup bound is `T0 + 30d` (archive created before/at request); ledger needed at least until that bound plus cleanup/audit margin.
  - Recovery deletion at `T0`: recovery ends `T0 + 30d`; backup bound is `T0 + 30d`; 90d gives 60d additional review/cleanup margin.
  - The extra 30/60 days is justified only by documented cleanup/incident-review needs; the owner may choose 30, 60 or 90 as a floor with disclosure.
- **Indefinite retention is not approved.** Retain only while any affected archive may exist or cleanup is unverified, and only with an owner-approved review/minimum; do not use “indefinite” as a hidden default.
- **Preconditions for any pruning:** authenticated chain/anchor; verified destruction or cryptographic ineligibility of every affected archive; late-archive rejection; authenticated compaction/checkpoint that preserves continuity/completeness; owner-approved minimum/review; independent restore test. If any unavailable, **do not prune** and disclose the extended retention.
- **Compaction:** if implemented, a signed/authenticated checkpoint enumerates retained suppression authority, archive eligibility evidence and ledger high-water; removed events must not break chain verification. Audit records that keep token-bearing data remain linkable and must follow the same retention/key rules. Without approved compaction, pruning is deferred.
- **Privacy terminology:** records are **pseudonymous and potentially linkable security metadata** (token, timestamps, generation, state, archive ids), not “no PII/non-identifying” in the strict anonymous sense. Key compromise reveals candidate-token correspondence only with an account-id mapping/backup/log or brute-forceable candidates; compromise of event-authentication authority is an integrity risk as well as privacy. Retain minimal fields, restrict access, disclose retention and do not claim anonymity. Historical active/pending events are bounded and access-restricted, not only final deleted tokens.
- **Recommended policy:** owner-approved minimum floor (30–90d) + verified archive-ineligibility continuation + explicit extended-retention review while unresolved; pruning disabled until authenticated compaction/late-archive/restore evidence exists. This is stricter than a calendar cutoff and does not treat indefinite retention as approved.

## 8. Verification and acceptance criteria (R10)

**Mandatory negative-path tests**
1. Event tampering, reordering, gap, duplicate sequence, missing/mutated MAC/hash, wrong ledger id, unknown key version, malformed canonical JSON → reject/quarantine.
2. Truncation/rollback: stale ledger/anchor, anchor ahead, head mismatch, partial append, crash between append and anchor → fail closed or verified monotonic repair only.
3. Wrong but valid-length keys, missing key with existing ledger, key file introduced after history → no auto-create/replace; fail closed.
4. Intent-first ordering: ledger intent without DB state applies; DB transition without intent never serves; purge completion requires authenticated completion; failed final append remains retryable.
5. Recovery/authority: consumed attempt, deadline race at/after deadline, expired pending restore, concurrent recovery, ledger failure after partial activation → fail closed.
6. Restore decision table: deleted/deleting/active/pending/expired/unknown/absent-evidence/resource tombstone; sessions/permissions never restored.
7. Migration: dry-run, interrupted phases, committed cutover resume, orphan/duplicate/count mismatch, WAL/temp cleanup, raw mapping retirement, quarantine of unverifiable copies.
8. Retention: no pruning before authenticated compaction/archive ineligibility; late archive rejected; audit linkability/retention and key retirement scope.
9. Key custody: exclusive publication, ACL verification, temp cleanup, interrupted creation, no key in archive/log/env/browser.
10. Full backup/restore integration once backup format/manifest exists; currently not available, so those tests are a dependent later checkpoint.

**Dependent checkpoints (not one monolithic approval)**
A. Design/architecture approval (this revision + Codex re-review).
B. Tokenized lifecycle + authenticated external ledger/anchor + migration, with independent verification.
C. Backup manifest/creation/expiry integration and no-resurrection restore.
D. Retention compaction/pruning, if ever enabled.
E. Final EXP-05 closure after all mandatory tests and independent sign-off.

**Revised provisional estimate:** B: **40–65h**; C: **30–50h**; D: **12–20h**; verification across B–D: **20–35h**; owner/security corrections: **5–10h**. Total **~107–180h**, not 42–72h. Feature-lock critical path already shows this cannot fit before Dec 10; owner must choose scope/schedule option before implementation.

**Acceptance verdict requires:** exact committed snapshot, independent Codex PASS, owner security review, no open HIGH/MEDIUM in scope, and truthful residual limitations for historical copies/physical erasure.

## 9. Remaining owner decisions

1. Approve this authenticated external control-store design and the dependent checkpoint sequence.
2. Approve or reject a retention floor (30/60/90 days) and the conditional extended-retention rule; indefinite retention is not approved.
3. Approve synthetic-local key custody/loss acceptance and the designated principal; production KMS/HSM remains future.
4. Choose the schedule/scope option (A, B, or C) from `FEATURE-LOCK-CRITICAL-PATH-2026-12-03.md` before implementation.
5. Authorize implementation/restore/pruning separately; this revision authorizes none.
