# MYRA-L2 dashboard UI — Codex-requested fixes: assistant overlap and full-suite failures (builder evidence, 2026-11-30)

Builder: Claude Code (UI owner). Branch `feature/myra-l2-dashboard-ui`. Base: `085f6f0e2e3ba49eb262ced268358a9d0f7c14e6`. This record follows `MYRA-L2-dashboard-ui-plan-privacy-court-2026-11-30.md` and leaves that record and all earlier records unchanged.
Status: **UI-only and builder-verified only.** Codex verification of the exact commit, an actual independent review and owner approval are still required.

Codex's independent review required three things:

1. Stop the floating assistant from covering reading text on mobile and desktop, without breaking the keyboard and no-overlap guarantees.
2. Resolve the maintained full-suite failures, separating resource or timing problems from real defects, without weakening tests.
3. Rerun the full checks.

## Dependency inventory

- **Implementation:**
  - `apps/web/src/dashboard/DashboardApp.tsx`
  - `apps/web/src/dashboard/dashboard.css`
- **Tests and test configuration:**
  - `tests/e2e-ui/dashboard.spec.ts`
  - `apps/web/src/avatar/startFlow.integration.test.ts`
  - `vitest.config.ts`
- No new dependency. Vitest 4.1.12, Playwright 1.65.1, Chromium from the shared `.bglad/browsers` path.

## 1. Assistant covering reading text

**Root cause.** The "Ask Myra" button and its panel were `position: fixed` at the bottom-right of the viewport. `scroll-padding-bottom` only protected *focused* controls. While a page was scrolled, the button and the open panel were painted over paragraphs, list items and headings at every width.

**RED (assertion failure, not a missing selector).**

- New browser check `expectAssistantNeverCoversText` scrolls each page from top to bottom.
- At every step it measures each rendered line of text in `#dash-main` with Range client rects. It then checks those lines against the Ask Myra button and any open dialog.
- The opener is located by its text, not by its class, so the check ran against the unchanged UI. The check also fails if the opener is missing.
- It runs at 320, 375 and 1280 px, on five views plus the long review, with the panel both closed and open.
- `npx playwright test -c playwright.ui.config.ts -g "never covers reading text"` exited 1 with 3 failed. Examples:
  - 320 px: "Myra reads it on this device" and "No legal advice, eligibility decisions o…" were covered.
  - 375 px: "What this preview does not do" was covered.
  - 1280 px: "The clerk's office of the court that han…" was covered at the top of the page.

**Fix.**

- The assistant is now docked in its own grid row above `main` (`assist` area), on mobile (`'top' 'nav' 'assist' 'main'`) and desktop (`'nav top' 'nav assist' 'nav main'`). It is no longer fixed over the content.
- The button comes first. Opening the panel pushes the content down instead of overlaying it.
- The DOM order (topbar, nav, assistant, main) matches the visual order, so focus order is unchanged in meaning. The skip link still moves focus into `main`.
- Class names changed from `floating-*` to `assistant-dock-*`, and the component from `FloatingAssistant` to `AssistantDock`. The accessible names ("Ask Myra" button, "Ask Myra" dialog, "Close") and behavior are unchanged:
  - focus moves into the panel on open;
  - Escape and Close return focus to the opener;
  - `aria-expanded` and `aria-controls` are kept;
  - the dock is hidden on the dedicated assistant page.
- The `:root:has(.dash .floating-assistant) { scroll-padding-bottom }` rule and the extra 6rem bottom padding on `main` existed only to clear the fixed button. They were removed; nothing overlays `main` any more.
- A shared narrow-screen rule from the Mira prototype (`styles.css`, `button { width: 100% }`) stretched the dock's buttons once they were in flow. At 375 px this squeezed the panel heading to one letter per line, which I saw in a screenshot. `.dash .assistant-dock button { width: auto; }` restores their natural size. Screenshots of the review at 375 and 1280 px, closed and open, were inspected after this change.

**Guarantees kept or strengthened.**

- The existing focus-not-obscured walks (320, 375 and 1280 px; review, home, action plan, court and privacy) now select `.assistant-dock-button`.
- These walks previously treated a missing button as "no overlap", which would pass vacuously. A missing button now fails the walk.
- No assertion was relaxed.

**GREEN.** `npm run test:e2e:ui` exit 0, **27 passed**: the 24 earlier tests plus the 3 new ones.

## 2. Maintained full-suite failures

Every command ran in this worktree. Logs are outside the repository.

| Run | Result | Failures |
|---|---|---|
| Baseline `npx vitest run` at `085f6f0` (unchanged) | exit 1, **1 failed / 1147 passed** (75 files) | `extractionEngine.test.ts` T-B4-1: 50 pages returned `failed` |
| Same, with a temporary diagnostic print (reverted, never committed) | exit 1, **5 failed / 1143 passed** | All five were `reason: "wall"`: the 8,000 ms extraction wall timeout. The 50-page extraction took 7,946 ms. The failures were in `extractionEngine.test.ts` (4) and `extractionNativeIndependent.test.ts` (1). |
| `npx vitest run …extractionEngine.test.ts -t "T-B4-1"`, three times alone | 3 × 1 passed | — |

**Classification: resource/timing, not a product defect.**

