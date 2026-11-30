# MYRA-L2 engine — final lifecycle amendment (2026-11-29)

Status: builder checkpoint; independent review pending.

## Changes

- EOF-detected transport truncation now outranks exit-13/14 child-crashed classification, while containment codes, abort and timeout retain higher priority.
- Added regressions for truncated header/body combined with exit 13/14.
- Corrected raw bidi control characters in extraction canonical source/tests to explicit `\uXXXX` escapes; behavior unchanged.
- Full/API maintained baseline at the previous checkpoint: maintained **947/947**, API **713/713**.

## Measured contention behavior

- Targeted suite with Vitest default file parallelism: one end-to-end Helvetica extraction reached the 5,000 ms wall under concurrent heavy containment tests and failed safely with a typed timeout/failure.
- Same exact targeted suite with `--maxWorkers=1 --no-file-parallelism`: **78/78 passed**; Helvetica e2e completed well under 5 s.
- The failure is recorded as resource contention in the test environment, not a passing claim for the parallel run. Acceptance runs use sequential full/API configuration.

## Open

- Independent exact-commit review (Claude/Codex) outstanding.
- Real forced-launcher-death/KILL_ON_JOB_CLOSE and native handle isolation unverified.
- Add-Type temp-artifact attribution, wall-budget boundary, upload-validator external-memory exposure, persistence/API/UI and full browser regression remain open.
