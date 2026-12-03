# PDF upload-validation hang — diagnosis and bounded-execution proposal (2026-12-03)

Status: diagnosis/proposal only. No production/test assertions changed. Performed separately from the protected rehearsal runtime; no application server started.

## Observed failure

During a full maintained-suite run, `apps/server/src/private/uploadValidation.test.ts` test “rejects non-whitespace bytes after the final PDF EOF marker but accepts trailing whitespace” hung for **24,588,485 ms (~6.8 h)** despite the configured Vitest timeout. The full run never completed; the test process had to be interrupted. No assertion or timeout was modified.

## Root-cause analysis

`validatePdfInWorker` (`apps/server/src/private/pdfValidation.ts`) parses in a worker thread and implements a timeout. The timeout path calls `finish(new PdfValidationError('timeout'))`. `finish` sets `settled`, clears the timer, and then **awaits `worker.terminate()` before settling the promise**:

```
await worker.terminate().then(() => reject(error))
```

If the worker is blocked in synchronous/native PDF parsing (`pdf-lib`/parser internals) or otherwise cannot acknowledge termination, `worker.terminate()` never resolves. The returned Promise therefore never rejects/resolves, so the test’s `await validateUpload(...)` never returns. A test-runner timeout cannot interrupt an unresolved Promise whose underlying native worker is stuck; it only reports after the await returns. This is the only unbounded await in the timeout path and matches the observed multi-hour duration.

Contributing factors:
- `PDF_VALIDATION_TIMEOUT_MS = 3_000` only schedules the timeout; it does not bound termination.
- The worker is not `unref`’d, so a stuck worker can keep the process alive.
- There is no supervisor that records or force-kills an orphan worker.
- The test path has no independent outer wall-clock guard.

This diagnosis is code-path based and consistent with the recorded duration; the exact native parser state that prevented terminate was not captured before the interrupted run.

## Proposed bounded execution and cleanup

1. **Two-phase timeout**
   - At the configured parse deadline, reject immediately with the existing `timeout` error — do **not** await `terminate()` in the settlement path.
   - Initiate `worker.terminate()` and set a short secondary cleanup deadline (e.g. 1 second). If termination does not complete, mark the worker as orphaned and unref it.
2. **Hard stop for synchronous native work**
   - For reliable hard termination, move PDF parsing to a **child process** (or a supervisor-owned process) and kill it with `SIGKILL` on timeout. Worker-thread `terminate()` cannot forcibly interrupt synchronous native code; process termination can.
   - Keep the same memory cap, input bytes, validation result and error contract.
3. **Process/worker registry**
   - Track active parse handles with an opaque id; expose an operator-safe count only.
   - On timeout, decrement the active upload slot only after the handle is detached/killed, or record a bounded “cleanup pending” state; never spawn unbounded replacements.
   - At startup/shutdown, reap stale handles if a supervisor is used.
4. **Reliable test/process guard**
   - Add an independent outer wall-clock guard in the test/tool harness (not an assertion change) that fails with a bounded “worker did not terminate” diagnostic if cleanup exceeds the deadline.
   - Run the upload validation suite with a bounded subprocess timeout and collect worker/process cleanup evidence.
   - Preserve all existing invalid/timeout assertions; do not convert hangs into skips or weaken expected errors.
5. **Observability**
   - Record timeout/cleanup durations and orphan counts without filenames/content; alert if orphan cleanup exceeds one interval.
6. **Rehearsal separation**
   - Diagnose and test in an isolated copy/worktree; do not start the demonstration server or touch accepted baselines.

## Acceptance criteria

- The timeout test settles within its configured deadline even when the worker ignores termination.
- A deliberately stuck parse cannot keep the suite alive indefinitely; the outer harness reports a bounded failure.
- No orphan worker/process remains after test completion; cleanup evidence is recorded.
- Existing invalid-PDF, encrypted, page-limit, memory-cap and trailing-byte assertions remain unchanged and pass.
- A full upload-validation run with a bounded timeout completes; repeated runs under load do not reproduce the multi-hour hang.
- Independent verification confirms the hard-kill path, no assertion weakening and no rehearsal-environment impact.

## Estimate

Diagnosis/documentation: complete. Implementation of child-process hard stop or bounded worker cleanup + tests: **4–8 h**; independent verification: **2–4 h**; full-suite stability confirmation: **2–4 h**. Exact choice between child process and worker-thread cleanup should be approved after this proposal; child process is recommended for reliable hard stop.
