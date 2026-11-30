# T-PS-6c containment-test flake — blocker record (2026-11-30)

Status: **UNRESOLVED; blocks CP-P2 full-suite acceptance.** No waiver or acceptance claim.

## Observation

- Codex exact verification of persistence `f46016b` reproduced `T-PS-6c/T-C-5` failure: expected launcher code **15** (descendant attempted), actual **13** (child nonzero exit).
- Independent focused recheck reproduced the failure without a competing full suite: 2 failures / 5 runs of the focused test after diagnostics.
- API run did not reproduce it; full suites also had unrelated environment failures (clone directory-name assertion) that were corrected by relocating the clone.
- `descendant.mjs` stays alive for 20 s when run directly and is not exiting via its own timer in the observed 1.2 s failure window.

## Attempted diagnostics

- Fixture keep-alive extended from 5 s to 20 s: did not remove flake.
- Launcher post-child-exit completion-port drain extended from 50 ms to 1,000 ms: did not remove flake.
- Hash pin updated for the launcher change.
- No assertion weakened; no retry used to obtain a pass.

## Current state

- Persistence CP-P2 targeted crypto/migration/store: **22/22** independent recheck; finalization claim/document binding defect fixed and independently verified.
- Full maintained/API runs at `f46016b` are **not a PASS** because T-PS-6c is nondeterministic and the complete descendant cleanup/process census is not certified.
- Engine checkpoint remains conditionally accepted at `7fc6c64`; this persistence checkpoint is not accepted.
- Root cause not established: possible Windows Job Object active-process-limit notification race versus child termination/exit ordering. It needs a targeted native diagnosis before further persistence/API acceptance.

## Boundary

Synthetic-only; no real records, keys, push, merge, deployment or owner acceptance. R13/publication/process-census remain open.
