# Server-side Anam usage guard — TDD evidence — 2026-12-07

Branch: `feature/backend-save-resume-2026-12-07`, HEAD at start `67eaa20` (working tree clean before this task).
Owner directive: 2026-12-07. This is **builder evidence**, not independent verification, owner acceptance, merge
approval, legal review, a spending guarantee or a production-security claim.

## Scope

A durable server-side ledger for live Anam sessions minted by this application. The guard reserves the full configured
session cap atomically before the provider is contacted, refuses a reservation that would exceed rolling 24-hour or
31-day limits, releases failed/timed-out mints, settles an accepted lifecycle `stop`, fails closed when the ledger is
unavailable, and exposes a loopback-only usage snapshot. The provider request body is unchanged.

The implementation spec is `_bmad-output/implementation-artifacts/spec-anam-usage-guard-2026-12-07.md`. The API
contract is `docs/process/API-CONTRACT-ANAM-USAGE-2026-12-07.md`.

## BMAD path actually followed

The already-rendered stable workflow was used at
`_bmad/render/bmad-build/projectsecondchance-e94a64da7001/32f63c374c7775027256/workflow.md`; the renderer was **not**
run again and no install/reinstall/version change occurred.

| Step | What was done |
| --- | --- |
| `workflow.md` | Read fully; routed to step 01. |
| `step-01-clarify-and-route.md` | Read fully. Treated the owner directive as freeform starting intent; listed planning and implementation artifacts; loaded PRD/Spine/risk constraints; checked the clean worktree and current branch; resolved the single goal. |
| `step-02-plan.md` | Read fully. Investigated the Anam config/gateway/service, the token and lifecycle routes, main runtime paths, existing stores and documentation. No intent gap required a human decision; the additive schema and bounded change fit the one-shot route. Wrote the spec with `route: 'oneshot'` and `status: 'in-progress'`. |
| `step-oneshot.md` | Read fully and followed. Implemented from the spec; added notes to the spec; ran the one blind-hunter review layer (see below); triaged findings; skipped the commit step because the owner explicitly forbade committing. |

`step-03-implement.md`, `step-04-review.md` and `step-05-present.md` are not part of the one-shot route and were not
executed. No sprint-status sync ran because no epic story key was resolved. The one-shot route has no spec-approval
checkpoint, so no checkpoint was bypassed. This is the rendered workflow followed, not an independent BMAD audit.

## Test-runner environment

The normal Vitest CLI could not start:

```
npx vitest run apps/server/src/anam/anamUsageStore.test.ts --no-cache --maxWorkers=1
```

Result: **exit 1, no test executed**. Vite config bundling failed with `Error: spawn EPERM`
(`ChildProcess.spawn` in `ensureServiceIsRunning`); the sandbox forbids the esbuild child process. This is a harness
limitation, not a product assertion.

All RED/GREEN results below use the repository's existing ignored sandbox harness (`.setup/tdd-run/`), which compiles
the same TypeScript test sources with `tsc` and runs the same Vitest test files from compiled JavaScript:

```
npx tsc -p .setup/tdd-run/tsconfig.json
node --require .\.setup\tdd-run\patch.cjs node_modules\vitest\vitest.mjs run <compiled-test-file> \
  --config .setup/tdd-run/vitest.config.mjs --no-cache --maxWorkers=1 --configLoader native --pool=threads
```

`npx tsc -p .setup/tdd-run/tsconfig.json` exited 0 before each run. The harness tsconfig was locally extended to
include `apps/server/src/anam/**/*.ts` and `apps/server/src/avatar/**/*.ts`; this is ignored setup, not product source.
The harness patch only short-circuits Vite's `net use` probe. These are **not** normal Vitest CLI results; independent
verification must re-run the committed TypeScript tests with the project's normal command in an unrestricted
environment.

## RED → GREEN cycles (one test file at a time)

