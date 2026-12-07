# Myra storyboard, onboarding and dashboard — evidence, 2026-12-06

Branch `feature/ui-myra-experience-2026-12-06`, based on `5e02d0f`. Local only: not pushed, not merged, and not yet in the integration build the owner views. Owner design references: `docs/presentation/design/approved-2026-12-06/`.

## Commits

| Commit | Content |
|---|---|
| `213c601` | Myra integrated on the dashboard, small video tile elsewhere, conversation on request |
| `89efcac` | Landing → account → dashboard, no "Where would you like to start?" screen, dashboard home, plainer wording |
| `cd3af8c` | Closed-mouth smile still, edited locally from a frame of Myra's existing intro video |
| `b64c809` | Corrections for the five findings of Codex's first review |
| `5565cce` | Corrections for Codex's two remaining findings; two stale browser tests updated |

## Status

| Item | Status |
|---|---|
| Integrated dashboard face, corner tile, same-session move between pages | IMPLEMENTED; browser-checked without a live session |
| New and returning user journeys to the dashboard | IMPLEMENTED; browser-checked |
| Dashboard home: path, cards, limits | PARTIAL: the path is fixed, it does not track progress |
| English and Spanish written strings for new screens | IMPLEMENTED |
| Live Myra conversation, spoken Spanish | NOT TESTED / BLOCKED: no provider request was made |
| Owner acceptance | Not given |

## Independent verification (Codex, read-only static review)

1. `cd3af8c`: CHANGES_REQUIRED, five findings (one high: an unresolved live-session warning could disappear).
2. `b64c809`: CHANGES_REQUIRED, three resolved, two partly: captions could cover microphone controls, and a warning could be clipped above the phone tile.
3. `5565cce`: PASS for the correction. Codex noted that `:has()` and nested CSS have no fallback for older browsers, that the new caption check places markup into the idle panel instead of running a session, and that the warning check exercises a start failure, not an unconfirmed teardown. Codex ran no tests or browsers.

These were run by hand. The BGLAD coordinator (`bglad/orchestrator.mjs`) was not run. Two corrective rounds were used.

## Test-first record for the last correction

- RED, real browser, before the fix: 6 of 8 new checks failed. Five were the defects (warning not below her face on desktop and dashboard, warning outside the phone tile, mute button not clickable on both tiles). The sixth was a fault in the new test (it clicked before Myra had docked), fixed before GREEN. The two dashboard caption checks passed before the fix, so they are regression guards, not RED evidence.
- GREEN: all 17 companion checks passed.

## Failures found along the way

- Browser suite on `b64c809`: two failures before the run was cut off by a user interruption; it never completed. Both were stale tests (a renamed "Back to home" link; the account link behind the phone menu).
- First full unit run on `5565cce` hit a 560-second command cap with no output. It is not counted as a result.

## Verification of `5565cce` in a separate clean worktree

Ports were changed for the browser run only (5173→5273, 3001→3101) so the check could not collide with another copy of the app. The browser test server has no provider key.

| Check on `5565cce` | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm test` | exit 0: 145 files, 1960 tests passed (1246 s) |
| `npm run build` | exit 0 (existing chunk-size warning) |
| `npm run test:e2e`, run 1 | exit 1: 105 passed, 4 skipped, 1 failed |
| The failed test alone, 5 repeats | 5 passed |
| `npm run test:e2e`, run 2 | exit 0: 106 passed, 4 skipped |
| `npm run check:publication` before the commit | no prohibited content |

The run 1 failure was in the setup of "a page restored from the back/forward cache shows no earlier result or phrase": a newly launched browser had not rendered the account page within 5 seconds, so the back/forward behaviour was not reached. It is recorded as intermittent, not as fixed. The 4 skips are desktop-only cases on the narrow project.

Before (`5e02d0f`) and after (`5565cce`) screenshots at 1440 px and 375 px, Spanish desktop screenshots and a page-transition recording were captured with no provider key and the token route blocked. No horizontal scrolling was measured on any captured screen.

## Known limitations

- Dashboard sidebar does not yet match the storyboard's item list.
- Not built: unified Document Assistance, drafting editor, expanded Legal Support navigator, saved-resources screen (its server routes are on `feature/backend-resources-2026-12-06`, `2e9c537`), progress tracking.
- Some demonstration wording remains (for example on the legal research page and the employment notice walkthrough).
- The unavailable-avatar message says "The text guide below", which is not true of the small tile.
- The expanded companion shows a second language selector.
- The legal page heading shows a white focus box.
