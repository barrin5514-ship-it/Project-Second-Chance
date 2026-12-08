# Desktop sidebar gap (2026-12-08)

Owner request of 2026-12-07 with a screen recording: scrolling down, the navy navigation column ended above the bottom
of the screen and left a cream gap. Builder record; independent verification pending.

## Cause

The column itself was the sticky element, with a fixed height of the screen less the page header. Once the header had
scrolled away, that much of the screen below it was left unpainted.

## Change

`DashboardApp.tsx` puts the links in an inner box. The column now stretches the whole length of the page, so its navy
always reaches the bottom of the screen; the inner box stays on screen below the urgent help bar and scrolls by itself
when the screen is short. Colours, type, entries and the phone layout are unchanged.

## Tests

`tests/e2e/sidebar.spec.ts`, at 1280x900 and 1280x600:

- Failed first (4 of 4): cream at 860px and 560px down when half scrolled, and the first entry covered by the urgent
  help bar.
- After the change all 4 pass: navy at three heights at top, middle and bottom of the page; every entry reachable by
  keyboard focus and uncovered.
- A phone test (menu stays folded until asked for, and folds again) guards existing behaviour; it passed as written.

## Screenshots (signed out, scrolled to the middle)

| | 1280x842 | 1280x600 |
| --- | --- | --- |
| Before | ![before](overnight-2026-12-08/sidebar-before-1280x842.png) | ![before](overnight-2026-12-08/sidebar-before-1280x600.png) |
| After | ![after](overnight-2026-12-08/sidebar-after-1280x842.png) | ![after](overnight-2026-12-08/sidebar-after-1280x600.png) |

"Before" is the review app as it was on 2026-12-07. "After" also carries the other approved work, including the
urgent help bar and the shorter sample wording.
