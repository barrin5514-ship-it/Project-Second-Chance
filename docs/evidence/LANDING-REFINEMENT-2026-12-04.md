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
  - Understand documents → `/dashboard/review`
  - Find employment → `/dashboard/employment-notice`
  - Access legal support → `/dashboard/legal-support`
  - Create an action plan → `/dashboard/action-plan`
- Removed the long about, trust, separate-introduction and explanatory sections that duplicated the hero/footer.
- Footer consolidates Privacy, About/Legal information, the “not legal advice” limitation, fictional/no-real-records boundary, No False Hope, Anam attribution and the local health status/retry.
- The approved Myra introduction script is unchanged; browser narration remains explicit and the transcript is available through an accessible disclosure.
- No automatic live session, microphone request or provider call; no forms on the landing page.
- Responsive desktop/mobile layout; 320px overflow checks pass.

## Screenshots for owner review

- `docs/presentation/design/LANDING-REFINEMENT-DESKTOP-2026-12-04.png` (1440px, SHA-256 `9ED835152D22A51C7F1792FEAB4229BDE985551EED875D59C70FC3FF523FF893`)
- `docs/presentation/design/LANDING-REFINEMENT-MOBILE-2026-12-04.png` (390px, SHA-256 `767318A56C2010BB55F7338DD9531595CC8CF73A9B5A5BBE79E2192469CD86F1`)

## Verification

Builder evidence:
- Landing unit tests: 9/9.
- Landing browser tests: 2/2 (including provider-request absence and 320px form-free/overflow checks).
- Full UI suites after the previous workstream remained green; rerun after this change is required and recorded separately.
- Accessibility checks in the implemented page include semantic header/nav/main/footer, one h1, labelled audio controls, accessible transcript disclosure, keyboard-focus styles, reduced-motion rule, and no auto audio.

## Limitations

- Owner visual acceptance of the refined page is pending.
- The actual Myra portrait is used instead of the mockup illustration in the reference, per the earlier visual decision.
- Browser verification in the independent BGLAD sandbox remains blocked at Chromium launch (separate evidence).
- `About` links to the existing `/legal` information page because no separate About route exists.
- Full visual consistency across account/cases/legal pages remains a separate master-directive workstream.
