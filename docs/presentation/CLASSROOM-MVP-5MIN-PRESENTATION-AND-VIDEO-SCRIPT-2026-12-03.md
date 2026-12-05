# Classroom MVP 5â€“6 minute presentation and 2-minute video script (2026-12-03)

Status: draft for owner/teacher review. Synthetic-only. Every fact must remain within verified scope; do not imply production readiness or legal advice.

## Five-to-six minute presentation

### Slide 1 â€” Title and disclosure (0:00â€“0:20)
**On screen:** Project Second Chance â€” a classroom MVP for understanding employment notices with Myra. Synthetic demonstration only; local, nonpublic; not legal advice.
**Narration:** â€œThis is a synthetic classroom prototype. It does not use real records, live AI providers or production data. It helps people organize a confusing employment document and find grounded, labelled information.â€

### Slide 2 â€” The problem and the design goal (0:20â€“0:55)
**On screen:** People receive notices they do not understand; generic chatbots can invent law or deadlines.
**Narration:** â€œOur goal was not to guess legal outcomes. It was to help someone review their own document, confirm the facts that matter, and get plain-language information with clear boundaries. The design decisions follow from that: evidence before advice, consent before context, and no false hope.â€

### Slide 3 â€” Design decisions (0:55â€“1:35)
**On screen:** Four decisions: (1) confirmed context only; (2) consent gate; (3) synthetic, cited legal-information corpus with safe abstention; (4) local/mock provider-independent conversation with fallback.
**Narration:** â€œFirst, Myra uses only details the person has confirmed or corrected, with provenance. Second, document guidance requires explicit consent, remembered server-side and revocable. Third, legal statements come from a labelled synthetic corpus with citations, and unsupported questions fall back to uncertainty rather than invented advice. Fourth, the classroom conversation is deliberately mocked: deterministic, local, no network, and clearly disclosed, so the demonstration is stable and bounded.â€

### Slide 4 â€” Demonstration: document to guidance (1:35â€“3:00)
**On screen:** Screens/steps: synthetic account â†’ case â†’ small synthetic PDF â†’ extraction/review â†’ confirm/correct a field â†’ employment notice guidance â†’ copy-only draft gate.
**Narration:** â€œHere is the path. I sign in as a fictional user, create a synthetic case, upload a small fictional notice, and run local extraction. I can see where each detail came from, then confirm or correct it. Only confirmed context is used in the employment-notice path. The response draft is editable but copy-only; there is no send, file or submit control. The court-search fallback is clearly fictional and offers guided official lookup instead of pretending to be a live court result.â€
**Spoken caveat:** â€œNo real record is processed in this demonstration.â€

### Slide 5 â€” Myra conversation preview (3:00â€“4:00)
**On screen:** `/myra` conversation preview with simulation banner; consent/context state; scripted reply and labelled safe fallback.
**Narration:** â€œThis optional preview shows the interaction style. It is simulated: replies are scripted locally, no AI provider is called and no message is sent. Consent controls whether document context can be used. An eligibility question receives a labelled safe fallback and no invented citation. The interface is responsive, keyboard-operable and reduced-motion aware. The accepted baseline remains the primary demonstration; this preview is optional and clearly labelled.â€

### Slide 6 â€” Evidence: what was verified (4:00â€“5:05)
**On screen:** Verified figures table:
- Accepted UI baseline: 1,287/1,287 maintained UI tests; 28/28 dashboard Playwright; Codex PASS at `4843b34`.
- Mocked preview: independent Codex normal run 9/9 browser tests in 26.9 s; 369/369 targeted UI; typecheck PASS.
- Extraction/PDF correction: independent Codex full maintained 1,205/1,205 and API 971/971; Helvetica budget 2,459 ms vs unchanged 8,000 ms.
- Synthetic/local/mock boundaries and clean process teardown verified.
**Narration:** â€œThese are verified figures from the exact commits. The preview was run independently in Chromium with a normal exit and clean teardown. The extraction recovery was also independently verified after we traced test failures to parallel CPU contention, not a product regression. We did not weaken assertions or hide failures.â€

### Slide 7 â€” Boundaries, status and next step (5:05â€“6:00)
**On screen:** Classroom MVP vs production readiness. Open items: teacher scope confirmation; owner acceptance; full integrated rehearsal; accessibility hardening; production EXP-05 and backups/recovery.
**Narration:** â€œFor the classroom, the remaining gates are teacher confirmation, a controlled end-to-end rehearsal and owner acceptance. Production is intentionally separate: deletion control records, encrypted recovery and backups, no-resurrection and full security verification remain open. We are not claiming production readiness. The classroom goal is a stable, transparent demonstration of what works and what is simulated.â€

