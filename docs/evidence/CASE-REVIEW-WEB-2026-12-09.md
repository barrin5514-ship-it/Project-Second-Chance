# Case Review web build (frontend) - evidence, 2026-12-09

Branch `feature/case-review-web-2026-12-09` (from `3caf081`), web only. Spec: `docs/planning/CASE-REVIEW-SPEC-2026-12-09.md` (API contract, report contents, interface section). The server is built separately; nothing under `apps/server` was touched. Fictional data only. No provider session, no network call to any external service, no spend, no push, no merge.

## Commits (scoped, explicit paths)

| Commit | Content |
|---|---|
| `8695ad6` | types, typed API client (+23 tests), fictional fixture and fake API |
| `47a4521` | correction rules (7), deterministic case Q&A (12), report approval gate (8) |
| `9337388` | Case Review screen, copy (EN/ES), CSS, tests (29 + 7) |
| `8dbebae` | dashboard route and tab, "Review the whole case" link, Myra Case Review tools (+ deliberate updates to list-pinning tests) |
| `a977e9c` | owner-steps guide addendum (exact JSON) |
| `1bd4529` | Playwright specs (written, not run) |

(The evidence file itself is committed after these.)

## What was built (where each spec item lives)

- Typed client `apps/web/src/caseReview/caseReviewApi.ts` (fetch, `credentials: same-origin`, `cache: no-store`, `x-csrf-token` from `accountClient.csrf()`, 15 s budget, closed error set, malformed reply = `unavailable`, an issue with no evidence is rejected, ids validated before any request).
- Screen `CaseReview.tsx` with sections Overview, Documents, Timeline, Concerns to review, Missing information, Report and Ask about this case; skip links; text badges (Allegation / Court finding / Confirmed / Uncertain) plus different border styles; "See the page" toggle showing document, page and the exact excerpt; "Correct this" with explicit Save and Escape to cancel; concerns labelled "Question for an attorney" with evidence and verified-source citations or exactly "No verified source is available in this app for this point."
- Ask box `askCase.ts`: deterministic keyword matching over the loaded case only (no model, no request); out-of-scope or advice questions get "I can't answer that from your documents." or the attorney referral line.
- Report flow `reportGate.ts` + `ReportSection.tsx`: Preview, read, Approve, Download. Download is disabled until the exact previewed digest is approved; a correction, a restore or a language change resets approval.
- Dashboard: nav entry and title, third document tab, `/dashboard/case-review`, and a "Review the whole case" link inside Document Assistance (shown when sample documents are loaded).
- Copy: every string has an English and a Spanish form (formal "usted"); scanned for forbidden language.
- Myra tools through the existing assist framework: `case_review_open` (always the Confirm change card), `case_review_status`, `case_go_to_event`, `case_highlight_evidence`, `case_explain_event`; control ids `case.timeline`, `case.event.<id>`, `case.evidence.<id>`, `case.report.preview`, `case.report.approve` (the last three of the fixed ids are point-only; `case.report.approve` is tier 1 and never pressable). Tools work only with assistance on; every `done` is read back from the page (`saved-state`, `page-read`, `element-highlighted`, `control-state`). The provider is told only counts, the report state and the app's own short neutral labels (a corrected event carries no label); never an excerpt, an explanation or anything typed.
- Owner steps: addendum CR-0..CR-6 in `docs/planning/MYRA-ASSIST-PERSONA-OWNER-STEPS-2026-12-09.md` with the exact JSON (drift test passes). It states plainly that attaching the tools in Anam Lab is an owner step, and that the written guide and the deterministic Q&A work without it.

## Test evidence (TDD)

Each behaviour below was written as a failing test first against a behaviour-less stub (not an import or compile error), then implemented. Counts are the first run (RED) and the run after implementation (GREEN).

