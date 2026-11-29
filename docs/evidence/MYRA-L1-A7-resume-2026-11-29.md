# MYRA-L1 A7 resume — builder handoff (2026-11-29, from 03:00 Eastern)

Builder: Claude Code (Opus 5.5). Branch `wip/a7-claude-unverified`, started at
`fb320a5b8b4f4ee15eb5fb9af64d19735df2414c`. Builder evidence only: none of this is
independent verification, and no task here is self-certified as PASS. Targeted
tests only; DeepSeek runs the full regression, Codex reviews.
Environment: Node v26.13.0, Windows 11.

## Task A — mutation harness (code `7c4a2a8`)

Changes: `main` became `runHarness(args, deps)`, which lets tests inject the mutation
table and the suite runner. Unknown mutation ids and a bare `--out` are refused
before anything runs (exit 2). Each result records `expected` (DETECTED for a KILLS
entry, SURVIVED for an UNSUPPORTED one) and `consistent`. Any mismatch, INCONCLUSIVE
or NOT-APPLIED result makes the run exit 1. The classifier is unchanged.

**RED → GREEN** (`node --test docs/evidence/MYRA-L1-A7-mutation-harness.test.mjs`):
- RED, exit 1: 23 tests, 18 passed, 5 failed. Each failure was an assertion:
  unknown id not refused, bare `--out` not refused, `expected` undefined (two tests),
  exit code 0 where 1 was required.
- GREEN, exit 0: 23/23.
- Four tests added in the same step passed on their first run. They are
  **characterization tests, not TDD**: they cover apply/restore, restore after a
  runner throw, `--out` on/off, and KILLS/UNSUPPORTED key integrity.

**Actual mutation execution.** Each run used a `git archive` export of `7c4a2a8`
with `node_modules` joined in, so the owner working tree was never mutated.
- `--discover --out full-run.json` (all 38): exit 0. **32 DETECTED, 6 SURVIVED,
  0 INCONCLUSIVE, 0 NOT-APPLIED.** All four baselines passed unmutated, and all 38
  results matched their mapping: every KILLS entry was DETECTED and every UNSUPPORTED
  entry (A2, C4, C5, R3, R6, W15) SURVIVED. Artefacts:
  `MYRA-L1-A7-mutation-run-2026-11-29.json` / `.log`.
- `G3 G4` without `--out`: exit 0, 2 DETECTED, and no report file was written.
  Artefact: `MYRA-L1-A7-mutation-targeted-noout-2026-11-29.log`.
- Earlier, at `fb320a5` before the change: `A1` without `--out` gave DETECTED, exit 0.
- After all runs, `diff -r` against a fresh archive of `7c4a2a8` found no
  difference in `apps/`.

These totals cover the A7 local mutation ids only, for unit suites, with no browser
test run per mutation. They are **not** M8/M14 evidence, which is still undefined and
reserved for the owner. The 32/38 total replaces nothing in the 2026-11-28 builder
record (28/33 on an earlier mutation set). Both stay on record.

## Task C — genuine server absolute expiry

**Root cause.** The server already enforces the absolute lifetime in
`requireAuth`/`isAuthorized`, using `createdAt`, which is not reset by activity.
But `loadAuthSettings` never read `PSC_E2E_ABSOLUTE_TTL_MS`, so the suite's API kept
the 8 h default and answered 200. **Fix:** the bounded, isolated-only override that
already existed for the idle lifetime now covers the absolute lifetime too
(`e2eLifetimeMs(env, name)`). It is honored only with `PSC_E2E_NO_KEY=1` and a
`PSC_RUNTIME_DIR`, accepts whole milliseconds from 1000 to 600000, and otherwise
throws. Default servers are unchanged. No browser clock is used: expiry is real
server time. No web or auth-logic code changed.

**RED → GREEN**
- Unit (`npx vitest run apps/server/src/auth/authConfig.test.ts`): RED, exit 1:
  3 of 12 failed on assertions (`expected undefined to be 15000`, and two
  `expected [Function] to throw`). GREEN, exit 0: 12/12. One of the 4 new tests
  (default is undefined) passed on its first run.
- E2E (`npm run test:e2e:absolute-expiry`): RED, exit 1, 3/3 failed, on the
  unfixed export of `7c4a2a8`. The failures were `Expected: 401 / Received: 200`,
  a missing "sign-in session changed" alert, and the phrase not cleared. GREEN, exit
  0, **3/3 passed** (1.0 m) on the fixed working tree, covering: continuous activity
  ends at the absolute lifetime while the browser still holds an unexpired cookie;
  the shown result is withheld; search then requires sign-in; re-login works; a
  pending result answered after the lifetime is withheld; a held stale 200 cannot
  restore a cleared result.
- Regression (targeted): `npm run test:e2e:expiry` (idle) exit 0, 5/5;
  `npx vitest run apps/server/src/auth` exit 0, 67/67; `npx tsc --noEmit` exit 0.
  Ports 3001/5173 were free afterwards.

## Task B — publication scanner (`c3f6b74` preserved)

No defect was confirmed, so the scanner code is unchanged. Re-run on this tree:

| Command | Exit | Result |
|---|---|---|
| `node --test scripts/check-publication-history.test.mjs scripts/check-publication-safety.test.mjs` | 0 | 20/20 passed |
| `npm run check:publication` | 0 | no prohibited content in current files |
| `node scripts/check-publication-history.mjs` | 1 | one finding: `19c3e8ab5ca2:.probe-a7/out.txt: session-cookie` |

The history scan printed exactly one line, which names the commit, path and rule.
It printed no cookie value (no `s:` signed-value text in the output). The finding is
real history exposure from an earlier probe. Remediation (any history rewrite, force
push or publication) is an owner decision and has not been done. No RED/GREEN cycle
applies because no behavior changed.
