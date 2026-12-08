# Owner refinements of 2026-12-07: builder evidence

Builder evidence by Claude. Not independent verification, owner acceptance or merge approval.

## Item 1: dashboard introduction (05d5f01, fd911f7)

The owner's sentence and smaller disclosure replace the old paragraph. Two older tests asserted the old wording
("an AI guide, not a person ... do not make decisions") and now assert the new sentence, the new disclosure and the
unchanged dashboard line "No legal advice, eligibility decisions or deadlines". 05d5f01 was committed with one of
those two tests still failing; fd911f7 fixed it.

## Item 2: readability on hover, focus and press (56fbd0e)

- Cause: shared `button:hover` rules (dashboard, account, private cases, base) outranked component styles and put a
  dark fill behind dark text. Lowest measured: 1.39:1 on the dashboard case cards.
- RED: `tests/e2e/state-contrast.spec.ts` failed on the six case cards, "Start voice help", the Legal support read
  button, the Spanish language chip in Settings (all hover and press) and the skip link on Private cases (focus).
  Two earlier versions of the test also reported text that is readable on screen; both were faults in how it measured
  layered and soft gradients and were corrected before any product change.
- GREEN: 4 cases passed (desktop and narrow widths), no findings.
- Limits: text over pictures or video is not measured; open menus and error states are only covered where the listed
  screens show them; this is not a WCAG conformance claim.
- Before and after screenshots of the case cards are kept locally under `test-results/screenshots-2026-12-07/`.

## Item 3: demonstration wording

- One notice on every page: "Demonstration mode — all case information is fictional." (Spanish equivalent).
- RED: `apps/web/src/shell/demoNotice.test.tsx`, 12 of 12 failed before the change.
- Owner-directed test changes: expected strings in the existing web and browser tests were updated one-for-one from
  the old labels to the new ones. Assertions removed outright: the sample-case gallery eyebrow in
  `translatedDashboard.test.tsx` (the eyebrow itself was removed). Replaced with a different sentence on the same
  element: the legal page boundary check, and the "synthetic data only" checks on the live review page (now the
  no-advice, no-filing sentence).
- Kept on purpose: the landing page disclosures, the upload limit ("Real documents cannot be added here"), the
  made-up-email instruction and no-password-recovery text on Account, the Anam consent text, "simulated" on the
  court search and conversation preview, "sample record" on every case and court result, and
  "SAMPLE SOURCE — NOT REAL LAW" on every invented legal source.

### Browser run and one layout effect

- The first full browser run on 65fa763 had 6 failures: two legal tests still expecting the old wording, and, on
  desktop and phone projects, "phone dashboard: a start failure stays fully readable after minimising". The notice
  (28px) with the item 1 disclosure line had pushed Myra's button below the fold at 375x667. Item 1 had not been run
  in a browser before this. Fixed by tighter spacing under her picture on phones (dfa2bd5 and the following commit).
  The button's centre now sits only about 3px inside that screen height, so more content above it would break it again.
- Run after the fix: 132 passed, 4 skipped, 0 failed. This run left out `accessibility.spec.ts`, whose library is not
  installed in this worktree; it runs in the combined verification.

## Amendment: independent review of 6a5bd53 and first correction (2026-12-07)

Codex verified 6a5bd53 and returned **CHANGES_REQUIRED**: typecheck passed, 190
files / 2352 tests passed, publication check passed; browser checks could not run
in its sandbox. Findings:

- F1 (medium): the language buttons' focus outline was nearly invisible on cream
  (about 1.29:1), and the browser check accepted any change of outline.
- F2 (medium): the browser check never measured field values, placeholders or
  chosen options.
- F3 (low): one legal-safety assertion still named the old label, so it could not
  fail.

The earlier statement that text and focus had been verified on every control was
therefore stronger than the check supported.

Corrections:

- The check now measures field text and placeholders, and accepts a focus
  indicator only if it differs from rest, reaches 3:1 against its surroundings
  and is not clipped away. A new self-test with deliberately faint and clipped
  examples failed against the old check (it reported nothing) before the change.
- Run against the unchanged styles, the stronger check reported 37 distinct focus
  problems: the landing page capability cards, back links on the account, cases
  and legal pages, the dashboard skip link and menu button, and the Settings
  language buttons. All were given an outline that shows on their surface.
- Rerun: 6 of 6 browser checks passed (desktop and narrow), no problems reported.
- The stale assertion now names the current label.

Limits unchanged: text over pictures or video is not measured, only Chromium is
used, and this does not replace a manual accessibility pass.

## Amendment: one browser failure after the Codex corrections, and its fix

- The full browser run on `912b18b` was **139 passed, 4 skipped, 1 failed**: `legal.spec.ts`, narrow project,
  "clears a displayed result in another tab as soon as the account signs out there". The earlier result and typed
  phrase had been cleared; the later search showed neither a result nor the "Sign in is required" message.
- Cause: the legal page code was unchanged by the refinements. After a sign-out in another tab the page asks who is
  signed in. When that check answered "nobody", it cleared the page again, which aborted a search pressed in the
  meantime, or removed a sign-in message already shown.
- RED: two cases in `LegalPage.identity.test.tsx` (check answers while the search is running; check answers after
  it), 2 failed and 25 passed before the fix. GREEN: all 99 legal web tests passed; typecheck exit 0.
