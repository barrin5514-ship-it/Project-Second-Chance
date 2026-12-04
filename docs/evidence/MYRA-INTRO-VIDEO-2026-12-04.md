# Authentic Myra introduction video — production record (2026-12-04)

## Result

The public landing page now plays a **locally served prerecorded introduction delivered by the owner-approved Myra avatar**, not generic browser speech.

- Video: `apps/web/public/myra-intro.mp4` (also copied to `docs/evidence/assets/MYRA-INTRO-2026-12-04.mp4`)
  - 576×384 H.264 video, AAC audio, 39.21 seconds, 2,037,293 bytes
  - SHA-256 `094C785304B81E5F340310971D80A504629506FB0F8D4CF188809DD727F10377`
- Poster: `apps/web/public/myra-intro-poster.jpg`
  - SHA-256 `F7E7DFE491D53BBE471B356EE87F489A41D1194A75E4F887272442FE9B1FD959`
- Captions: `apps/web/public/myra-intro.vtt` (English; approximate cue timing, exact approved wording)
- Playback demonstration screen recording: `docs/presentation/design/MYRA-INTRO-PLAYBACK-DEMO-2026-12-04.mp4`
  - 1280×720 H.264/AAC, 10 seconds
  - SHA-256 `6D4D4DEC5601DD7BCA3D98F60A1EEC824F805A0F58744D42F7FD55F5D461B264`
  - Visual playback was screen-recorded; audio was muxed from the same authentic intro MP4, so alignment is approximate. The full introduction MP4 above is the authoritative audio/video.

## Approved script delivered

> Hello, I'm Myra. Welcome to Project Second Chance. Whether you're navigating the criminal justice system, rebuilding your life after incarceration, facing employment barriers, or struggling to understand important legal documents, we're here to offer clarity and support. You don't need to understand complicated legal language or be comfortable with technology. You can simply talk to me, and we can work through things together, one step at a time. I'm not an attorney, but I can help you understand information, explore resources and find qualified legal assistance. Whenever you're ready, we can get started.

## Production path and restrictions

### Direct export attempt — blocked

Anam's documented avatar-video export API was attempted with the exact saved persona and the approved script:

```text
POST https://api.anam.ai/v1/avatar-videos
personaId: e2e06a71-3bef-40c6-abe3-629c212c01e8
```

The API returned **403 “This API key does not have write access to avatar videos.”** No render job, no provider-side video artifact and no charge were created by this attempt.

### Authorized screen-recording fallback

Because direct export was unavailable, the introduction was recorded from a real Anam session using the **saved persona**:

- Saved persona ID: `e2e06a71-3bef-40c6-abe3-629c212c01e8` (exact; token was minted through the existing server route).
- The SDK session used the saved persona snapshot, therefore the approved **Mia avatar and Dana voice** configuration; no stock avatar, stock voice, ephemeral persona or generic TTS was substituted.
- `disableInputAudio: true`; no microphone permission or microphone audio was used.
- The client received the video and audio media tracks and recorded them together with `MediaRecorder`; the intro was spoken with the SDK's `talk()` command using the exact approved script. The language model/persona prompt was not involved in generating the words.
- One ~80-second free-tier session; token attempt lifecycle was marked started/stopped, and streaming was stopped. No repeated/duplicate session, purchase, plan upgrade or overage was intentionally initiated. Billing was not accessed; the owner should confirm the Anam account shows no unexpected charge.
- Raw WebM (21 MB) was trimmed to the 39.2-second finished MP4 and is not committed; the provider watermark remains visible (not removed).
- No owner `.env` values, API key, token or runtime secrets were logged, printed or committed.

## Landing playback implementation

- Large rounded gold-bordered Myra presentation area with integrated “Meet Myra / Your AI guidance assistant” nameplate.
- Prerecorded local `<video>` with poster; no automatic playback on load.
- Prominent play control over Myra; clicking, tapping and keyboard activation supported.
- Hover playback only after a user interaction and only when reduced motion is not requested.
- Pause, replay, volume, captions on/off and full transcript.
- Custom caption bar below the video (not over Myra’s face) with accessible live announcement; native track retained locally.
- One video element prevents overlapping playback; Replay seeks to zero.
- No live Anam session, microphone request or provider call occurs when visitors play the local video.
- If the local video fails, an honest error and transcript are shown; no generic browser narration is used as a substitute.

## Verification boundaries

- The recorded frames show the actual owner-approved Mia avatar. The saved persona exact ID was used for the session; the audio track is present and non-silent.
- The builder cannot subjectively verify Dana voice quality/expressivity or the owner’s acceptance by listening in this interface. **Owner review of the MP4 and playback is required before acceptance.**
- The provider watermark and 576×384 source resolution are visible limitations of the recorded approach.
- Direct provider video export remains unavailable with the current API key; an owner-created key with avatar-video write access could produce a cleaner render if desired.
- No additional-charge or billing-clearance claim is made beyond the free-tier session described.

## Playback controls verified in browser

- Play started the local video (`currentTime` advanced; not paused) without any provider request.
- Pause, replay, volume, captions toggle and transcript controls are present.
- 320px, tablet and desktop screenshots and the screen recording were captured for owner review.

## Hover safety correction — 2026-12-04

Independent review identified a medium usability/accessibility defect in the first hover implementation: automatic hover could resume after the visitor explicitly paused, and focus/mouse entry could cause the in-frame Play control to toggle in the wrong direction.

Corrected behavior:

- Hover playback is deliberate and delayed by 700 ms after a real user interaction.
- It is disabled for reduced-motion preferences, after an explicit Pause, after the video ends, and when the pointer moves onto the in-frame Play control (pending hover is cancelled).
- Keyboard focus never starts playback.
- Clicking/tapping/keyboard activation of Play after a pause starts exactly once.
- Behavioral tests cover explicit-pause hover suppression, focus-before-pause, pending-hover cancellation by the play control, and ended-state suppression (landing suite 14/14).
- The attribution now says “saved Myra persona” rather than making an unverified approved-voice claim; owner voice acceptance remains required.
