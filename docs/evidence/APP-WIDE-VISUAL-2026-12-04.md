# Application-wide visual consistency pass — 2026-12-04

## Scope

Presentation-only work aligned with the owner-approved midnight-navy, metallic-gold and warm-cream identity. Functional behavior, routes, authorization, privacy controls, disclosure copy and tests were preserved.

## Changes

- **Legal information page:** navy/gold header band, gold boundary callouts, cream surrounding workspace, removed orphan page-top gold strip. Search form remains cream and functional.
- **Private cases page:** navy/gold header band and gold selected-case treatment; cream working area retained for readable forms and document lists.
- **`/myra` signed-out/loading/error:** replaced the bare white card with a full navy gradient shell, gold accent card, serif heading, accessible gold sign-in action, secondary foundation link, and an honest local-demo boundary.
- **Signed-in `/myra` guidance:** navy/gold page header, serif section headings, gold primary actions, and cream working cards for dense guidance. Existing consent, privacy, live-avatar and text-guide behavior unchanged.
- **Live Myra stage:** owner-selected Myra portrait now appears in the disconnected/connecting placeholder instead of an empty dark rectangle; the panel remains aria-labelled and the live avatar behavior is unchanged.
- Fixed visible mojibake in the live panel strings (ellipsis and separator text) without changing control logic.
- Removed the orphan top gold strip from cases/legal now that their headers carry the identity.

## Evidence screenshots

Hashes are SHA-256.

- `docs/presentation/design/APP-WIDE-VISUAL-2026-12-04/ACCOUNT-2026-12-04.png` — `8EE5AB9FDC612B2201F1E6D28AF16C4FC2C865D366A1996DDD57A6564811EE53`
- `docs/presentation/design/APP-WIDE-VISUAL-2026-12-04/CASES-2026-12-04.png` — `EB6A61BB4C1CBFFEFBDCFE0E418D8BAF89E812BCAE7C18AC9ECD905CF3832C02`
- `docs/presentation/design/APP-WIDE-VISUAL-2026-12-04/DASHBOARD-2026-12-04.png` — `DDBE2353B9F793A5F05517996C1DAD508988E0F8B6D4EC90C77C3596A23C0179`
- `docs/presentation/design/APP-WIDE-VISUAL-2026-12-04/LEGAL-2026-12-04.png` — `32C84A1E74ADDED51C51700799C959F3672AF975F524A91FAC2A1D1954157C9A`
- `docs/presentation/design/APP-WIDE-VISUAL-2026-12-04/MYRA-AUTH-2026-12-04.png` — `82D8601CB66140FB24C4874BA0EA52E1667DB1D582422D98FE855661BE26A01C`
- `docs/presentation/design/APP-WIDE-VISUAL-2026-12-04/MYRA-GUIDANCE-2026-12-04.png` — `9B317A41D0B23578E1A2D08A727B0B47AD795430CED30B739088745904276D01`

## Verification boundaries

- These are builder screenshots, not independent visual acceptance.
- Owner visual acceptance of the application-wide direction remains pending; the landing-page correction is the current owner-visible priority.
- Automated accessibility smoke checks found no missing accessible names, missing image alt text, duplicate IDs or horizontal overflow on the audited routes. This is not a full WCAG 2.2 AA certification.
- The signed-in Myra guidance screenshot was captured before the final portrait-placeholder tweak; the live-avatar panel and layout are otherwise unchanged.
- No real records, provider sessions, microphone use or data changes were involved in this visual pass.

## Independent and clean-checkout verification — 2026-12-04 19:01

- Independent Codex **PASS** for the app-wide presentation checkpoint at UI commit `4199b8f1441a90ba1a5f1235a7596040d7c1a9c3` (clean verifier worktree).
- Independent Claude source review found **no defects** and confirmed the changes are presentation-only, but it was **process-blocked** because its session could not execute npm/typecheck/build/publication commands. It did not claim a test PASS.
- The coordinator then ran the full maintained suites in the clean verifier checkout at that exact commit: **1406/1406 unit tests** and **55/55 browser tests**, both exit 0. This closes the Claude reviewer's stated full-suite coverage gap; it is not mislabeled as a Claude-run pass.
- Owner visual acceptance remains pending; browser-independent acceptance by the external verifier remains unavailable.

## Accessible onboarding and suite update — 2026-12-04

- Post-sign-in onboarding choice added and verified: guide me / explore on my own, with the choice carried into the dashboard via a one-time query preference.
- Full builder suites after the change: **1409/1409 unit**, **56/56 browser**.
- Evidence screenshot: `docs/presentation/design/APP-WIDE-VISUAL-2026-12-04/ONBOARDING-2026-12-04.png`.
- The choice does not require literacy/education/technology disclosure and starts no live session, microphone or provider call.
- Presentation evidence counts updated to 1409/1409 and 56/56.

