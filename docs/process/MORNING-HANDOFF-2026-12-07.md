# Morning handoff — Monday, December 7, 2026

App for review: **http://127.0.0.1:5173** (this computer only; synthetic data only).

## Read this first

1. **Outside testing: this app will allow only 3 more live Myra calls today.** More open after about 3:30 AM
   tomorrow.
   Codex found that ending a call early handed minutes back on the browser's word. That is fixed, so every call
   now counts as the full 2:30. The daily value (15:00) is mine and provisional; 6:51 of it is already counted.
   Across 31 days the app allows 15 more calls (45:00 limit). I did not raise either limit.
2. Your computer must stay awake for testers. One computer can create **5 new accounts per hour**.
3. Myra cannot yet open or edit a draft for you during a call: Anam never sends those requests. Page changes work.
4. **The build is not signed off.** BGLAD ends at CHANGES_REQUIRED for one narrow draft-approval defect (F06),
   and one browser test fails intermittently. Both are described below.
5. Nothing was pushed, deployed or merged to `main`.

## Where the work is

- Branch: `integration/e1-s3-ui-2026-12-05` (local worktree).
- Final code commit: `d074656`. Later commits on the branch are documents and screenshots only.
- Started the night at `54df74f`.

## Test results

Run by Claude in a clean copy of each commit:

| Check | `ec283a7` | `d074656` (final) |
| --- | --- | --- |
| Type check | passed | passed |
| Unit and API tests | 2200 of 2200 | 2203 of 2203 (179 files) |
| Production build | passed | passed |
| Browser tests | 114 passed, 4 skipped | **113 passed, 1 failed**, 4 skipped |

**So the final commit does not have a clean browser run.** The failing test is described under "Defects and
blockers". The browser run changes the two port numbers in 7 files of the disposable copy so it cannot touch the
review app.

## Independent verification (BGLAD with Codex)

| Run | Commit | Verdict | Found |
| --- | --- | --- | --- |
| 1 | `bbebc80` | CHANGES_REQUIRED | F01 live minutes refunded on the browser's word (high); F02 usage readable without sign-in; F03 cleared draft came back approved. Codex could not run the tests |
| 2 | `ec283a7` | CHANGES_REQUIRED | F01, F02 corrected. F03 still open while an approval was saving; F04 the 2:30 wording overstated the limit; F05 outdated contract. Tests did not finish |
| 3 | `d074656` | CHANGES_REQUIRED | F01 to F05 corrected as reported. **New F06** |

**INDEPENDENTLY VERIFIED by Codex on `d074656`:** type check; 179 files / 2203 unit tests; 78 files / 1095 API
tests; publication check; clean checkpoint before and after. Codex did not run browser tests or any live call.
BGLAD's Claude review stage never ran, because it follows only a Codex pass.

**F06 (medium, open in the review app):** if you untick approval, or clear and restore the text, in the moment
while the approval is still saving, the draft can stay approved. Nothing is sent; approval only enables Copy.
BGLAD allows two corrections and both are used, so the fix is **prepared but not merged**: commit `0c8903d` on
`feature/ui-workflows-2026-12-07`, test written first, dashboard tests 416 of 416, not independently checked.

## Status by feature

"Live" means I ran it against Anam with synthetic input. Live checks are mine, not independent.

