# PDF upload worker containment — child-process hard-stop evaluation (2026-12-03)

Status: evaluation/proposal only. No code change authorized or made by this document. Existing PDF fix at `468602a`/test determinism `39d6091`; independent Codex PASS for the regression correction but **residual HIGH remains OPEN**.

## Current design and residual risk

`validatePdfInWorker` now:
- parses PDF in a memory-capped worker thread;
- bounds Promise settlement with `boundedTerminate` (250 ms grace + `unref`);
- retains workers in the active registry until actual `exit`;
- caps tracked workers at 4 and rejects new validation with `unavailable` before spawning.

The registration capacity is bounded, but a worker stuck in synchronous native PDF parsing **cannot be force-killed** from JavaScript. It may remain unref'd and consume resources until admission capacity is exhausted. `unref` does not terminate the native work. This is the OPEN HIGH finding; the regression test correction does not close it.

## Options

| Option | Hard stop | Complexity | Risk |
|---|---|---|---|
| A. Keep worker + admission cap (current) | No | Already implemented | Stuck native work can exhaust capacity |
| B. Child process with `SIGKILL`/TerminateProcess | **Yes** | Moderate | New IPC/containment surface; must handle stdout bounds, crash, cleanup |
| C. Native addon / OS sandbox | Yes | High | New dependency/toolchain; not appropriate now |
| D. External service | Yes | High | Provider/infrastructure/deployment prohibited |

**Recommendation: Option B, a bounded child process for upload PDF validation**, while retaining the current worker implementation behind a temporary fallback until independently verified.

## Proposed child-process design

- Parent spawns `process.execPath` directly (no shell) with `--max-old-space-size=64`, a dedicated `pdfValidationChild.mjs`, `stdio: ['pipe','pipe','ignore']`, and a bounded input/output frame.
- Child reads the synthetic PDF bytes from stdin, parses with `pdf-lib`, writes one small JSON result (`pages`/invalid), and exits. It performs no network/file/record access beyond the input frame.
- Parent enforces the existing 3 s wall timeout and bounded output size. On timeout/error/exit:
  - `child.kill('SIGKILL')` (TerminateProcess on Windows) — OS-level hard stop;
  - do not wait indefinitely; settle with existing `PdfValidationError` semantics;
  - verify exit/kill result with a secondary bounded cleanup, record active-child count, and reject new work if active children exceed a small cap;
  - ensure no stdin/stdout handles keep the process alive.
- Keep all existing validation limits, error reasons, no-content-logging rules, tests and assertions unchanged.
- Remove the worker path only after the child path passes independent verification, including a deliberately stuck child; provide a feature flag/branch rollback for the classroom baseline.

## Acceptance tests

1. Normal valid PDF returns pages; malformed/encrypted/page-limit behavior unchanged.
2. Timeout test rejects within the configured bound even when the child ignores/never completes; parent issues hard kill.
3. A deliberately blocked child is terminated with `SIGKILL`; no child process remains (`Get-Process`/exit evidence), no ports/handles.
4. Admission cap rejects with the existing `unavailable` error instead of unbounded spawn.
5. Parent/child crash, EPIPE, oversized output, malformed child JSON and child exit-before-frame all fail closed with existing error mapping.
6. Existing upload route and timeout/cleanup tests pass; no assertion/timeout weakening.
7. Independent Codex verifies exact commit, process cleanup and no provider/real-data path.

## Estimate

- Child script + parent framing/hard kill: **4–8 h**
- Focused tests/timeout/cleanup: **2–4 h**
- Independent verification/corrections: **2–4 h**
- Rehearsal/baseline regression: **1–2 h**

Total **9–18 h**. This is production/robustness work; it is not a classroom feature and must not displace Friday’s accepted-baseline demonstration. Mandatory security remains separate; no provider/spend or real data.
