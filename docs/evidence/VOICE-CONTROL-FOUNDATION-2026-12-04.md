# Local application voice-control foundation — 2026-12-04

## Status

Builder implementation and builder verification only. This is **not** the complete owner addendum, not an authentic live Myra-controlled journey, and not independent hands-free acceptance.

## Implemented

- New local voice-control panel:
  - landing page, collapsed until **Start voice help**;
  - dashboard Assistant dock;
  - sitewide Myra dock for account, legal and cases pages.
- Explicit **Start listening** / **Stop listening**, with visible listening status. No recognition or microphone access begins until the visitor presses Start.
- Browser speech-recognition service only; no Anam live session, upload or external message from the app. The browser vendor may process microphone audio according to its own speech-service terms.
- Typed command fallback for people who cannot or do not want to use a microphone.
- Allowlisted local commands:
  - read the visible page;
  - explain the page;
  - scroll up/down;
  - highlight buttons, fields, navigation or all visible controls;
  - controlled virtual pointer with visual feedback;
  - supported navigation and back;
  - guided/on-demand mode requests;
  - pause, resume, repeat, stop reading;
  - help and safe recovery for unrecognized phrases.
- Sensitive requests are refused with a plain-language explanation: delete, remove, submit, send, file, pay, password/passcode and invented legal definitions.
- Highlights are visual only; nothing is clicked. Navigation is limited to the same allowlisted application paths.
- Guided/On-Demand voice requests dispatch a local app event that the existing dashboard guide and page guide listen for. A guided voice request also reads a short page explanation.
- No password fields, credentials, real records or provider data are accessed.

## Files

- `apps/web/src/voice/VoiceControl.tsx`
- `apps/web/src/voice/voiceCommands.ts`
- `apps/web/src/voice/voice.css`
- `apps/web/src/voice/VoiceControl.test.tsx`
- `apps/web/src/voice/voiceCommands.test.ts`
- `tests/e2e-ui/voice-control.spec.ts`
- Integrations in landing, dashboard Assistant dock, sitewide Myra dock, dashboard guide, and page guide.

## Builder verification

- Full unit suite: **1433/1433 passed** (94 files) with dev servers stopped to avoid CPU contention.
- Full browser suite: **69/69 passed** (voice browser checks included).
- Voice-specific tests:
  - parser: 5/5
  - component: 6/6
  - guided-mode integration: 2/2 added
  - browser: 4/4
- Browser tests cover landing voice help, dashboard guided-mode switching, sitewide Myra panel, provider-request absence and 320px no-overflow.

## Honest limitations / not implemented

- No authentic live Myra (Mia/Dana) voice control: the saved Anam persona still lacks the three application tools. Local speech recognition/narration is not Myra's live voice.
- No voice-assisted entry into registration/onboarding/support forms, no verbal correction/confirmation for sensitive submissions, no password or authentication voice entry.
- No full automatic page-by-page announcements across every route or persistent Guided Mode across reloads/navigation; the mounted dashboard dock supports a page-change announcement after a voice guided request.
- No `/myra` page voice control or tasks/notifications route; no full app-wide capability matrix completion.
- No independent no-mouse/no-keyboard verification; the Codex sandbox cannot launch Chromium.
- No microphone permission grant behavior verified under the owner's actual browser/device; only the explicit no-auto-start behavior and typed path are tested.
- No claim that hearing/recognizing a phrase is reliable in noisy environments; the typed fallback and manual controls must remain visible.
- No duplicate-action, stale-intent, connection-failure or multi-turn conversational assistant verification beyond the existing live-action bridge tests.

## Safety boundaries preserved

- Synthetic-only operation; no real records.
- No Project Second Chance/Anam provider call or charge from this local path. The browser vendor’s speech service may process audio; typed commands and read-aloud narration stay in the browser.
- Voice is not voice-only; typed and manual alternatives remain.
- No OS/browser/mouse control; only allowlisted app actions.
- No delete/submit/file/pay/password action by voice.
- No legal determinations or invented definitions.

## Next work

1. Voice-assisted supported entry with explicit confirmation/correction and password exclusion.
2. Complete automatic page explanations/context persistence for Guided Mode across every route.
3. Add `/myra` and remaining routes where safe.
4. Authentic saved-persona tools after owner Anam configuration.
5. Independent Codex hands-free journeys with a browser-capable verifier.


## Clean-checkpoint caveat — 2026-12-04 23:37+ / 2026-12-05