| Feature | Status | Notes |
| --- | --- | --- |
| Live Myra video and audio, consent before any session | IMPLEMENTED, live; OWNER ACCEPTANCE PENDING | Whether the voice sounds right was not judged by ear |
| Typed and spoken questions | IMPLEMENTED, live | Speech was computer-generated; your microphone prompt is NOT TESTED |
| Refuses to predict a case outcome | IMPLEMENTED, live in English and Spanish | |
| Myra stays connected across pages; captions as she speaks | IMPLEMENTED, live | |
| Confirm or cancel before a page changes | IMPLEMENTED, live | The app recognises explicit requests itself |
| Navigation by Myra's own tool calls | FAILED | Anam sends no tool call for the saved persona |
| Document drafting by voice or chat | FAILED | Same cause |
| End button; stop on reload | IMPLEMENTED, live | |
| Inactivity stop (warn 45 s, end 60 s, hidden tab 30 s) | IMPLEMENTED, automated tests only | Values provisional |
| Connection recovery | NOT TESTED live | |
| Standby, live and text-only states | IMPLEMENTED | Audio-only low-data: NOT TESTED |
| Live-minute limits | IMPLEMENTED | See "Known limit" below |
| Spanish | PARTIAL | Myra answers in Spanish but greets in English; wording not reviewed by a person; the drafted letter stays English |
| Document Assistance as one flow | PARTIAL | Walkthrough uses the fictional sample. Upload is only on the Cases page, and the review page for uploads is not linked |
| Save and resume; five-step progress | IMPLEMENTED; OWNER ACCEPTANCE PENDING | |
| Draft editor with approval before copy | PARTIAL | Copy only; nothing is sent. F06 is open |
| Saved legal resources | PARTIAL | The saved list shows names, not each source's summary and limits |
| Legal Support expansion | IMPLEMENTED | |
| Approved sidebar and Settings | IMPLEMENTED | |
| Responsive layouts | IMPLEMENTED | 12 screens, 3 sizes, 2 languages: no sideways scrolling (checked at `d1b61f1`) |
| Accessibility | PARTIAL | Automated checks pass; no manual keyboard or screen-reader pass |
| Myra's expression | OWNER ACCEPTANCE PENDING | Options only; portrait unchanged |

## Known limit on spending

For the saved persona the app does not send Anam a session length. The 2:30 stop runs in the browser. Anam's
documentation gives Starter conversations a 5-minute maximum, so a modified or broken page could run longer than
the app counts. Your Anam spend cap is the backstop: at 4:56 AM it showed $0.00 spent of a $20 cap. Lowering the cap is your choice.

## Live Anam tests and minutes

- Eight sessions overnight, **4:04 of the 15:00 allowed** (5:19 today with one test at 1:45 before the directive).
  No session was left open.
- Anam billing at 4:56 AM: **3 of 50 included minutes used, 47 left**. Its page may lag the session list; by the
  session list about 44:40 remain. No purchase, upgrade or account change.
- Detail: `docs/process/OVERNIGHT-2026-12-07.md`.

## Screenshots and expression options

- Start of night against now: `docs/evidence/overnight-2026-12-07/before-after-overnight.png`
- Before and after the approved mockup (taken about 12:20 AM):
  `docs/evidence/overnight-2026-12-07/before-after-approved-mockup-desktop.png` and `…-phone.png`
- A live call, spoken request and confirm card:
  `docs/evidence/overnight-2026-12-07/live-confirm-card-from-speech.png`
- Expression options: `docs/design/myra-expression-2026-12-07/comparison-sheet.png` and `report.md`.
  The designer prefers B, but B and C show some teeth and you asked for none. A is the only closed-mouth option and
  barely differs. None of the footage has a clear smile that reaches the eyes. A warmer live face would need a
  configuration change that you approve and I have not made.

## Defects and blockers

- **FAILED, intermittent:** `legal.spec.ts`, "restored after the browser changed to another account". It checks
  that one account never sees another's results. I repeated it 60 times with temporary logging in a disposable
  copy: 53 passed, including that check, and 7 stopped **before** reaching it:
  - 2 times the browser reloaded the page instead of restoring it from its back/forward cache;
  - 5 times the page got no reply to its two sign-in requests for 10 seconds. The API had received and answered
    requests in a few milliseconds, but the freshly launched test browser received nothing.
  Where the reply is held (web proxy, browser or Windows networking) is not established. No run showed one
  account's data to another. Whether a real visitor could see the 10-second stall is unknown.
- Myra's tool calls (above) are blocked on a persona change that needs your approval.
- The publication check flagged a local folder path in commit `865e098`; `9e53a21` removes it from the files. It
  remains in local history. Nothing was pushed.
- Earlier: commit `e96173e` was made with one failing test, fixed in `33e7655`.

