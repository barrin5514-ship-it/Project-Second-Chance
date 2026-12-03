# E1-S3 stage 2 — recovery deadline sweep backend checkpoint (2026-12-03)

Owner OD-41/E1-S3 staged implementation. This adds the automatic expiry/retry worker for recovery deadlines and incomplete deletions. Backend-only; not full E1-S3.

## Implemented with prospective TDD

- Lifecycle store:
  - `listPurgeWork(at, limit)`: returns only expired `recovery_pending` accounts and in-progress `deleting` accounts (bounded 1–1000).
  - `beginExpiredPurge(ownerId, at)`: CAS `recovery_pending` → `deleting` only at/after `recover_until`; idempotent/one winner.
- `recoveryExpiryService`:
  - claims each expired recovery, revokes all sessions/Myra/pending extraction work, purges account data, then marks deleted;
  - retries already-`deleting` accounts without a second expiry transition;
  - if revocation or purge fails, leaves the account in `deleting` for the next sweep and continues with others;
  - never reports failed work as purged; bounded batch and failure counts.
- Main wiring: startup sweep plus 60-second unref’d interval, sanitized failure logging; timer cleared on shutdown. Reuses stage-1 purge/revocation primitives.
- Tests: lifecycle purge-work/expiry CAS and expiry service claim/retry/failure/revocation-failure/limit scenarios; prospective RED before implementation.

## Verification (builder)

- Full server maintained **1184/1184**, 84 files; API **950/950**, 64 files; typecheck/build/publication 12/12/secrets/audit PASS.
- Independent verification pending. No recovery UI, encrypted recovery identity/control store, encrypted backups/no-resurrection/ledger/key custody, epoch/CAS late-write enforcement or anti-enumeration timing. R18/R19 OPEN; full E1-S3 not certified.
- No provider/spend/real data/push/merge/publication.

## Independent Codex EXP findings and corrections (same date)

Codex review of `8e1b4ef` returned CHANGES_REQUIRED with EXP-02…EXP-05. Corrections in the following scoped commit:

- **EXP-02 MEDIUM:** expired-recovery listing errors were swallowed as successful empty results. `run()` now reports `discoveryFailed`; main logs degraded cleanup.
- **EXP-03 MEDIUM:** retry ordering could starve later rows because it was always oldest first. Added persisted `last_purge_attempt_at`, rotated retry order, and a committed fairness test.
- **EXP-04 MEDIUM:** partial purge was not resumable. Missing case rows are treated as already purged; a missing account row completes successfully, while a reported delete failure that leaves the account present still fails. Tests cover all three.
- **Credential cleanup:** account completion now clears the recovery secret verifier and revocation marker; tombstone still retains owner id/timestamps.

**EXP-05 HIGH remains open:** there is no independently reviewed HMAC control-record/retention ledger, and the tombstone still stores the raw owner id. This requires the approved key-custody/retention design and independent verification, so it is not claimed fixed.

Builder after corrections: full server **1188/1188**, API **954/954**, typecheck/build/publication/audit/secrets PASS. Independent re-verification pending.

## Independent re-review of c10115f and RV corrections

Codex re-review of `c10115f` confirmed EXP-02 and EXP-04 RESOLVED, EXP-03 only partially resolved and credential cleanup partial, with two new MEDIUM findings:

- **RV-01:** expiry-claim exceptions bypassed `recordPurgeAttempt`, so a persistently failing expired row could still starve later work. Fixed by recording the attempt before the claim; committed test covers a claim exception.
- **RV-02 / credential cleanup:** existing deleted tombstones bypassed cleanup, and pre-correction tombstones retained verifier/marker. `markDeleted` now always scrubs deleted rows, and store initialization scrubs all existing deleted tombstones; committed test covers reopened legacy tombstone.
- **EXP-05 remains OPEN (HIGH):** raw owner tombstones and no approved HMAC control-record/retention ledger. This needs the key-custody/retention design and independent verification; no claim of resolution.

Builder after RV corrections: full server **1190/1190**, API **956/956**, targeted account **48/48**, typecheck/build/publication/audit/secrets PASS. Independent re-verification of the RV fixes is pending; stage 2 remains backend-only.
