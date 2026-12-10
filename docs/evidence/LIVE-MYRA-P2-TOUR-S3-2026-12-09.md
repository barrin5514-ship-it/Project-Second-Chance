# Live Myra website tour, local driver and guided demo, Phase 2 stage 3 — builder evidence (2026-12-09)

Branch `feature/live-myra-p2c-tour-2026-12-09`, based on the stage 1 commit `aa66483`. This file is append-only. This is **builder** evidence only. It is not independent verification (Codex) or review (Claude), and it is not owner approval or merge approval. No live provider call, no network call, no live session, no Anam Lab change and no change to the saved persona was made; every test uses the mocked SDK, fake speech, fake timers and fictional pages. Nothing was pushed or merged.

## What was built

All new logic is in new modules under `apps/web/src/myra/tour/`; edits to shared files are small and append-only.

| Part | File | What it does |
|---|---|---|
| Tour script (data) | `script.ts` | Typed, allow-listed `TOURS`. A stop has a section (an existing `LIVE_SECTIONS` key or none), one registered control id, EN/ES title and narration built **only** from existing approved app copy (`dashboardHome.*`, `dashboardGuidance.*`, `dashboard.nav.*`, `companion.*`), and a seconds hint. `isTourId` uses an own-property check. A test requires every narration part to be an exact existing catalog string. |
| Controller | `controller.ts` | State machine (idle, running, paused) that runs each stop through the stage 1 executor: navigate (route and page heading read back), then point (control found, visible, outlined). A stop counts as shown, and Myra is told, only after that read-back. Any non-`done` result, a thrown error, or a lost authorization ends the whole tour with "The tour has stopped at stop N of M; no later stop was shown." Epoch counters discard stale async results; one tour at a time across the page; memory only. |
| Tools | `tourTools.ts` | `start_tour`, `tour_next`, `tour_stop`, `tour_status`, with EN and "En español:" descriptions and a `tour` enum built from the script. Registered like the stage 1 tools (generation guard, refuses while a card waits, results serialized through the verified-results guard). |
| Context to Myra | `context.ts` | Silent `addContext` text per verified stop ("narrate only this stop"), and short end messages. Nothing is sent for session-ended, urgent or replaced. |
| Intent | `tourIntent.ts` | EN/ES typed phrases: start tour, start demo, stop, next, back, pause, resume. Handles negation, a 120-character cap, and whole-text short words only. |
| Hook | `useTour.ts` | One controller per assist session. Escape on the document, urgent help, urgent words written in any guide and a sign-in change all end it (the last two revoke assistance), as does unmount. |
| Controls | `TourPanel.tsx`, `tour.css` | Start tour, Guided demo, Back, Pause or Resume, Next (or Finish), Stop, Escape; polite live region for progress; narration text; optional read-aloud (browser voice, labelled "not Myra"); `aria-disabled` at the bounds; never moves focus (except returning it to Start after the person's own Stop). |
| Written-guide driver | `LocalGuideDriver.tsx` | "Myra's written guide can show you around": its own switch (**Let the guide show me around**), Show me around, Take me to Legal Help, Guided demo, a typed box, and a confirm card when the switch is off. Uses only `useMyraAssist` + `useTour`: no Anam client, no microphone, no fetch. Mounted in `MyraCompanionHost`. |
| Strings | `en.ts`, `es.ts` | New `tour` block (UI, end messages, `local` driver text). EN/ES shapes are enforced by the `Messages` type. |
| Registry | `registry.ts`, `DashboardApp.tsx` | One added control, `myra.written-guide` (highlight only, tier 0), on the Myra assistant page, so the last site-tour stop has something to point at. |
| Owner steps | `docs/planning/MYRA-ASSIST-PERSONA-OWNER-STEPS-2026-12-09.md` | New section 6 with the exact JSON of the four tools, prompt additions, stops, a live checklist, limits and rollback. Section 1b and the section 4 table gained `myra.written-guide`. |

## The tours

**Start tour** (`site_tour`, 8 stops, Next each time): `dashboard` (home.task-cards), `document_review` (docs.tab.review), `employment_notice` (docs.tab.employment), `action_plan` (plan.step-list), `legal_support` (nav.legal-support), `court_records` (nav.court-records), `privacy` (nav.privacy), `myra` (myra.written-guide).

**Guided demo** (`guided_demo`, 7 stops, automatic advance, 240 seconds): intro 20 s, dashboard 30 s, document review 30 s + employment notice 60 s (document assistance, 90 s), action plan 45 s, legal support 30 s, wrap-up 25 s. Fictional data only. Next, Back, Pause and Stop still work during it.

## Tier policy

Unchanged from stage 1. Every tour step is tier 0 (navigate and highlight only), so with guidance on it needs no repeated confirmation; the tour cannot press, save, edit, send or delete anything. Without guidance, `start_tour` and the written guide's start buttons refuse (the written guide's typed page requests ask first on the card).

