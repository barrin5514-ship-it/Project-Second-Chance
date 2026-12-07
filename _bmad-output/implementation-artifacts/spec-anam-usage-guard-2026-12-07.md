---
title: 'Server-side Anam usage guard'
type: 'feature'
created: '2026-12-07'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context:
  - '{project-root}/docs/process/API-CONTRACT-ANAM-USAGE-2026-12-07.md'
  - '{project-root}/apps/server/src/app.ts'
  - '{project-root}/apps/server/src/anam/anamGateway.ts'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `POST /api/anam/session-token` mints live avatar tokens without any durable record of use. The browser timer is the only session limit, and saved-persona mode sends only `personaId`, so the provider applies no session length. The owner's monthly allowance is finite and overage is billable.

**Approach:** Add a SQLite usage ledger in the server's runtime data directory. Before contacting Anam, atomically reserve the full configured session cap against rolling 24-hour and 31-day limits. Refuse a reservation with `429 {"error":"usage-limit"}` and no provider contact. Release the reservation when minting fails or times out. On an accepted lifecycle `stop`, replace the reservation with `min(cap, ceil(elapsed seconds))`; an absent or repeated stop never lowers the charge. If the ledger is unavailable, fail closed with `503 {"error":"unavailable"}` without contacting the provider. Add a loopback-only, no-store `GET /api/anam/usage` snapshot. Do not change the provider request body.

**Constraint:** No personal data in the ledger; no provider or network call from this task; no new dependency; no `.env` access; no `apps/web` change; no commit, push, merge or deploy. TDD is mandatory.

</frozen-after-approval>

## Implementation Notes

- Read the rendered BMAD build workflow and its one-shot route. The route has no spec-approval checkpoint; this is builder evidence, not independent verification.
- Investigation: `apps/server/src/app.ts` owns `handleAnamMint` and the shared attempt-lifecycle route; `anamGateway.ts` fixes the provider body; `anamConfig.ts` supplies `persona.maxSessionLengthSeconds`; `main.ts` owns runtime paths and wiring.
- Repository documentation records that saved-persona mode accepts only `personaId` (plus pronunciation options) and does **not** accept `maxSessionLengthSeconds`. The provider request will not be changed, and no unsupported field will be guessed.
- Ledger uses a separate `better-sqlite3` database under the existing private data directory (`<runtime>/private/anam-usage.sqlite`) so a ledger failure cannot take down auth, health or the rest of the API.
- Limits are read from `PSC_ANAM_DAILY_SECONDS` (default 900) and `PSC_ANAM_MONTHLY_SECONDS` (default 2700). A value that is not a non-negative safe integer falls back to the default; `0` disables live sessions.
- Rolling windows are based on the session mint time, not the stop time. A reserved session counts its full cap; a stopped session counts its final charge.
- The usage format and failure behaviour are recorded in `docs/process/API-CONTRACT-ANAM-USAGE-2026-12-07.md`.
- Added `apps/server/src/anam/anamUsageStore.ts` and its test. The ledger uses an immediate SQLite transaction for `reserve`, an immediate transaction for `stop`, and a single guarded `UPDATE` for `release`. `attempt_id` is the primary key; an index supports the rolling-window sums.
- Added the optional `anamUsage` dependency and the loopback-only usage route to `app.ts`. The route is mounted before optional account-session middleware so its documented Host-only boundary is complete. The token route reserves after the attempt is consumed and before `anam.mint`; a missing/failing ledger or a limit refusal closes the attempt and returns 503/429 without provider contact. A failed/timed-out mint releases the reservation. An accepted lifecycle `stop` settles the row before the registry is closed; a ledger write failure returns 503 and leaves the attempt open for retry.
- Wired the ledger in `main.ts` at `<runtime>/private/anam-usage.sqlite` with `PSC_ANAM_DAILY_SECONDS`, `PSC_ANAM_MONTHLY_SECONDS` and `anamConfig.persona.maxSessionLengthSeconds`. The ledger opens independently of private-document storage; opening failure logs a sanitized message and only live Anam fails closed. Shutdown closes it.
- Provider payload was not changed. The existing `anamGateway.test.ts` assertion that saved-persona `personaConfig` is exactly `{personaId}` remains the request-contract check.
- Review follow-up (one blind-hunter subagent): patched Nuance lifecycle isolation with an in-memory Anam-attempt set; made thrown/rejected provider mints release the reservation and return generic 502 with no unhandled rejection; made release-write failure return 503; changed read to one SQL statement; made a backward clock charge the full cap; validated store limits/cap; reduced the SQLite busy timeout to 1 second; checked Host before method on the usage route; added two-connection and exact-boundary store tests plus route tests for Nuance isolation, thrown mint, release failure, monthly/zero limits, HEAD/OPTIONS and no-store 503. Documented early-stop/token reuse, restart settlement and no-pruning limits.
- Test results: `anamUsageStore.test.ts` 11/11 and `anamRoutes.test.ts` 20/20 in the compiled sandbox harness; `npm run typecheck` exit 0. Normal Vitest CLI could not start (`spawn EPERM`). No full suite, browser, build or dev-server run. Two route runs had intermittent 5 s test timeouts on different existing tests; each affected test passed alone and subsequent full runs passed 20/20.
- Honest TDD exceptions: the rolling-window, two-connection, exact-boundary, route-level 429, concurrency, Host/method, monthly/zero, HEAD/OPTIONS, no-store-503, release-failure and Nuance-isolation assertions passed on their first run after the behavior was already implemented, so no RED is claimed for those individual assertions. The 429 test caught a real missing `no-store` header; the thrown-mint test caught a real unhandled rejection. See `docs/evidence/ANAM-USAGE-GUARD-2026-12-07.md`.

## Review Triage Log

| Finding | Verdict | Evidence / action |
| --- | --- | --- |
| Early stop leaves the issued token usable | medium | Real; owner formula is `min(cap, ceil(elapsed))`, and no local token revocation exists. Documented as an explicit limitation. |
| Broken Anam ledger blocks Nuance stop | medium | Patched: `createApp` tracks Anam attempt ids; lifecycle stop settles only those. Test added. |
| Thrown provider mint leaves charge and unhandled rejection | high | Patched: mint wrapped; every failure releases, closes, generic 502; release failure 503. Tests added. |
| Open reservations unsettleable after restart | medium | Real; documented in the contract. No reconciliation because clearing/guessing would weaken the full-cap rule. |
| `read()` used two `SUM` queries | low | Patched to one SQL statement; contract states snapshot. |
| Backward clock zeroes a charge | medium | Patched: full cap on negative elapsed; exact zero still zero. Test added. |
| Store limits/cap unvalidated | medium | Patched: constructor rejects unsafe/negative limits and non-positive cap. Test added. |
| 5 s busy timeout can stall unrelated routes | medium | Patched to 1 s and documented; no fault-injection test. |
| Concurrency/boundary tests too weak | medium | Partially patched: two-connection and exact-boundary store tests; true cross-process race still absent. |
| Contract Host/method wording and provider heading | low | Patched: Host checked first; contract separates ledger 503 from provider 502/504. |
| Evidence incomplete; no-store 503 unasserted | low | Patched: triage section, inventory, and no-store assertions added. |
| Missing negative tests and ignored harness | medium | Partially patched: added thrown-mint, release-failure, Nuance, monthly/zero, HEAD/OPTIONS and no-store tests. `main.ts` wiring and true cross-process race remain untested; CLI harness limitation disclosed. |
