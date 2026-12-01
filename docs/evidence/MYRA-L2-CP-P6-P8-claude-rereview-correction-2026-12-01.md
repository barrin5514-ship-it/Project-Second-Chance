# CP-P6/P7/P8 — Claude re-review corrections CL-R1..CL-R3 (2026-12-01)

Status: append-only correction evidence for Claude's re-review of `977cf10`/`331668b` (verdict CHANGES_REQUIRED; CL-1..CL-7 otherwise closed). Builder evidence only; fresh Claude re-review and Codex exact-commit verification of the final snapshot remain required. No owner acceptance.

## Claude re-review context

Claude closed CL-1, CL-2, CL-3, CL-4 and CL-7 (CL-5/CL-6 partially), and raised three low findings:

- **CL-R1:** single-process lock did not cover the whole live-private-store lifetime: it was released when extraction wiring failed while private uploads/reads stayed live, and shutdown released it before private-store reconciliation. A second process could then reconcile and delete an in-flight upload / pending state.
- **CL-R2:** no test isolated the new `sweepDegraded` state (the existing failure test also set `retentionDegraded`).
- **CL-R3:** the CL-7 extractor-version rollback guard had no behavior test.

## Corrections

- **CL-R1:** on partial extraction-wiring failure the lock is now retained while the private store remains live; it is released only when private storage itself failed. Shutdown now runs private-store reconciliation **before** releasing the lock. Source-hygiene regression asserts both orderings. This is a local runtime-file/SQLite lock, not a host security control; PID-reuse liveness remains a documented fail-closed limitation.
- **CL-R2:** added a route regression with `retentionDegraded=false` and a failing sweep only: a read records sweep degradation, capability becomes `enabled:false/degraded`, extraction starts fail closed with `503 extraction-unavailable` + `Retry-After: 60` and zero reservations, reads remain available, and a successful subsequent sweep restores capability.
- **CL-R3:** added store regressions for a stale notice whose `old_version` equals the current extractor version: acknowledgement and expiry sweep remove the notice but preserve current-generation rows, with `removedExtractions: 0`.

## Gates

- Full maintained: **1101/1101 passed**, 321.11 s, exit 0.
- API: **867/867 passed**, 254.90 s, exit 0.
- Typecheck PASS, build PASS, audits 0, publication safety/tests PASS, secret verification PASS.
- Targeted CL-R tests: source hygiene 2/2, invalidation 11 tests selected 2/2, routes sweep-degraded test PASS.

## Remaining

- Fresh Claude re-review of the final correction commit; Codex exact-commit verification of the final committed snapshot (its prior PASS was on `d8b5c11`, before the Claude-driven corrections) and re-run of full/API on that exact snapshot are required before treating the checkpoint as independently verified.
- T-U-1..T-U-8 remains partial (multi-generation HTTP races, measured long-run precision, browser UI warning CP-P10); dashboard full-suite gate remains open separately; no owner acceptance.
- No push, merge, deployment, real records, owner runtime or provider access; frozen `e6a4316` untouched.