## Decisions

1. **Tour tools are additive.** The live panel registers four more tools; the stage 1 exact-list test was updated deliberately (see below).
2. **Guidance is required to start.** `start_tour` is rejected (`rejected`) when the switch is off, as is the written guide's Show me around.
3. **Failure ends the tour.** No retry, no skipping a failed stop.
4. **Ending reasons are separate** (completed, stopped, guidance-off, session-ended, urgent, failed, replaced) so the person and Myra are told the truth; session-ended, urgent and replaced tell Myra nothing, because the panel's own urgent message covers spoken words and typed words are never passed to the provider.
5. **Urgent text typed in the written guide** is never acted on: it opens urgent help, calls `reportWrittenConcern`, turns assistance off (so the tour ends) and forgets any waiting question.
6. **Asking for a page during a tour** stops the tour first, then opens that page.
7. **Minimising the companion** ends a written-guide tour (nothing carries on out of sight). A running written-guide tour keeps the companion open across page changes.
8. **No new provider contact** from the written guide, proven by tests that trap `fetch`, the SDK `createClient` and `getUserMedia`.
9. **Control for the last site stop.** `myra.written-guide` was added to the registry; the stage 1 doc and the existing drift test were updated together.

## Deliberate changes to existing tests

- `AnamMyraPanel.assist.test.tsx`: the exact list of registered tools now also contains `start_tour`, `tour_next`, `tour_status`, `tour_stop` (comment in the file). Reason: the panel registers four more tools.
- `assist/result.test.ts`: a tour-state verification test was appended (no assertion changed).
- The `tools.test.ts` drift test is unchanged; the owner doc's `highlight_control` JSON and table gained `myra.written-guide` so it still passes.
- No other existing test was edited, weakened or removed.

## TDD record (honest)

Each module followed: stub, tests written, run and observed failing, then implementation, then green.

- `script`, `controller`, `tourIntent`: RED against stubs. Some stub-phase passes were vacuous (empty arrays or null cases): script 4 of 9 passed, controller 4 of 38 passed, tourIntent 12 of 45 passed; the remaining failures were assertion failures (controller 34 of 38 failing by assertion).
- `tourTools`: RED was a `TypeError` (the stub registered nothing). `TourPanel`: RED was "element not found" (the stub rendered null). `LocalGuideDriver`: 21 of 21 failed by "element not found" against a stub that rendered null. `companionLocalGuide`: 1 of 1 failed by assertion. The owner-doc drift tests: 4 of 4 failed before section 6 existed.
- **Not observed RED:** the "minimised out of sight ends the tour" test was written together with its two-line implementation. I then confirmed it by mutation (disabling the effect failed that test) and restored the code.
- Mutation checks run by hand and then reverted (git status clean afterwards): (1) ignoring a non-`done` executor result failed multiple controller and panel tests (the first six listed by the run included the unverifiable-page, missing-section, unpointable-control and no-verification cases); (2) ignoring a revoke failed the guidance-off, urgent, written-urgent, sign-in-change, switch and spoken-urgent tests; (3) removing the not-authorised check on start failed the "does not start unless the person has turned guidance on" test.
- Defects the tests found in my own work: the first panel tour test hung on the 5 s read-back timeout under fake timers (test rewritten with an advancing helper); a stale "ended" message appeared at a new call (fixed with `controller.reset()`, with a test); a Spanish accent was stripped by normalisation in `tourIntent` (regex fixed); in the driver test my own flow clicked Stop after asking for a page, which by design ends the tour (test reordered, and a test added for that behaviour). A wrong Spanish assumption in one controller test was corrected, not weakened.
- Tests that are not behaviour tests: the owner-doc drift tests read the document against the code; they check consistency, not behaviour.

