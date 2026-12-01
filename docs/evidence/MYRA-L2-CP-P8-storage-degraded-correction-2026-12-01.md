# CP-P8 correction — storage-degraded reads and fail-closed starts (2026-12-01)

Status: append-only correction evidence for `MYRA-L2-CP-P7-P8-wiring-scheduler-2026-12-01.md`. Builder evidence only; no independent verification or owner acceptance.

## Prospective RED

Added a route test before implementation: with a current ready extraction and `retentionDegraded()` true, capability must be `enabled:false/reason:"degraded"`, latest/context must continue serving only current-generation rows, new extraction starts must fail closed with `503 extraction-unavailable` + `Retry-After: 60`, and inactive/engine-degraded behavior must not change.

First run **failed behaviorally**: latest returned `503` instead of `200` because the existing `requireActive` gate blocked every read whenever capability was disabled by scheduler degradation.

## Correction

- `extractionRoutes.ts` now distinguishes retention-storage degradation from disabled/platform/engine degradation:
  - mutations (`extract`, `PATCH`, acknowledgement) return `503 extraction-unavailable` + `Retry-After: 60` when the scheduler reports storage failure and the feature is enabled;
  - latest/context use `requireReadable`, which keeps serving only current-generation rows during retention-storage degradation, but retains the previous `503 extraction-inactive` behavior for a disabled feature, unsupported platform or engine/cleanup degradation;
  - capability remains `enabled:false/reason:"degraded"` so no new starts are advertised.
- No engine/provider call is made by reads/context; outdated warnings/rows still follow deadline/sweep semantics.

## GREEN on this tree

- Full maintained: **1088/1088 passed**, 473.54 s, exit 0.
- API: **854/854 passed**, 368.17 s, exit 0.
- Targeted route suite including storage-degraded, inactive, engine-degraded and acknowledgement cases: **57/57 passed** (targeted selection 4/4).
- Typecheck PASS, build PASS, audits 0, publication safety/tests PASS, secret verification PASS.

## Remaining limits

- T-U-1..T-U-8 is still not exhaustively covered at route level (e.g. ack 429 boundary, multi-notice acknowledgement/expiry race, notice-without-data and data-without-notice repair through HTTP); store/scheduler units cover the core semantics.
- No independent Codex exact-commit verification or Claude review of CP-P7/P8 yet; implementation-level gates remain OPEN. CP-P9 manual path preserved/unimplemented; CP-P10 later UI.
- The single-process lock is a runtime-file lock, not a host security control. No push/merge/deploy/real data/provider transmission; frozen e6a4316 untouched.