| Behaviour | RED | GREEN |
|---|---|---|
| API client (`caseReviewApi.test.ts`) | 17 failed, 6 passed (23); stub threw `unavailable` | 23 passed |
| Correction rules | 7 failed (7) | 7 passed |
| Deterministic Q&A (`askCase.test.ts`) | 9 failed, 3 passed (12) | 12 passed (two intermediate failures fixed: numeric tokens must all match; threshold `ceil(words/3)`) |
| Report approval gate | 7 failed, 1 passed (8) | 8 passed |
| Case Review screen, 29 tests: EN/ES render from the fake API response, planted concerns with evidence, keyboard path, correction needs explicit Save, report cannot download before approval and approval resets on change, grounded Q&A, no network beyond the case fetch, no getUserMedia | 29 failed (29): `TestingLibraryElementError` / assertions against a stub that rendered nothing | 29 passed (one test-helper heading level was corrected after the first run; that was the test's mistake, not product behaviour) |
| Copy (`caseReviewCopy.test.ts`, 7) incl. forbidden-language scan over every en/es string | written after the copy existed, so no stub RED; mutation proof: injecting "violation" into the English copy made the scan fail (1 failed, 6 passed), reverted | 7 passed |
| Dashboard integration (5) | 5 failed (view unknown, tab and link absent) | 5 passed (3 intermediate failures: the tests used the path instead of `initialView`; corrected in the test) |
| Myra tool definitions, policy, registry, card text (`caseTools.test.ts`, 13) | 12 failed, 1 passed; stubs returned an empty tool list, policy ran everything, empty card text | 13 passed |
| Myra tool handlers against the real screen and real executor (`registerCaseTools.test.tsx`, 27): reject without assistance, open needs Confirm and creates nothing before it, only read-back results, neutral labels only, no provider/token request, no getUserMedia | 27 failed (27); handlers were absent, executor returned "Not built yet." | 26 passed, 1 failed (concern list needed an id on the concern; `ConcernItem` changed), then 27 passed |
| Panel integration (`AnamMyraPanel.caseReview.test.tsx`, 6): tool registration, Confirm card with note, rejected while assistance is off, decline reported to Myra, a Confirm that cannot be read back is reported as not done | **No RED**: written after the panel wiring existed (integration coverage, not test-first) | 6 passed |

Mutation-style checks beyond the copy scan were not run for the other suites.

### Existing tests changed deliberately (all list-pinning or enumerations, none weakened)

- `myra/assist/tools.test.ts`: the "lists all tools" order now ends with the five case tools.
- `myra/assist/registry.test.ts`: the pressable list now includes `docs.tab.case-review`.
- `myra/AnamMyraPanel.assist.test.tsx`: registered tool names now include the five case tools.
- `myra/liveJourneyActions.test.ts`: `LIVE_SECTIONS` keys now end with `case_review`.
- `myra/tour/script.test.ts`: the tour's stops must equal the sections minus `case_review`. Case Review is deliberately not a tour stop (it needs a stored case, so a tour must never open it). This was not asked for in the brief; flagging it for review.

### Commands and results (Windows, Git Bash, repo root of the worktree)

| Command | Result |
|---|---|
| Baseline before any change: `npx vitest run apps/web` | exit 0; 174 test files, 2758 tests passed |
| `npx vitest run apps/web` after the last commit of code (`8dbebae`; later commits only add a doc and a spec file) | exit 0; **184 test files, 2895 tests passed** (+10 files, +137 tests, matching the table: 23+7+12+8+7+29+5+13+27+6) |
| `npm run typecheck` | clean except the known baseline errors in `tests/e2e/accessibility.spec.ts`, which were ignored as instructed (no errors in any file I touched) |
| `npm run check:publication` | exit 0: "no prohibited content found" (run before the docs and spec commits) |

`npm run test:publication` was not run.

## Honest limitations

- **The Playwright specs in `tests/e2e/case-review.spec.ts` were not run.** They need the real server side of this feature (pack, open, report routes) and the e2e web server, which this build did not start. They are type-checked only as part of `npm run typecheck`. Their selectors follow the shipped copy but may need small adjustments on the first real run. They are not evidence of anything.
- No browser visual check: the 320 px layout, focus rings and reduced-motion behaviour are implemented in `caseReview.css` and the keyboard/aria behaviour is covered by jsdom tests, but the visual result was not looked at in a real browser.
- Not covered: a real PDF download (only the Blob path with a fake), real server error shapes beyond status mapping, the persistent Myra companion was not modified (only the assist tools and the Confirm card were extended).
- No live Anam session was started. The tool JSON is exact and drift-tested but has never been attached or exercised against the provider. That attachment is an owner step.
- `GET /api/case-review/pack` is in the contract but the screen does not need it (the open call returns the case id), so the client has no `pack()` method.
- The Document Assistance link appears only when sample documents are loaded; a signed-out visitor sees the Case Review page's own sign-in message.
- Panel integration tests (6) were written after the wiring, as noted above.

## Requests for the server builder (fields and shapes not fixed by the spec)

The client validates replies and treats anything else as `unavailable`, so these must match:

1. `overview`: `{ titleEn, titleEs, summaryEn, summaryEs }`.
2. `inventory[]`: `{ id, titleEn, titleEs, pages, documentType | null, caseNumber | null, courtName | null }`. `documentType` is one of `court-notice`, `court-order`, `charging-summary`, `employment-notice`, `appointment-notice` (anything else shows as "Other paper"). `id` equals the event `documentId`.
3. `missing[]`: `{ id, titleEn, titleEs, explanationEn, explanationEs }`.
4. `duplicates[]`: `{ documentIds: string[] }` (each group lists inventory ids).
5. `events[].corrected`: `null` when not corrected, otherwise `{ date?, label?, note?, correctedAt }`; the field must be present on every event.
6. Ids: case id `^[A-Za-z0-9_-]{8,64}$`, event id and issue id `^[A-Za-z0-9_.-]{1,64}$`; digest is 64 lowercase hex. Citation `officialUrl` must be `https:` or it is not shown.
7. Report preview `sections[]`: `{ id, title, lines: string[] }` in plain text (the screen shows `title` as a heading and each line as a paragraph).
8. `PUT .../events/:eventId` must return the whole event in the same shape (with `corrected` set); `DELETE .../correction` may return an empty body; `report/approve` may return an empty body.
9. Status mapping the client expects: 401/403 signed out, 404 not found, 409 case changed (also for a download with an unapproved or stale digest), 429 rate limited, 400/413/422 invalid; anything else is shown as unavailable. The client never displays server text.
10. `report.pdf` must be served as `application/pdf`; the client rejects any other type.
11. Concerns without a verified source must have `citations: []` and `citationStatus: 'none-available'`.

## Provenance

Scratch notes for the RED/GREEN numbers were kept in the session scratchpad while working; this file is the durable record. History is append-only: amend with a dated addendum rather than editing the table above.

## Addendum 2026-12-10: independent review rounds and corrections (append-only)

Commits on `feature/case-review-2026-12-09` after the web merge: `7c8ef7f`, `897ea77`, `199b8cd`, `230280f`, `83da923`,
`56dcb58`, `59e3ca7`, `b820171`, `bbe22a5`, `5e39aa4`. All figures below are from runs recorded in the BGLAD state
files and the overnight log; none is a claim about a later commit.

| Round | Commit | Codex | Claude review | Findings |
| --- | --- | --- | --- | --- |
| 1 | `199b8cd`-era | CHANGES_REQUIRED | not run | CR-01 (screen did not send the session reference), CR-02 to CR-04 |
| 2 | `199b8cd` | BLOCKED (time limit, no structured result) | not run | CR-05, CR-06 reproduced in Codex's log |
| 3 | `83da923` | 4,119 tests and typecheck passed; CHANGES_REQUIRED | not run | CR-07, CR-08 |
| 4 | `bbe22a5` | typecheck; 161 targeted and 1,497 broader tests passed; CHANGES_REQUIRED | ran: CHANGES_REQUIRED | CR-09, CR-10, CR-11 |
| 5 | `5e39aa4` | pending at time of writing | pending | |

Defect summary (all medium or lower, all test-first with the failure observed before the fix):
CR-01 client/server session-reference contract; CR-05/06 text the PDF could not print; CR-07 non-breaking spaces bypassed
ID/card checks; CR-08 PDF spacing differed from the approved preview; CR-09 separator variants (hyphen runs, dot, slash,
underscore) bypassed ID/card checks; CR-10 a single over-long word was split in the PDF; CR-11 English-only forbidden
wording scans (a verification gap: no Spanish copy was found to violate it).

Other corrections: minified production build failure (esbuild temp-file removal on Windows; vendor chunk split, `56dcb58`);
documents table not keyboard-reachable at 320 px (`59e3ca7`); Spanish status chip clipped in the minimised companion
(`b820171`, CSS only, verified in a real browser, no automated test possible in jsdom).

Limitations stated plainly: the Claude reviewer is the same model family as the author; Codex's full-suite run was
interrupted in round 4 (targeted and broader thread-pool runs passed, a full-suite PASS on `bbe22a5` is not claimed);
the timeline uses a reviewed fictional event index, not automatic extraction; F01 (provider-side 270 s limit) is an open
owner decision.
