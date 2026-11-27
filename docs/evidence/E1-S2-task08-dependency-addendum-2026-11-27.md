# Task 08 dependency assessment — dated addendum

Date: November 27, 2026. Append-only correction; the original Task 08 report remains unchanged.

## Critical-attribution correction

The original report’s practical discussion of the Vitest API/UI server understated/incorrectly attributed the critical rating. Per Claude’s independent review and the current audit output, the critical findings are associated with **tinypool** (and Vitest is rated critical through its vulnerable worker dependency), while the API/UI-server advisories are part of the moderate `@vitest/mocker`/Vitest family. The API-server argument must not be used to downgrade or accept the two criticals.

Owner disposition is still required. Do not describe either critical as resolved.

## Browser E2E after Playwright update

Playwright 1.65.1 browser binaries were installed and the full isolated browser suite was run on the updated dependency tree:

- **56 passed / 56**
- Chromium and narrow Chromium projects, isolated `test-results/e2e-runtime-*` storage
- No owner runtime used

## Threat-model reconciliation

`docs/security/threat-model.md` still records only the historical production-only audit. The open development-tool criticals and this Task 08 assessment are recorded here and in the Task 08 report; R09/R10 remain open. No automatic risk acceptance is claimed.

## Remaining status

- Full audit: **6 (3 moderate, 1 high, 2 critical)**, all development/test tooling.
- Production-only audit: **0**.
- Compatible updates are committed at `980a6c437ca30beea86cb53cf15e449e8429e5f1`.
- Vitest 5.1.2 was not adopted: audit-clearing but 43 maintained + 3 API regressions in the disposable trial.
- A patched Vitest 4.1.x trial is an additional owner-directed remediation option; it is unverified here.
- Task 08 remains **BLOCKED** pending owner risk acceptance or a separately verified major-version correction.
