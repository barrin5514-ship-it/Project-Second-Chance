# MYRA-L2 CP-P6/P7/P8 — correction of Codex verification findings (2026-12-01)

Status: append-only correction evidence for the Codex exact-commit verification of `4866e8c` (verdict CHANGES_REQUIRED, findings F1–F6). Builder evidence only; a fresh independent verification of the corrected commit is still required. No owner acceptance.

## Codex verification context

- Exact commit verified: `4866e8c6677a4e24e1e67abda19108263a75ca8a`, clean isolated clone with real copied dependencies.
- Codex independently ran full maintained **1088/1088**, API **854/854**, typecheck/build/publication/secrets PASS, and reported the test counts/evidence claims were accurate. Verdict **CHANGES_REQUIRED**:
  - F1 HIGH: production composition omitted the extraction purge bridge and deletion-abort lifecycle hooks.
  - F2 HIGH: scheduler `state()`/`reschedule()` could throw and could clear an armed retry on deadline-query failure.
  - F3 MEDIUM: storage-degraded latest/context still failed closed when the cleanup sweep failed.
  - F4 HIGH: stale-lock recovery had a check/unlink race allowing two acquisitions.
  - F5 HIGH: a startup reconciliation failure discarded extraction routing/scheduling instead of retaining degraded disclosure/recovery.
  - F6 MEDIUM: acknowledgement storage failure returned 503 without the contract-required `Retry-After`.
  - Also: the real-engine integration test accepted `no-usable-text` and made ready-field/spans assertions conditional, exceeding the evidence claim.

## Corrections (each with RED where behavioral)

- **F1:** `initializePrivateStore` now accepts and passes the `extractions` purge bridge; `main.ts` supplies purge callbacks backed by the extraction store and shared abort-registry lifecycle hooks to the private router, and assigns the bridge immediately after extraction-store creation. Behavioral composition test added: deleting a document/case through `initializePrivateStore` invokes the provided purge hook.
- **F2:** scheduler now caches the known deadline, never queries storage from `state()`, catches deadline-query failures in `arm()/reschedule()` and preserves an operational retry. RED captured: 2 tests failed against the previous scheduler (state/reschedule threw, armed timer could be lost). GREEN: 7/7 scheduler tests.
- **F3:** latest/context now treat cleanup-sweep failure as degraded storage and continue serving only current-generation rows; mutations remain fail-closed. RED captured: test failed with latest 503 before correction. GREEN: route suite including degraded-cleanup-failure case.
- **F4:** stale-lock recovery now uses an exclusive recovery marker, re-reads the lock under the marker, and never unlinks a live replacement; stale recovery markers from dead recoverers are recovered. RED captured: live-marker serialization test failed against the previous lock. GREEN: lock 5/5.
- **F5:** startup `extractionStore.reconcile()` failure no longer discards routing/scheduler; the process keeps degraded capability, starts the scheduler (which discloses/retries storage failure) and mounts fail-closed routes. Source-inspection limitation remains (no spawned production-server fault test).
- **F6:** acknowledgement storage failure now sets `Retry-After: 60` with 503; test asserts the header.
- **Real-engine claim:** integration test now requires `status === 'ready'`, a page count, non-empty fields and at least one extracted field with a valid source page. Test passes on the production engine.
- **Evidence claims:** the storage-degraded claim now matches a real failing-cleanup test; the test-first RED/regression distinction remains explicit.

## GREEN on this corrected tree

- Full maintained: **1094/1094 passed**, 529.52 s, exit 0 (`npm test -- --no-cache --maxWorkers=1 --no-file-parallelism --testTimeout=30000`).
- API: **860/860 passed**, 399.33 s, exit 0.
- Targeted correction suites: **87/87 passed** (scheduler, lock, routes, config, integration, invalidation); typecheck PASS, build PASS, audits 0, publication safety/tests PASS, secret verification PASS.

## Remaining limits

- T-U-1..T-U-8 coverage is improved but still partial (ack 429 boundary, full HTTP multi-generation matrix, ack/expiry races, measured real-platform scheduling precision, spawned-server production fault tests); store/scheduler/unit coverage carries the core semantics.
- Lock recovery race is serialized by design and unit-tested with a live/stale marker; simultaneous OS-process contention was not launched.
- No fresh independent Codex verification or Claude review of this correction commit yet; all security/publication/integration/owner-acceptance gates remain OPEN; CP-P9 manual path preserved/unimplemented; CP-P10 later UI.
- No push, merge, deployment, real records, owner-runtime access or provider transmission. Frozen `e6a4316` untouched.
