# Landing-page refinement — owner approval and implementation (2026-12-04)

## Approval

Owner-approved reference: `docs/presentation/design/OWNER-REFINED-LANDING-REFERENCE-2026-12-04.png` — SHA-256 `BC9DBEEF54BB177410C8E74D65D0A4954ECB289D702F35A36D42196AD8B1AB05`.

The owner approved refining the existing landing page rather than rebuilding it, with the requirements recorded as **OD-64** in the owner decision register.

## Implemented

- Existing page structure and health-check/audio behavior preserved; only the presentation and information hierarchy were refactored.
- Header reduced to the Project Second Chance logo/wordmark/tagline and **Sign In**.
- Hero:
  - shorter headline;
  - one concise audience description;
  - **Get Started** immediately visible;
  - actual owner-selected Myra portrait alongside the headline;
  - **Meet Myra**, role line, usable local narration controls, Anam attribution and collapsed transcript for accessibility.
- Four compact capabilities with icons and labels only:
  - Understand documents â†’ `/dashboard/review`
  - Find employment â†’ `/dashboard/employment-notice`
  - Access legal support â†’ `/dashboard/legal-support`
  - Create an action plan â†’ `/dashboard/action-plan`
- Removed the long about, trust, separate-introduction and explanatory sections that duplicated the hero/footer.
- Footer consolidates Privacy, About/Legal information, the “not legal advice” limitation, fictional/no-real-records boundary, No False Hope, Anam attribution and the local health status/retry.
- The approved Myra introduction script is unchanged; browser narration remains explicit and the transcript is available through an accessible disclosure.
- No automatic live session, microphone request or provider call; no forms on the landing page.
- Responsive desktop/mobile layout; 320px overflow checks pass.

## Screenshots for owner review

- `docs/presentation/design/LANDING-REFINEMENT-DESKTOP-2026-12-04.png` (1440px, SHA-256 `01E6BA974499DD2FA7B163562FFA3C3988FEC200E46924FEA1364B483F16659F`)
- `docs/presentation/design/LANDING-REFINEMENT-MOBILE-2026-12-04.png` (390px, SHA-256 `2E73C3B188D823BB4DC3AF6AF165BA0759052B028458C2E21AF98BFA9743C70A`)
- `docs/presentation/design/LANDING-REFINEMENT-TABLET-2026-12-04.png` (900px, SHA-256 `D6401F066E7BF5760AE6E19B54C0C97C0A39A555FC9A5DE5825195C8AEFA796A`)

## Verification

Builder evidence:
- Landing unit tests: 9/9.
- Landing browser tests: **3/3** (provider-request absence, tablet control/attribution separation, and 320px form-free/overflow checks).
- Full UI suites after the previous workstream remained green; rerun after this change is required and recorded separately.
- Accessibility checks in the implemented page include semantic header/nav/main/footer, one h1, labelled audio controls, accessible transcript disclosure, keyboard-focus styles, reduced-motion rule, and no auto audio.

## Limitations

- Owner visual acceptance of the refined page is pending.
- The actual Myra portrait is used instead of the mockup illustration in the reference, per the earlier visual decision.
- Browser verification in the independent BGLAD sandbox remains blocked at Chromium launch (separate evidence).
- `About` links to the existing `/legal` information page because no separate About route exists.
- Full visual consistency across account/cases/legal pages remains a separate master-directive workstream.

## 2026-12-04 correction — owner did not grant visual acceptance

**The prior simplified implementation was not accepted. This section controls the current landing direction; earlier screenshot hashes above are historical.**

- Owner required restoration of the original navy/gold/cream layout character with depth, gradients, refined typography and decorative details, a significantly larger rounded gold-bordered Myra presentation area with integrated nameplate, concise copy, Get Started, four compact capabilities, and mandatory disclosures.
- Header now restores **About / Resources / Privacy / Sign In** alongside the larger brand.
- Myra is presented as a large local prerecorded video with gold frame, integrated nameplate, prominent play control, pause/replay/volume/captions/transcript, and no auto live/mic/provider.
- Generic browser speech has been removed from the landing. The page serves the authentic saved-persona recording; details in `docs/evidence/MYRA-INTRO-VIDEO-2026-12-04.md`.
- Direct Anam avatar-video export returned 403 for this API key; an authorized screen recording of the real saved-persona session was used instead. No other avatar/voice was substituted.
- Owner visual/voice acceptance remains pending.

