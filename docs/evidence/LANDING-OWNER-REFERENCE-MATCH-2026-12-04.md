# Landing visual reference match — 2026-12-04

## Owner direction

The owner supplied a definitive landing reference and asked for the warm capability shelf, larger gold icons with dark navy labels, reference spacing/proportions/typography/buttons, restored depth, and a portrait Myra frame with integrated nameplate and overlaid play button. The authentic Myra introduction and all playback/accessibility behavior must be preserved.

Reference asset: `docs/presentation/design/OWNER-LANDING-REFERENCE-2026-12-04.png`
SHA-256: `08C9EDD390FEAE360C6E4984647D38F402CE41CC77E0D16742452D57F20690B9`

## Changes made

### Capability shelf

- Restored the warm ivory/cream shelf behind the four capabilities with a subtle top gold border and inset/outer depth.
- Increased desktop icons to about 88px (roughly 66px at tablet, 51px at narrow mobile).
- Icons are now gold; labels are dark navy and title-cased.
- Preserved all four capability links and destinations.

### Header and hero

- Restored the navy/gold header character: larger serif uppercase wordmark, gold scales mark, and the owner-reference tagline “Guidance · Resources · Opportunity”.
- Rounded the primary/secondary buttons to match the reference, keeping their gold/outline treatments and arrow/play cues.
- Restored layered background gradients and a soft warm glow behind the portrait, while clipping the decorative glow so the page does not overflow horizontally.

### Myra portrait

- Changed the frame to a portrait 4:5 gold-bordered presentation matching the reference.
- The same local authentic MP4 is used; it is cropped with `object-fit: cover` inside the portrait frame. No stock avatar, stock voice, replacement video or provider call was introduced.
- The compact circular play control is overlaid above the integrated navy/gold “Meet Myra / Your AI guidance assistant” nameplate.
- Captions, transcript, play/pause, replay, volume and caption controls remain below the portrait as before.

## Preserved behavior and safeguards

- The landing still autoplays nothing, requests no microphone, and starts no live Anam session or provider request.
- Existing hover-after-interaction behavior, pause/replay, captions, transcript, skip link and keyboard access are preserved.
- The authentic video evidence file and transcript were not replaced.
- Horizontal overflow is prevented at mobile/tablet/desktop widths.

## Verification

- Landing unit tests: **14/14 passed**.
- Landing browser tests: **6/6 passed** (the tablet check now asserts a large portrait video and visible controls, reflecting the owner-directed portrait frame rather than the old landscape width threshold; 320px, reflow and reduced motion remain covered).
- Accessibility reflow tests: **4/4 passed**.
- Full browser suite: **65/65 passed**.
- Full unit suite: **1414/1414 passed**.
- Typecheck: pass.
- Visual comparison performed side by side with the owner reference; see comparison image below.

## Owner-review artifacts

- Reference: `docs/presentation/design/OWNER-LANDING-REFERENCE-2026-12-04.png`
- Side-by-side comparison: `docs/presentation/design/LANDING-REFERENCE-SIDE-BY-SIDE-2026-12-04.png` (SHA-256 `8C60D6F3...378E18`)
- Desktop screenshot: `docs/presentation/design/LANDING-REFERENCE-MATCH-DESKTOP-2026-12-04.png` (SHA-256 `1A26F0D2...C9C52A`)
- Tablet screenshot: `docs/presentation/design/LANDING-REFERENCE-MATCH-TABLET-2026-12-04.png` (SHA-256 `D80D5322...E5EC281`)
- Mobile screenshot: `docs/presentation/design/LANDING-REFERENCE-MATCH-MOBILE-2026-12-04.png` (SHA-256 `551EBAE1...601E9D0`)

## Honest limitations

- This is a builder visual comparison; **owner visual acceptance is still pending**.
- The layout intentionally remains responsive: at narrow widths the hero stacks and the four capabilities reflow to two columns for readability rather than shrinking the reference desktop composition.
- The real introduction video is landscape; the portrait frame crops it rather than substituting an image.
- Playback controls and transcript remain visible for accessibility, so the page is slightly taller than the reference crop.
- No claim of pixel-perfect identity or owner approval is made.

## Landing reference-match clean-checkout verification — 2026-12-04 23:37

- Exact checkpoint UI `61adaa25029d2ca5761f913eca9f3161da7b0a6b` in the clean verifier worktree.
- **1414/1414 unit tests** and **65/65 browser tests**, exit 0.
- Landing unit 14/14; landing browser 6/6; accessibility reflow 4/4; typecheck pass.
- Side-by-side comparison and desktop/tablet/mobile screenshots captured from this checkpoint.
- The authentic local Myra MP4, captions, transcript, play/pause/replay/volume/captions, hover rules, skip link and no-autoplay/no-mic/no-provider safeguards remain.
- Owner visual acceptance is still pending; no pixel-perfect or acceptance claim.


## Voice-help addition — 2026-12-04

- A compact local **Voice help** panel now appears below the landing intro controls. It starts collapsed and does not request a microphone until the visitor presses **Start voice help**, then **Start listening**.
- The reference-matched layout, authentic Myra video and playback remain unchanged.
- See `docs/evidence/VOICE-CONTROL-FOUNDATION-2026-12-04.md`.


## Smile cover and microphone affordance — 2026-12-05

- The cover now uses an authentic pre-speech frame from the existing recording; a 2-second silent hold shows it before the approved script begins. No provider session/charge or new narration was used.
- A microphone icon on the frame opens and focuses local Voice help; it does not start the microphone. The icon gently glows during the authentic “You can simply talk to me…” line and respects reduced motion.
- Pause/Resume guidance and cross-page pause/mode preferences were added.
- Updated intro, poster, captions, screenshots and hashes: `docs/evidence/FINAL-LANDING-SMILE-VOICE-2026-12-05.md`.
