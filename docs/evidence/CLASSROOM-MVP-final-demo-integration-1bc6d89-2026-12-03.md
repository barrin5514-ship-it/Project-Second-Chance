# Classroom demo final-integration checkpoint — UI refresh and sitewide simulated Myra

**Date:** 2026-12-03 (late evening)
**Checkpoint:** `1bc6d8926c6ca2b179452290a1e110480573e547` on `feature/myra-l2-dashboard-ui`
**Parent:** `70f2865` (previous independently verified UI checkpoint)
**Status:** builder-executed candidate; independent verification not yet recorded at the time this file was written; **no owner, teacher, classroom or production acceptance**.

This record is append-only. It does not change the earlier accepted baseline (`4c60089` backend / `4843b34` UI) or the frozen fallback (`e6a4316`).

## Owner request covered

The owner asked for final demo integration for the classroom demonstration on 2026-12-04, using two supplied images as **visual styling references only**, preserving the approved dashboard concept and existing functionality, and making Myra available throughout the application with mocked provider responses until live testing is authorized.

The owner's prompt states that no live Anam API calls or spending are authorized. The configured `.env` key was not read, printed, logged or committed.

## What was built

All changes are UI-only and synthetic-only. No backend route, provider call, database, key, credential, deployment, merge, push or publication was added.

- **Visual refresh of approved dashboard concept three, not a layout redesign**
  - Navy top bar and sidebar, warm cream canvas, restrained gold accents and pastel review/assistant cards.
  - Inline SVG navigation and card icons; scales-of-justice brand mark.
  - Myra hero keeps the existing heading/copy and walkthrough action; explanatory limitations remain visible.
  - Dashboard home now includes a fourth card linking to the existing in-page assistant. Grid becomes two columns on wide screens and one column on phones.
  - Shared palette applied to the account, private-case, foundation and Myra surfaces so the app is visually consistent.
- **Dashboard Myra assistant is now interactively simulated**
  - The existing pre-written quick answers and their safety copy are preserved.
  - Added a local question box and deterministic simulated conversation using the existing `createSimulatedConversationClient`.
  - The panel explicitly says replies are pre-scripted on this device and no AI service is connected.
  - A non-simulated provider result is refused rather than displayed under the simulated label.
  - Eligibility/deadline/outcome questions use the existing safe fallback.
- **Sitewide Myra helper**
  - Shared `MyraSitewideDock` mounted on `/`, `/account`, `/cases` and `/legal`; the dashboard keeps its own dashboard dock and `/myra` keeps its full page, so exactly one Myra control is visible per page.
  - Launcher and panel are keyboard accessible, close with Escape, return focus to the opener, and never auto-open or auto-activate a microphone.
  - The helper says it cannot see the case/documents and cannot contact an AI provider.
  - No typed text is sent anywhere; the component makes no provider/network request.
- **Myra page visual consistency**
  - `/myra` now has a constrained page container, readable form fields, visible local-simulation notes and consistent card styling.
  - Its existing consent/session behavior and the backend consent call were preserved; the route still uses the deterministic simulated conversation client.
- **Style-only work**
  - `MyraPage` received class-name and container styling changes; its state machine, consent logic, focus behavior and API client are unchanged.
  - `myraClient.ts` is unchanged from `70f2865`.

## Verification performed by the builder

Commands were run from the clean committed checkout unless noted.

| Check | Result |
|---|---|
| `npm test -- --no-cache` | **84 files, 1345/1345 passed**, exit 0 (173.59 s) |
| `npm run typecheck` | exit 0 |
| `npm run build` | exit 0; Vite production bundle built |
| `node node_modules/@playwright/test/cli.js test -c playwright.ui.config.ts` | **37/37 passed**, exit 0 (managed Vite on its configured test port 5183) |
| `npm run check:publication` | PASS (no prohibited content in tracked/untracked working files) |
| `npm run test:publication` | 12/12 passed |
| `npm run verify:secrets` | PASS (no credential leak patterns in tracked source) |

An earlier full-suite run while dev servers were active produced two known server-native/extraction timing flakes (`extractionNativeIndependent` native observer; 5,000 ms Helvetica test timeout). Both files passed on isolated rerun (118/118) and the clean full suite above passed. This is recorded as host-contention sensitivity, not a functional UI regression. No assertion or timeout was weakened.

## Integrated synthetic rehearsal (builder-executed)

The UI checkpoint was exercised against the existing L2 persistence backend HEAD `8661ec9` with an isolated temporary runtime, `PSC_E2E_NO_KEY=1` and `PSC_EXTRACTION_ENABLED=1`. No provider was contacted and no real record was used.