- The real PowerShell Job Object launcher and extraction child must finish inside the approved 8,000 ms wall budget (commit `3653694`).
- Run in parallel with ~70 other test files, CPU contention pushed them past it.
- The same tests pass alone.
- The budget and every assertion are unchanged.

**Change (test scheduling only).**

- `vitest.config.ts` adds a `server-native` project for `extractionContainment.test.ts`, `extractionEngine.test.ts` and `extractionNativeIndependent.test.ts`.
- These files are excluded from `server` (default excludes kept). They run with `sequence.groupOrder: 1` (after `server` and `web`) and `fileParallelism: false`.
- This follows the earlier Codex native-test method (`--no-file-parallelism`).
- `npx vitest list` confirms nothing was dropped: server 653 + server-native 82 + web 413 = **1148**, the same as before.

**Second timing defect found in a later run.**

- `startFlow.integration.test.ts` "reports a connected conversation as active even after the token deadline" failed once with `expected false to be true`.
- `connection.ts` calls `tokens.markStarted` fire-and-forget after `connect()`. The test waited a fixed 25 ms (`settle()`) before asking the server, which loses the race under load.
- It passed 3/3 alone.
- The first check now uses `vi.waitFor` (5 s cap, 25 ms interval) for the same `active === true` assertion. The later "still active past the deadline" assertion and the provider-call count are unchanged.
- This is a test-harness fix. The Mira application code is unchanged.

**Runs after the changes.**

| Run | Result | Notes |
|---|---|---|
| `npm test` (after the scheduling change only) | exit 1, 3 failed / 1145 | All three were in `extractionEngine.test.ts` (wall, or the 8,000 ms budget assertion at 9,086 ms). The project then passed alone (below). |
| `npx vitest run --project server-native` | exit 0, **82 passed** | — |
| `npm test -- --reporter=verbose` | exit 1, 1 failed / 1147 | The only failure was the `startFlow` race above. Order was confirmed as server → web → server-native, and all 82 native tests passed (Helvetica 4,129 ms). |
| `npm test -- --reporter=verbose` (after all fixes) | exit 1, **9 failed / 1139** (6 files) | See the external-load note below. |
| `npm test -- --reporter=verbose` (after all fixes) | **exit 0, 75 files, 1148 passed** | 287.81 s. Order: server 653, web 413, server-native 82. Helvetica 3,966 ms. |

**External-load note (not hidden).**

- The 9-failure run happened while machine CPU was at 100%, with no test process of mine running (sampled with `typeperf`).
- The largest consumers were two `codex-windows-sandbox-setup` processes, Edge, SearchIndexer and Memory Compression.
- Every failure was a time budget in server code this checkpoint did not touch:
  - `pdfValidation.ts` worker `timeout`, which cascaded into upload 400s and an undefined `id` (`uploadValidation`, `privateHardening`, `privateRoutes`, `workerLifecycle`);
  - `shutdown.test.ts` "server did not become healthy" (a 10 s readiness wait);
  - `extractionContainment` T-PS-6c: launcher code 13 instead of 15, meaning the child exited before descendant detection.
- No test was retried to replace that result.
- The next full run on the same code was fully green.
- **On a loaded 8-CPU machine the maintained suite is still sensitive to wall-clock budgets.** I did not change those budgets.

## 3. Final verification (same working tree that is committed)

| Command | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npx vitest run --project web` | exit 0, 32 files, **413 passed** |
| `npm test -- --reporter=verbose` | exit 0, 75 files, **1148 passed** (one earlier run on this code: 9 failed under external load; see above) |
| `npm run build` | exit 0; the existing >500 kB chunk warning remains |
| `PLAYWRIGHT_BROWSERS_PATH=<shared .bglad/browsers> npm run test:e2e:ui` | exit 0, **27 passed** (Chromium, Playwright 1.65.1). Afterwards, no listener remained on port 5183. |
| `node scripts/check-test-isolation.mjs` | exit 0 |
| `npm run check:publication` | exit 0 |
| `npm run test:publication` | 12/12 pass |
| `npm run check:publication:history` | **exit 1**: `19c3e8ab5ca2:.probe-a7/out.txt: session-cookie` |
| `npm run test:publication:history` | 8/8 pass |

The history finding is pre-existing. Commit `19c3e8a` ("WIP UNVERIFIED: Claude A7 partial builder work", 2026-11-28) is on `wip/a7-claude-unverified`. It is **not** an ancestor of this branch, and earlier evidence records it. Nothing was pushed, and history was not rewritten.

## TDD status

- Assistant overlap: proper RED (3 assertion failures) → GREEN (27/27).
- Vitest scheduling and the `startFlow` wait are test-infrastructure and harness fixes. They are not TDD behavior cycles. Their evidence is the failing and passing runs above.

## Limitations

- This is a design change: the assistant no longer stays on screen while the page scrolls. It is reachable at the top of every view, above the heading, and from the "Myra assistant" page in the navigation.
- Chromium only. No screen-reader testing.
- Other tests in `startFlow.integration.test.ts` still use the fixed 25 ms `settle()`, for example the `false` check after Stop. None failed in these runs, so they were not changed without evidence.
- Full-suite stability depends on machine load (see the external-load note).
- Builder verification is on the working tree that is committed. Codex must verify the exact commit in a clean workspace.
- Synthetic-only and UI-only labels are unchanged. No API, provider, AI, court or real-record behavior was added.
