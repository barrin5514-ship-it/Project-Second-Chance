# Owner actions required — 2026-12-04

These are the currently known owner decisions/actions. They do not authorize provider spend, real records, publication, merge or deployment.

## 1. Add the controlled client tools to the saved Anam persona

**Needed for:** a real end-to-end live Myra-guided journey and document-review assistance.

- Saved persona: `e2e06a71-3bef-40c6-abe3-629c212c01e8`
- Preserve: Mia avatar `e9d42cb2-cfb1-479e-ada5-2b45150d024e`, Dana voice, approved system prompt and expressivity.
- Add three client tools: `navigate_to_section`, `propose_draft_response`, `propose_review_correction`.
- Do **not** substitute an ephemeral persona without explicit owner approval.
- Exact Lab/API steps, JSON schemas and verification sequence: `docs/planning/ANAM-SAVED-PERSONA-TOOLS-OWNER-STEPS-2026-12-04.md`.
- **Estimated setup:** 15–25 minutes. **Then:** 1–2 hours of authorized live verification.

## 2. Choose the EXP-05 / OD-61 reconciliation decisions

**Needed for:** any implementation of the approved seven-day deletion option.

Decisions requested in `docs/architecture/EXP-05-OD61-RECONCILIATION-PROPOSAL-2026-12-04.md`:
- **D1:** May non-content deletion-control tombstones/ledger records outlive seven days? If yes, maximum retention and prohibited fields.
- **D2:** Are encrypted backups in scope for the seven-day bound, or must backup restore be disabled and backup copies disclosed?
- **D3:** Confirm the Anam/provider-held session-data disclosure; no physical/third-party erasure claim.
- **D4:** Confirm irreversible no-recovery UX and that the 30-day recovery design is not implemented.
- **D5:** Explicitly authorize implementation and independent security verification of an OD-61-compatible path. Until then EXP-05 remains OPEN/HIGH.

## 3. Choose an independent browser verification option

**Needed for:** independent reviewer browser assertions. Chromium exists and a direct verifier-worktree run passed landing 2/2, but the BGLAD Codex sandbox blocks browser launch under both tested sandbox modes.

Options in `docs/planning/INDEPENDENT-BROWSER-ENVIRONMENT-OPTIONS-2026-12-04.md`:
- allow the installed Chromium executable/loopback test port under a narrow verifier policy; or
- provide a loopback-only independent browser runner.
Do not use `danger-full-access`, disable the Chromium sandbox, or weaken browser tests.

## 4. Visual acceptance of the reference-matched landing page

Review the definitive owner reference against the updated implementation:
- Updated intro recording: `docs/presentation/design/MYRA-INTRO-SMILE-2026-12-05.mp4`
- Updated smile poster: `docs/presentation/design/MYRA-INTRO-SMILE-POSTER-2026-12-05.jpg`
- Reference: `docs/presentation/design/OWNER-LANDING-REFERENCE-2026-12-04.png`
- Side-by-side comparison: `docs/presentation/design/LANDING-REFERENCE-SIDE-BY-SIDE-2026-12-04.png`
- Desktop: `docs/presentation/design/LANDING-REFERENCE-MATCH-DESKTOP-2026-12-04.png`
- Tablet: `docs/presentation/design/LANDING-REFERENCE-MATCH-TABLET-2026-12-04.png`
- Mobile: `docs/presentation/design/LANDING-REFERENCE-MATCH-MOBILE-2026-12-04.png`
- Evidence: `docs/evidence/LANDING-OWNER-REFERENCE-MATCH-2026-12-04.md`
- Owner visual acceptance remains pending.

## 5. Owner live persona confirmation

Confirm Mia/Dana/prompt/expressivity and run the authorized live guided-action verification after action 1. This remains the gate for claiming the live journey complete.

## 6. Six separate synthetic demo accounts

The checked-in seed script `scripts/seed-six-demo-accounts.mjs` creates six separate synthetic accounts through the normal registration path after the registration-rate window resets. It is deliberately delayed/paced rather than bypassing the limiter. Once the run is confirmed, the owner needs only the synthetic credentials (stored outside the repository) and should not reuse them for real services.

## 7. Teacher/classroom acceptance

Final feature-lock/classroom acceptance remains separate; no acceptance or seven-day deletion compliance is claimed yet.

## Six-account state — 2026-12-04

- Six separate synthetic accounts and six fictional cases with 18 PDFs are seeded and verified (Jordan/classroom, Marcus, Taylor, Alex, Morgan, Cameron); no rate-limit bypass was used.
- Read-only isolation check: own case metadata/list/download 18/18 HTTP 200; 90/90 cross-account reads denied. Evidence: `docs/evidence/SIX-ACCOUNT-ISOLATION-2026-12-04.md`.
- This is a focused synthetic endpoint check, not an exhaustive authorization audit or production-security claim.
## Owner review actions — updated 2026-12-04 19:02

### Landing voice/visual acceptance (current priority)