- Exact clean verifier at UI `5d1e7130066fbf6ef356d91d5c3389a1e6dfebce`: browser **69/69 passed**.
- Clean-verifier full-unit runs did not complete reliably under Windows load earlier; the main suite completed 1432/1432: PDF/PowerShell worker timeouts and forks-worker startup failures; affected files passed when rerun individually. Standard builder full-unit run passed **1427/1427** with dev servers stopped.
- No clean-unit PASS is claimed. This is an open verification/environment issue for independent acceptance, not evidence of a passing security or functionality test.


## Independent focused voice review — 2026-12-05 00:51

- BGLAD Codex + Claude completed at UI `318de208d922ebfe00e0782b2d157fdded9c3e37` with overall **PASS** for the focused voice-back containment review.
- Codex verified: no `history.back` in the voice path; `voiceBackTarget` accepts only saved allowlisted routes or a same-origin allowlisted referrer; regression tests cover external/tampered entries; voice tests 16/16, typecheck, build and current publication passed.
- Claude source review passed with one **low non-blocking test-coverage suggestion**: add a component-level test for the back handler (helper tests exist). No security/privacy defect found in the voice-back path.
- Claude could not execute npm commands under its permission policy; Codex ran the commands. Neither reviewer claims browser, hands-free or owner acceptance.

### Voice-back clean-checkpoint browser update — 2026-12-05

- Clean verifier at UI `318de208d922ebfe00e0782b2d157fdded9c3e37`: **69/69 browser tests passed**.
- Main builder unit suite: **1432/1432 passed** (94 files).
- Clean-verifier full-unit execution remains unreliable in this Windows environment (PDF/PowerShell worker timeouts and initial forks-worker startup failure); failed files passed when rerun individually. No clean-unit PASS is claimed.
- BGLAD Codex + Claude focused voice-back review: overall PASS; Claude noted one low non-blocking component-test suggestion, no defect.


## Voice-assisted supported entry — 2026-12-05

- Added a **Speak this answer** control to the supported guided manual-entry text question only.
- The visitor must press the control; recognition starts only then, shows a listening state, and can be stopped immediately.
- A final transcript populates the visible textarea, where the visitor can edit it; it does not auto-submit or auto-save. The existing read-back/review and **Save as unconfirmed** steps are still required.
- No password, account-registration, sign-in, secret or file field uses this control.
- Unit coverage: explicit consent (no recognition construction before click), dictated value fills the visible field, review step appears, and save remains unconfirmed. Full main suite **1433/1433**; browser **69/69**.
- This is one supported field, not complete application-wide voice entry.


## Browser speech-service disclosure correction — 2026-12-05

- Independent Claude review correctly flagged that Chromium-style speech recognition may send audio to the browser vendor, so the earlier “local provider-free” wording was too broad.
- The Voice help UI and Privacy page now say the browser speech service may process audio at the browser vendor; Project Second Chance does not send that audio to Anam or its application server; typed commands and read-aloud narration stay in the browser; the microphone starts only after explicit Start listening and can be stopped immediately.
- VoiceAnswerButton uses the same disclosure and a visible warning against saying passwords, sign-in information, account numbers, government identifiers or other secrets. Voice help uses the same warning before microphone activation. No claim of local-only speech processing is made.
- Regression assertions cover the complete vendor-processing disclosure, explicit Anam/application-server exclusion, typed/read-aloud browser boundary and sensitive-dictation warning.


## Read-aloud disclosure correction — 2026-12-05

- Independent Claude review identified that the browser speech-synthesis service can use a remote default voice, so an unconditional “read-aloud stays in the browser” promise was too strong.
- Voice help, VoiceAnswerButton and PrivacyControls now say: typed commands/text stay in this browser, while read-aloud uses the browser speech-synthesis service and may use a remote voice depending on the browser.
- User-facing guide labels now say “browser narration” rather than “local browser narration.”
- Tests assert the qualified wording. No local-only read-aloud claim remains.


## Read-aloud disclosure independent PASS — 2026-12-05 01:52

- BGLAD Codex + Claude focused review completed at UI `19bcc533dd21f2fe461577b8f17a0992ab4d3bcb` with overall **PASS**.
- Codex verified all three disclosures distinguish browser-local typed input from potentially remote speech synthesis; user-facing labels no longer promise local narration; assertions match; voice/ManualEntry/Privacy tests, typecheck, build and publication passed.
- Claude returned PASS for the read-aloud disclosure correction; it could not execute commands and relied on Codex evidence for test/build results.
- Browser/hands-free/owner acceptance is still not claimed.
