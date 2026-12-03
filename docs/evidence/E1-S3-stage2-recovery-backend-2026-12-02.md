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

## Independent Codex findings S2-01…S2-07 and fixes (same date)

Codex returned CHANGES_REQUIRED for `3db74a1`. Corrections:

- **S2-01 HIGH:** recovery could run despite failed global revocation. Added lifecycle `revocation_completed_at`; deletion service records it only after sessions/Myra/pending revocation succeeds; recovery requires it. Migration handles existing tables.
- **S2-02 HIGH:** recovery completion was not bound to the verified lifecycle cycle. `markRecovered` now CAS-checks exact generation, deletion request id and secret verifier, deadline and completed revocation marker.
- **S2-03 MEDIUM:** concurrent losing recovery could disable the winner. If completion returns null, the route re-reads lifecycle; it disables only if still `recovery_pending` and never when another recovery already made it active.
- **S2-04 MEDIUM:** thrown lifecycle completion could leave the account enabled. Route catches and re-disables only if still pending; otherwise lifecycle guard remains authoritative.
- **S2-05 MEDIUM:** CSRF/Origin authorization failures were flattened to 400. Router error boundary now preserves 401/403/429 statuses with generic codes.
- **S2-06 MEDIUM:** throttle key used raw email. It now trims/lowercases; test covers whitespace/case variants.
- **S2-07 MEDIUM:** session-provenance header was computed before login. It is now set after `establishSession` using the new session.

Additional tests: revocation-marker required; generation/request/verifier binding; concurrent winner not disabled; thrown completion rollback; whitespace throttle normalization. Builder: full server **1173/1173**, API **939/939**, typecheck/build/publication/audit/secrets PASS. **Independent re-verification pending.** No recovery UI/deadline sweep/encrypted identity/control store/backups/epoch; R18/R19 OPEN; no provider/spend.

## Second independent review S2-08/S2-09 and fixes

Codex correctly found two regressions introduced by the revocation-marker gate:

- **S2-08 HIGH — immediate deletion failed before purge.** The service recorded the recovery-only revocation marker for immediate mode, whose lifecycle is `deleting`; the production adapter returned null and mapped to 503. Fixed: immediate mode does not require/record the recovery marker; it proceeds to purge. Recovery mode still requires the marker.
- **S2-09 MEDIUM — repeated recovery deletion lost idempotency.** Calling the marker again returned null once set. Fixed: `markRevocationComplete` is idempotent for a pending recovery whose marker is already set; it returns the lifecycle instead of failing.

Tests now assert immediate mode does not call the marker and marker calls are idempotent. Builder: full server **1173/1173**, API **939/939**, typecheck/build/publication/audit/secrets PASS. Independent re-verification of this fix is still required; stage 2 remains backend-only and incomplete.

## Final independent Codex verification — PASS with limitations (2026-12-03 UTC)

Exact server **`8ddc258b8813645a3d01818f0eda5388e4c92c49`** was independently verified after the S2-08/S2-09 corrections:

- Targeted account/auth tests **44/44**, typecheck PASS.
- Full maintained suite **1173/1173**, API **939/939** (sequentially with reduced concurrency after initial overlapping-run failures were preserved).
- All S2-01…S2-09 findings verified **RESOLVED**; no new HIGH/MEDIUM in the verified scope.
- Independent probes: immediate deletion reached purge/deleted without recovery marker; duplicate recovery deletion/marker idempotent; failed revocation blocked recovery; stale generation/verifier/replay rejected; real auth HTTP flow established fresh session with matching provenance and blocked invalid CSRF.
- Limitations recorded: duplicate-marker regression is probed but not yet a committed direct test; immediate deletion probe reaches purge hook, not full encrypted-file erasure through production startup wiring; no browser/UI, production, provider or real-data verification. Initial overlapping suite failures preserved; solo reruns passed without changing assertions/timeouts.

**Stage 2 backend verdict: PASS for the bounded backend fixes/regression.** Full E1-S3 is **not certified**: recovery UI/code display, deadline sweep/auto-purge, encrypted recovery identity/control store, backups/no-resurrection/ledger, epoch enforcement and anti-enumeration timing remain incomplete. R18/R19 OPEN; no provider/spend/push/merge/publication.
