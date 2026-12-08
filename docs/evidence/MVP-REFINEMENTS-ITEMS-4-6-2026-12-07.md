# Owner refinements 4 to 6: progress, court records, legal support in conversation

Date: 2026-12-07. Branch: `verify/items-4-6-2026-12-07`. Review range: `git diff 24cd30f HEAD`.
Items 1 to 3 are recorded separately in `MVP-REFINEMENTS-2026-12-07.md`; they have not passed independent review.

## What was built

Item 4, action plan progress
- `4a54152` (DeepSeek, server): completion is worked out at read time from the account's own opened documents,
  finished reviews, approved draft and saved resources. The person's own done or not-done answer wins. Sending and
  court attendance are never inferred.
- `f4cb5a5`: the plan and path show verified steps as done and say why. Preparing and sending a reply are separate.
- `de9af9a`, `b5a1fe3`: Myra (voice panel and text guide) asks before marking a step done outside the app. Nothing is
  marked until the person confirms.

Item 5, court records (simulated retrieval and guided official lookup, approved by the owner)
- `883e737`: the Court Records screen says what a search needs and which states are covered, explains a chosen sample
  record without going further than it does, and carries it to the action plan only when asked. It is kept for this
  visit only. **No court system is contacted and no live retrieval exists.**

Item 6, legal support in conversation
- `816d9bd`: replaced a Legal Services Corporation page that returned 404; labelled the American Bar Association
  outage. The American Bar Association pages are left out of the conversation cards.
- `a892b87`: typed or spoken requests show cards with what each organisation does, its limit and its link. The words
  and links come from the app.
- `1be3237` (DeepSeek, server), `91102c2`: directory organisations can be saved, and show in Spanish.

Also in this range
- `ab8d98d`: fixes the momentary sideways scroll at 320px while Myra's panel slides into place.
- `bc8f3c1`: legal coverage assessment (documents only; nothing implemented).

## Test-first record

- The session log records failing-first runs for the check-in sentence matcher and the resource cards. For the other
  item 4 to 6 features a failing-first run is **not recorded** in the commit history, and is not claimed here.
- DeepSeek's sandbox could not run Vitest, so no failing-first run exists for `4a54152` or `1be3237`. Claude ran
  their tests afterwards (12 files, 120 passed; 14 passed).
- `ab8d98d`: the 320px check failed first (63px past the edge). A first version of the fix switched off the return
  slide on wide screens; a second new check caught it before commit.
- The screen contrast test failed on its first run for two reasons in the test itself (the typing box still had the
  cursor; the phone menu). Corrected in `3d1c14f`.

## Not verified

- No live Myra conversation has been held with the new prompts or cards. Spoken Spanish needs the owner.
- The detectors that recognise requests are pattern-based and will miss some phrasings.
- The live persona's tool list does not include the new sections; the app detects requests itself.
- Manual screen-reader pass and human Spanish review: not done.
- R13 stays open: fictional documents and records only.

## Builder verification on `3d1c14f`

- Typecheck: exit 0.
- Full unit suite: 200 files, 2533 tests passed.
- Main browser suite: **146 passed, 5 skipped, 1 failed**.

### The one browser failure

`draft-approval.spec.ts`, narrow, "a withdrawal that reaches the server before the approval still holds".

- It stopped while setting up, before the safeguard it tests: after the sample document was opened, the request that
  reads it got no answer within the page's own 10 second limit, and the page said the document could not be read.
- None of the document-reading code is in this range.
- Repeated: all five draft-approval tests ten times each on narrow, **50 of 50 passed**.
- **Cause not established. Not fixed and not waived.** It resembles the earlier unexplained stall in
  `PRIVACY-INTERMITTENT-2026-12-07.md` (a request unanswered within the page's 10 second limit); that does not show
  they are the same.

## Amendment: verification of the review commit

- The stricter focus check from the items 1 to 3 correction (`b6de966`) is merged into this branch (`2edc688`). Its open
  finding (browser automatic outlines are not measured for distance or clipping) belongs to items 1 to 3. A diagnostic
  on this commit saw 6 automatic outlines across 13 screens at 375px and 1280px; none was far from its control or cut.
- Full main browser suite on `2edc688`: **147 passed, 5 skipped, 0 failed** (the earlier stall did not recur).
- Interface-only suite on `2edc688`: 40 passed, 30 failed; nothing that passed on `dc67bf6` fails. See
  `UI-SUITE-FAILURES-2026-12-07.md`, which also records that this suite was reaching a running server, fixed in
  `724cdfc` (test configuration only; `vite.config.ts` gains an optional proxy target with the same default).