| # | Behavior | RED result | GREEN result |
| --- | --- | --- | --- |
| 1 | Reservation persists with the full cap and appears in both rolling windows; a reopened database still reports it | `anamUsageStore.test.ts`: **1 failed / 1**, `usedSeconds` was `0`, expected `150` | 1 passed, exit 0 |
| 2 | A reservation that would exceed the 24-hour limit is refused and not written | **1 failed / 2**, `{ok:true}` received, expected `{ok:false,reason:'usage-limit'}` | 2 passed, exit 0 |
| 3 | A reservation that would exceed the 31-day limit is refused while daily has room | **1 failed / 3**, `{ok:true}` received, expected `usage-limit` | 3 passed, exit 0 |
| 4 | Invalid limit values fall back to 900/2700; valid safe integers are accepted; `0` disables reservations | **1 failed / 4**, defaults were returned for configured `0`/`120` | 4 passed, exit 0 |
| 5 | A failed mint's release removes its charge | **1 failed / 5**, `usedSeconds` was `150`, expected `0` | 5 passed, exit 0 |
| 6 | Stop charges `min(cap, ceil(elapsed))`; a second or unknown stop never lowers it | **1 failed / 6**, `usedSeconds` was `150`, expected `13` | 6 passed, exit 0 |
| 7 | Attempts outside the 24-hour/31-day windows stop counting | Added after the window behavior existed; **passed first run**, so no RED is claimed for this assertion | 7 passed, exit 0 |
| 8 | `GET /api/anam/usage` returns the exact snapshot with `no-store` | First RED: **404**, expected 200 (route absent). Second RED after adding the route: `usedSeconds` was `0`, expected `150` (reservation not yet wired) | 8 passed, exit 0 |
| 9 | An over-limit mint returns `429`, does not contact the provider, and carries `no-store` | **1 failed / 9**, the 429 response had no `Cache-Control` header; this was a real gap and was fixed | 9 passed, exit 0 |
| 10 | Failed and timed-out mints release their reservation | **1 failed / 10**, `usedSeconds` was `150`, expected `0` | 10 passed, exit 0 |
| 11 | An accepted lifecycle `stop` charges elapsed seconds; a second stop keeps the charge | **1 failed / 11**, `usedSeconds` was `150`, expected `13` | 11 passed, exit 0 |
| 12 | Two concurrent sessions cannot both reserve when only one cap fits | Passed first run after the synchronous SQLite reservation existed; no RED claimed | 12 passed, exit 0 |
| 13 | Usage route is loopback-only, returns `405`/`Allow: GET` for other methods, and remains no-store | Passed first run after the route existed; no RED claimed | 15 passed, exit 0 |
| 14 | Missing ledger and throwing read/reserve/write fail closed with 503 while `/api/health` stays 200 | Passed first run after the guards existed; no RED claimed | 16 passed, exit 0 |
| 15 | Foreign `Host` on a non-GET usage request is 403 (Host checked before method) | Review-driven test: **1 failed / 16**, 405 received, expected 403 | 16 passed, exit 0 |
| 16 | A Nuance attempt stop does not depend on the Anam ledger | Review-driven test: **1 failed / 17**, 503 received, expected 204 | Nuance test passed after the fix; the same run's newly added thrown-mint test failed before its own fix. Final route file: 19 passed after that fix. |
| 17 | A thrown/rejected provider mint releases the reservation and returns generic 502, with no unhandled rejection | Review-driven test: **1 failed / 19**, test timed out at 5 s and Vitest reported an unhandled rejection | 19 passed, exit 0 |
| 18 | Backward clock at stop charges the full cap instead of zero | Review-driven test: **1 failed / 8**, `usedSeconds` was 0, expected 150 | 8 passed, exit 0 |
| 19 | Store boundary rejects invalid limits and `sessionCapSeconds <= 0` | Review-driven test: **1 failed / 9**, no throw received | 9 passed, exit 0 |
| 20 | Release write failure after a provider error returns 503; same-ledger two-connection reservation; exact window boundary; route-level monthly/zero limits; HEAD/OPTIONS; no-store on usage 503 | Added after the corresponding guards existed; **passed on the first run**, so no RED is claimed for these individual assertions | 20 route / 11 store passed |

The route-level 429/concurrency/Host/method/ledger-failure assertions were added after the corresponding guards were
implemented in the same bounded cycle, so **no RED is claimed for those individual assertions**. No safety assertion
was weakened. The final route file has 20 tests; the final store file has 11.

## Final scoped runs

| File | Result | Exit |
| --- | --- | --- |
| `apps/server/src/anam/anamUsageStore.test.ts` | 11 passed / 11 | 0 |
| `apps/server/src/anam/anamRoutes.test.ts` | 20 passed / 20 | 0 |

Total: **2 files, 31 tests passed, exit 0 each**. `npm run typecheck` (whole project) → **exit 0**.

Two full route-file runs during the review follow-up each reported a 5-second test timeout on a different existing
test; each affected test passed when run alone and the subsequent full runs passed 20/20. No assertion or product
failure was observed. This is recorded as an intermittent harness timing observation, not a passing stability claim.

Only these two touched test files were run, one at a time. No full maintained suite, browser/Playwright test, build or
dev-server run.

## Negative-path coverage