## Test coverage (where each requirement is checked)

| Requirement | Test file |
|---|---|
| Verification at every step; stop on a failed verification | `controller.test.ts`, `AnamMyraPanel.tour.test.tsx` |
| Stop on urgent concern (spoken, typed, from elsewhere) | `controller.test.ts`, `AnamMyraPanel.tour.test.tsx`, `LocalGuideDriver.test.tsx` |
| Revoke, Stop, sign-out, unmount clear state | `controller.test.ts`, `AnamMyraPanel.tour.test.tsx`, `LocalGuideDriver.test.tsx` |
| Escape and Stop | `TourPanel.test.tsx`, `controller.test.ts`, `LocalGuideDriver.test.tsx` |
| Back and Next bounds | `controller.test.ts`, `TourPanel.test.tsx` |
| Reduced motion | `TourPanel.test.tsx` (outline stands still through the stage 1 controller) |
| Zero fetch, SDK and microphone from the written guide | `LocalGuideDriver.test.tsx` |
| EN/ES strings and intents | `script.test.ts`, `tourIntent.test.ts`, `TourPanel.test.tsx`, `LocalGuideDriver.test.tsx` |
| Tool JSON equals the owner document | `tourTools.test.ts`, `assist/tools.test.ts` |
| Written guide present in the companion, no avatar request | `companionLocalGuide.test.tsx` |

## Limits and open items

- **Not verified live.** Whether the saved persona emits the tour tool calls and obeys the prompt in section 6.4 of the owner doc is untested. Owner steps and a checklist are in that section.
- **Call caps.** A live call is capped at 150 seconds and ends after 60 seconds of silence, so the four-minute demo cannot finish inside one call; the written guide has no such cap and is the presentation route and the fallback.
- **Escape.** When focus is elsewhere inside Myra's companion, Escape may stop the tour and also minimise the companion.
- **No real browser.** Playwright, real focus rings, real reduced-motion, screen-reader behaviour and the actual look of the written guide panel inside the companion were not checked. jsdom cannot judge layout.
- **Spanish** has not had human translation review.
- **Stage 2.** Document assistance in the demo is the existing review and employment pages and their tabs; it does not open any stage 2 flow.
- **Read-aloud** uses the browser's own voice only and was tested with a fake.

## Verification results (appended 2026-12-09, after the last code change)

Builder runs on the working tree equal to the commit before this file's final commit (only evidence text changed afterwards); not independent verification.

- `npx vitest run` (whole repository, exit 0): 239 test files passed, 3591 tests passed, 0 failed (902 s).
- `npm run typecheck`: 10 errors, all in `tests/e2e/accessibility.spec.ts` (known baseline, missing `@axe-core/playwright`). None in any file touched here.
- `npm run build`: **fails for the known environmental reason**: `vite:esbuild-transpile ... esbuild-<hash>: Access is denied` when removing a temp file. Not a type or syntax error. `npx vite build --minify false --target esnext` (apps/web, output outside the repository) completed ("built in 2.08s"), so the sources bundle. Not claimed as a passing `npm run build`.
- `npm run check:publication`: no prohibited content found.
- Playwright was not run (brief). No live Anam call and no network call was made.
