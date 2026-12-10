# Owner-reported regressions — December 10, 2026

Reported by the owner from two screen recordings (12:15 and 12:33). Fictional data only. No live
provider session was started.

## 1. "The landing page and approved dashboard are missing"

- The preview on 5273 was running the latest reviewed commit (`775c797`). `/` served the landing
  page and matched the approved December 4 screenshot. This was not a wrong branch, old build or
  routing fault.
- The dashboard design supplied on December 10 (Talk with Myra, Type a message, next-step cards)
  was not found in Git history or any worktree. The dashboard in place followed the December 6
  mockup. This change builds the new layout on existing functions; it is not a restored commit.
- Once on the dashboard there was no link back to `/`. The header name is now that link.

Not matched from the December 10 mockup: sidebar labels, the notification bell, the account menu,
video volume/caption/settings/full-screen buttons and "Exit". Each would be a new feature or a
control that does nothing.

## 2. The response draft box moves

Cause: the box had no styling. It was a 168 px browser-default text area inside an inline label,
resizable in both directions. Measured on `775c797` at 1536 px: widening it moved it from
(375, 288) to (272, 313), and at 900 px it ran 140 px past its column. Words added by Myra also
sent the cursor to the end and could scroll the page.

Fix: under its label, column width up to 34rem, height-only resize; cursor, selection and box
scroll are kept when Myra adds words, and focusing no longer scrolls the page.

## Tests

Observed failing before each change, then passing:

- `apps/web/src/shell/approvedDashboard.test.tsx` — 7 tests (first RED run was invalid because the
  helper accepted the loading screen; repeated with the change set aside).
- `apps/web/src/dashboard/ResponseDraft.stability.test.tsx` — 3 tests.
- `tests/e2e-ui/draft-editor.spec.ts` — 7 browser tests (desktop 1280, phone 375); the two layout
  tests failed before the fix. The typing, floating-window and open-Myra checks already passed
  against the narrow box.

Intentional expectation changes: dashboard heading "Welcome" → "Welcome back", button "How can I help you
today?" → "Talk with Myra", and the new introduction sentence.

Interface browser suite: 74 passed, 4 failed. The same 4 (legal support heading "find qualified
human support") fail on the unchanged `775c797`; they predate this change and are open.

## Addendum — draft letter quality (reported the same day)

Cause: the letter came from a fixed template that listed only current values and dropped the
original ones. The data was available; the template did not use it. It was not Myra's
instructions, a missing service or a component wiring fault.

Change: before writing, the editor asks why each changed value was changed (the notice is wrong,
or it was only read wrongly) and what the person wants (correct the records, send a copy, more
time, or just let them know). The letter shows original and corrected values only for values the
person says the notice has wrong, in English or Spanish. It adds no facts, legal claims or
deadlines, calls nothing paid, and never replaces the person's own words without asking.

The box now starts empty until those questions are answered. Drafts already saved to an account
still load unchanged.

Correction history: signed-in documents already keep every revision on the server, encrypted and
append-only, and each field shows what was originally found. The built-in sample used without
sign-in keeps changes only on the open page. There is no screen listing earlier revisions.

Not done: conversational rewriting by Myra (Myra can still only add words; rewriting needs a
persona tool change and the owner's approval), and free-form wording generated for each situation
(the letter is composed from fixed sentences chosen by the answers).

Also fixed: on a narrow screen Myra's floating window steps aside while the draft is being typed
in, except during a live conversation.

Tests observed failing before each change, then passing: `responseLetter.test.ts` (8; one
"writes nothing" check passed against the empty stand-in), `ResponseDraft.questions.test.tsx` (6)
and one new phone test in `draft-editor.spec.ts`. Existing draft tests now answer the questions
first; one opening line changed from "I am writing about" to "I am writing regarding".

The renamed heading briefly failed 3 guided-tour tests; the tour keeps "Welcome" and only the
dashboard heading says "Welcome back".

## Addendum — independent review

Round 1 (Codex) at `25a56b1`: CHANGES_REQUIRED for one typecheck error in a test fixture
(REG-01), behaviour checks incomplete. Fixed in `2b8b270`. Round 2 at `2b8b270`: Codex PASS (2,060
targeted tests, 4,158 in the full suite, typecheck) and Claude source review PASS (it ran no
tests). Playwright was not run by either reviewer; those results are the builder's.