## Who did what

| Agent | Work |
| --- | --- |
| Claude (lead) | Screens, Spanish, integration, live tests, fixes for F03 to F06, review additions to the backend |
| DeepSeek Harness | Save-and-resume API (`7ee60c8`, `67eaa20`), usage limit (`671e4d2`), busy-file message (`57608f2`), F01 and F02 (`1f97c97`) |
| Codex | Independent checks through BGLAD; earlier static reviews |
| Subagents | BMAD UX Designer (expression), Blind Hunter review (saved resources), web page readers |

Skills actually used:

- BMAD 6.12.4: `bmad-build` rendered and followed by Claude for saved resources, with the Blind Hunter review.
  DeepSeek reported following it for a review follow-up and the usage limit; it did **not** for the busy-file fix
  or F01/F02. The UX Designer ran its resolve scripts; `bmad-ux` was not invoked.
- BGLAD: preflight and `run` (results above). The other increments were coordinated by hand, not through BGLAD.
- Claude's own test-first work followed a test-driven-development skill, not a BMAD workflow.

## Tests changed on purpose

- Live-minute refunds: 6 expected values in two server tests changed to the stricter rule.
- Step button names: `PathProgress.test.tsx` and `ActionPlan.test.tsx`.
- The 2:30 call disclosure wording in `liveDisclosure.test.ts` (F04).
- Earlier: `DashboardApp.test.tsx`, translated-surface tests, one narrowed no-network assertion, the 2:30 test (now
  reports activity).
- Layout fixes (typed-detail and court-search forms, sign-in link under the steps) were checked by eye and
  measurement, not by behaviour tests.

## Decisions I made on my own

All reversible and provisional: inactivity times; live limits of 15:00 a day and 45:00 in 31 days; sidebar follows
your mockup; the app recognises explicit page requests; a busy file check says "try again"; the response letter
stays English; uploads and extraction left disconnected on outside-testing day. Legal pages that could not be
verified were left out (uscourts court finder, CareerOneStop, NCSC, justice.gov/atj, usa.gov Spanish legal help,
fd.org).

## Needs your approval

1. Raise the app's daily live limit for today's testing (and the 31-day limit before Demo Day).
2. Merge the F06 fix and allow one more Codex check.
3. A persona change so Myra can call the drafting tools and greet in Spanish.
4. Which expression option to test with outside users.
5. Connect uploads to the review screen and turn on text extraction, still with synthetic files only.
6. The earlier UI refinement package (still awaiting your approval).
7. Any push or merge.

## Remaining work and dates

| Item | Estimate |
| --- | --- |
| Persona tool calls and Spanish greeting, with live checks | about half a day, after approval |
| One upload-to-action Document Assistance flow | about 1 day, after approval |
| Summaries in the saved-resources list | 2 to 3 hours |
| Intermittent browser test | about half a day |
| Manual keyboard and screen-reader pass | about half a day |
| Live connection-recovery check | about 1 hour |
| Spanish review | needs a Spanish reader |

- **Dec 10 feature lock:** reachable if decisions 3 and 5 are made by Dec 8. Without them, conversational drafting
  and the single document flow miss the lock.
- **Dec 14 MVP:** reachable for a synthetic classroom demonstration. Not a production or compliance claim.
- Estimates are judgment, not measurements.

## Amendment — December 7, about 10:30 AM: live limit raised

The owner approved raising the live limit. This replaces the limit figures in "Read this first", item 1, which
described the app before this change.

- Daily (rolling 24 hours) limit: 15:00 → **30:00**. The 31-day limit stays at 45:00.
- Read back from the running app: 6:51 of 30:00 counted in 24 hours, 6:51 of 45:00 in 31 days. That allows
  **9 more calls now** and leaves room for 6 later within the 31 days.
- The value 30:00 is Claude's choice and provisional. It is set by `PSC_ANAM_DAILY_SECONDS` when the server is
  started, not in code: starting the app without it returns to 15:00.
- Only the server was restarted. No live call was started. One fictional account was created on the local app to
  read the limit.