## Two-minute video script

### 0:00â€“0:10 â€” Title/disclosure
Screen title; voiceover: â€œProject Second Chance, synthetic classroom demonstration. No real records, no live AI provider, not legal advice.â€

### 0:10â€“0:35 â€” Document review
Screen recording of accepted baseline: synthetic account â†’ case â†’ small fictional PDF â†’ review extraction â†’ confirm one detail. Voiceover emphasizes provenance and user confirmation.

### 0:35â€“1:00 â€” Employment guidance
Show employment-notice guidance and editable copy-only draft gate. Voiceover: â€œConfirmed details only; no send or file; no deadline calculation.â€

### 1:00â€“1:30 â€” Myra preview
Show `/myra` with visible simulation banner, consent off/on, scripted reply, labelled safe fallback. Voiceover: â€œDeterministic local simulation; no network or provider; consent controls context; eligibility questions get safe uncertainty.â€

### 1:30â€“1:50 â€” Privacy and evidence
Show privacy/local-storage copy and verified facts: independent 9/9 browser preview, 369/369 UI, 1,205/1,205 maintained, 971/971 API. Voiceover distinguishes classroom evidence from production.

### 1:50â€“2:00 â€” Close
Screen: classroom MVP status and boundaries. Voiceover: â€œStable classroom prototype; production security remains a separate, open workstream.â€

## Recording rules
- Synthetic/fictional data only; no real names, records, owner paths, keys, runtime directories or provider credentials.
- Captions recommended; keep visuals legible at classroom projection; avoid rapid transitions.
- If the optional preview fails during rehearsal, use only the accepted baseline and edit it out of the final video.
- No claim of production readiness, legal advice, live court data or live AI.

## Slide deck (2026-12-03)

- **Deck:** `docs/presentation/Project-Second-Chance-Classroom-MVP-5MIN-2026-12-03.pptx` â€” **7 slides, 16:9**, rendered/visually checked.
- **Alignment:** problem, design decisions, demo flow, simulated Myra preview evidence, verified facts, and classroom/production boundary â€” matching this approved 5â€“6 minute script; synthetic-only with no production-readiness claim.
- **Status boundary:** OD-57 conditional technical acceptance retained; owner evaluation environment recorded (accepted backend PID 31692 / UI PID 42844); **final owner/teacher acceptance pending**; production EXP-05 and PDF containment remain OPEN.

## Draft silent storyboard video (external, not committed)

- **Location:** owner-evaluation folder (external to the repository; **not committed**).
- **Draft specs:** 1280Ã—720 VP9 WebM, exactly **2:00**, **1 fps**, **763,635 bytes**, generated from the approved storyboard frames; **no audio/narration**.
- **Status:** **draft silent storyboard only** â€” not the final video and not presentation acceptance. The final narrated/screen-recorded 2-minute video remains **pending owner/demo capture**. The bundled media tool lacks mp4/concat muxers; **no external installs** were performed.
- Other external materials: feedback form, evaluation scenario and synthetic PDF remain outside the repository. Committed presentation deck is `f503c7c` (7 slides, 16:9). Owner environment PIDs 31692/42844 on 3001/5173 are healthy and awaiting Step 1 feedback; no runtime/design changes; OD-57 conditional acceptance retained; final owner/teacher acceptance pending; production EXP-05/PDF containment OPEN.

## Addendum â€” late 2026-12-03 final demo integration (UI `1bc6d89`)

This is a dated addition to the approved-style draft, not a replacement for the earlier script or deck.

### What changed for the classroom demo

- The approved dashboard concept was visually refreshed (navy/cream/gold, pastel cards, inline icons) using the owner-supplied images as styling references only. No layout redesign, no new product claims.
- Myra is now available as a clearly labelled **local text guide** on the dashboard (interactive simulated chat), on `/myra` (existing simulated conversation and consent page) and through a small **Ask Myra** launcher on the account, private-case, legal and landing pages.
- The simulated assistant makes no AI-provider request, reads no case/document context and does not activate a microphone. It explicitly says replies are pre-scripted on the device and nothing typed leaves the page.
- The Myra page container/form styling was corrected so its content is readable and consistent with the refreshed app.

### Adjusted live demonstration emphasis

1. Show the refreshed dashboard and open **Ask Myra** from the dashboard; ask â€œWhat does a notice usually say?â€ and show the simulated reply and local-only notice.
2. Show `/myra`, consent OFF/ON and the safe fallback for an eligibility question. Say plainly that the conversation preview is simulated.
3. If time allows, show the **Ask Myra** launcher on `/account` or `/legal` and close it with Escape.
4. Keep the document review, copy-only employment draft, fictional court lookup and synthetic legal-information segments from the earlier script.
5. Do not claim a live avatar, voice, Anam session, document-aware chat or live AI. The configured Anam avatar/voice remains **BLOCKED** pending owner spending limits and explicit testing authorization.

