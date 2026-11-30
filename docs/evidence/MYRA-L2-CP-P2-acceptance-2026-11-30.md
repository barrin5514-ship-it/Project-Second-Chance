# MYRA-L2 CP-P2 acceptance and T-PS-6c root-cause closure — 2026-11-30

Checkpoint: `3cdf0f0bdd8f309b5a8b92dadc69c55d09b331d9` on `feature/myra-l2-persistence`.

## Root cause

Codex independently established that Node v26.13.0/libuv 1.52.1 encodes a completely empty spawn environment with one UTF-16 NUL, while Windows requires two NULs. The attempted descendant creation fails synchronously with `EINVAL` before the Job Object active-process-limit check; the fixture's catch exited 4, which the launcher correctly classified as child exit 13.

This was a **test-fixture environment defect**, not a containment escape, completion-port ordering defect, or launcher exit-classification defect. The launcher and its pin were not changed by this correction.

## Correction

Only `testFixtures/containment/descendant.mjs` now supplies one synthetic environment variable to the **attempted descendant spawn**. The guarded child's own environment remains empty; all assertions, limits and launcher behavior are unchanged.

## Verification

- Focused T-PS-6c local stress: **12/12** pass.
- Codex independent corrected focused stress: **30/30** pass.
- Codex native controls: valid double-NUL environment triggered quota error 1816 + limit notification 5/5; malformed environment error 87 without notification 5/5.
- Codex full: **981/981** on its corrected branch.
- Exact checkpoint `3cdf0f0` local:
  - maintained **986/986**, 66 files
  - API **752/752**
  - typecheck PASS
  - build PASS
  - audit 0
- Exact-commit Codex re-verification remains required.

## CP-P2 status

Claim/finalize/read/purge/parent-timeout/status-consistency tests pass; Codex independently verified the claim/document binding fix. This checkpoint is ready for exact independent acceptance; CP-P3 review store is present but not yet independently reviewed.