Please review:

1. Authentic introduction MP4: `docs/evidence/assets/MYRA-INTRO-2026-12-04.mp4`
2. Short playback demonstration: `docs/presentation/design/MYRA-INTRO-PLAYBACK-DEMO-2026-12-04.mp4`
3. Desktop/tablet/mobile screenshots in `docs/presentation/design/LANDING-REFINEMENT-*-2026-12-04.png`
4. Live page at `http://127.0.0.1:5173/`

Confirm the avatar, voice/expressivity, layout, nameplate, disclosures, and whether the introduction is acceptable. The direct Anam avatar-video export was blocked (403); the current MP4 is an authorized screen recording from the saved persona. Owner acceptance is still pending.

### App-wide visual review

Screenshots and hashes for account, dashboard, legal, cases, Myra sign-in and Myra guidance are in `docs/evidence/APP-WIDE-VISUAL-2026-12-04.md` under `docs/presentation/design/APP-WIDE-VISUAL-2026-12-04/`. These are builder screenshots; owner visual acceptance is pending.

### Remaining decisions/actions

- Add the three client tools to saved Anam persona `e2e06a71-3bef-40c6-abe3-629c212c01e8` via the Lab/API steps document; preserve Mia/Dana/prompt.
- Decide EXP-05 D1–D5.
- Choose the independent-browser verifier option.
- Confirm the Anam account shows no unexpected charge from the one ~80-second free-tier recording session; no purchase/upgrade was intentionally initiated.

### Completed since the previous list

- Six separate synthetic accounts, six fictional cases and 18 PDFs verified (Jordan, Marcus, Taylor, Alex, Morgan, Cameron); no rate-limit bypass.
- Authentic local Myra introduction video produced and served locally; generic browser narration removed.
- App-wide navy/gold identity applied to legal, private cases, Myra sign-in and Myra guidance; main suites pass **1414/1414 unit** and **65/65 browser**; clean verifier browser **65/65**.

### Onboarding owner-review items — 2026-12-04

- Review screenshot `docs/presentation/design/APP-WIDE-VISUAL-2026-12-04/ONBOARDING-2026-12-04.png`.
- Confirm the post-sign-in guided/independent choice is acceptable.
- Confirm the dashboard starts in the chosen mode and remains switchable.
- Owner acceptance is pending; no live voice-guided journey is claimed.

### Demo Day/classroom runbook — 2026-12-04

- Classroom runbook: `docs/presentation/DEMO-DAY-RUNBOOK-2026-12-04.md`.
- Five-to-six-minute script: `docs/presentation/FIVE-MINUTE-PRESENTATION-SCRIPT-2026-12-04.md`.
- Deck PDF: `docs/presentation/Project-Second-Chance-MASTER-DEMO-2026-12-04.pdf`.

### Two-minute demo review — 2026-12-04

- Silent captioned draft: `docs/presentation/TWO-MINUTE-DEMO-DRAFT-2026-12-04.mp4` (117 seconds).
- Narration script/timing map: `docs/presentation/TWO-MINUTE-DEMO-2026-12-04.md`.
- Owner action: review the visual track and either record the narration from the script or request a different demo flow. This is not the final narrated demo and does not prove a live voice-guided journey.

## Voice-control addendum — actions and actual availability (2026-12-04)

- **Claude availability:** no writable Claude worker is available in this environment. BGLAD Claude is review-only and repeatedly process-blocked from commands. The addendum Claude implementation assignment cannot be represented as done. DeepSeek is building the local voice-control foundation and will stop at independent verification gates; owner must provide a writable Claude worker if Claude-authored implementation is mandatory.
- **Codex limitation:** BGLAD Codex can inspect and run unit/build/publication checks but cannot launch Chromium, so independent browser/hands-free acceptance cannot yet be claimed.
- **Owner Anam configuration:** still required for authentic live Myra actions; see the saved-persona tool steps linked in the first section. Until then, local voice control uses browser speech recognition/narration and is not Myra live Dana voice.
- **Voice-control foundation now present:** landing/dashboard/sitewide docks offer Start/Stop listening, read/explain/scroll/highlight/navigation, guided/on-demand requests, pause/resume/repeat/stop, safe refusal of sensitive commands, and one supported manual-entry dictation field with review/save still required. Browser speech may be processed by the browser vendor; Project Second Chance does not send it to Anam or its app server. Full app-wide voice entry, cross-page context, authentic persona actions and independent hands-free verification remain incomplete.
- **Deadline risk:** Dec 10 feature lock remains; the full addendum is at risk without the owner/browser/Claude dependencies. See docs/planning/VOICE-CONTROL-INVENTORY-2026-12-04.md.

- **Voice privacy wording:** browser speech recognition may process audio at the browser vendor and browser speech synthesis may use a remote voice; the app now discloses both and warns against passwords/sign-in/secrets. BGLAD Codex + Claude focused review passed at `19bcc53`. Independent browser/hands-free acceptance is still not performed.
