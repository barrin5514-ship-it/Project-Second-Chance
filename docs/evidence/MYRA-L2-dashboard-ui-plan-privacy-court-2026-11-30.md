# MYRA-L2 dashboard UI — action plan, privacy controls and court-records guide (builder evidence, 2026-11-30)

Builder: Claude Code (UI owner). Branch `feature/myra-l2-dashboard-ui`. Base: WIP commit `4d5f05909f32faabf98b68536fa040367d4bcd04` ("wip(ui): preserve action plan, privacy and court guidance work"). That commit was preserved, unverified, after a usage limit. This record follows `MYRA-L2-dashboard-ui-browser-a11y-2026-11-30.md` and leaves that record unchanged.
Status: **UI-only and builder-verified only.** This is not integrated acceptance, and the work has not been independently tested or reviewed. Codex verification of the exact commit, an actual independent review and owner approval are still required.

## Scope

The WIP added three dashboard views and their unit tests. All three use only the in-memory synthetic client and fictional data:

- **Action plan** (`ActionPlan.tsx`, `planSteps.ts`):
  - Possible next steps are built from the in-page review.
  - Each step is labelled "From your review" or "General step".
  - Ticks stay on the page only and are never saved.
  - Manual entry is shown as "Pending owner decision" (F-09), with no checkbox, field or save control.
  - No step states a deadline, eligibility or outcome.
- **Privacy** (`PrivacyControls.tsx`):
  - AI sharing is shown as **Off**. There is no control to turn it on, and enabling it is "Pending owner decision".
  - The page lists what would be disclosed first, the refusal path and the revocation limit.
  - Stored-document deletion is marked "Not connected in this preview".
  - The only working control clears the in-page fictional review. It is offered only for the `ui-only-synthetic` client.
- **Court records help** (`CourtResources.tsx`, FR-26 guided official lookup):
  - This is guidance only: no search runs, nothing is fetched and nothing is saved.
  - It links to the two pages recorded as verified in `docs/research/E0-S2-court-access-matrix.md` (sources C1 and C6, checked 2026-11-23). The links open in a new tab with `rel="noopener noreferrer"`.
  - It shows no fee amounts and includes a name-match warning.

## Changes in this checkpoint

1. **Test-harness defect.** In `ActionPlan.test.tsx`, the mock `onNavigate` never called `preventDefault`, so jsdom printed `Error: Not implemented: navigation` during an otherwise passing run. The mock now takes over the click, as the real shell's `go()` does. No assertion changed.
2. **Typecheck failures in the WIP.** `npm run typecheck` exited 2 with 11 `noUncheckedIndexedAccess` errors:
   - 9 errors were in `planSteps.test.ts` and `ActionPlan.test.tsx`. They were fixed with non-null assertions, the idiom the file already used.
   - 2 errors were in `CourtResources.tsx` `formatChecked`, which now parses the ISO date directly. The existing "23 November 2026" assertion pins this behavior.
3. **Court heading structure (TDD).** The state cards (`h3`) sat in the outline under the "How to look yourself" `h2`. They are now grouped in an "Official court record pages" `h2` region.
4. **Court fee wording.** Georgia's "some providers charge fees" is now "some providers **may** charge fees". The only support is source C3 (PeachCourt terms), whose current applicability the matrix marks unconfirmed. The source comment now cites C3.
5. **Styles.** `dashboard.css` styles the plan steps (done and pending states, 2.75rem checkbox target), the privacy sections and the court cards. Before this, the new classes had no rules.
6. **Browser coverage.** `tests/e2e-ui/dashboard.spec.ts` changed as follows:
   - The 320/375 px no-horizontal-scroll loop now includes `/dashboard/action-plan`, `/dashboard/court-records` and `/dashboard/privacy`.
   - New tests cover:
     - the action plan following the in-page review, keyboard ticking, and nothing kept after a reload;
     - in-app navigation from a plan step;
     - court links being https in a new tab, with no textbox or searchbox and no off-origin or `/api` request;
     - privacy keeping AI sharing off with no control, and clearing the review by keyboard;
     - unique ids;
     - the floating button never covering a focused control on the three new views at 320, 375 and 1280 px.

## TDD and test evidence (honest status)

