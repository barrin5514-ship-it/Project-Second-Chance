# MYRA-L2 dashboard UI — browser spec, accessibility fixes, upgrade warning and unsupported state (builder evidence, 2026-11-30)

Builder: Claude Code (UI implementer). Branch `feature/myra-l2-dashboard-ui`, base `c0600601e3bf201a4049aab222104088740a96b4`.
This addendum follows `MYRA-L2-dashboard-ui-2026-11-30.md` and leaves that record unchanged.
Status: **UI-only and builder-verified only.** This is not integrated acceptance or end-to-end extraction, and the work has not been independently tested or reviewed. A builder does not certify its own work; Codex/Claude independent gates and owner approval are still required.

## Scope delivered

1. **Maintained Playwright spec.** The spec is `tests/e2e-ui/dashboard.spec.ts`, with config `playwright.ui.config.ts` and script `npm run test:e2e:ui`.
   - The config starts only the Vite dev server, on port 5183. It starts no API, has no runtime directory, no provider key and no owner data. The dashboard uses only the in-memory synthetic client.
   - The navigation test also fails on any off-origin or `/api` request.
   - Covered:
     - dashboard navigation: URL, `aria-current`, heading focus and back/popstate;
     - the skip link;
     - the narrow-screen menu toggle at 320 and 375 px;
     - document-review keyboard use and focus: run, correct, Escape-cancel, save, confirm, and the error tied to the input;
     - unique DOM ids;
     - no horizontal scrolling on every view at 320 and 375 px, including with the floating panel open;
     - the floating button never covering a focused control at 320, 375 and 1280 px;
     - opening and closing the floating panel by keyboard;
     - reduced motion: animations run under no-preference, and under `reduce` the animation is `none` and scroll behavior is `auto`;
     - the upgrade warning and the unsupported pending state.
2. **Accessibility fixes found by the spec.**
   - Focus was stolen on page load. Under React StrictMode (used by `main.tsx`), the first-render flag in `DashboardApp` and `EmploymentJourney` let the repeated mount effect focus the `h1`. The skip link was then not the first Tab stop. Both now compare against the previously focused view or step.
   - Focus was dropped to `<body>` after "Run the fictional review", "This is correct", Save and Cancel, because the pressed button unmounted. Focus now moves to the results heading after a user-initiated run. Within a field it returns to that field's edit button once the card is no longer busy.
   - Escape now cancels a correction.
   - Duplicate SVG gradient ids (`myra-bg`) appeared when several portraits were on the page. Each portrait now uses a `useId`-based id.
   - **The floating "Ask Myra" button overlapped focused controls (WCAG 2.4.11).** At 320 and 375 px, keyboard focus scrolled "Enter it yourself" under the fixed button. The fix is `:root:has(.dash .floating-assistant) { scroll-padding-bottom: 5.5rem; }`.
     - Mutation check: with the rule set to `0`, the 320 and 375 px overlap tests failed with `BUTTON "Enter it yourself"`. With the rule restored, they pass.
3. **Extractor-version upgrade warning (OD-3 / F-08), UI-only.** Components: `UpgradeNotice.tsx`, the `upgrade-invalidated` load kind, the `UpgradeInvalidationNotice` type and `acknowledgeUpgradeNotice` on the client interface.
   - In the `removal-pending` phase, the notice warns that the earlier results and N reviewed details *will be* removed. It says the original document is not changed and that nothing is removed or re-read until the user chooses. The only action is "Remove the earlier review and run it again", and the notice cannot be dismissed away.
   - In the `removed` phase, the notice says the review was removed and offers "Run the review again" and "Dismiss this notice".
   - Outdated values are never shown. The notice makes no claim about a server, automatic re-runs or cost.
4. **Unsupported document state (F-09, OWNER DECISION REQUIRED).** The state shows the withheld pages and a "Typing the details yourself" region with a **"Pending owner decision"** badge. The region says manual entry is not available, and there is no input and no save. The synthetic client refuses field updates on non-ready records.
   - The previous copy, "You can still type the details yourself once manual entry is connected", was removed.
   - Its unit-test assertion was replaced by stricter assertions: the pending label is present, and no textbox or "Enter it yourself"/save button exists. This follows F-09 and does not weaken a safety assertion.
5. **Fictional preview-state selector (review page, UI-only).** It is labeled "Fictional preview state (UI-only)" and offers Sample notice, After a reader update and No readable text. It appears only when the client mode is `ui-only-synthetic`.

No dependency was added, and no external AI, API, provider, real record or upload is involved.

## TDD evidence (commands run in this worktree)

### Playwright `npm run test:e2e:ui`

