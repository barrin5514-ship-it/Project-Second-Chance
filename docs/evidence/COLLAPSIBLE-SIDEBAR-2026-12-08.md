# Collapsible desktop navigation (2026-12-08)

Owner-approved enhancement, combined with the sidebar correction. Builder record. **Independent verification is not
done.** Before this work the navigation could not be collapsed on a computer; only the phone menu folded.

## What it does

- Wide with names by default. A "Collapse sidebar" button at the top narrows it to icons (240px to 76px); the content
  takes the space.
- Collapsed, each icon shows its name beside it on hover or keyboard focus. Escape puts the name away. Screen readers
  get the same names in both widths.
- Same on every page with the navigation. Computers only (832px and wider). Phones and upright tablets keep the folding
  menu, with names, whatever was chosen on a computer.
- A 0.2 second ease, none when reduced motion is requested, and none on loading: the choice is read before the first
  draw.
- The short note under the menu ("No legal advice. Nothing is filed...") is not visible when collapsed. Screen readers
  still read it.

## Where the choice is kept

In this browser, under the account's random id, with a separate entry for signed-out visitors. Nothing is stored while
the navigation is wide, and nothing when it cannot be told who is signed in. The lookup is marked passive, so it does not
extend an idle sign-in. The choice does not follow an account to another computer; that would need server changes.
Leaving quickly or deleting an account does not remove the entry; it holds only "1" against the random id.

## Also changed

- **Minimise Myra under Leave quickly** (older fault, see [SIDEBAR-CONSISTENCY](SIDEBAR-CONSISTENCY-2026-12-08.md)):
  below 1024px the open Myra panel now stays under the urgent help bar. Taken as covered by the owner's requirement that
  they stay unobstructed.
- Myra's place on the Dashboard is re-measured when the page widens; without that she stayed 152px out of line.
- The sign-in lookup now reads refusal replies (see below).

## Tests

- Unit: 15 tests in `sidebarCollapse.test.tsx` failed first, then passed; a first-draw test through the real route and
  3 unread-reply cases were added the same way. 231 related tests passed with typecheck clean.
- Browser (Chromium): first full run **199 passed, 12 failed, 53 skipped**.
  - A fault in this work: the sign-in lookup left the 401 reply unread for signed-out visitors, so the request stayed
    open and the Dashboard did not finish loading. Fixed in `9b1e007`, with the failing test first.
  - Two faults in the new browser checks: one measured on top of the highlighted entry, one before the width had
    finished easing. Corrected without lowering what they require.
  - An account-switching check on the legal page and a readability check that could not load the sample document did
    not fail again. Their cause was not separately established.
- Second full run at `9b1e007`: **213 passed, 0 failed, 53 skipped** (each skip belongs to the other screen size),
  11.5 minutes. It includes the automated accessibility scan of the collapsed navigation and the readability checks.
- The checks for the Minimise rule and for Myra's place were each run without their fix and failed.
- Publication check passed.
- Seen and not changed: the saved-progress code also leaves a signed-out reply unread; it gives up after 10 seconds.
- Not tested: a real screen reader, a real phone or tablet, other browsers, a live Myra call.

## Screenshots

Preview copy at `9b1e007`, fictional data. For the state before this work, see the "after" image in
[SIDEBAR-CONSISTENCY](sidebar-consistency-2026-12-08/after-desktop.png).

![expanded](collapsible-sidebar-2026-12-08/expanded-desktop.png)
![collapsed](collapsible-sidebar-2026-12-08/collapsed-desktop.png)
![tooltip, bottom of page, Minimise](collapsible-sidebar-2026-12-08/details.png)
![tablet and phone](collapsible-sidebar-2026-12-08/tablet-phone.png)

## Addendum, 2026-12-08, 17:02: independent review not passed