- **RED/GREEN for the WIP components is unavailable.** The WIP commit carries no RED evidence, and this session cannot reconstruct any. Its unit tests are recorded as existing tests that pass, not as test-driven.
- **Court heading, cycle 1.**
  - RED: `npx vitest run apps/web/src/dashboard/CourtResources.test.tsx` gave 1 failed / 6 passed. The error was `Unable to find an accessible element with the role "region" and name "Official court record pages"`, which is an assertion failure.
  - GREEN: the same command gave 7/7.
- **The new Playwright tests are verification tests written after the behavior. They are not TDD.**
  - First run: exit 1, 22 passed / 2 failed. Both failures were in my new focus-obscured test at 320 and 375 px: `Expected: > 3, Received: 3`.
  - The `obscured` assertion itself passed. The Privacy view, with the sidebar collapsed, has exactly three tab stops (Menu, Clear, Ask Myra); the screenshot was checked. The test's guessed floor was wrong.
  - The floor is now set per view (action plan ≥ 10, court ≥ 4, privacy ≥ 3), which raises the expectation for the action plan.
  - CSS was added after that run, and the rerun was green.

## Verification runs (2026-11-30, this worktree)

| Command | Result |
|---|---|
| `npx vitest run apps/web/src/dashboard` (WIP before changes) | exit 0, 12 files, 177 passed, with the jsdom navigation error printed |
| `npm run typecheck` (WIP before changes) | **exit 2, 11 errors** (see above) |
| `npm test` (full, both projects; before the typecheck fixes, after the harness and heading fixes) | exit 0, 75 files, **1148 passed** |
| `npx vitest run apps/web` (final) | exit 0, 32 files, **413 passed**, no navigation error |
| `npm run typecheck` (final) | exit 0 |
| `npm run build` (final) | exit 0; the existing >500 kB provider-SDK chunk warning remains |
| `PLAYWRIGHT_BROWSERS_PATH=<shared .bglad/browsers> npm run test:e2e:ui` (final) | exit 0, **24 passed** (Chromium, Playwright 1.65.1). Afterwards, no listener remained on port 5183. |
| `node scripts/check-test-isolation.mjs` | passed |
| `npm run check:publication` | exit 0 |
| `npm run test:publication` | 12/12 pass |

The full `npm test` was not repeated after the last edits, which were test-only type assertions and the `formatChecked` rewrite. The web project was re-run instead. History publication scans were not run, because nothing was pushed. The API-backed `npm run test:e2e` was not run, because no API, auth or route code changed.

## Risk and requirement links

- No False Hope / R17:
  - The action plan never states a deadline, eligibility or outcome. This is asserted in unit tests and with a browser text check.
  - The court guide states no fee amounts, deadlines or outcomes, and warns that a name match is not identity.
- FR-26: guided official lookup only. FR-21–25 (the fictional court search) and any live court integration are untouched.
- Consent-gated cloud AI: the UI shows sharing as Off and offers no way to enable it. Provider and consent wording remain an owner decision. **This is a UI statement, not a verified server control.**
- F-09: manual entry remains "Pending owner decision" in both the plan and the review.
- WCAG 2.4.3, 2.4.11 and 1.4.10 were checked for the new views in Chromium only. This is not an independent accessibility audit.

## Limitations and review notes

- Everything here is UI-only:
  - plan ticks, and the cleared or not-cleared state, exist only in page memory;
  - "Deleting stored documents" is not connected;
  - no server privacy control exists.
- The two court URLs were last checked on 2026-11-23, according to the research record. They were not re-fetched in this session.
- Review note, pre-existing and not changed here: after a correction, the review screen announces "Organization name saved." In the synthetic double this means saved in page memory only. The same card says "UI-only preview… Not connected to a server", and an existing browser test pins this text. A reviewer may want different wording before any API mode ships.
- Chromium only; no screen-reader testing was done.

## Integration needs

1. Independent Codex verification of the exact commit in a clean workspace, including `npm run test:e2e:ui`.
2. An actual independent review of the UI copy against No False Hope and the consent boundary.
3. Owner decisions that remain open: F-09 manual entry; the AI provider and consent wording; and stored-document deletion once persistence exists.
