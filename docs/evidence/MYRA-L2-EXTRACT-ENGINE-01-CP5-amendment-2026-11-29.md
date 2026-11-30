# MYRA-L2 CP-5 / CP-1 amendment — 2026-11-29

Status: builder checkpoint evidence. Independent review remains required.

## Corrections after Codex review at c01392e

- Control channel is read from the child's `stdio[3]` (the real production shape), with the test fixture fallback preserved.
- stdin write/error paths no longer release the slot as launcher-unavailable: a defined PID enters the bounded termination/grace path; only a confirmed never-spawned process settles launcher-unavailable.
- Confirmed-never-spawned settlement destroys stdin/stdout/control streams and installs a control-pipe error handler.
- Result transport violations immediately request containment termination.
- Lifecycle precedence updated: forced kill ⇒ termination-unconfirmed; cancellation outranks timeout/child code; malformed transport outranks input mutation; resource/containment exit codes retain their definitive outcomes.
- Production `createExtractionEngine` / default `extractDocument` exports restored; test-only factory retained.
- Child suppresses all console/library noise so stdout carries exactly one frame.
- Test retry assertion now uses the same engine; launcher ADR records descendant-before-memory correction.
- Existing handle/sentinel/environment tests retained; T-PS-3b records the three non-secret PowerShell-added environment names.

## Verification

- `npx vitest run extractionTransport extractionContainment extractionEngine`: **77/77**, 3 files.
- Typecheck: exit 0.
- Build: exit 0.
- `npm audit`: 0 vulnerabilities.
- End-to-end Helvetica: ready in ~1.2 s; launcher+hello measurement ~790–825 ms.
- No ports/processes left.

## Open

- Add-Type transient artifact measurement/lifetime remains not independently attributable.
- Real forced-launcher-death/KILL_ON_JOB_CLOSE and native handle isolation remain independently unverified.
- CP-5 timer/semaphore starts after spawn, not at contract boundary.
- Upload-validator external-memory exposure is still OPEN.
- No persistence/API/UI; no full regression; no independent review of this exact commit yet.