| Required path | Test | Result |
| --- | --- | --- |
| Daily limit exceeded | store and route tests | `usage-limit`; route 429; provider calls remain 1 |
| Monthly limit exceeded | store test | `usage-limit` while daily has room |
| Invalid limit values | store test | fallback to 900/2700 for empty, whitespace, negative, fractional, exponent, signed, alphabetic and unsafe values |
| Zero limit | store test | reservation refused; no row written |
| Concurrent reservations | route test with two browser sessions and a blocked provider | one 200, one 429, provider called once |
| Failed mint | route test | 502; reservation released; usage 0 |
| Timed-out mint | route test | 504; reservation released; usage 0 |
| Accepted stop | route test | `min(cap, ceil(12.3s))` = 13; second stop 409; charge stays 13 |
| Unknown stop | store test | no change |
| No stop | route snapshot | full cap remains charged |
| Rolling windows | store test | old daily/monthly attempt excluded at the boundary |
| Ledger missing | route test | mint 503 and provider not called; usage 503; health 200 |
| Ledger read/reserve throws | route test | mint 503 and provider not called; usage 503 |
| Ledger write throws on stop | route test | stop 503; charge is not silently accepted |
| Throwing provider mint | route test | generic 502, reservation released, no unhandled rejection |
| Release write throws | route test | 503; conservative full charge remains |
| Nuance stop with broken Anam ledger | route test | 204; Nuance attempt is not blocked |
| Loopback Host | route test | foreign Host 403 for GET and POST |
| Other methods | route test | POST/PUT/PATCH/DELETE/HEAD/OPTIONS 405 with `Allow: GET` |
| Zero and monthly limits at the route | route test | 429 with provider calls unchanged |
| Backward clock | store test | full cap retained, not zero |
| Invalid store limits/cap | store test | constructor throws, so `main` fails closed |
| Exact window boundary | store test | attempt exactly 24 h/31 d old is outside the window |
| Two connections | store test | second connection sees the first reservation and refuses |
| No-store | route tests | usage 200/403/405/503 and 429 mint paths assert `Cache-Control: no-store` |
| Provider payload unchanged | existing `anamGateway.test.ts` exact saved-persona body | not modified; no new provider field. That test file was **not run** in this restricted session |

## Provider-side session length in saved-persona mode

The repository documentation records that saved-persona session-token creation accepts only `personaId` (plus
pronunciation options) and does **not** accept an inline `maxSessionLengthSeconds`. The existing evidence is
`docs/evidence/MYRA-LIVE-ANAM-2026-12-04.md` lines 101 and 113, `docs/evidence/ANAM-VERIFICATION-2026-12-05.md` line
47, and `docs/evidence/LIVE-GUIDED-ACTIONS-2026-12-04.md` line 17. The saved persona is configured provider-side.
**No supported field for a provider-enforced session length in saved-persona mode was found in the repository or the
available SDK documentation; none was guessed or added.** The guard therefore enforces the local cap and ledger only.

## BMAD blind-hunter review and triage

One context-free blind-hunter subagent reviewed the changed files (declared changed content ≈40.4 kB; it reported
`N = min(floor(√40.4 + 1), 10) = 7`). Twelve findings were checked against the code. This is builder-side review,
not independent verification.

| Finding | Verdict | Disposition |
| --- | --- | --- |
| Early stop releases the reservation while the issued token remains usable | medium | Real; the owner formula is `min(cap, ceil(elapsed))` and the token cannot be revoked locally. Documented as an explicit early-stop/token-reuse limitation; no minimum settlement or `started` requirement was added because that would change the owner's charge rule. |
| A broken Anam ledger blocks a Nuance attempt stop | medium | Patched. `createApp` tracks only Anam attempt ids; lifecycle stop settles the ledger only for those. Added a route test: Nuance stop is 204 with a throwing Anam ledger. |
| A thrown/rejected provider mint leaves the full charge and an unhandled rejection | high | Patched. `anam.mint` is wrapped; every thrown/failed path releases, closes the attempt, and returns generic 502. A release-write failure returns 503 and keeps the conservative charge. Tests added for thrown mint and release failure. |
| Open reservations are unsettleable after a restart | medium | Real limitation; the registry is in memory and no reconciliation/operator command exists. Documented in the contract; not patched because clearing or guessing a charge would violate the "no stop keeps the full cap" rule. |
| `read()` used two `SUM` queries and could return an inconsistent pair | low | Patched to one SQL statement over both windows; the contract now states the snapshot property. |
| A backward clock at stop wrote zero and freed the reservation | medium | Patched: a stop time before mint time charges the full cap; exact zero still charges zero. Store test added. |
| `sessionCapSeconds` and limits were unvalidated at the store boundary | medium | Patched. `createAnamUsageStore` throws for non-safe-integer/negative limits and a non-positive cap; `main` then fails closed. Store test added. |
| A 5-second SQLite busy timeout could stall unrelated routes | medium | Patched to 1 second; the contract states synchronous lock contention fails closed quickly. No fault-injection test was added. |
| The concurrency test used one in-memory connection; the boundary test was not exact | medium | Partially patched: added a two-connection same-file test and an exact-boundary test, and the contract now states exclusive-at-the-older-edge semantics. A true two-process interleaving test remains absent. |
| Contract said non-loopback Host is 403 but method was checked first; heading conflated ledger and provider failures | low | Patched: Host is checked first (GET and POST foreign Host 403; loopback non-GET 405), and the contract now separates ledger 503 from provider 502/504. |
| Evidence doc was incomplete and the no-store claim was not asserted on usage 503 | low | Patched: this triage section was added, the evidence file is in the inventory, and the usage-503 tests now assert `Cache-Control: no-store`. |
| Several failure branches lacked tests, and results use the ignored harness | medium | Partially patched: added thrown-mint, release-failure, Nuance-isolation, monthly/zero, HEAD/OPTIONS and no-store assertions. Still absent: a `main.ts` wiring test and a true cross-process race. The normal Vitest CLI still fails with `spawn EPERM`; that limitation remains disclosed. |