## Onboarding clean-checkout verification — 2026-12-04 19:18

- Exact onboarding checkpoint: UI `8c09402f0d1898bc3955ec396c49342e8831fd4e` in the clean verifier worktree.
- Browser suite: **56/56 passed**.
- Unit suite: **1409/1409 passed** when run alone.
- Evidence-integrity note: the first clean-verifier unit run ran while the browser suite was also active and produced four timing/session failures (three 5-second timeouts and one passive-session assertion). The four failing files passed when rerun alone (30/30), and the full unit suite then passed alone (1409/1409). These are recorded as environment-load flakiness, not suppressed or described as a clean first pass.
- Owner visual acceptance remains pending.

## Onboarding independent review — 2026-12-04 19:22

- Independent Codex **PASS** at UI `8c09402f0d1898bc3955ec396c49342e8831fd4e` (clean verifier worktree). It confirmed the accessible onboarding links, query initialization, preserved switch/read-aloud/completion behavior, and no live/mic/provider startup.
- Independent Claude source review found no defects but its session was process-blocked from executing npm/typecheck/build/publication; it did not claim a test PASS. The coordinator's clean-verifier runs at the exact commit: **1409/1409 unit** (alone) and **56/56 browser**.
- Recorded limitation: the first clean-verifier unit run was concurrent with the browser suite and produced four environment-load failures; the failing files and full unit suite passed alone. This is documented as test-environment flakiness, not suppressed.

## Onboarding read-aloud and focus — 2026-12-04

- The post-sign-in onboarding choice now includes a local **Read this choice aloud** action using browser speech synthesis; no microphone or provider is used.
- After sign-in, keyboard focus moves to the onboarding heading so screen-reader and keyboard users hear/see the next choice.
- Updated screenshot: `docs/presentation/design/APP-WIDE-VISUAL-2026-12-04/ONBOARDING-2026-12-04.png` — SHA-256 `F71230B6C5C1940F3988E81834D12E57051C026B2F3614E2BFFFB7A828C39871`.
- Full builder suites after the change: **1410/1410 unit**, **56/56 browser**.
- Owner visual acceptance remains pending.

## Onboarding read-aloud clean-checkout verification — 2026-12-04 19:39

- Exact checkpoint UI `774b1c7836a5d1ebe6c590d16c41436e1f76271c` in the clean verifier worktree.
- **1410/1410 unit tests** and **56/56 browser tests**, both exit 0.
- Read-aloud button enabled in browser; focus moves to the onboarding heading after sign-in; no microphone/provider action.
- Owner visual acceptance remains pending.

## Document-review read-aloud — 2026-12-04

- Added a local **Read this review aloud** control to the document review screen. It reads the document name, each field label/value, confirmation/uncertainty state, and an explicit “not legal advice; nothing sent or filed” boundary using browser speech synthesis.
- The control offers Stop reading while speaking, handles speech cancellation on unmount, and falls back to the existing text review.
- No microphone, provider call or automatic action is involved.
- Evidence screenshot: `docs/presentation/design/APP-WIDE-VISUAL-2026-12-04/DOCUMENT-REVIEW-READ-2026-12-04.png`.
- Regression coverage: `apps/web/src/dashboard/DocumentReview.test.tsx`.

## Document-review read-aloud verification — 2026-12-04 19:47

- UI checkpoint `ddc9eae849605d28005020c32beb05bceb8366f3`.
- Full builder suites after the change: **1411/1411 unit**, **56/56 browser**, typecheck/build/publication pass.
- The review read-aloud button is present in the browser-rendered review screen; the unit test verifies the spoken summary includes field labels and the not-legal-advice boundary.
- No microphone, provider call or automatic filing is involved.
- Owner visual acceptance remains pending.

## Review read-aloud clean-checkout verification — 2026-12-04 19:52

- Exact checkpoint UI `ddc9eae849605d28005020c32beb05bceb8366f3` in the clean verifier worktree.
- **1411/1411 unit tests** and **56/56 browser tests**, exit 0.
- The read-aloud control is rendered in browser; no microphone, provider or automatic action.
- Owner visual acceptance remains pending.

## Public-page skip links — 2026-12-04

- Added keyboard **Skip to main content** links to the landing, account and legal pages. Links are visually hidden until focused and move focus into the page main landmark.
- The landing skip link was verified by keyboard in the browser (first Tab stop, Enter moves focus to `#landing-main`).
- No visual change for mouse/touch users; no provider/microphone/action change.
- Full suites after the change: **1411/1411 unit**, **57/57 browser**.

