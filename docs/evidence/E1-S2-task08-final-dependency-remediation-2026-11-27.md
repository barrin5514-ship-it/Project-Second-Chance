# E1-S2 Task 08 final dependency remediation — 2026-11-27

This is the corrective continuation of the earlier Task 08 assessment. Historical counts remain unchanged in the earlier report and addendum.

## Candidate evaluation

| Candidate | Full audit | Production audit | Maintained / API | Decision |
|---|---:|---:|---|---|
| Vitest 2.1.9 baseline | 6 (3 moderate, 1 high, 2 critical) | 0 | 417 / 243 | Compatible but criticals remain |
| **Vitest 4.1.12** | **0** | **0** | **417 / 243** | **Selected** |
| Vitest 5.1.2 | 0 | 0 | 43 maintained failures + 3 API failures | Rejected: major regressions |

Vitest 4.1.12 is supported with Node 26.13.0 and Vite 6.4.6. It removes the nested Vitest 5/Vite 5/tinypool tree without adopting Vitest 5.

## Regression classification and corrections

The Vitest 4 trial initially exposed test-infrastructure incompatibilities, not application regressions:

1. **Test-runner/environment config:** `environmentMatchGlobs` no longer selected jsdom for web tests, causing 40 UI failures. Replaced with explicit `test.projects` for server/node and web/jsdom, retaining `tests/setup.ts` in both.
2. **Test spy lifecycle:** a prior `validateUpload` spy remained active when the two-slot helper installed another, causing recursive spy calls and three server timeouts. The helper now restores mocks before installing its gate. The behavioral assertion still requires both uploads to enter validation and both return 201.
3. **Runner timing:** the gate wait was raised from 2s to 5s for the new runner. No assertion was weakened, skipped or deleted.

No application source change was required. All Tasks 01–07 behavior remains in the maintained/API/E2E suites.

## Final evidence

- Full maintained: **417/417, 36 files**
- API: **243/243, 21 files**
- Browser E2E: **56/56** (isolated runtime)
- Typecheck: **PASS**
- Production build: **PASS**
- Full audit: **0**
- Production-only audit: **0**
- Publication checks/history: **PASS**
- BGLAD checkpoint-integrity tests: **4/4**
- `git fsck --strict`: **PASS**

Raw zero-finding audit JSON is in `E1-S2-task08-audit-final-2026-11-27.json`; baseline/final counts are in this report. The historical 9-finding result and its critical attribution remain in the earlier report and dated addendum.

## Threat-model amendment

The dependency row in `docs/security/threat-model.md` now records the dated 2026-11-27 full-audit result and links this evidence. R09/R10 supply-chain risk remains a standing risk; an audit is point-in-time.