## Explicit limits

- The guard counts only sessions **minted by this application**. It cannot see provider-side usage, sessions started
  from another client, or the owner's actual Anam account allowance.
- It **trusts the local browser's stop report**. A closed tab, crashed browser, blocked request or missing stop leaves
  the full cap charged.
- **Early stop is not a token revocation.** The provider token can remain usable after a local stop. A client can stop
  early, keep using that token, and mint again if the allowance permits; the ledger records only the reported seconds.
  No minimum settlement, mandatory `started` report, provider-usage query or token revocation was added.
- **A restart loses the ability to settle open rows.** Rows are tied to the in-memory attempt registry for stop
  settlement; after a crash/restart they stay at the full cap until they leave the rolling window. There is no
  startup reconciliation or operator command.
- It is not a provider budget, invoice reconciliation, kill switch or guarantee against overage.
- A server clock change can move an attempt in or out of a rolling window. A backward correction at stop time charges
  the full cap rather than zero.
- Window edges are exclusive: an attempt exactly 24 hours or exactly 31 days old is outside that window.
- The reserved timestamp is written immediately before the provider call; provider latency is conservatively
  included in elapsed seconds until stop.
- The ledger retains rows indefinitely; it has no pruning job. Rows are small and contain no personal data.
- The `GET` route is loopback-Host-only and unauthenticated by owner directive; any local process can read the
  non-personal usage counters.
- The SQLite calls are synchronous with a one-second busy timeout; severe lock contention can still delay the event
  loop for up to that timeout.

## Files

Product: `apps/server/src/anam/anamUsageStore.ts`, `apps/server/src/app.ts`, `apps/server/src/main.ts`.

Tests: `apps/server/src/anam/anamUsageStore.test.ts`, `apps/server/src/anam/anamRoutes.test.ts`.

Docs/spec: `docs/process/API-CONTRACT-ANAM-USAGE-2026-12-07.md`,
`_bmad-output/implementation-artifacts/spec-anam-usage-guard-2026-12-07.md`, this file.

Not changed: `apps/server/src/anam/anamGateway.ts`, `apps/server/src/anam/anamService.ts`, `apps/web`, `package.json`,
lockfiles, `.env` files.

## Not run / limitations

- **No full suite, no independent Codex/Claude verification, no owner acceptance, no merge, push or deployment.**
- **No normal Vitest CLI result.** The CLI failed with `spawn EPERM`; the compiled harness ran the same test sources.
- **No live provider call, network call, `.env` read, new dependency or `apps/web` change.**
- **No commit.** The owner explicitly directed that this work not be committed, pushed, merged or deployed. The files
  remain uncommitted in the worktree.
- **No browser/visual check, build or dev-server run.** The owner restricted test execution to touched files.
- **No `main.ts` runtime-wiring test.** The ledger path, environment limits and session cap are source-inspected, not
  exercised by a spawned-server test.
- **No true cross-process reservation race.** The two-connection store test proves shared persistence and visibility,
  not simultaneous writer interleaving; the HTTP concurrency test is single-process.
- **Publication scripts were not run** because no staging, commit or publication occurred.
- The BMAD blind-hunter review is builder-side review, not independent verification. Its findings and triage are
  recorded above.
