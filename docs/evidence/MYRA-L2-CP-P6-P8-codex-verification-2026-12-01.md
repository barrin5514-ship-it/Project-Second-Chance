# MYRA-L2 CP-P6/P7/P8 — independent Codex verification PASS (2026-12-01)

Status: independent Codex exact-commit verification record. Codex verdict **PASS** for implementation/wiring/retention/acknowledgement on `d8b5c11`. This is not Claude review, not owner acceptance and not a closure of security/publication/integration/owner-acceptance gates.

## Verified commit

`d8b5c116b7a396a86325878d1a2bd0f9bf1d19a0` (parent `1d45eb6`), clean isolated clone with existing copied dependencies, clean before/after; diff `1d45eb6..d8b5c11` reviewed (six files). This is the third independent verification round: `4866e8c` → CHANGES_REQUIRED F1–F6; `1d45eb6` → CHANGES_REQUIRED F2/F4/F5; `d8b5c11` → **PASS, findings []**.

## Codex results (exact commands)

- Full maintained: **1093/1093 passed**, 71 files, 351.28 s, exit 0, one attempt.
- API: **859/859 passed**, 51 files, 273.73 s, exit 0, one attempt.
- typecheck PASS, build PASS (chunk-size warning only), `check:publication` PASS, `verify:secrets` PASS.
- Independent probes: scheduler recovery/degradation scenarios passed; startup reconciliation retry semantics passed with mocked dependencies; **eight synchronized two-process SQLite lock races each produced exactly one winner**, with persisted owner/release checked. A stricter lock-loser error-reason assertion failed (one loser reported `unavailable` instead of `held`); both are fail-closed and the diagnostic failure is preserved in Codex's record. One probe setup failed due a stale diagnostic DB; a fresh temp fixture passed.

## Prior findings

- F2 (scheduler recovery cleared degradation without a successful sweep): ADDRESSED — failed sweep preserves degraded+retry; successful reschedule sweeps, clears degradation, removes timer when no deadline remains.
- F4 (stale-lock recovery race): ADDRESSED — SQLite `BEGIN IMMEDIATE` transactional owner row replaced the marker protocol; independent real two-process races produced one winner each.
- F5 (startup reconcile failure had no recovery): ADDRESSED — operational 60 s retry; success clears startup degradation and reschedules; shutdown/init failure cancel the retry (mocked production startup, not a spawned server).
- F1/F3/F6 previously addressed, maintained suites rerun.

## Remaining limits (preserved)

- Production startup fault/recovery was exercised with mocked dependencies, not a spawned server with real storage faults.
- Committed lock test uses synchronous same-process acquisition; the independent verifier added actual process contention externally.
- T-U-1..T-U-8 remains partial (ack 429 boundary, full HTTP multi-generation matrix, ack/expiry races, measured real-platform precision).
- No browser acceptance, real-platform deadline precision measurement or publication-history scan; no owner acceptance.
- No push, merge, deployment, real records, owner runtime or provider access; frozen dashboard checkpoint `e6a4316` untouched.

## Still required

Claude independent review of the same commit; coordinator/owner acceptance and all existing security, publication, integration and dashboard gates remain OPEN. CP-P9 manual-assertion path remains preserved/unimplemented; CP-P10 is later UI.
