# Live Myra website assistance, Phase 2 stage 1 — builder evidence (2026-12-09)

Branch `feature/live-myra-p2-actions-2026-12-09`, based on `ce7dce9`. This is **builder** evidence only. It is not independent verification (Codex) or review (Claude), and it is not owner approval or merge approval. No live provider call, no live session and no Anam Lab change was made; every test uses the mocked SDK and fictional pages.

## What was built

A small, typed, allow-listed framework in `apps/web/src/myra/assist/` plus localized edits to the live panel, so that Myra can guide a person around the site inside an authorised assistance session, and can never claim an action worked unless the app verified it.

| Part | File | What it does |
|---|---|---|
| Result type and guard | `types.ts`, `result.ts` | `ActionResult {status: done\|failed\|rejected\|needs_confirmation\|declined, action, detail, verifiedBy}`. `done` can only be built from an `Evidence` value produced after a read-back; `guardResult` downgrades any `done` without a verification label (or with an unknown status) to `failed`; `serializeResult` applies it to everything sent to Anam. |
| Registry and tier table | `registry.ts` | Stable ids (`data-myra-control="<id>"`) mapped to page rule, EN/ES label, tier, allowed actions and, for pressable controls, a read-back rule. `TIER_POLICY` documents the tiers in code. Lookup uses own-property checks only (no `__proto__`/`constructor`). `currentSection(path)` names the open section. |
| Policy | `policy.ts` | `decide(request, granted)` returns `run`, `confirm` or `reject`. The only place the tier policy is applied. |
| Authorization | `authorization.ts` | In-memory per-session switch state: `grant()` only when a live session allows it, `revoke(reason)`, `epoch()`, `subscribe()`. Reasons: user, stop, connection-closed, unmount, session-change, urgent. |
| DOM helpers | `dom.ts` | `findControl` compares the attribute text with a registered id (no selector is ever built from Myra's input), `isVisible`, `pageHeading`, `waitUntil`. |
| Pointing overlay | `highlight.ts`, `assist.css` | Data-attribute outline (double ring), scroll into view, never moves focus or adds tabindex; cleared after 6 s, on Escape, on shell/popstate page change and on an address change; `still` instead of `pulse` with reduced motion. |
| Executor | `executor.ts` | Applies the policy, then touches the page, and returns done only after a read-back (route + page heading; element present + visible + outlined; expanded/current/state read-back). Timeouts are `failed`. `expectNavigation()` verifies a navigation the person confirmed on the card. |
| Tool handlers | `registerAssistTools.ts`, `describe.ts` | Registers `highlight_control`, `press_control`, `get_page_state`; `tryAssistedNavigation` for `navigate_to_section`. Generation/stale guard (`isCurrent`), refuses to move the person on while a card waits, puts needs-confirmation requests on the existing Confirm change card. |
| Tool JSON | `tools.ts` | Enums are built from the registry. `allLiveTools()` = existing three + new three. A test fails if the owner document drifts from this JSON. |
| UI | `AssistToggle.tsx`, `useMyraAssist.ts` | Plain switch "Let Myra guide me around the site" (EN/ES in `en.ts`/`es.ts`), "Guidance on" badge, polite live region "Myra is pointing at: ...". |
| Panel edits | `AnamMyraPanel.tsx` | Hook + switch + notice + tool registration; revoke inside `clearToolHandlers` (stop, close, unmount, sign-in change) and in `stopMicrophone`/`onWrittenConcern` (urgent); card text for the two new action kinds; verified outcome messages to Myra (`addContext`) after Confirm; typed/spoken page requests skip the card only while guidance is on. |
| Page markup | dashboard, legal, review, plan, privacy, Myra pages | `data-myra-control` on a small initial set of existing elements. |

## Tier policy

- **Tier 0** (display-only, non-sensitive): runs without a card **only while guidance is on**; otherwise the existing confirm-first card. Navigate to a listed section, point at a listed control, press an approved read-only control, read the page.
- **Tier 1** (save, edit, submit, delete, mark done, copy/send, privacy/account/consent, upload): **always** the Confirm change card, even with guidance on. Pressing is the only thing that is tier-gated; pointing is display-only so it is tier 0 even for a save button.
- **Unlisted**: rejected before the page is touched. Unlisted includes every language, sign-in, account, consent, upload, send, copy and password control.

## Approved controls (explicit)

Pressable (`press_control`): `docs.tab.employment`, `docs.tab.review` (Tier 0, read back by `aria-current`); the 13 `legal.topic.<topic>` expanders (Tier 0, read back by opened state); `privacy.clear-preview` (**Tier 1**, always confirmed, read back by `privacy.clear-status` reading `cleared`).

Point-only (`highlight_control`): `nav.home`, `nav.documents`, `nav.action-plan`, `nav.court-records`, `nav.legal-support`, `nav.privacy`, `nav.settings`, `home.task-cards`, `review.read-aloud`, `review.save-correction`, `plan.step-list`, `myra.open-companion`, plus every pressable control. `privacy.clear-status` is a read-back anchor only.

The full table, generated from the registry, is in `docs/planning/MYRA-ASSIST-PERSONA-OWNER-STEPS-2026-12-09.md`.

## Decisions

1. **Sections.** `LIVE_SECTIONS` is unchanged (eight sections, `court_records` already present). `/account`, `/cases`, `/legal`, the dashboard Settings page and the language selector were **not** added: each needs an owner decision (sign-in/sign-out/delete-account, the private case list), and none is needed for stage 1. Stage 2 can add them with a test.
2. **Not granted means confirm first for every tool,** except `get_page_state`, which is rejected (`assistance_not_authorised`) because a confirm card for a read makes no sense and reading the page without authorisation would widen what the provider learns.
3. **Existing navigate reply kept.** While guidance is off `navigate_to_section` still answers `{"status":"awaiting_user_confirmation"}` as before (existing tests and the 2026-12-04 persona rely on it); the new tools answer `needs_confirmation`. The owner prompt text covers both.
4. **Highlight vs press tiers.** Pointing never changes anything, so a Tier 1 control (a save button) can be pointed at while guidance is on; Myra can never press it.
5. **No Tier 1 saves are pressable in stage 1.** Save/confirm buttons in document review and the action plan are point-only; the single Tier 1 press is clearing preview data, because it has a clean read-back. Stage 2 can add pressable saves only with a per-control read-back.
6. **Ambiguity fails closed.** A control id that appears twice in the page, is hidden, or is on another page is `failed`, never guessed.
7. **Moved-on protection.** If a Confirm change card (or an outside-step card) is waiting, assisted pointing, pressing and navigation are rejected, so a pending proposal is never orphaned.
8. **Messages to Myra** use the existing `addContext` path (`tellMyra`). That path informs her silently; it does not make her speak, so she reports an outcome on her next turn.

## Deliberate changes to existing tests

- `apps/web/src/shell/AppShell.test.tsx` ("routes a confirmed navigate_to_section action ..."): the assertion that Myra is told "It was applied in the application" now waits (`waitFor`) because that sentence is only sent after the app reads the new page back; previously it was sent immediately and unverified. A new assertion checks the verified detail. Reason: requirement C (no unverified claim). The previous wording is kept in the verified message, and an immediate "the app is checking" message is sent first.
- No other existing test was edited, weakened or removed.

## TDD record (honest)

Each module followed: stub or missing behaviour, tests written, run, observed failing, then implementation, then green. Notes on the quality of the RED evidence:

- `result`, `registry`, `policy`, `authorization`, `dom`, `highlight`, `executor`, `registerAssistTools`, `describe`, `AssistToggle`: tests were run against stub modules that exported the right names but wrong or empty behaviour; failures were assertion failures (for example 7/7, 24/26, 16/16, 11/12, 9/13, 9/15, 38/45, 24/27, 8/8). A few RED results are "not a function" for constructors that the stub did not yet provide; those are weaker than assertion RED and are reported as such.
- `tools` and the owner document: the tool-definition tests failed against an empty stub; the "copied exactly into the owner document" test stayed RED until the document existed.
- Panel integration (`AnamMyraPanel.assist.test.tsx`): 29/29 failed before the panel was wired (RED was the absence of the switch and tools, not a compile error). Two later behaviours (a typed page request opening without a card while guidance is on; verified confirm messages) were added test-first (1 failing, then green).
- `pageControls.test.tsx`: 7/9 failed before the attributes existed; the two that passed were vacuous (no controls, or an absent button) and are labelled so here.
- Mutation checks run once by hand and then reverted: removing the urgent revoke failed 2 panel tests; removing the stop-path revoke failed 2 panel tests.
- Defects the tests found in my own first attempt: the "Guidance on" badge inside the switch's label changed its accessible name (moved outside); two overlapping `act()` calls in a test broke later renders (test rewritten); a wrong label assumption in one executor assertion (test corrected, not weakened).

## Verification run

See the section appended at the end of this file for the final counts (written after the last run).

## Limits and open items

- **Not verified live.** Whether the saved persona emits these tool calls, whether Myra obeys the prompt rules, and whether Anam delivers the tool result when `awaitResult` is false for the older tools, are untested. The owner steps and checklist are in `docs/planning/MYRA-ASSIST-PERSONA-OWNER-STEPS-2026-12-09.md`.
- Playwright and real-browser behaviour (smooth scrolling, real focus rings, `prefers-reduced-motion` through the OS, `details`/`summary` activation in Chromium) were not run. jsdom cannot judge layout; visibility is decided from the hidden attribute, `aria-hidden`, computed display/visibility and closed `details`.
- The pointing outline is a double ring that was not contrast-measured in a browser.
- The Spanish strings have not had human translation review.
- Confirmed draft and review-correction actions keep their existing behaviour: the page component reports handled, and Myra is told "applied". They are not read back by the new executor (out of scope for stage 1).
- Navigation relies on the same route a confirmed card takes (`dispatchLiveAction`), so a dashboard changes view in place; a document-level reload (no shell) would end the page before any result could be returned.
- `npm run typecheck` reports errors only in `tests/e2e/accessibility.spec.ts` (missing `@axe-core/playwright` in this worktree's linked `node_modules`); none is in files touched here.

## Verification results (appended 2026-12-09, after the last code change)

Builder runs on the working tree equal to the final commit; not independent verification.

- `npx vitest run` (whole repository, exit 0): 230 test files passed, 3384 tests passed, 0 failed. This includes the new assist suites and the unchanged existing suites (AppShell, AnamMyraPanel, navigationRequest, dashboard, i18n).
- `npm run typecheck` (`tsc --noEmit`): 10 errors, all in `tests/e2e/accessibility.spec.ts` (missing `@axe-core/playwright`, because this worktree's `node_modules` is a junction to another worktree). No error in any file touched here.
- `npm run build`: **fails in this worktree for what looks like an environmental reason**, not a type or syntax error: `vite:esbuild-transpile ... esbuild-<hash>: Access is denied`. esbuild writes inputs over 1 MB to a temp file and then cannot delete it (the leftover temp files were about 1.05 MB; redirecting `TEMP` did not help). The baseline `ce7dce9` copy builds; adding this change's sources makes it fail, and restoring the baseline panel and i18n files made it pass again, so the added code probably pushes the main chunk across that 1 MB line. My padding experiments on the baseline did not reproduce it (padding is tree-shaken), so the cause is inferred, not proven. `npx vite build --minify false --target esnext` completed ("built in 2.75s"), so the sources bundle. Rerun `npm run build` on a clean checkout with its own `node_modules` (and a working temp directory); I did not claim it passing.
- Playwright was not run (brief).
- Late addition (test first, 1 failing then green): a typed page request such as "take me to my action plan" while guidance is on now opens the page without a card and Myra is told only the verified result; with another card already waiting it is not applied. Panel assist file: 34 tests, navigation-request file passes.
