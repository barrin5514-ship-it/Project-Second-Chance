# Live Myra website assistance, Phase 2 stage 2 - builder evidence (2026-12-09)

Branch `feature/live-myra-p2b-docs-2026-12-09`, based on stage 1 commit `aa66483`. This is **builder** evidence only. It is not independent verification (Codex) or review (Claude), and it is not owner approval or merge approval. No live provider call, no live session and no Anam Lab change was made; every test uses the mocked SDK and fictional pages. The owner steps for the persona are documented, not performed (`docs/planning/MYRA-ASSIST-PERSONA-OWNER-STEPS-2026-12-09.md`, stage 2 addendum).

This file is append-only. Later amendments go in a dated section below.

## What was built

All new logic is in new modules under `apps/web/src/myra/assist/`; shared files received small, append-style edits.

| Part | File | What it does |
|---|---|---|
| Document types | `documents.ts`, `stage2.ts` | `select_document_type` (tier 0). Three ids map to the three fictional samples the app already offers; the app clicks the existing "Open" button and reads back the opened type and that the journey moved past its start. |
| Field registry and validation | `forms.ts` | Allow-listed fields (`review.organization-name`, `review.case-number`, `review.court-name`, `employment.draft-response`), their pages, max length (200 / 4000), and fail-closed text validation (empty, over-length, control and bidi characters, newlines in single-line fields, SSN-like or card-like numbers, nine contiguous digits, and the words password, passcode, passwd, pin). |
| Propose then save | `stage2.ts`, `policy.ts`, `registerStage2Tools.ts` | `propose_field_value` puts the exact words on the existing Confirm change card and outlines the field; Confirm writes into the unsaved box and the app reads the box back (result `done`, "NOT saved"). `save_field_value` is a separate step with its own card (words read from the box), `expect` comparison, scoped click on the existing save button, and a read-back of the saved value. Both require guidance on (rejected otherwise) and are withdrawn if guidance goes off. |
| More buttons | `registry.ts`, page markup | `journey.next`, `journey.back`, `review.edit.<field>` (tier 0, read-back by `changed` / `appears` rules), read-back anchors `journey.step`, `docs.opened-type`, `review.field.*`, `review.input.*`, `employment.draft-*`. `review.save-correction` stays point-only. |
| Walkthroughs | `workflows.ts`, `WorkflowBar.tsx`, `useMyraAssist.ts` | Typed engine with three allow-listed flows. Each step is verified by the same executor; Myra cannot move past a wait step or an unverified step (a wait step becomes a Confirm card, or the person presses Next step). Stop button and Escape; progress in an always-mounted polite live region; state in memory, cleared on revoke, stop, sign-out, urgent, call end and unmount. |
| Page awareness | `usePageAwareness.ts` | While guidance is on, a debounced observer (plus navigation events) sends Myra one compact `addContext` message per distinct page: the section name, the journey step state and the registry ids available, with point/press tags. No page text, no personal data; deduplicated. |
| Panel wiring | `AnamMyraPanel.tsx` | Registers the seven tools, renders the `assist-card` Confirm card (exact words in a blockquote, localized notes), carries out confirmed cards through the executor, tells Myra the verified outcome, reports declined or withdrawn cards as `status: declined`, withdraws pending field, save and walkthrough cards when guidance goes off. |
| Tool JSON and owner doc | `tools.ts`, owner steps doc | Seven new tools plus the grown `highlight_control` / `press_control` enums, copied into a dated stage 2 addendum; the existing drift test now covers them. |

## Document type mapping (what the app actually has)

| Owner's category | Id | Existing sample |
|---|---|---|
| Court hearing notices | `court_hearing_notice` | demo kind `court-notice`, "Court Hearing Notice (Fictional)" |
| Employment notices | `employment_notice` | demo kind `employment-notice`, "Employment Pre-Adverse-Action Notice (Fictional)", and the signed-out "Use the sample notice" |
| Reentry documents | `reentry_document` | demo kind `appointment-notice`, "Reentry Appointment Notice (Fictional)" |

Gaps found, reported rather than papered over:

- The three samples are chosen only at step 1 of Document assistance, and only a signed-in demonstration account is offered the court and reentry samples. Signed out, only the employment sample exists; asking for the others returns an honest `rejected`.
- There is no document-type picker on the Review page: the opened document applies across Document assistance, Review and Action plan.
- There is no "reentry resources" page or workflow. The nearest surfaces are the static "Alex, reentry assistance" fixture on the dashboard home and Legal Support (which has no reentry topic). The `reentry_resources_walkthrough` therefore opens the appointment sample, walks the same document steps and then opens Legal Support; it does not claim more.
- The sample extraction has only organization name, case number, stated date and a pre-adverse marker. There is no court-name field in the sample, so `review.court-name` works only where a document supplies one (the tests use a stand-in page).
- Manual-entry fields have their own provenance and page flow and were deliberately not made fillable.
- The response draft has no manual save; the page autosaves after about 800 ms. `propose_field_value` for the draft returns the page's own save status, and `save_field_value` for the draft is rejected as `field_not_savable`.

## Tier policy (stage 2 additions)

