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
