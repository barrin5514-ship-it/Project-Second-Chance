# Dashboard lane — independent Codex verification of `acd3740` (2026-11-30)

Status: independent Codex verification record. **Verdict CHANGES_REQUIRED — the dashboard full-suite stability gate for `acd3740` remains OPEN.** This is not owner acceptance or merge approval.

## Target

- Commit `acd3740c1631c8f3768361726d9c2ccb3ebf5bb4` (child of frozen checkpoint `e6a4316`), test-only T-PS-6c fixture port with evidence `cb5f548`.
- Clean isolated clone at the exact commit, real copied dependency tree (no installs/package changes), detached HEAD, clean before/after; source worktree not modified.
- Provenance independently confirmed: only the synthetic fixture changed; fixture blob `ff474b0d26e1c858478174c881fbfef3fa3d9de6` matches engine-verified `6ede96e`; frozen parent object unchanged; launcher/pin/production code/assertions/8,000 ms budget unchanged.

## Results (exact commands, one full-suite workload)

- `npm.cmd test -- --no-cache --maxWorkers=1 --no-file-parallelism --testTimeout=30000` (first and only attempt):
  **1147/1148 passed, 1 failed, 74/75 files, exit 1, 984 s suite / 978.5 s vitest.**
  Failure preserved: `apps/server/src/auth/passiveSessionCheck.test.ts:203` "ends the session at the absolute lifetime despite mixed activity" — `Test timed out in 30000ms`, reported test duration 361,148 ms / file 393,820 ms under severe host contention (host CPU saturated during an unrelated contract-review workload; no full-suite retry was performed).
- T-PS-6c focused: **20/20 passed**, 162 s total.
- `typecheck` PASS, `build` PASS, `check:publication` PASS, `verify:secrets` PASS.
- Final clone clean; no test-keys or artifacts staged.

## Disposition

- The required first-attempt 1148/1148 gate did **not** pass under Codex; the failure is recorded honestly and is not attributed to the fixture change. The gate remains OPEN.
- A clean-host, single-workload rerun is required before any stability-gate closure; one heavyweight workload at a time, no retry-to-pass.
- Builder evidence (1148/1148) and the earlier Claude failover clean-clone PASS remain historical observations; they do not substitute for this failed Codex exact-commit run.
- No push, merge, deployment, real records, owner runtime or provider transmission occurred. `e6a4316` remains frozen and owner-conditional accepted; this record does not change that status.
