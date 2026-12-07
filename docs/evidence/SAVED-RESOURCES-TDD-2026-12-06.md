# Saved legal resources — TDD evidence — 2026-12-06

Branch: `feature/backend-resources-2026-12-06`, base/HEAD at start `5e02d0feb257f9ee0a3cccbcedd7d20993044e22`.
Owner decision: **OD-4 (saved resources)**. This is **builder evidence**, not independent verification, owner
acceptance, merge approval or a production-security claim.

## Scope

Account-based save/list/remove of references to the existing approved authoritative catalog only
(`apps/server/src/legal/authoritativeCorpus.ts`). No arbitrary URLs or free text, no new dependency, no browser
storage, no provider request. Per-account isolation and account-purge integration. Full API contract:
`docs/process/API-CONTRACT-SAVED-RESOURCES-2026-12-06.md`.

## Test-runner environment limitation (reported honestly)

The requested command was run first exactly as directed:

```
npx vitest run apps/server/src/resources/savedResourcesRoutes.test.ts --no-cache --maxWorkers=1
```

Result: **exit 1, no test executed** — Vite's config bundle step failed with `Error: spawn EPERM` (the sandbox
forbids pipe-stdio child processes). This is a harness failure, not a product assertion. `--configLoader native`
avoided the config bundle, and `--pool=threads` avoided forked workers, but Vite's Windows `net use` realpath probe
then failed with the same `spawn EPERM`. Those failures are preserved here rather than reported as a test result.

To obtain real behavioral evidence without weakening anything, an **ignored sandbox harness** (`.setup/tdd-run/`,
not product source, not committed) compiles the same server/test sources with `tsc` and runs the **same Vitest test
files/assertions** from compiled JavaScript:

```
npx tsc -p .setup/tdd-run/tsconfig.json
node --require .\.setup\tdd-run\patch.cjs node_modules\vitest\vitest.mjs run <filter> \
  --config .setup/tdd-run/vitest.config.mjs --no-cache --maxWorkers=1 --configLoader native --pool=threads
```

The patch only short-circuits Vite's `net use` probe; it does not touch product code. Exit codes and assertion
failures below are real. Independent verification must re-run the committed TypeScript tests with the project's
normal Vitest command in an unrestricted environment.

## RED → GREEN cycles (genuine, observed before the behavior existed)

| # | Behavior | RED command / actual failure | GREEN result |
| --- | --- | --- | --- |
| 1 | Unauthenticated list is rejected | harness, `savedResourcesRoutes.test.ts`: `AssertionError: expected 200 to be 401` (route returned the empty list without auth) | auth middleware added → **1 passed / 1 file, exit 0** |
| 2 | Save a catalog resource and list authoritative metadata | `AssertionError: expected 404 to be 201` (no POST route) | catalog validation + persistence + list → **2 passed, exit 0** |
| 3 | Remove only this account's reference, other account is `404` | `AssertionError: expected 404 to be 204` (no DELETE route) | DELETE route with owner-keyed delete → **3 passed, exit 0** |
| 4 | Unsupported methods return `405` + `Allow` | `AssertionError: expected 404 to be 405` (fell through to global 404) | method handlers → **4 passed, exit 0** |
| 5 | Account purge calls the saved-resource purge before the account row | `accountPurge.test.ts`: `expected "vi.fn()" to be called with arguments: ['usr_synthetic']`, `Number of calls: 0` | purge step wired in `createAccountPurge` → **6 passed, exit 0** |

Cycle details: each test was added alone, the harness command was run, the intended assertion failed for the stated
reason, then the minimum implementation was added and the same command passed. No safety assertion was weakened.

## Negative-path coverage

| Required path | Test | Result |
| --- | --- | --- |
| Unauthenticated | `rejects an unauthenticated list request` (RED #1) | 401, `{error:'unauthenticated'}` |
| Other account | `keeps each account list isolated`; `removes only the signed-in account reference …` (RED #3) | lists isolated; foreign delete is 404 and does not remove the other row |
| Unknown resource id | `rejects duplicate, unknown, URL, free-text and extra-field saves …` | 400 `invalid-request`, no row; unknown DELETE id also 400 |
| Duplicate save | same test | second POST 200 `created:false`, original `savedAt`, count stays 1 |
| Missing CSRF | `requires exact Origin and CSRF for every mutation` | POST/DELETE without token 403; no row written |
| Deleted account | `rejects disabled, deleting and already-deleted accounts` | deleted row → 401 |
| Disabled account | same test | 401 |
| Deleting account | same test (lifecycle state `deleting`) | 401 for list and save |
| Foreign Origin / Host | same CSRF test | 403 |

Honesty note: the negative-path/isolation/lifecycle assertions and the store invariants were added **after** the
minimal owner-keyed route/store implementation from cycles 1–3; they passed on first run, so **no RED is claimed for
those individual assertions**. They are required protective coverage, not reconstructed RED evidence.

## Refactor and regression

- Refactor: typed the list rows, removed an unused parameter name, and kept the catalog-resolution helper as the
  single metadata source. Behavior unchanged.
- Post-refactor targeted regression (compiled harness, all compiled `resources/**` and `account/**` tests):
  **9 files passed, 61 tests passed, exit 0**.
- Saved-resource subset: **2 files, 9 tests passed, exit 0** (8 route tests + 1 store test).
- Type check including `apps/server/src/main.ts`, `app.ts`, resources and account wiring:
  `npx tsc -p .setup/tdd-run/tsconfig.json` → **exit 0**.

## Files

Implementation: `apps/server/src/resources/savedResourceStore.ts`,
`apps/server/src/resources/savedResourcesRoutes.ts`, `apps/server/src/app.ts` (dependency/mount and local-parser
path), `apps/server/src/account/accountPurge.ts` (purge hook), `apps/server/src/main.ts` (wiring).
Tests: `apps/server/src/resources/savedResourcesRoutes.test.ts`,
`apps/server/src/resources/savedResourceStore.test.ts`, `apps/server/src/account/accountPurge.test.ts` (one added
assertion). Docs: this file, ADR 0007, the API contract.

## Limitations / not done

- No full suite, build, Playwright, dev server or browser run (resource limits and file ownership).
- No independent verification, no commit/push/merge/deploy, no owner acceptance.
- No rate limiting on these endpoints (single indexed SQLite operation, no provider cost); recorded in ADR 0007.
- The sandbox harness is ignored and uncommitted; the committed TypeScript tests remain the verification target.
- Existing production/security gates are unchanged and remain open.
