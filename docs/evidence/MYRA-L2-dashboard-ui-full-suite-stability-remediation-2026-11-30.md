# Dashboard lane — full-suite stability gate remediation (2026-11-30)

Dashboard checkpoint: `e6a4316ad0c84cb556738d0b8909494981c5f321` (owner-conditional acceptance for controlled UI-only synthetic testing; gates not waived).
Remediation commit: `acd3740c1631c8f3768361726d9c2ccb3ebf5bb4` (test-only, child of `e6a4316`; checkpoint object unchanged).

## Why this remediation exists

The accepted dashboard checkpoint predates the engine-lane T-PS-6c fixture correction. Independent failover verification of `e6a4316` observed the serialized full maintained suite at 1147/1148 with the pre-existing native-containment T-PS-6c flake (launcher exit 13 instead of 15 on a file byte-identical to its base). The engine lane root-caused this to a malformed empty-environment descendant spawn in the synthetic fixture and committed the test-only correction `6ede96e`; that correction was independently verified in a clean workspace (30/30 focused T-PS-6c, 82/82 focused engine/native, 969/969 full maintained) and recorded at `4623466`.

This commit ports exactly that verified fixture correction onto the dashboard lane. It does not move, amend or re-certify `e6a4316`; the accepted checkpoint remains frozen.

## Fidelity

- `git diff e6a4316..acd3740 --stat`: one file, the synthetic descendant fixture (+10/−3).
- The fixture blob is byte-identical to the engine-verified `6ede96e` blob (`ff474b0d26e1c858478174c881fbfef3fa3d9de6`) as checked by source inspection.
- Launcher, launcher SHA pin, production code, test assertions (T-PS-6c still expects launcher code 15), skip/retry configuration and the 8,000 ms budget are unchanged.

## Verification

- Builder clean-serial full maintained suite on `acd3740`: **1148/1148 passed**, 75 files, 393.88 s, exit 0 (`npm test -- --no-cache --maxWorkers=1 --no-file-parallelism --testTimeout=30000`).
- Independent clean-workspace failover verification (Claude Code; not Codex, not owner acceptance): results recorded in the completion amendment below.
- Browser/Playwright behavior is unchanged by this test-only commit; the earlier independent browser verification of the `e6a4316` UI change (27/27, RED proven on base) remains the relevant UI evidence.

## Completion amendment — independent clean-workspace verification

Date: 2026-11-30. Verifier: Claude Code under the owner-authorized failover (Codex unavailable). This is independent verification, not Codex verification, Claude review of the UI change, owner acceptance or merge approval.

The verifier used a new clean clone (`git clone --no-local` + detached checkout) of the dashboard branch at the exact commit `acd3740c1631c8f3768361726d9c2ccb3ebf5bb4`, directory name ending in `ProjectSecondChance`, dependencies reused by copy (no install, no package changes), one full-suite workload only, all steps sequential. The source worktree was not modified.

Verified facts and results:

- Diff `e6a4316..acd3740`: exactly one file, the synthetic descendant fixture (+10/−3). Fixture blob in `acd3740` is `ff474b0d26e1c858478174c881fbfef3fa3d9de6`, byte-identical to the engine-verified `6ede96e` blob; the `e6a4316` commit object is unchanged and is the sole parent.
- Launcher, launcher SHA pin, production code, test assertions (T-PS-6c still expects launcher code 15) and the 8,000 ms budget are unchanged (zero diff lines).
- Clean serialized full maintained suite: **1148/1148 passed**, 75 files, 396.49 s, exit 0, first and only attempt, no reruns.
- Focused T-PS-6c: **20/20 sequential runs passed**, each ~2.1–2.3 s; no failures.
- `typecheck`, `build`, `check:publication`, `verify:secrets`: all PASS; clone clean at the end; no test-keys or generated artifacts staged or needed.
- Earlier dashboard evidence remains historical: the previous serialized run was 1147/1148 because of the stale fixture, and the earlier UI-change verification of `e6a4316` (web 413/413, browser 27/27, RED proven on base) is unchanged.

Gate disposition: the **dashboard full-suite stability observation is closed for `acd3740`** (test-only remediation). `e6a4316` remains the owner-conditional accepted checkpoint and is not moved or amended. Codex exact-commit verification, security, publication-history, integration and owner-acceptance gates remain **OPEN**.

Verification limitations recorded by the verifier: a single full-suite sample plus 20 focused runs is strong evidence, not proof the race can never recur; other unrelated host workloads were present but this verifier started exactly one full-suite workload; dependencies were copied rather than freshly installed; Windows/Node v26.13.0 only; publication-history and Playwright gates were out of scope.


## Limits

- This closes only the **dashboard full-suite stability** observation caused by the stale fixture. It does not close Codex exact-commit verification, security, publication-history, integration or owner-acceptance gates.
- Test-only fixture change: no product behavior changes; no engine/provider call, real records, owner runtime, push, merge, deployment or publication occurred.
- The clean independent run used shared locked dependencies via junction, one full-suite workload at a time, Windows/Node v26.13.0 only.
