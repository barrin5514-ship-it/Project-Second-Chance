# E1-S3 stage 1 — account deletion and global revocation implementation (2026-12-02)

Owner OD-41 authorizes staged implementation under contract `41b81f7`, resuming from `1226e74`. This checkpoint implements the first backend vertical slice. **It is not complete E1-S3**: recovery, encrypted backup/no-resurrection, privacy UI and independent verification remain outstanding, so R18/R19 stay OPEN.

## Implemented

- Account lifecycle store: active generation-0; recovery-mode `recovery_pending` with exact 30-day recovery/permanent/backup bounds and client-secret verifier; immediate-mode `deleting`; generation increment; idempotent same request; conflicting request rejected; completion to `deleted`.
- Recent re-authentication HTTP route (`POST /api/auth/reauthenticate`): current Argon2id password verification, 5-minute server-side session marker, closed body, generic errors.
- Account deletion HTTP route (`POST /api/account/deletion`): exact password + typed `DELETE` + consequences acknowledgement + deletion request id; recovery mode requires saved-secret acknowledgement and a valid 43-char client-derived hash; immediate mode rejects recovery fields; recent reauth required; server hashes the transmitted hash with Argon2id for recovery; returns only non-sensitive lifecycle dates/state; no-store/session-reference headers, rate limiting, generic errors.
- Deletion service ordering: lifecycle intent → disable account → destroy **all** account sessions → revoke Myra permission → cancel pending extraction operations → purge (immediate only) → mark deleted. Revocation failure prevents purge/success; purge failure never claims deletion; conflict does no revoke/purge.
- Account purge primitive: manual assertions first (non-cascading FK), all cases/documents/blobs through the existing private-store deletion lifecycle, then account row last; partial failure never deletes account row. `AccountStore.deleteById` and `ManualAssertionStore.purgeOwner` added.
- Account lifecycle auth guard mounted after session/Passport: non-active lifecycle accounts are rejected before app/private/legal/Myra routes.
- Shared Myra consent store reused for revocation.

## Verification (builder)

- Full server maintained **1155/1155**, 82 files; API **921/921**, 62 files; typecheck/build/publication 12/12/secrets PASS; `npm audit` exit 0.
- Focused account/session tests PASS.
- No independent Codex/Claude verification yet. No UI/privacy disclosure, recovery endpoint/recovery code, encrypted recovery identity, backup encryption/expiration/no-resurrection, deletion ledger/freshness anchor, complete pending-operation epoch cancellation, or production/runtime purge rehearsal.
- TDD note: lifecycle store, purge and deletion-service tests were written before those service implementations. The HTTP route scaffold was implemented before its route tests; those route tests are not claimed as prospective RED. Subsequent behavior changes must use prospective RED/GREEN.

## Explicit limitations / next stages

- The route is backend-only; users cannot yet initiate deletion from the UI or see privacy/retention disclosures.
- Recovery mode currently disables the account and retains data but has **no recovery verifier endpoint**; recovery is not usable yet.
- Account identity/email is not yet encrypted/replaced in a dedicated recovery record; the contract's recovery-pending identity representation is outstanding.
- No deletion ledger/freshness anchor or backup suppression exists yet. No backup expiration/no-resurrection implementation.
- Pending extraction cancellation is an abort of known cases; epoch/CAS enforcement for late writes is not yet wired. Account-wide session revocation is implemented.
- No actual runtime account purge test, key-custody test, backup restore test or independent security verification. R13/R18/R19 and owner/publication/accessibility/security gates OPEN.
- No provider/spend/real data/push/merge/publication.

## Independent Codex findings S1-01…S1-06 and fixes (same date)

Codex independently reviewed `b81b0db` and returned CHANGES_REQUIRED with six findings. Fixes applied with focused tests:

- **S1-01 HIGH — session deletion failures swallowed.** `destroyAllForUser` now separates corrupt-row parsing from DELETE operations, lets database errors propagate, and re-scans for matching sessions before reporting success. New injected-trigger test proves failure is surfaced and the session remains. Deletion service's existing revocation-failure path then prevents purge/success.
- **S1-02 HIGH — unthrottled reauthentication.** Added a dedicated reauth rate limiter (5/min default) before password verification, with 429/no-store coverage.
- **S1-03 HIGH — false backup assertions.** Until backup inventory/expiration exists, deletion response reports `backupExpiresBy: null` and `backupCleanup: "unknown"`; no enforceable-cleanup claim. Lifecycle stores the future policy bound internally for later stages.
- **S1-04 MEDIUM — route contract divergences.** 2 KiB reauth/4 KiB deletion parsers, JSON content-type returns 415, parser errors map to generic 400/413, exact Origin now precedes auth, and an immediately completed internal `deleted` lifecycle is reported as `deleting` while backup cleanup is unknown (contract state enum preserved).
- **S1-05 MEDIUM — account-keyed operational residue.** Purge now removes `private_extraction_rate_windows` and `private_extraction_reservations` before the account row; failure blocks account-row deletion. Focused test added.
- **S1-06 MEDIUM — async lookup rejection.** Route handlers run through an async boundary that maps storage/lookup failures to generic no-store 503; test added.

Builder after fixes: full server **1162/1162**, API **928/928**, typecheck/build/publication 12/12/secrets/audit PASS. Focused account/session tests PASS. **These fixes have not yet received independent Codex re-verification.** Route scaffold TDD deviation remains disclosed. No recovery/backup/UI/epoch work; R18/R19 OPEN; no provider/spend.
