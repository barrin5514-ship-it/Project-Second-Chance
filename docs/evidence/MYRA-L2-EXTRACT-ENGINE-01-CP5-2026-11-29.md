# MYRA-L2 extraction engine — CP-5 integration checkpoint (2026-11-29)

Status: builder checkpoint only. Independently unverified; Codex review outstanding.

## Changes

- Implemented the parent engine (`extractionEngine.ts`): pre-spawn contract checks, exact `MYI1` input frame, bounded `MYR1` result transport, child exit classification, confirmed-never-spawned path, timeout/abort control and exactly-once settlement.
- Implemented the contained child entrypoint (`extractionChild.mjs`): bounded stdin frame, local core call, single result frame, nonzero exit only for protocol/unexpected failures.
- Fixed the TypeScript non-null assertion in the input-mutation test; assertion semantics unchanged.
- CP-1 launcher fixes:
  - setup-failure cleanup now verifies termination before returning a confirmed code; otherwise returns out-of-set 20;
  - descendant condition is classified before memory condition;
  - launcher pin updated for the corrected script.
- Added containment evidence tests: effective launcher environment includes only the injected allow-list plus three non-secret PowerShell-added variables; control pipe is not visible as fd 3; setup faults produce no sentinel side effect; measured launcher+hello startup 783–825 ms.
- No full regression, persistence, API, UI, OCR or external service changes.

## Results

- Combined extraction targeted tests: **77 passed / 77**, 3 files.
- Typecheck: **0**.
- Production build: **0**.
- `npm audit`: **0 vulnerabilities**.
- Direct child probe: synthetic PDF extracted ready in ~691 ms.
- No launcher/test processes or open ports left.

## Known open findings

1. CP-1 B3 Add-Type temporary-artifact measurement is not cleanly attributable: a dedicated `TEMP` directory run produced no artifacts but the direct launcher exited 10 because it was not spawned with the required inherited-handle setup. A broader temp snapshot contained Node/Vitest compile cache, not launcher artifacts. This remains an evidence gap, not a claimed pass.
2. Upload-validator external-memory exposure remains OPEN.
3. Contract/owner confirmation of the narrowed standard-Type1-only subset remains outstanding.
4. Independent exact-commit testing and Codex review remain required.
