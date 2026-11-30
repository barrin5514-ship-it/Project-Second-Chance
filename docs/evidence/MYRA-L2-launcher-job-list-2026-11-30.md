# MYRA-L2 launcher creation-window fix — 2026-11-30

Status: builder checkpoint; native independent verification pending.

## Defect addressed

Codex found that the launcher created the child with `CREATE_SUSPENDED` and assigned it to the Job Object afterward. Abrupt launcher death in that interval could leave a suspended, unassigned process that `KILL_ON_JOB_CLOSE` could not terminate.

## Correction

- Launcher now sets `PROC_THREAD_ATTRIBUTE_JOB_LIST` (0x0002000D) on the startup attribute list, with a pointer to the job handle kept alive through `CreateProcessW`.
- The child is assigned to the reviewed Job Object as part of creation; the previous create-to-assign exposure is removed.
- `IsProcessInJob` still verifies child-inside/launcher-outside after creation.
- Pointer/allocation cleanup added.
- Launcher SHA-256 pin updated.
- Existing memory, concurrency, descendant, termination, environment, setup-fault and handle tests continue to pass: **19/19**.

## Test evidence

- Initial pointer-shape attempt failed `CreateProcessW` with code 11; corrected to pass a pointer-to-handle rather than the handle value.
- Containment suite: **19/19**, typecheck used by full suite; no child/launcher processes left.
- Exact native death-before-resume, KILL_ON_JOB_CLOSE, orphan-PID, native handle and continuous-stream tests remain for independent test authoring/verification.

## Boundaries

No push/merge/deploy/owner runtime/real records/external AI. 8,000 ms/256 MiB limits preserved. Upload-validator R13 remains OPEN.

## T-B2-10 hostile-action coverage (2026-11-30)

Added a synthetic pdf-lib fixture with /OpenAction JavaScript, /AA Launch action, a JavaScript name tree and an EmbeddedFiles entry, plus visible text. extractionCore.test.ts T-B2-10 confirms extraction returns ready with the visible page text; PDF.js safe options remain isEvalSupported:false, no addons and no child network/filesystem surface. This closes the missing test identified by Claude review C-1; it is a builder-authored test and still requires independent exact-commit execution/review.