### Updated builder evidence (exact commits)

- UI `1bc6d89`, parent `70f2865`; full maintained suite **1345/1345** (84 files), typecheck 0, production build 0, dashboard/Myra browser suite **37/37**, publication/share checks PASS.
- Integrated synthetic rehearsal: persistence backend `8661ec9` + UI `1bc6d89`; account, case, synthetic PDF upload, `/myra` consent/conversation, dashboard assistant and live document review all exercised successfully with an isolated runtime.
- Independent Codex/Claude verification is recorded separately once it exists; do not cite it before then.
- Earlier evidence in the body remains historical and accurate for its own checkpoints. The accepted baseline `4c60089`/`4843b34` and frozen fallback `e6a4316` remain preserved.

### Slide 8 added â€” final demo integration (late 2026-12-03)

- The committed deck now has an eighth 16:9 slide: **â€œRefreshed dashboard. Local Myra. Verified.â€**
- It uses the post-refresh dashboard screenshot and states: local simulated Myra across the app; no live avatar/voice/provider/microphone; Codex PASS (1,349 unit tests, 41/41 browser checks, typecheck, build, publication); Claude Code PASS; Anam/avatar blocked pending owner budget and authorization; synthetic-only and owner/teacher acceptance pending.
- Slide 6 remains the earlier historical evidence table for the prior checkpoints. Do not present its older figures as the final-candidate results; slide 8 is the current update.
- The deck is 8 slides; the five-to-six-minute narration above remains the primary script. The additional slide can replace part of the â€œverified factsâ€ discussion rather than extend the running time.

## Two-minute video â€” silent screen-capture draft (2026-12-04)

- **File (external, not committed):** `Project-Second-Chance-final-demo-screen-DRAFT-2min-2026-12-04.webm` in the owner-evaluation folder.
- **Technical:** VP9, 1280Ã—720, 25 fps, **1:55.24**, 14,019,750 bytes, SHA-256 `22a54af136e23d58e33ea41310f3b3f03d77de5cdf37f1f1c1da1d2dfa63a0db`.
- **Content sequence:** landing page with sitewide Ask Myra helper â†’ refreshed dashboard and simulated dashboard assistant â†’ employment-notice, action-plan, court-records and privacy views â†’ `/myra` simulated conversation with a notice question and eligibility safe fallback â†’ synthetic case with uploaded PDF â†’ live local document review and a confirmation action â†’ closing dashboard view.
- **Recording setup:** signed-in state was prepared outside the recording so the synthetic password is never shown. The recording used the running verified UI `0bf618a` and persistence backend `8661ec9`, synthetic data only, no provider or live avatar.
- **Status:** silent draft â€” no narration, captions, title card or final edit. It is a base for the owner to narrate/caption or for a final capture; it is not the final two-minute video and does not replace the existing 2:00 silent storyboard draft. No external package install, paid media service or publication was used.
- **Caveat:** the video is 1:55, not exactly 2:00. Do not describe it as the final video. The earlier 2:00 silent storyboard remains a separate draft.

### Draft caption sidecar (external, not committed)

- A WebVTT sidecar accompanies the silent screen-capture draft: `Project-Second-Chance-final-demo-screen-DRAFT-captions-2026-12-04.vtt` in the owner-evaluation folder.
- It provides approximate descriptive captions/narration for the 1:55 draft. Because the video is silent, the captions are not burned in and must be loaded by the player or used as the basis for the final narrated edit.
- The captions are a draft and have not been checked against spoken audio (there is none). They reinforce the synthetic-only, no-provider, not-legal-advice and not-production-ready boundaries.

### Live Anam addendum â€” slides 8â€“9 (2026-12-04)

- The deck now has **9 slides**. Slide 8 wording was updated from "local only/no live provider" to the owner-authorized live-Anam state; slide 9 documents the first live connection with a screenshot.
- Slide 9 states: Anam engine session/SDP/video 576Ã—384 and greeting were builder-verified in Chromium; explicit Start/End/mute/text; 150-second cap, one active session, one token start, no automatic retry; local text fallback; **stock avatar/voice is temporary** because the approvedavatar/voice IDs were not yet recorded here; independent verification and owner acceptance are pending.
- The approved avatar is Mia and the approved voice is Dana. Do not claim independent verification of the live commits until it has been recorded. The free-tier remaining-minutes display is in Anam Lab, not exposed by this API key.