Rehearsed successfully with a fresh synthetic account and the synthetic employment-notice PDF:

1. Create/sign in at `/account`.
2. Create a fictional case at `/cases`.
3. Upload the synthetic PDF; encrypted-upload confirmation shown.
4. Open `/myra`; consent/session endpoints respond; choose **Conversation preview (simulated)**; ask a notice question and receive the pre-scripted reply with the synthetic-source label.
5. Open `/dashboard`; open **Ask Myra**; ask a question; receive the simulated reply.
6. Open `/dashboard/live`; the live local review loads the uploaded synthetic document and offers **Run the review**.

Screenshots were captured for visual review and presentation use (owner-evaluation output directory, not committed; contain synthetic data only).

## Honest limitations

- **Live Anam/avatar integration is not implemented and is BLOCKED.** The owner has not approved live testing, spending limits or session budgets. No live SDK call, token mint, microphone, voice or avatar stream was produced. The avatar remains a separate bounded Nuance prototype (`/mira`); it is not part of this candidate.
- Myra in this candidate is a **local deterministic text simulation**, not a live AI or live avatar. Replies come from a fixed local script; no RAG, case context or document context is read in the simulated chat.
- The sitewide helper is available on the listed pages, not as one uninterrupted conversation across every route. Navigating between full page roots clears its open/closed state.
- No full WCAG 2.2 AA audit, screen-reader audit or assistive-hardware test was performed. Automated browser checks cover keyboard focus, Escape, overlap, reduced motion and no horizontal overflow; visual contrast was reviewed manually, not formally measured.
- **TDD evidence gap, disclosed:** the new AssistantPanel and sitewide-dock behavior tests were written alongside/after the implementation in this session. No original RED test-first record exists for that new behavior. The tests pass and are behavior-sensitive, but this is not claimed as TDD history.
- Independent Codex/Claude verification is recorded separately when available; this builder record does not substitute for it.
- Owner/teacher completion, final classroom acceptance and the December 4 presentation remain owner responsibilities.

## Rollback

- Revert this checkpoint to parent `70f2865` on the feature branch.
- The accepted classroom baseline remains `4c60089` (backend) / `4843b34` (UI).
- The frozen UI-only fallback remains `e6a4316`.
- No merge, push, deploy or provider activation occurred.

## Contrast spot-check (builder calculation, 2026-12-03)

WCAG relative-luminance calculations for the refreshed palette (normal text target 4.5:1):

| Pair | Ratio |
|---|---|
| body `#14243b` on canvas `#f5f0e6` | 13.74:1 |
| body `#14243b` on surface `#fffdf8` | 15.36:1 |
| heading `#0f2440` on canvas | 13.73:1 |
| muted `#4b5a6e` on canvas | 6.19:1 |
| top-bar `#f8f4ea` on navy `#0f2440` | 14.20:1 |
| tagline `#c8d4e4` on navy | 10.39:1 |
| sidebar note `#b7c5d8` on navy | 8.90:1 |
| hero eyebrow `#e3bd78` on hero `#102946` | 8.28:1 |
| hero body `#e4ecf6` on hero | 12.35:1 |
| hero note `#b9c9dc` on hero | 8.72:1 |
| gold pill text `#6b4b12` on `#fdf1d8` | 7.10:1 |
| Myra note `#5a4315` on `#fdf1d8` | 8.34:1 |
| assistant note `#24453d` on `#eef6f2` | 9.58:1 |
| button label white on teal `#1f6a5a` | 6.43:1 |

These are calculations for declared colour pairs, not a full rendered-page audit. The existing browser checks still cover focus visibility, overlap, responsive overflow and reduced motion; no screen-reader or full WCAG claim is made.

## Independent Codex finding and correction — `444d5b9` (2026-12-03)

The BGLAD coordinator ran Codex against exact `1bc6d89` in an isolated worktree. Codex returned **CHANGES_REQUIRED** with:

