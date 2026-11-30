# MYRA-L2 extraction wall budget — owner-approved 8,000 ms (2026-11-29)

Status: implementation checkpoint; independent final review pending.

## Owner decision

Raise the per-request extraction wall budget from 5,000 ms to 8,000 ms. Conditions retained: 256 MiB Job Object memory limit, all input/output/page/field/work bounds, process-wide concurrency guard, fail-closed behavior/outcome precedence, confirmed cleanup, no timeout bypass or deadline extension.

## Prospective TDD

1. Added `T-B1-9b the approved wall budget allows a 5.5 s extraction` using the **old** `ENGINE_LIMITS.wallTimeoutMs` (5,000 ms). RED: the fake child completed at 5.5 s but the engine returned `failed/timeout`; test failed.
2. Raised `ENGINE_LIMITS.wallTimeoutMs` to 8,000.
3. GREEN: the same test returns `ready`. Full sequential engine/transport/containment suite: **81/81**; typecheck PASS.

The timer still starts immediately before spawn and covers launcher startup, containment setup, extraction and frame delivery. No timer reset/extension path exists.

## Updated artifacts

- `apps/server/src/private/extractionLimits.mjs` — 8,000 ms.
- Engine contract operative wall/limit references.
- ADR-0005 dated budget decision; historical 5,000 ms measurements preserved.
- Risk register dated disposition; R13/R14/R16 remain OPEN for independent verification and persistence/API/UI work.
- Affected engine/containment test names and T-PS-5 bound.

## Verified on this checkpoint

- Sequential L2 targeted: **81/81** (3 files).
- Typecheck: exit 0.
- Source hygiene/canonical suites included in full later.
- No production API/persistence/UI changes.

## Remaining

- Full maintained/API/browser/session gates on the exact commit.
- Independent Claude/Codex review of the final checkpoint.
- Contract-test gaps identified by Claude (PDF.js safe option assertion, hostile action/no-exec fixture, continuous streaming, child-frame negatives, native Job/handle checks, real KILL_ON_JOB_CLOSE, orphan-PID), Add-Type artifact attribution, upload-validator memory exposure, persistence/API/UI.
