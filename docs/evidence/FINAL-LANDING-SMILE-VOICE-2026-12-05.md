# Final landing refinement — smiling cover, microphone affordance and updated intro — 2026-12-05

## Owner direction

Preserve the existing landing layout, colors, typography, proportions and capability section. Replace the video cover with an authentic smiling Myra image, start the introduction with a welcoming smile before speaking, add an intuitive microphone/speaker voice-help affordance, and preserve all approved avatar/voice/script and security/accessibility safeguards.

## Updated introduction

- Source: the existing authentic saved-persona recording (Mia avatar, Dana voice, approved script). **No new Anam session, provider call, charge or stock/generic narration was used.**
- The new local intro is **41.2 seconds**:
  - a **2-second held authentic frame** from the recording (the most natural pre-speech, eyes-open, near-smile frame) appears first with no speech;
  - the original approved 39.2-second recording follows unchanged in video/audio content;
  - the same approved script and voice are preserved.
- Captions and the in-app caption timing were shifted by exactly 2 seconds to remain synchronized. Script text is unchanged.
- The poster is the same authentic frame, not a generated or retouched face.
- The previous authentic intro is preserved as evidence at `docs/evidence/assets/MYRA-INTRO-PRE-SMILE-2026-12-05.mp4`.

### Files

- Updated intro: `apps/web/public/myra-intro.mp4`
  - SHA-256 `41256B04148E1674C6F09E572B51BB9C052AC3BCA06FFC697607978607500897`
  - duration 41.2 s
- Poster: `apps/web/public/myra-intro-poster.jpg`
  - SHA-256 `F305B12FE8A1D729AB5907A54A478CC79846D7D1860C23B0DEB9643E06FBBD71`
- Captions: `apps/web/public/myra-intro.vtt`
  - cues begin at 00:00:02.000 after the held smile.
- Owner-review copies:
  - `docs/presentation/design/MYRA-INTRO-SMILE-2026-12-05.mp4`
  - `docs/presentation/design/MYRA-INTRO-SMILE-POSTER-2026-12-05.jpg`

### Honest visual limitation

The authentic recording does not contain a broad, posed smile. The selected pre-speech frame is the most natural eyes-open, warm/neutral expression available. It is not retouched or synthesized. If the owner requires a clearly broader smile, a new authentic recording session would be required; that would need owner approval for any provider use/charge. No generic or altered Myra image was substituted.

## Voice-help affordance

- A gold **microphone icon** now appears on the Myra video frame. It is visually recognizable, has the accessible name “Voice help: Myra can guide you through this website”, and is described by the authentic intro line: “You can simply talk to me, and we can work through things together, one step at a time.”
- Clicking the microphone icon opens the compact local Voice help panel, scrolls it into view and focuses **Start listening**. The microphone is not enabled until that explicit click.
- During the authentic portion where Myra says “You can simply talk to me…”, the microphone icon gets a subtle invitation glow (disabled under reduced motion).
- Voice help now includes explicit **Pause guidance** / **Resume guidance** controls, plus Start/Stop listening. Paused preference is stored across pages; guidance mode preference is stored; no automatic greeting or microphone start occurs on load.
- The existing no-repetition/no-auto-interruption behavior is preserved: page narration occurs only after an explicit Guided request or a page change while the saved Guided preference is active and guidance is not paused.
- Browser speech recognition may send microphone audio to the browser vendor; browser speech synthesis may use a remote voice. The panel/Privacy page disclose this. Passwords/sign-in/secrets warnings remain.

## Verification

- Landing unit tests: 14/14 (including microphone affordance/description).
- Voice unit tests: 8/8 incl. 2 new trigger/pause tests.
- Landing and voice browser tests: 11/11 targeted.
- Full suites and exact clean checkpoint recorded in the status/evidence after the final run.
- No provider request on landing; the intro is served locally; microphone is off until Start listening.

## Owner-review artifacts

- Updated desktop screenshot: `docs/presentation/design/LANDING-REFERENCE-MATCH-DESKTOP-2026-12-04.png` (SHA-256 `1A26F0D23465ED02B8223E05BD1764D5CAF33D34FD932E53840C08FE12B9C52A`)
- Tablet: `docs/presentation/design/LANDING-REFERENCE-MATCH-TABLET-2026-12-04.png` (SHA-256 `D80D53220E1D3842214AF9D75A4C9F86EAEFC084450B00BAB6BFE65C8E5EC281`)
- Mobile: `docs/presentation/design/LANDING-REFERENCE-MATCH-MOBILE-2026-12-04.png` (SHA-256 `551EBAE1257BA4D514FFC0BC667B8D687C8A84C275261081323FFBC45601E9D0`)
- Side-by-side reference comparison: `docs/presentation/design/LANDING-REFERENCE-SIDE-BY-SIDE-2026-12-04.png` (SHA-256 `8C60D6F35433D59A2ACE53023A07C3902E0BDC747899339736B32EDA63378E18`)

Owner visual/voice acceptance remains pending.


## Authentic verbal offer

The approved introduction already contains the authentic Myra line: “You can simply talk to me, and we can work through things together, one step at a time.” That is the verbal offer used here. No new narration, synthetic Dana voice splice or provider session was added. An explicit new sentence (the owner-suggested wording) would require an owner-approved new authentic recording and confirmation that any provider use/charge is acceptable.

## Final verification — 2026-12-05

- Main unit suite: **1437/1437 passed** (94 files); browser **70/70 passed**.
- Main browser suite: **70/70**.
- Focused browser checks: landing 6/6 and voice 5/5.
- No provider request on landing; microphone starts only after Start listening.


## Independent focused review — 2026-12-05

- BGLAD Codex + Claude overall **PASS** at UI `1f18fb3255f89ed340d5ca36ad126def2a79b12e` for the landing voice-help focus/reduced-motion correction and the final refinement.
- Codex verified reduced-motion auto scrolling, focus of Start listening when supported, focus of the Voice help heading and typed fallback when unsupported, tests/build/typecheck/publication, and the additive layout/authentic intro changes.
- Neither reviewer launched a browser or claims hands-free/owner visual/voice acceptance.

### Clean-checkpoint final landing verification — 2026-12-05 02:39

- Clean verifier at UI `1f18fb3255f89ed340d5ca36ad126def2a79b12e`: **70/70 browser tests passed**.
- Main suites at the same UI commit: **1437/1437 unit**, **70/70 browser**.
- BGLAD Codex + Claude focused review at `1f18fb3`: overall **PASS** for reduced-motion scrolling, focus behavior and final landing refinement.
- Browser-independent hands-free/visual/voice acceptance is still not claimed; owner review pending.
