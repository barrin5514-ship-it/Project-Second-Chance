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
