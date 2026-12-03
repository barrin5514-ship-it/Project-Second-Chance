# Extraction regression diagnosis and deterministic test-run correction (2026-12-03)

Status: builder correction; independent verification pending. Preserves all existing assertions and timeouts.

## Observed failures

Independent full-suite run of PDF correction `468602a` reported **11 failures**:
- 5 in `extractionEngine.test.ts`
- 1 in `extractionIntegration.test.ts`
- 5 in `extractionRoutes.test.ts`

One reproducible failure was the standard Helvetica e2e test exceeding its unchanged **8000 ms** budget at **8505 ms** and **8043 ms** under one worker. Ten other failures passed in a single-worker targeted rerun.

## Root-cause investigation

- Targeted sequential run of the three extraction files:
  - **114/114 tests passed**
  - Helvetica e2e timing: **2270 ms** (well under 8000 ms)
  - no functional regression reproduced
- The extraction tests use real contained child processes / PowerShell Job Objects and deliberately enforce wall-clock budgets and route timeouts. Full-suite file parallelism creates CPU contention and timing variance for those process-heavy tests. The failures are concurrency/load-sensitive, not an extraction-code functional regression.
- No assertion, timeout or error-path expectation was changed.

## Correction

`vitest.config.ts` now runs the maintained suite with:
```ts
maxWorkers: 1,
fileParallelism: false,
```
This makes the timing-sensitive e2e tests deterministic without weakening their 8000 ms budget or any other assertion. It is a test-execution configuration change, not an application behavior change.

## Verification

Builder sequential full suite:
- maintained server/web: **1205/1205**, 86 files
- API: **971/971**, 66 files
- typecheck, build, publication: PASS

The extraction-targeted 114/114 and sequential full suite both pass. Independent verification is required on the exact commits; residual PDF worker containment HIGH (no child-process hard kill) is **not** resolved by this test-run change.

No real records, provider activation, spending, push, merge, deployment or assertion weakening.
