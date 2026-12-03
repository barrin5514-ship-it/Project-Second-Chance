# E1-S3 stage 2 — secure account recovery backend checkpoint (2026-12-02)

Owner OD-41 authorizes staged implementation under contract `41b81f7`. This checkpoint adds the recovery transition and verification endpoint on top of independently verified stage 1 (`a0b94ae`). It is backend-only and not full E1-S3; R18/R19 remain OPEN.

## Implemented

- Lifecycle store `markRecovered`: only `recovery_pending` before the authoritative UTC deadline; clears deletion/secret state and increments generation exactly once.
- AccountStore `enable`: re-enables a disabled account after verified recovery (tested).
- Auth `establishSession`: regenerates the Passport session as part of login, records session lifetime, issues a fresh CSRF token and saves before returning success.
- `POST /api/account/recovery/verify`:
  - loopback Host, exact Origin, CSRF bootstrap, JSON content type, 2 KiB bounded closed body `{email,password,recoverySecretHash}`;
  - requires a matching account that is disabled, lifecycle `recovery_pending`, unexpired deadline and stored Argon2id verifier;
  - verifies current password and the client-transmitted recovery hash (only the hash is accepted; raw secret is never sent);
  - enables account, atomically transitions lifecycle to active with generation+1, then establishes a fresh session and returns `{status:"recovered",sessionRestored:true,user,csrfToken}`;
  - rollback disables account if lifecycle recovery fails; generic `recovery-failed` for unknown/wrong/expired/used/not-pending and no-store responses; email+IP recovery rate limit; async failures return generic 503.
- Tests: lifecycle recovery success/deadline rejection; account enable; recovery route success, wrong secret/expired/unknown generic failure, rate limiting. Route tests were written first and failed with 404 before implementation (prospective RED).

## Verification (builder)

- Full server maintained **1168/1168**, 82 files; API **934/934**, 62 files; typecheck/build/publication 12/12/secrets/audit PASS.
- No independent Codex verification yet. No recovery UI, no 30-day deadline sweeper/auto-purge, no encrypted recovery identity table, no durable attempt/control store, no recovery code display/save flow, no backup/no-resurrection/ledger, no epoch/CAS late-write enforcement. Recovery endpoint anti-enumeration uses generic errors but has no dummy-verification equalization yet.
- R18/R19 OPEN; all owner/security/publication/accessibility gates OPEN. No provider/spend/real data/push/merge/publication.