Codex returned **CHANGES_REQUIRED** at `8bd0cf0`; Claude did not run. Typecheck and publication check passed. Web tests:
1,811 passed, **1 failed**. No browser tests (outside the reviewer's reach).

- **SIDEBAR-01 (high):** a save still waiting for its sign-in answer could write one account's width under another's.
- **SIDEBAR-02 (high):** a first lookup asked before a sign-in change could restore the previous account's width.
- **SIDEBAR-03 (medium):** a Dashboard test listing every request failed on the new sign-in lookups. The builder had run
  only related tests, not the whole web suite, before recording the work above.

The width is a layout setting; no records or documents were involved.

## Addendum, 2026-12-08: correction `9c191cc`

- A waiting save is dropped if the sign-in changes, the page is left or a newer press follows. It carries the value that
  was pressed, not whatever is on screen when the answer arrives.
- A press made on one account's page is not filed under another, even when no sign-in signal arrived. The next press is
  saved to the account then signed in. The earlier builder test expecting the first press to be saved to the new account
  was replaced with this stricter one.
- A first lookup asked before a sign-in change is ignored, and the sidebar is wide until the new answer.
- The Dashboard request-list test now allows only the passive sign-in lookup beside the progress read.
- Late-reply tests: 6 failed before the correction. 3 more (two presses; first lookup failing or given up on) passed
  already and stay as guards.
- Whole web suite: **1,820 passed, 0 failed**. Publication check passed.

## Addendum, 2026-12-08, 17:39: browser results after the correction

- Full run at `9c191cc`: 212 passed, **1 failed**, 53 skipped. The failure was an older draft-approval check: it began
  counting writes while the walkthrough was still saving its place from earlier steps. The request timeline showed no
  write from Copy itself.
- Reproduced by delaying that save (failed in both screen sizes), then corrected in `36eeb2e` by waiting for the earlier
  saves to finish (passed with the same delay). What the check requires of Copy is unchanged.
- Full run at `36eeb2e`: **213 passed, 0 failed, 53 skipped**, 11.8 minutes. Builder run, not independent.

## Addendum, 2026-12-08, 17:48: second review not passed

Codex returned **CHANGES_REQUIRED** at `26472e8`; Claude did not run. Typecheck, 1,820 web tests and the publication
check passed. SIDEBAR-02 and SIDEBAR-03 were confirmed corrected, and the steadied draft check unchanged in what it
requires of Copy.

- **SIDEBAR-01, remaining (high):** a press made while it was not yet known whose page it was (first lookup failed or
  still waiting) could be saved to whichever account answered.
- **SIDEBAR-04 (medium):** the `/dashboard/live` address did not read the width before drawing, so it could jump.

## Addendum, 2026-12-08: second correction `9aa04f2`

- A press is saved only for the account whose page it was pressed on. When that is not known, the width changes on the
  page and is not saved.
- Both dashboard addresses wait for the account's width before drawing, including on return after signing in without a
  page load. A first lookup overtaken by a sign-in change is asked again.
- 5 new tests failed before the correction and passed after. Whole web suite: **1,825 passed, 0 failed**.

## Addendum, 2026-12-08, 18:08: a Myra alignment fault found by the builder's browser run

- Full run at `9aa04f2`: 212 passed, **1 failed**, 53 skipped. Myra on the Dashboard stayed 3px out of line after the
  sidebar narrowed. It dates from the first build of this feature and showed by luck of timing: the end of the movement
  slides the content without resizing anything, so she was not re-measured.
- With the movement slowed in the check it failed every time tried (5px). After re-measuring when a movement ends, it
  passed 5 times out of 5. The slowed movement stays in the check.

## Addendum, 2026-12-08, 18:29: results at `856997b`

- All browser tests (Chromium): **213 passed, 0 failed, 53 skipped**, 11.8 minutes.
- Whole web suite: **1,825 passed, 0 failed**.
- Both are builder runs. The final independent review follows; independent browser verification is still outstanding.

## Addendum, 2026-12-08, 18:39: independent code review passed at `7347424`

- Codex: **PASS**, no findings. Typecheck, 1,825 web tests and publication check passed; 8 late-reply probes passed.
- Claude reviewer: **PASS** from source and Codex's evidence; it ran no commands.
- Neither ran a browser. **Independent browser verification is still outstanding**, so this is not complete.
- Open, low, not blocking (SIDEBAR-05): if the sign-in changes without this tab hearing of it and the button is then
  pressed, the next dashboard page can show that width for a moment before reading the new account's own. Nothing is
  saved or read across accounts.
- Open, cosmetic: an extra blank line at the end of `tests/e2e/accessibility.spec.ts`.
