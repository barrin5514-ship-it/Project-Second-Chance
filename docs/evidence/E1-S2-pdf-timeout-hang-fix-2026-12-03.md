# PDF upload-validation timeout hang — bounded fix checkpoint (2026-12-03)

Status: builder fix implemented and tested. Independent verification pending. Diagnosis performed separately from the protected rehearsal runtime; no accepted baseline changed.

## Root cause

`validatePdfInWorker` awaited `worker.terminate()` in the timeout/error path. If the worker was blocked in synchronous/native PDF parsing, `terminate()` could remain unsettled forever, so the validation Promise (and the test) never settled. Test-runner timeouts cannot interrupt an unresolved native worker await.

## Fix

- Added `PDF_WORKER_TERMINATION_GRACE_MS = 250` and `boundedTerminate(worker, graceMs)`.
- Termination is now raced against a bounded timer. On `bounded`, the worker is `unref()`'d so it cannot keep the process alive; the validation Promise settles with the existing timeout/invalid error instead of hanging.
- Worker termination is still attempted normally; a normal acknowledgement returns `terminated`, rejection returns `failed`.
- Added an active-worker diagnostic set and `activePdfWorkerCount()`; workers are removed on exit/bounded cleanup.
- No assertions were weakened, no tests disabled, no error semantics changed.

## TDD evidence

- Added `pdfValidationBounded.test.ts` first. RED: all 3 tests failed with `not-implemented`.
- Implemented `boundedTerminate`; GREEN.
- Added regression asserting the parser worker count returns to zero after a bounded timeout.
- Targeted PDF/upload validation: **15/15**.
- Full maintained suite: **1205/1205**, 86 files; API **971/971**, 66 files; typecheck/build/current-publication/publication-tests/secrets/audit PASS.
- The prior hang did not reproduce in the full maintained suite after the fix.

## Limitations / follow-up

- This bounds Promise/process impact but does **not** forcibly kill a worker stuck inside synchronous native code; Node cannot force-kill a worker thread. It unrefs the thread so it cannot hold the process open, and removes it from the active diagnostic set. The stronger child-process `SIGKILL` hard stop remains a proposed follow-up if native hangs recur.
- No real-browser or production stress test was run; synthetic only.
- Independent verification is required; no assertion/timeout weakening was made.

## Estimate

Implementation/verification: within the proposed 4–8 h + 2–4 h range; this checkpoint is builder-verified.

## Independent verification of 1eab8d6 and corrections

Codex independent review of exact `1eab8d6` verified the bounded Promise fix (never-resolving terminate settled in ~276ms; 15/15 targeted; no hang) but returned CHANGES_REQUIRED:
- HIGH: bounded settlement released upload capacity while an unconfirmed terminated worker could continue consuming resources; unref does not kill work.
- MEDIUM: rejected terminate did not unref.
- MEDIUM: active-worker cleanup assertion measured bookkeeping, not actual exit.

Corrections:
- Active workers are now retained in the diagnostic registry until an actual `exit`; the finish path no longer clears the counter before exit.
- `boundedTerminate` unrefs on rejected termination.
- Added `PDF_MAX_ACTIVE_WORKERS = 4`; new validations fail closed with the existing `unavailable` error when the registry is at the cap, preventing unbounded replacements.
- Worker is created only after the cap check (no spawn-then-reject leak).
- Targeted PDF/upload tests **15/15**; typecheck PASS.

Residual limitation: this is not a child-process hard kill. A worker stuck in synchronous native code may remain unref'd and count against the cap until exit; no replacement can push past the cap. The stronger child-process `SIGKILL` design remains a proposed follow-up; no full-suite/independent re-verification of these corrections is claimed yet.