- `select_document_type`, `journey.next`/`journey.back`, `review.edit.*`, walkthrough start/status/stop: tier 0 (run without a card only while guidance is on, otherwise the existing card).
- `propose_field_value`, `save_field_value`: tier 1 behaviour (always a card). Because they carry the person's words, they also require guidance on and are rejected otherwise, and a pending card is withdrawn when it goes off.
- `workflow_next` past a pause: a card, always. The person's own Next step button is the other way through.
- Declined cards are reported as `declined`; a stale card (generation or authorisation epoch changed) does nothing.

## Decisions to review

1. `select_document_type` is tier 0 as instructed, but the existing "Open" button stores a fictional sample document in the signed-in demo account. That is a mild tension with "anything that modifies records needs confirmation". If the owner wants a card there, change `decide()` for `select-document-type` to `CONFIRM`; one test line changes.
2. Filling is "confirm then write to the box, unsaved"; saving is a second Confirm. Myra's `done` for filling says "filled, not saved".
3. Nine contiguous digits are rejected (so a bare nine-digit case number cannot be proposed). This is fail-closed on purpose.
4. New neutral wait-step wording and the EN/ES strings for the bar and cards need owner wording review (`WORDING-ACCEPTANCE-LIST.md` was not edited).
5. `propose_draft_response` and `propose_review_correction` remain registered; `propose_field_value` is the preferred route and the owner steps say so.

## Deliberate changes to existing tests

- `registry.test.ts`: the stage 1 list "approves these controls, and only these, for pressing" now also lists `journey.next`, `journey.back` and the three `review.edit.*` controls. Reason: they are the new approved presses; the test still asserts the list is exact, so any other pressable control still fails it.
- `tools.test.ts`: the "lists all tools" expectation grew by the seven tools. The document-drift test is unchanged and now covers the stage 2 tools too, because it iterates over every tool in the code and requires its exact JSON in the owner steps document (the addendum). Without the addendum it failed; with it, it passes. Because it only requires that the exact text appears somewhere in the document, the stage 1 copies of the two grown tools remain as history and are superseded by the addendum.
- `liveJourneyActions.test.ts`: one test added for the new `assist-card` variant.
- No test was deleted or weakened.

## TDD record (honest)

- Behaviour tests were written first and failed for the intended reason for: forms validation, documents, policy decisions, workflows engine, tool registration, document-type selection, journey controls, field fill and save, and the panel tests (the panel test file failed 21 of 21 before the panel was wired).
- Not clean RED: the CRLF-normalisation test in `forms.test.ts` was added before its fix landed (the first attempt had a malformed regex, itself a compile-level error, not behaviour RED). `draftActions.test.tsx` was written after the draft code; it was checked by a mutation (forcing `saveStatus` to `saved` made the signed-out test fail; restored). The `liveJourneyActions` assist-card test was written after the code.
- A source-hygiene test caught raw bidi characters I had typed into `forms.ts` and `forms.test.ts` (the repo forbids them); both now use `\u` escapes and the test passes.

## Verification (builder, working tree; not independent)

- Baseline at the start of stage 2 (stage 1 tree): 12 assist test files, 191 tests passing in the assist folder.
- Full suite on the final tree (`npx vitest run`): **239 test files passed, 3614 tests passed, 0 failed** (exit 0). Stage 2 added new assist test files plus `AnamMyraPanel.stage2.test.tsx` (24 tests) and extended several existing ones.
- An earlier full run of the same tree showed one failure, `AnamMyraPanel.assist.test.tsx > registers the three assistance tools next to the existing ones`: that stage 1 test asserts the exact tool list, so it correctly failed once seven tools were added. It was updated deliberately (the list now includes the stage 2 tools and the test was renamed); this is one more deliberate change to an existing test, beyond those listed above. The second full run is clean.
- A source-hygiene test failed mid-way on raw bidi characters I had typed into source; fixed with unicode escapes (see the TDD record).
- `npm run typecheck`: 10 errors, all in `tests/e2e/accessibility.spec.ts` (the known axe typing noise, TS7006); 0 errors anywhere else.
- `npm run build`: fails at the root with the known esbuild temp-file error (`remove ...esbuild-...: Access is denied`). It is environmental, not caused by this change. `npx vite build --minify false --target esnext` in `apps/web` (output to a temp folder outside the repo) succeeds in about 1.5 s; the main chunk is 1,105 kB.
- `npm run check:publication`: no prohibited content found.
- Not run: Playwright or any browser test; any live or networked Anam call.

Commits on the branch: `b086bec` (modules checkpoint), `ff28e6f` (panel wiring), then the commit that holds this file.

## Limits

- No live session, so nothing here proves Myra's real model calls the tools correctly. The owner-steps checklist (S2-5) is the live test.
- No Playwright was run. The accessibility checks are jsdom ones: live region, no focus change, Escape, Spanish strings. Reduced motion needs no special case (the bar has no animation) and the outline keeps its stage 1 `still` rule.
- No human Spanish review of the new strings.
- The Spanish card text for new fields is generated from the registry labels; it has not been reviewed for tone.
- The page-awareness message is verified in jsdom with a mocked client; real timing under the live panel is untested.
- Stage 2 does not add any extraction, upload, or document-reading ability, and nothing here reads a document's text (R13 boundary preserved).
