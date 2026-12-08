# Sidebar on every page (2026-12-08)

Owner walkthrough: on pages other than the Dashboard, the navy navigation ended before the bottom of the page and left
cream underneath. The message mentions a screen recording; none arrived with it, so the fault was reproduced from the
description. Builder record. **Independent verification is not done.**

## Cause

The floating Myra tile on every page but the Dashboard reserved room for itself as blank page below the whole layout:
88px in wide windows, 272px between 832px and 1023px, and 352px there while the tile showed a call error or controls.
The navy column is part of the layout, so it stopped where the layout stopped. On the Dashboard Myra sits inside the
content, so nothing was added.

The earlier fix (`425b1c8`, [SIDEBAR-FIX](SIDEBAR-FIX-2026-12-08.md)) was correct but was only ever checked on the
Dashboard. That gap in the check is why this was missed.

The review copy at port 5173 (`dc67bf6`) has neither fix.

## Change

Commit `ab901ae`, `apps/web/src/myra/myraCompanion.css` only. Where the column shows (832px and wider), the same room is
now inside the content beside the column. No page was patched individually. Phone layouts, colours, spacing between
items, navigation and the Myra tile itself are unchanged.

On a few short pages (for example Settings) the page now scrolls up to 88px less, because the reserved room fits inside
the screen height the layout already had.

## Tests

`tests/e2e/sidebar.spec.ts`, Chromium:

- Before the change, the 26 new checks failed: eight pages at 1280x900, 1280x600 and 900x700, Myra opened or closed,
  and moving between pages. The four earlier Dashboard checks passed.
- After it, all passed.
- A check for the taller tile after a failed call was added after the change; it was then run with the old styles and
  failed, and passes with the new ones. Its first form stopped for an unrelated reason (the older fault below).
- Sidebar, companion, urgent help (including Leave quickly and keyboard use), responsive and legal checks, desktop and
  phone: 119 passed, 37 skipped (each belongs to the other screen size), 0 failed, 5.7 minutes.
- Typecheck clean apart from the known missing accessibility library in this copy; publication check passed.
- Not run: the unit suite (no test reads this stylesheet; the independent review runs the web tests), the
  accessibility scan, other browsers, a real phone, or a live Myra call.

## Screenshots

Signed out, preview copy, every page scrolled to the very bottom. Before is `42586a3`, after is `ab901ae`.

![before, desktop](sidebar-consistency-2026-12-08/before-desktop.png)
![after, desktop](sidebar-consistency-2026-12-08/after-desktop.png)

Phones have no navy column (the menu folds away), so the room left for Myra below the content is the same before and
after: [before](sidebar-consistency-2026-12-08/before-phone.png), [after](sidebar-consistency-2026-12-08/after-phone.png).

## Older fault found while checking, not changed

In a 900x700 window, the opened Myra panel's heading, with its **Minimise Myra** button, lies under the urgent help
bar, and a click there lands on **Leave quickly**. It happens at `42586a3` as well as after this change. The same
button was reachable at 1280x800, 1280x600 and on a phone. It still works by keyboard. It awaits the owner's decision.

![older fault](sidebar-consistency-2026-12-08/older-fault-minimise-900.png)

## Addendum, 2026-12-08: code review passed at `41ea053`; browser check outstanding

Codex **PASS** (1793 web tests, typecheck, publication) and Claude **PASS**. Neither could open a browser, so the
independent visual check is still to be done. Non-blocking notes: some widths and states have no browser check of their
own; the 3rem base padding is repeated in two stylesheets.

The correction of the older Minimise Myra fault came later, with the collapsible navigation (`ec89032`), and was not
part of this review.
