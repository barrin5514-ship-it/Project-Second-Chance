# Presentation and demo-video corrections â€” 2026-12-05

Slide-by-slide corrections so the Dec 17 presentation and the two-minute video match the verified state.
Apply these to the deck and the video script; do not add claims that are not listed as verified here.

## Verified facts that may be stated

- Assistant **Myra**; avatar **Mia** (`e9d42cb2-cfb1-479e-ada5-2b45150d024e`); voice **Dana**; saved persona
  `e2e06a71-3bef-40c6-abe3-629c212c01e8`. The server sends **only** `personaId`, so the persona's own avatar,
  voice and prompt are the ones the provider applies, subject to owner Lab-side confirmation that is still pending.
- **Myra is the only assistant voice.** Browser read-aloud is a labelled local accessibility feature and its
  speech is never attributed to Myra. Browser speech is cancelled and blocked while Myra is active.
- UI candidate `a842031` is independently **VERIFIED** by Codex: typecheck, build, unit **1,471/1,471**, browser
  **70/70**, publication clean on a clean tree.
- Backend candidate `67fc65d`: production PDF parsing keeps a **3,000 ms** denial-of-service deadline; a
  test-only override exists and now fails closed outside Vitest. Unit **1,228/1,228** on its parent.
- Six fictional accounts, six fictional cases and eighteen synthetic PDFs exist, with isolation tested.
- Synthetic data only. No real records, no provider spending, no live session during this verification; earlier live sessions ran only under explicit owner authorization, as recorded in the 2026-12-04 live evidence.

## Claims that must be removed or softened

| Do not say | Say instead |
| --- | --- |
| "Live voice-guided journey is complete" | "The guided-action bridge is implemented and simulated; the live journey runs only with owner authorization" |
| "Hands-free operation", "fully hands-free" | "Voice-first with keyboard and text alternatives; hands-free acceptance is not yet verified" |
| "Reads the detail back" for manual entry | "Shows the detail back for review" |
| "Includes local read-aloud" for the dashboard guide | "Browser read-aloud is available on named screens and labelled as a local browser voice, not Myra" |
| "Local speech does not use the microphone" | "Microphone only after you press Start. The browser vendor may process that audio. Nothing is sent to Anam or our server for local read-aloud." |
| "Seven-day deletion is implemented" | "Seven-day deletion is approved but not implemented" |
| "Independent browser acceptance passed" | "Bounded Chromium checks passed; screen-reader and cross-browser audits are outstanding" |
| "Owner/teacher accepted" | "Owner acceptance is pending" |
| Any statistic, partner, ranking or outcome | Nothing; no such evidence exists |

## Slide corrections

1. **Guidance and accessibility.** Replace the sentence claiming local read-aloud for the guided walkthrough
   and manual entry. Add one line: "Myra is the only assistant voice; browser read-aloud is a labelled local
   accessibility feature." Keep the guided/independent choice, read-aloud, plain language and keyboard points.
2. **Document intelligence.** "Reads the detail back" becomes "Shows the detail back for review". Keep the
   uncertainty and provenance language.
3. **Privacy.** Replace the microphone claim with the corrected wording above. Add that a validation timeout
   rejects an upload as invalid rather than confirming it.
4. **Evidence.** Use the verified numbers for the exact commits shown: UI `a842031` (1,471 unit, 70 browser,
   Codex VERIFIED) and backend `67fc65d` (1,228 unit on parent, Codex pass on the guard). Label any builder-only
   number as builder-only.
5. **What is not verified.** Add: live Myra journey, hands-free acceptance, seven-day deletion, app-wide voice
   entry, screen-reader audit, narrated final video.
6. **Historical avatar slide.** Drop "stock avatar/voice is temporary". Say Myra / Mia / Dana / saved persona,
   with owner live confirmation pending.

## Demo-video moments

- **Intro (0:12â€“0:24).** Keep "prerecorded, authorized screen recording". Do not call it final or
  owner-accepted.
- **Guided help (0:38â€“0:52).** Re-capture from the current UI. The guided step no longer reads itself aloud.
  Any frame showing a read-aloud control must also show the "not Myra" label.
- **Privacy (1:30â€“1:42).** Add the microphone and browser-speech disclosure.
- **End card.** Fictional demonstration, synthetic data only, no legal advice, human help referral.

## Standing rule

Every spoken or displayed claim must trace to a verified commit or a recorded owner decision. If it cannot,
soften it or remove it.