## Skip-link clean-checkout verification — 2026-12-04 20:05

- Exact checkpoint UI `39b208e2ee370bf20e83373a40303fa58c82a0e0` in the clean verifier worktree.
- **1411/1411 unit tests**, **57/57 browser tests**, exit 0.
- Landing skip link is the first keyboard stop and moves focus into the main landmark; account/legal skip links use the same presentation.
- No provider, microphone or functional change.

## 200% text-resize reflow fix — 2026-12-04

- At 320px with text size doubled, the account and legal pages previously scrolled horizontally because form controls kept intrinsic widths. Fixed with box-sizing/min-width/max-width constraints and full-width inputs.
- Added a browser regression test across landing, account, legal, dashboard, review and privacy at 320px/200% text.
- Full browser suite: **60/60**; unit suite unchanged at **1413/1413**; typecheck/publication pass.
- No provider/microphone or functional change.

## Reflow clean-checkout verification — 2026-12-04 21:03

- Exact checkpoint UI `6615c10a8b7707397897d00a16d489764062d809` in the clean verifier worktree.
- **1413/1413 unit tests** and **60/60 browser tests**, exit 0.
- 200% text at 320px no longer causes horizontal overflow on landing, account, legal, dashboard, review or privacy.
- No functional/provider/microphone change.
- Owner acceptance remains pending.

## WCAG text-spacing coverage — 2026-12-04

- Added browser coverage applying WCAG text-spacing overrides (line-height 1.5, paragraph spacing 2em, letter spacing 0.12em, word spacing 0.16em) on a 320px screen across landing, account, legal, dashboard, review and privacy.
- No horizontal overflow on any route. This complements the 200% text-size reflow test.
- Full browser suite: **61/61**; unit suite **1413/1413**.
- No functional/provider/microphone change.

## WCAG text-spacing clean-checkout verification — 2026-12-04 21:13

- Exact checkpoint UI `5a6f40097486646cc271d9669593531053732cce` in the clean verifier worktree.
- **1413/1413 unit tests** and **61/61 browser tests**, exit 0.
- 200% text and WCAG text-spacing checks pass at 320px across landing, account, legal, dashboard, review and privacy.
- No functional/provider/microphone change.
- Owner acceptance remains pending.

## Reduced-motion landing control — 2026-12-04

- Added browser coverage for the landing page under `prefers-reduced-motion: reduce`: after a user interaction, hovering the video frame must not start playback.
- Full browser suite: **62/62**; unit suite **1413/1413**.
- No functional/provider/microphone change.

## Reduced-motion clean-checkout verification — 2026-12-04 21:23

- Exact checkpoint UI `b453043334c04c990d72e77f499481c0e2992574` in the clean verifier worktree.
- **1413/1413 unit tests** and **62/62 browser tests**, exit 0.
- Landing hover playback is suppressed under `prefers-reduced-motion: reduce`.
- No functional/provider/microphone change.
- Owner acceptance remains pending.

## Action-plan read-aloud — 2026-12-04

- Added local **Read this action plan aloud** with Stop reading. It reads the current steps and an explicit “possible steps, not legal advice; no eligibility/deadline decisions; nothing sent or filed” boundary using browser speech synthesis.
- No microphone, provider call or automatic action.
- Full suites after the change: **1414/1414 unit**, **62/62 browser**.
- Owner acceptance remains pending.

## Action-plan read-aloud clean-checkout verification — 2026-12-04 21:35

- Exact checkpoint UI `74ef848b2330516f228ab6e7b55bd48b1fa502fd` in the clean verifier worktree.
- **1414/1414 unit tests** and **62/62 browser tests**, exit 0.
- Local action-plan read-aloud and Stop reading are covered; no microphone/provider/automatic action.
- Owner acceptance remains pending.

## Account/legal skip-link browser coverage — 2026-12-04

- Browser-verified that the first keyboard Tab stop on `/account` and `/legal` is the skip link, and Enter moves focus to the page main landmark.
- Full browser suite: **63/63**; unit suite **1414/1414**.
- No functional/provider/microphone change.

## Account/legal skip-link clean-checkout verification — 2026-12-04 21:41

- Exact checkpoint UI `1cc642f03b27f7d41e4bbf29e951752bf555d907` in the clean verifier worktree.
- **1414/1414 unit tests** and **63/63 browser tests**, exit 0.
- Account and legal skip links are first keyboard stops and move focus to their main landmarks.
- No functional/provider/microphone change.
- Owner acceptance remains pending.

## Private-cases skip link — 2026-12-04

