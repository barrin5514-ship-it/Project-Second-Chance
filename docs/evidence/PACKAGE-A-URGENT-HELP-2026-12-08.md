# Package A: urgent help and safeguards (2026-12-08)

Owner approved on 2026-12-07 (final MVP refinements). Builder record. **Not independently verified at the time of
writing**; the verification result belongs in a dated addendum.

## What was built

| Owner requirement | What the app does |
| --- | --- |
| Urgent help without starting a live call | A bar at the top of every page holds "Urgent help" and "Leave quickly". |
| Verified emergency, abuse, crisis and child-protection resources | 911; 988; National Domestic Violence Hotline; Childhelp; Georgia DFCS; Nebraska DHHS. Numbers read on the organisation's or agency's own page on 2026-12-07. |
| Quick exit and adult-facing safeguards | "Leave quickly" blanks the page, stops browser speech, tries to sign out (waits at most 1.5 s) and replaces the page with weather.gov. The account page and the urgent panel say the service is for adults. |
| No claim that history or shared information is erased | The panel says leaving does not erase browser history, anything saved in the account, or anything already sent. |
| Warn before live speech goes to the provider | Shown before live-call consent. |
| On a recognised concern, show help and pause the microphone | Help opens with the matching line first and the microphone is muted, with the wording that what was already said was sent. If muting fails, the call is ended and no pause is claimed. |
| Text help only with a checked data boundary | A typed concern is not sent to Anam. The text guide makes no request for it and says it stays in the browser. |
| Do not depend only on phrase recognition | The two buttons are always on screen. |
| No juvenile records or unneeded sensitive details | Court Records says juvenile records are not searched; Myra is told not to ask for a child's details or offer juvenile lookups. |
| English and Spanish | Both, with the same numbers. |

## Test record

Failed first, then passed:

- `safety/detectUrgentConcern.test.ts`: 28 of 43 failed against an empty stub; 43 pass.
- `shell/AppShell.test.tsx` (bar on every page): 6 failures before the shell rendered the bar.
- `myra/AnamMyraPanel.safety.test.tsx`: 8 of 9 failed; 9 pass.
- `safety/adultsOnly.test.tsx` (adults and juvenile wording): 2 of 2 failed.

**Not red-first.** These two test files were written before their code but were not run until the code existed, so
there is no failed-first evidence for them:

- `safety/UrgentHelpBar.test.tsx`.
- `dashboard/AssistantPanel.safety.test.tsx`. Checked afterwards by putting back the previous panel: 2 of 3 failed.

**Written after the code (browser checks, not TDD).** `tests/e2e/urgent-help.spec.ts` passed on its first run, on the
desktop and phone projects (10 of 10): both buttons uncovered on six pages at top and bottom; neither covers Myra's
minimise control nor is covered by her; keyboard open and Escape; no sideways scrolling at 320px in both languages;
leaving quickly signs out. weather.gov was answered locally. To check the test can fail, the bar was temporarily made
non-sticky: the first test failed.

Builder runs on 2026-12-08: dashboard, myra, safety, shell, account, i18n and voice unit tests, 94 files, 1174 passed;
type check clean apart from a missing optional browser-test package in this worktree (checked again in the
verification workspace). `dashboard/DashboardLivePage.test.tsx` ("revalidates the live session on focus…") failed once
during an earlier run of 63 files and passed alone (7 of 7); cause unknown.

## Limits

- Recognition works on phrasing and will miss things. A statement about the past may not be recognised.
- A spoken concern is recognised from the transcript, so those words have already gone to Anam.
- What live Myra says in a call is set by the provider's model; no live call was made, so her behaviour is unverified.
- "Adults only" is a statement, not an age check.
- The Georgia and Nebraska pages are in English. No human review of the Spanish wording.
- Numbers and pages can change. Recheck them before the presentation.
- R13 stays open.

## Addendum, 2026-12-08: regressions found by the full browser run

On commit a580f75 the full browser suite gave 154 passed, 10 skipped and **8 failed**, all caused by the new bar:

- A skip link with keyboard focus was hidden behind the bar on the dashboard, and drawn over it on the account and
  legal pages, where its focus ring did not show (6 failures of the screen contrast checks). Fixed: both skip links
  now appear below the bar. A new check in `urgent-help.spec.ts` failed first, then passed.
- On a 375x667 dashboard, Myra's docked button now starts just below the screen (2 failures, desktop and phone
  projects). Nothing covers it. The test now brings it into view before checking it is uncovered; the other checks in
  that test are unchanged, and a floating tile does not move.

After the fix: companion, sidebar, screen contrast and urgent help tests, 66 passed, 8 skipped, 0 failed.