- **F1 (medium):** typed questions/history could survive a same-page account change because the sitewide helper is mounted as a persistent sibling of the account page and did not subscribe to session-change signals.
- **F2 (medium):** the open sitewide panel could exceed a 320px viewport because the outer panel lacked `border-box` sizing while using `width: 100%` plus padding/border on mobile.
- **F3 (blocking, setup):** Codex could not run unit/build/browser checks because its sandbox denied writes through the shared `node_modules` junction (`EPERM` for Vite's `.vite-temp`); typecheck and publication checks passed, but no unit or browser assertions ran.

Corrections are committed as **`444d5b9ffd796e4c7fac429ef1e938170c2f5ee5`**:

- `AssistantPanel` now subscribes to the existing session-change signal, clears draft/topics/history/error and refuses an in-flight local reply when the sign-in session changes. Regression test added.
- The sitewide dock now applies `border-box` sizing to itself and its contents. A new Playwright test opens the dock on `/`, `/account`, `/cases` and `/legal` at 320px, checks viewport bounds, no horizontal overflow, Close focus and Escape/focus restoration.
- The verification environment was rebuilt with a real local `node_modules` directory containing package junctions, so Vite's temp files are written inside the isolated workspace instead of through an out-of-workspace junction. This is a verification-environment correction, not application code.

### Re-verification evidence at `444d5b9`

| Check | Result |
|---|---|
| `npm test -- --reporter=dot` | **84 files, 1346/1346 passed**, exit 0 (154.87 s) |
| `npm run typecheck` | exit 0 |
| `npm run build` | exit 0 |
| `npx playwright test -c playwright.ui.config.ts` | **41/41 passed**, exit 0 (49.5 s), including the four new 320px dock route checks |
| `npm run check:publication` / secrets | pending re-run in final re-verification |

Codex/Claude re-verification of the corrected checkpoint is required before this finding is recorded as closed. The earlier `1bc6d89` checkpoint remains historical and is superseded by `444d5b9` for the corrected candidate.

## Final independent verification — `0bf618a` (2026-12-03, late evening)

The corrected checkpoint **`0bf618af29d33d4a56d9e692b091e83d4bd983ef`** was independently verified by Codex via the BGLAD coordinator in an isolated clean worktree at branch `verify/demo-1bc6d89`, then reviewed by Claude Code.

### Codex result: PASS

- Clean exact branch/HEAD before and after all checks.
- `npm.cmd test -- --no-cache`: **84 files, 1349 tests passed**, exit 0.
- `npm.cmd run typecheck`: exit 0.
- `npm.cmd run build`: Vite 6.4.6 exit 0 (nonfatal chunk-size and mixed-import warnings).
- `cmd /c verify-ui.cmd`: **41/41 Chromium tests passed** (Playwright 1.65.1), including 320px dock bounds, Close focus, Escape and focus restoration on `/`, `/account`, `/cases` and `/legal`.
- `npm.cmd run check:publication`: exit 0.
- F1 regressions passed for unsent draft, selected topic, history, and late-reply suppression. F2 route checks passed. Source/tests confirm local simulated Myra with no helper/provider request or live-avatar claim.
- **Low setup finding SETUP-1:** all browser assertions completed, but automatic Vite teardown stalled; Codex validated the run-owned Vite PID/start time, stopped only that process, and Playwright then reported 41 passed/exit 0. This is an unattended-verifier setup limitation, not an application failure.
- Codex limitations: no original RED-before-implementation/refactor evidence; no source/tests modified to recreate it. No live provider, real records, credentials or `.env`; no commit/push/merge/deploy. Publication history not checked. Coordinator custom manifest hash not recomputed.

### Claude Code result: PASS

- Confirmed exact HEAD `0bf618a` and a clean working tree; branch name was taken from session context because its shell branch command was permission-denied.
- Reviewed `AssistantPanel`, `MyraSitewideDock`, `main.tsx` routing, `sessionSignal`, the simulated conversation client, dock CSS and new unit/Playwright tests. Found no security or privacy defect.
- Verified by source/tests: BroadcastChannel session-change clearing with generation guard; border-box viewport-bounded dock with 320px checks; local simulation with no fetch/XHR/WebSocket/sendBeacon; explicit no-provider/no-live-avatar copy; `/mira` remains opt-in only; dashboard still mounts the assistant in both existing places.
- Claude did **not** run tests; it relied on Codex’s reported results. It did not visually review the dashboard CSS refresh. It reported no findings that block acceptance.

### Residual notes (not blocking the synthetic demo)

- No RED/test-first evidence exists for the F1 correction or its `0bf618a` regressions; they are post-implementation tests, disclosed here and in the Codex limitations.
- Browser teardown in the isolated verifier needed PID-validated manual cleanup (SETUP-1). Builder runs and normal managed Playwright runs exited cleanly.
- `BroadcastChannel` is required for the same-page session-change clearing; where unsupported, the signal is a no-op (modern supported browsers provide it). This is a low-priority compatibility note, not a current demo defect.
- The sitewide dock unit test does not submit a question; no-network behavior on submit is covered at the AssistantPanel level. Optional coverage improvement, not a defect.
- Claude’s review was source-based; a rendered visual review of the CSS refresh remains builder-performed only.

This verification closes the **F1, F2 and F3 correction loop for the synthetic UI checkpoint**. It does **not** grant owner/teacher acceptance, production readiness, live avatar/provider authorization or acceptance of the separate backend/security workstreams.