- Added the same keyboard skip link to all private-cases states, moving focus to the cases main landmark.
- Browser-verified first Tab stop and Enter focus on `/cases` alongside `/account` and `/legal`.
- Full suites: **1414/1414 unit**, **63/63 browser**; no functional/provider/microphone change.
- Owner acceptance remains pending.

## Private-cases skip-link clean-checkout verification — 2026-12-04 21:54

- Exact checkpoint UI `f0fb46074816d75ed2ba7334dbcec17fa9887de0` in the clean verifier worktree.
- Browser suite: **63/63 passed**.
- Unit suite: **1413/1414 passed**; the same pre-existing Windows native-containment flake failed in the full run and passed alone **18/18**. This remains a recorded environment flake, not suppressed.
- Case/account/legal skip links browser-verified; no functional/provider/microphone change.
- Owner acceptance remains pending.

### Publication-safety verification — 2026-12-04

- Secret scan PASS; secret tests 7/7; publication tests 12/12; current-file publication check PASS.
- Git-history publication scan was cancelled after ~10 minutes; no history-clean claim.

## Skip-link target correction — 2026-12-04

- Independent review found that skip links targeted the enclosing `main`, whose first focusable descendants were the header navigation—so they did not actually bypass the header.
- Retargeted: landing skip link now focuses the hero content after the header; account focuses a content wrapper after the header; legal focuses the form; signed-in private cases focuses a content wrapper after its header.
- Browser tests now verify that after activating a skip link and pressing Tab, focus does not land inside the page header.
- Full suites: **1414/1414 unit**, **63/63 browser**.
- Existing visual/functional behavior otherwise unchanged; owner acceptance remains pending.

## Skip-target correction and signed-in coverage — 2026-12-04

- Corrected all skip targets to content after headers: landing hero, account content wrapper, legal form, and signed-in cases content wrapper.
- Added a signed-in cases browser test with mocked same-origin auth/case responses; verifies `#cases-content` receives focus and next Tab stays outside the header.
- Verified next Tab after skip activation does not revisit header navigation on landing/account/legal/cases.
- Full suites: **1414/1414 unit**, **64/64 browser**.
- No functional/provider/microphone change; owner acceptance remains pending.

## Skip-target correction independent PASS — 2026-12-04 22:36

- Independent Codex **PASS** at UI `02ff0d89539cc3ac6fc941c5c490e9fb6e1f9e1b` for finding A11Y-01.
- Verified `#cases-content` exists after the signed-in cases header and is focusable; landing/account/legal targets also follow their headers.
- Signed-in cases browser test mocks same-origin auth/cases, asserts target focus and next Tab outside the header.
- Clean verifier at this checkpoint: **1414/1414 unit**, **64/64 browser**, typecheck/build/publication pass.
- Claude review may remain process-blocked from commands; no Claude test PASS is claimed from this recheck.
- Owner acceptance remains pending.

## Landing pointer target size — 2026-12-04

- Header, footer, live-Myra, transcript-summary and volume controls now have at least 24 CSS px pointer targets.
- Added browser coverage for all standalone landing navigation targets.
- Full browser suite: **65/65**; unit suite **1414/1414**; typecheck/publication pass.
- No functional/provider/microphone change; owner acceptance remains pending.

## Pointer-target and skip-target clean verification — 2026-12-04 22:45

- Exact checkpoint UI `e9a4c8eeaad63e9b8dc3bf9d2744b8125a3897f9` in the clean verifier worktree.
- Browser suite: **65/65 passed**.
- Unit suite: **1413/1414** with the same pre-existing Windows native-containment flake; that file passed alone **18/18**. Main unit suite passes **1414/1414**.
- Landing pointer targets and post-header skip targets are covered; no functional/provider/microphone change.
- Owner acceptance remains pending.

## Guided-tour read-aloud and stop — 2026-12-04

- The universal guided tour now has explicit local **Read this step aloud** / **Stop reading** behavior.
- Changing steps, switching to independent exploration, finishing or unmounting cancels local speech.
- No microphone, provider call or live session is involved.
- Full suites: **1414/1414 unit**, **65/65 browser**.
- This remains local browser narration, not Myra's live Dana voice and not a hands-free/live guided journey claim.

## Guided-tour read-aloud clean-checkout verification — 2026-12-04 23:10

- Exact checkpoint UI `cd13eb5dcd3a4e37c961333cab6173aeac4902da` in the clean verifier worktree.
- **1414/1414 unit tests** and **65/65 browser tests**, exit 0.
- Guide read-aloud now has Stop reading and cancels on step changes/exit; local browser speech only, no microphone/provider/live session.
- This is not the owner-gated live saved-persona guided journey.
- Owner acceptance remains pending.