- **RED, first run: exit 1, 11 failed / 7 passed.**
  - Failures were caused by:
    - stolen or dropped focus (navigation heading, skip link, results heading, Escape);
    - duplicate ids;
    - the missing radios for the upgrade and unsupported states;
    - overlap at 320 and 375 px;
    - desktop traversal stopping early.
  - The reduced-motion failure was a test bug: it did not wait for the lazy dashboard.
- **Second run: 4 failed / 14 passed.**
  - The remaining failures were test-helper defects, fixed without weakening any assertion:
    - Tab was pressed before the lazy route rendered;
    - side-by-side cards produced identical traversal keys;
    - after a blur, the sequential-focus start point was mid-page.
  - The helper now starts at the skip link and tracks element identity.
- **GREEN: 18/18 passed, exit 0.** The final run was on the restored tree. Afterwards, no listener remained on port 5183.

### Vitest (dashboard files)

- RED: 22 failed / 42 passed, against stubs that exported the new types and functions. Every failure was an assertion or element-absent failure, not an import error.
- Tests that passed trivially against the stubs, recorded honestly:
  - "reader-updated re-runs only on request…" (the stub returned the sample client);
  - "does not move focus on mount by default".
- GREEN: 64/64.

## Verification runs (2026-11-30)

| Command | Result |
|---|---|
| `npx vitest run --project web` | exit 0, 26 files, **299 passed** (previous slice: 276) |
| `npx vitest run --project web apps/web/src/dashboard apps/web/src/foundation` | exit 0, 72 passed, 0 React act/warning lines |
| `npm test` (full, both projects) | **exit 0, 69 files, 1034 passed** in one run. The earlier load-sensitive engine containment failure did not recur here. One clean run does not show it is resolved; the engine owner still has to triage it. |
| `npm run typecheck` | exit 0 |
| `npm run build` | exit 0; the existing >500 kB chunk warning (provider SDK) remains |
| `npm run test:e2e:ui` | exit 0, 18 passed (Chromium 1.65.1, headless) |
| `node scripts/check-test-isolation.mjs` | passed; the existing API-starting configs are unchanged |
| `npm run check:publication` | exit 0 |
| `npm run test:publication` | 12/12 pass |

- History publication scans were not run, because nothing was pushed or published.
- The main `npm run test:e2e` suite (API-backed) was not run. No API, auth or route code changed.

## Risk and requirement links

- No False Hope / R17: no deadline, eligibility or outcome is produced, and dates are still labelled as not deadlines.
- R14: withheld pages are listed and never called empty. Unsupported records cannot be promoted to ready, and fields cannot be created.
- OD-3 / F-08 / A10: the UI surface and its pre-removal warning exist in the preview only. A10 acceptance itself (persisted notice, survives restart, startup purge) is **not** met. It is a server obligation.
- F-09 / A11: blocked on the owner. The UI is honest that manual entry is pending and does not offer it.
- WCAG 2.4.3 (focus order), 2.4.7 and 2.4.11 (focus not obscured), 1.4.10 (reflow at 320 CSS px) and 2.3.3 (reduced motion) were checked by browser tests in Chromium only. This is not an independent accessibility audit.

## Limitations

- UI-only. The upgrade notice's API shape, persistence, survival across restart, and acknowledge route are **UI proposals**. The contract fixes none of them.
- Contract §5.7 currently purges outdated rows at startup, before any read. Under that design the `removal-pending` phase cannot occur. Delivering F-08's "warn before deleting" requires a server design change, or a decision to show only the `removed` phase.
- The Playwright spec runs in Chromium only. No screen-reader testing or independent accessibility review was done.
- The fix uses `:has()` for scroll padding, which needs a modern browser. On engines without `:has()`, the overlap fix does not apply.
- The open floating panel can still cover page content while it is open. The user opens it and Escape closes it; it is not hidden on scroll.
- Corrections remain in memory only, and the assistant still gives pre-written answers.

## Integration needs

1. An owner or contract decision on the F-08 notice: its API shape (e.g. `latest` returning a notice), whether a pre-removal phase exists given the §5.7 startup purge, and an acknowledge route.
2. An owner decision on F-09 (a manual-assertion path, or authorized deferral). The UI copy changes only after that decision.
3. An `api`-mode client implementing `acknowledgeUpgradeNotice` and mapping a non-ready PATCH (409 `not-reviewable`) to `invalid`.
4. Independent Codex verification of this exact commit, including `npm run test:e2e:ui` in a clean workspace, and an actual Claude or independent accessibility review.
5. Optionally, add the UI spec to CI or coordinator task inventories. It needs no API isolation preflight, because it starts no API.
