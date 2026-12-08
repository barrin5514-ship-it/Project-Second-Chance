# The 31 failing interface-only browser tests, investigated and classified

Date: 2026-12-07. Suite: `npm run test:e2e:ui` (`tests/e2e-ui`). Failing on `dc67bf6`, before refinements 1 to 3.
Asked for by the owner: classify them, and do not dismiss them as outdated without checking.

## Method

1. Matched each failure to the change that removed or renamed what the test looks for.
2. Ran temporary copies of the tests with **only** those selectors or words updated, so the rest of each test ran
   against the current app. 17 of the 30 still failing passed with that alone.
3. Checked the rest with targeted diagnostics of the behaviour each test protects.
4. The copies and diagnostics were deleted afterwards. **The original tests are unchanged and 30 still fail.**

## Result

| Class | Tests | Count |
| --- | --- | --- |
| Outdated expectation; the behaviour it protects was checked and holds | 1-10, 14-20, 22, 24-31 | 26 |
| Tests an animation the approved design removed; nothing left to check | 21 | 1 |
| A guarantee an approved design changed; owner should know | 11-13 | 3 |
| Real defect, now fixed | 23 | 1 |

Numbers follow the failure list of the `dc67bf6` run.

### Outdated, behaviour verified (26)

| Tests | What the test expected | Now | Verified today |
| --- | --- | --- | --- |
| 1 | "Ask Myra" button on the dashboard | the docked companion's own button | Anam policy links, consent unticked, Start disabled |
| 2, 4, 5, 17 | old sidebar links and banner text | approved sidebar, one Document assistance entry, one demonstration notice | current page marked, focus moves to the heading, menu opens and closes at 320px and 375px, privacy page and clearing the review |
| 3 | heading "Welcome back" | "Welcome" | skip link first, moves focus into the page |
| 6, 8, 14, 27-29 | a pop-up dialog | the companion, which minimises instead of closing | fits 320px and 375px with no sideways scroll; Escape minimises and focus returns. Focus stays on the button when opened instead of moving inside |
| 7, 9, 10, 18-20 | the old floating button | the companion | no keyboard-focused control sits under Myra, three widths |
| 15 | "Mark done: ..." and 7 steps | "Mark as done: ..." and 10 steps | ticks by keyboard; nothing kept after reload when signed out |
| 16 | no network requests at all | drafts and progress are kept with an account | only same-site reads (`/api/auth/me`, `/api/progress`, `/api/drafts/employment-notice`); no outside request seen; no send or file button |
| 22 | a portrait that no longer exists, then motion settings | portrait animation removed | loading spinner and smooth scrolling are off under reduced motion |
| 24, 25 | a guided-or-independent question | removed by the approved design | guided steps, "explore on my own" and the address setting work |
| 26 | brand link named "Project Second Chance home" | named by its visible words | the rest of the landing test passed |
| 30 | guidance already open | opens from "Guide me on this page" | five steps, "password is never sent to Myra", no live session |
| 31 | "Ask Myra" button | the docked companion's button | typed "guide me" starts guidance |

### Changed guarantee (11-13)

These required that Myra never lie over reading text, at any scroll position. The approved corner video tile floats,
so text does pass under it while scrolling. Checked at 320px, 375px and 1280px: **no line of page text is unreadable at
every scroll position** (tile closed on six screens, and open on the review screen). The one exception reported is the
"Go to the Myra video companion" skip link, which is only shown on keyboard focus. These three tests also had a defect
of their own: they could start measuring before the page had loaded.

### Real defect (23)

A momentary sideways scroll at 320px while Myra's panel slid into place. Fixed in `ab8d98d`, with its own check in the
main browser suite.

## Found during the investigation: the suite was reaching a running server

The suite is meant to have no server. Its `/api` requests were forwarded to port 3001, where the owner review app's
server was listening. No test signs in or submits anything, so what reached it were signed-out requests; the review
database was not inspected. Fixed in `724cdfc` with a test that failed first (the server answered 401). Results were
the same with the suite cut off: 41 passed (including the new test), 30 failed for the same reasons.

## Open

- The 30 tests still fail. Updating them to the current design is separate work, not done here.
- The check for the third class and the diagnostics were one-off; they are not part of any suite.
- Automated checks only: no screen-reader or human usability pass.

## Addendum, 2026-12-08: the 30 tests updated

The tests now describe the approved design, plus the urgent help bar. Full run: **71 passed, 0 failed** (2.9 minutes).
An earlier full run the same morning gave 68 passed and 3 failed over 1.7 hours, most likely because the computer
slept; one of the three was a real gap in a test (a read of saved ticks it did not list).

What changed in what is guaranteed:

- **Text under Myra:** was "never covered at any scroll position"; now "never hidden at every scroll position", the
  condition the owner set on 2026-12-07. The keyboard-only jump link is checked for being on top when focused.
- **Network:** was "no `/api` request at all"; now only named same-site reads are allowed, and any write or outside
  request fails.
- **Keyboard order:** urgent help and quick exit come first, then the skip link. The order is asserted exactly.
- **Opening Myra:** focus stays on her button instead of moving inside; Escape still closes and keeps focus.
- **Plan size:** 10 steps, not 7. The breathing portrait no longer exists; reduced motion is checked on the spinner.