### Current screenshots (owner review)

- `docs/presentation/design/LANDING-REFINEMENT-DESKTOP-2026-12-04.png` — SHA-256 `F6112399E45E1F6C2E344E8188633260B463B93FB2CD3BC64D2CC8F1AD6BEC94`
- `docs/presentation/design/LANDING-REFINEMENT-MOBILE-2026-12-04.png` — SHA-256 `2F34C4228941DE894BCCCD3701E44FF81C389079AA0045EDCD23872837E1644A`
- `docs/presentation/design/LANDING-REFINEMENT-TABLET-2026-12-04.png` — SHA-256 `4480F1A5F151E120B3E5483DC68040A83EEC37F877EF83423A74AC54EA675887`
- Playback demonstration: `docs/presentation/design/MYRA-INTRO-PLAYBACK-DEMO-2026-12-04.mp4` — SHA-256 `6D4D4DEC5601DD7BCA3D98F60A1EEC824F805A0F58744D42F7FD55F5D461B264`
- Authentic introduction MP4: `apps/web/public/myra-intro.mp4` — SHA-256 `094C785304B81E5F340310971D80A504629506FB0F8D4CF188809DD727F10377`

### Current verification

- Landing unit tests 9/9; landing browser tests 3/3 (provider absence, large video/tablet controls, 320px form-free and no overflow).
- Full builder suites must be rerun after the video/layout change; record actual results separately.
- Actual video playback was observed (`currentTime` advanced, not paused); pause/replay/volume/captions/transcript controls present.
- Owner must review the actual voice/expressivity; independent browser remains blocked by verifier sandbox.

## Independent verification — authentic video landing (2026-12-04)

- Independent Codex **PASS** and independent Claude **PASS** at commit `4106e49eff05fc69caa5a95e16231c5b37d5b08c` on `verify/demo-1bc6d89`.
- Verified: clean checkpoint; landing unit 14/14, typecheck, build and publication check; original navy/gold/cream depth, header navigation, large gold-bordered integrated Myra video/nameplate, concise copy, Get Started, four capabilities, consolidated disclosures; local MP4/poster/VTT/transcript; no generic browser speech; no live/mic/provider call; keyboard/tap/click playback, pause/replay/volume/captions; explicit-pause/focus/ended hover guards and pending-hover cancellation.
- Claude low-severity test-hygiene note (prototype restoration) and an unverified touch-device hover hypothesis are recorded in the BGLAD run; neither is a confirmed product defect. Owner visual/voice acceptance remains pending and was not claimed by either reviewer.
- The reviewers could not listen to the video or confirm the voice; owner review of the MP4/playback is required.

## Final authentic-video landing verification — 2026-12-04

- Independent Codex **PASS** and Claude **PASS** at `4106e49eff05fc69caa5a95e16231c5b37d5b08c`.
- Full builder suites after the hover/test additions: **1406/1406 unit** and **55/55 browser**.
- Landing suite: **14/14**, including focus-before-pause, pending-hover cancellation by the play control, ended-state suppression, explicit-pause hover suppression, local media, no autoplay and no provider/live/mic integration.
- Actual local MP4: `apps/web/public/myra-intro.mp4`; poster/captions/transcript included. Screen recording and desktop/tablet/mobile evidence are in the presentation design folder.
- Owner visual and voice acceptance remains pending. Reviewers could not listen to the video; the owner must confirm the saved-persona avatar/voice and visual result before acceptance.
- Direct Anam avatar-video export remains unavailable (403) for the current API key; no additional-charge claim is made beyond the free-tier session used for the authorized recording.