- Fix (`df01c08`): with nothing held for anyone there is nothing to take down, so the check no longer clears.
- Full browser run on `df01c08`: **140 passed, 4 skipped, 0 failed**, including `accessibility.spec.ts`.
- Not changed: when that check fails (rather than answering "nobody") a search still running is still cancelled
  without a message.
- This is not the intermittent failure recorded in `PRIVACY-INTERMITTENT-2026-12-07.md` (a different test, failing
  at different points). That one remains unexplained.

## Amendment: second Codex run (on bb0249f) and last correction

Codex verdict: **CHANGES_REQUIRED**. Its commands passed (typecheck; 190 files, 2354 tests; publication check). It
could not launch a browser.

- F1, contrast check could accept a failure: reproduced in a browser. Three counterexamples added to the self-test
  slipped through (text matching a colour half way along a gradient; a focus shadow that paints nothing; a clipped
  focus shadow). Fixed by measuring colours between gradient stops and counting a shadow only if it paints and is not
  clipped. A further inset-ring case failed first and then passed. All six contrast tests passed afterwards with no
  problem reported on any screen.
- F2, an empty negative assertion: fixed. A search of every negative assertion against the pre-change wording found a
  second one (legal page loading text). A scan for control characters found a third, in the Spanish accent test, from
  earlier work (a word boundary saved as a backspace). Each of the three failed when the forbidden text was put on
  screen for one run, and passed with the code restored.

### A browser suite not run during items 1 to 3

`npm run test:e2e:ui` (`tests/e2e-ui`) was not run for these refinements, although item 3 renamed wording it checks.

| Commit | Passed | Failed |
| --- | --- | --- |
| `dc67bf6`, before items 1 to 3 | 39 | 31 |
| `bb0249f` | 29 | 41 |

- The renames are now carried into those tests, one for one.
- **31 failures predate these refinements and remain open.** They are not waived. Updating or retiring those tests is
  not part of this batch.
- One test, "guided panel remains usable at 320px", failed 2 of 3 times on this branch and 0 of 6 times on `dc67bf6`.
  Frame-by-frame measurement shows the same momentary overflow on both (383px for about 150ms while Myra's panel
  slides in), so the test depends on timing. The flicker itself is a real, small, open flaw.
- Full run of that suite on `bb6c2fa`: **39 passed, 31 failed**, the same tests failing for the same reasons as on
  `dc67bf6`. The timing-dependent test passed in this run.

## Amendment: third Codex run (on 24cd30f), correction limit reached

Codex verdict: **CHANGES_REQUIRED**, one finding.

- Passed: typecheck; 190 files, 2354 tests; publication check; wording, Spanish parity, disclosures, the repaired
  negative assertions, the test renames and the session-privacy review of `df01c08`.
- F1 (medium), `tests/e2e/state-contrast.spec.ts`: the focus check accepts a shadow drawn entirely off screen
  (for example 10000px to one side). Codex describes this as a defect in the check, not an observed app failure. A
  search of the app's styles found no focus indicator that relies on a shadow or a large outline offset.
- Codex could not launch a browser.
- Both corrective attempts allowed by the process are used. No further change was made. Items 1 to 3 have **not**
  passed independent review and are not merged into the review app. The owner decides what happens next.
- Since that run: the momentary 320px overflow recorded above is fixed in `ab8d98d`, which is outside the commit
  Codex reviewed for items 1 to 3.

## Amendment: one more correction and review, authorised by the owner

The owner authorised one additional controlled correction and independent review for F1, with no weakening of
verification requirements.

- Five new cases were added to the check's self-test first. The check accepted all five: a focus shadow far off screen,
  one moved to one side, a wide haze, an outline far from its control, and a ring clipped to a 1px sliver.
- The check now counts a shadow only as a solid ring on the control (no offset, no blur, 2 to 12px, at least 2px left
  showing), and an outline only if it is within 8px of the control with at least 2px left showing. It refuses more than
  before; nothing it used to refuse is now accepted.
- Afterwards all six contrast tests passed, on desktop and narrow: no screen relies on a mark now refused.
- No application code changed.
- Limits of the check remain as its header says: it does not measure text over pictures or video and does not certify
  WCAG conformance. A manual pass is still needed.

## Amendment: fourth Codex run (on b6de966)

Codex verdict: **CHANGES_REQUIRED**, one finding. Typecheck, 190 files / 2354 tests and the publication check passed; it
could not launch a browser.

- F1 (medium): the check still accepts the browser's automatic focus outline (`outline-style: auto`) without testing
  how far it sits from the control or whether it is clipped. The finding is correct; the builder's correction missed
  that branch. Codex describes it as a defect in the check, not an observed rendering failure.
- The one additional cycle the owner authorised is used. **No further change was made.** Items 1 to 3 have not passed
  independent review and are not merged into the review app.


## Amendment 2026-12-07: further checker correction authorised by the owner

The finding on `b6de966` (browser-drawn focus outlines accepted without checks) is corrected: they must now be near the
control, left showing and not see-through. Three counter-examples failed on the old check first. After the change all 8
contrast tests passed on the desktop and narrow browser projects, including the three screen audits. Independent
verification of this commit follows.
