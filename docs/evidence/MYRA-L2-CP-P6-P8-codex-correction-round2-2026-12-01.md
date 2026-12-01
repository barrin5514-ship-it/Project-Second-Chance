# CP-P6/P7/P8 — second Codex verification correction (2026-12-01)

Status: append-only correction evidence for Codex verification of `1d45eb6` (verdict CHANGES_REQUIRED; F1/F3/F6/real-engine addressed, F2 partial, F4 unresolved, F5 partial). Builder evidence only; fresh independent verification required. No owner acceptance.

## Codex findings on 1d45eb6

- F2 MEDIUM: a successful `reschedule()` could clear the only recovery retry while degradation remained true (reproduced with deterministic timer doubles).
- F4 HIGH: stale recovery-marker reclamation kept a check/unlink race; modeled concurrent recovery allowed both contenders to acquire.
- F5 HIGH: startup reconciliation failure retained routing/scheduler but reconciliation itself was never retried and startup degradation never cleared.
- F1/F3/F6 and real-engine assertions were verified addressed.

## Corrections (RED where behavioral)

- **F2:** scheduler `arm()` now performs a real maintenance sweep before clearing `degraded`; a merely readable deadline query cannot clear degradation. New RED test failed against the previous scheduler (`degraded: true` remained with no timer) and now passes. Scheduler suite 7/7.
- **F4:** replaced the marker-file lock with a SQLite transactional lock (`extractionProcessLock.ts`). Acquisition uses `BEGIN IMMEDIATE`, reads the owner row and replaces a dead owner inside the same serialized write transaction, so two contenders cannot both observe/replace a stale row. Lock tests now cover one-winner/release, stale-owner replacement, non-database fail-closed, and simultaneous acquirers resolving to exactly one winner (4/4).
- **F5:** startup `extractionStore.reconcile()` failure now schedules an operational retry (60 s); a successful retry clears startup degradation and reschedules the deadline scheduler; the timer is cleared on shutdown and on initialization failure. This is fail-closed recovery, not a retention allowance. Source-level verification only; no spawned production-server fault test.
- No product behavior outside these findings changed; the lock runtime artifact is now a SQLite database instead of a JSON file (still a local runtime lock, not a host security control).

## GREEN on this corrected tree

- Full maintained: **1093/1093 passed**, 438.59 s, exit 0.
- API: **859/859 passed**, 253.30 s, exit 0.
- Targeted scheduler/lock/config/source-hygiene after fixes: **20/20 passed**; typecheck PASS, build PASS, audits 0, publication safety/tests PASS, secret verification PASS.

## Remaining limits

- No spawned production-server startup fault/recovery test; F5 is source-level.
- Lock concurrency is enforced by SQLite's serialized write transaction and tested with simultaneous same-process connections; real OS-process contention was not launched.
- T-U-1..T-U-8 remains partial (ack 429 boundary, full HTTP multi-generation matrix, ack/expiry races, measured real-platform precision); no browser/owner acceptance.
- No fresh independent Codex verification or Claude review of this correction commit yet; all security/publication/integration/acceptance gates remain OPEN; CP-P9 preserved; CP-P10 later UI.
- No push, merge, deployment, real records, owner-runtime access or provider transmission; frozen `e6a4316` untouched.
