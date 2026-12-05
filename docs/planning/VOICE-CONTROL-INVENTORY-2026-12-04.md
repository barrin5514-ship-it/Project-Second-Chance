# Application-wide voice control and Myra guided experience — inventory and plan

Date: 2026-12-04. Addendum status: **owner-approved primary MVP requirement**, merged into the existing feature-lock path. This document does not claim implementation or acceptance.

## 1. Current implementation inventory

### Already implemented (local, non-provider paths)

| Area | Current capability | Evidence/status |
|---|---|---|
| Landing | Authentic prerecorded Myra intro; local MP4 with captions, transcript, play/pause/replay/volume/captions; no autoplay/mic/provider | Implemented and tested; owner visual/voice acceptance pending |
| Universal guidance | Guided/independent choice; step-by-step local tour; local read-aloud with Stop and cancellation on step changes | Implemented and tested in the UI-only dashboard |
| Page guidance outside dashboard | Local page-aware guide for account, legal and cases plus a general guide; local read-aloud | Implemented; not voice-command activated |
| On-demand text assistant | Local simulated text Myra; separate optional live Anam panel | Implemented |
| Document review | Local extraction review, provenance, uncertainty, confirm/correct, read-aloud | Implemented for synthetic UI paths |
| Guided manual entry | One-question-at-a-time, local read-aloud/read-back, unconfirmed save | Implemented and browser-tested |
| Action plan | Editable local plan, read-aloud with Stop, legal boundary | Implemented |
| Legal support / employment | Local resource and employment journeys with boundaries | Implemented |
| Live Anam | Saved persona Mia/Dana panel, consent-gated, live text, verified exact persona token | Implemented; persona has no app tools configured; live journey blocked |
| Controlled action bridge | `navigate_to_section`, `propose_draft_response`, `propose_review_correction` client tools, confirmation gate, verbal yes/no/correction detection | Source and simulated tests exist; authentic live tools require owner Anam configuration |
| Modes | Guided/independent persisted/chosen in dashboard; page guidance has its own guided/independent choice | Implemented for text/navigation; not a single application-wide voice mode |
| Microphone | Only the separately consent-gated live avatar path; no speech-recognition control | Not implemented |

### Not implemented

- Browser voice recognition and natural-language command processing.
- Voice-activated page navigation, scrolling, page reading, word/instruction explanation.
- Application-wide virtual pointer, target highlighting, visual action feedback.
- Voice-assisted entry into account/onboarding/form fields (with safe redaction, read-back, correction and confirmation).
- Voice-confirmed/cancelled actions through a local command bridge.
- Voice activation of Guided/On-Demand mode across routes.
- Pause/resume/repeat/discontinue voice guidance at application scope.
- Page-by-page automatic explanations on every route.
- Accessibility preference adjustment by voice.
- Authentic Myra voice performing controlled application actions, because the saved persona lacks the required tools.
- Independent hands-free acceptance across desktop/tablet/mobile.

## 2. Page-by-page capability matrix

| Route/page | Local text guidance | Read aloud | Voice command | Voice form entry | Authentic live Myra actions |
|---|---|---|---|---|---|
| `/` landing | Landing intro + reference layout; no guided step panel | Video transcript/captions only | Missing | n/a | Pre-recorded only |
| `/account` registration/sign-in | Page guide (account) | Page-guide read-aloud | Missing | Missing; passwords must never be spoken to Myra | Not available |
| `/legal` Legal information | Page guide | Page-guide read-aloud | Missing | n/a | Not available; external-resource guidance only |
| `/cases` private cases | Page guide | Page-guide read-aloud | Missing | Upload/delete are sensitive and manual | Not available |
| `/dashboard` home | Guided/independent tour | Guided step read-aloud | Missing | n/a | Blocked on saved-persona tools |
| `/dashboard/review` | Guided tour step/review workflow; document read-aloud | Implemented local speech | Missing | Missing | Blocked |
| `/dashboard/employment-notice` | Employment journey | Not yet a full-page read-aloud | Missing | Missing | Blocked |
| `/dashboard/legal-support` | Legal resource view | Not yet a full-page read-aloud | Missing | n/a | Blocked |
| `/dashboard/action-plan` | Action plan + read-aloud | Implemented local speech | Missing | Missing | Blocked |
| `/dashboard/privacy` | Privacy explanation | Local static content | Missing | n/a | Blocked |
| `/dashboard/assistant` | Simulated text Myra | Local text replies | Missing | Missing | Blocked |
| `/myra` | Simulated conversation + optional live Anam panel | Not applicable | Missing | Missing | Blocked on persona tools |
| Tasks/notifications | Not a separate complete route in the current classroom build | n/a | Missing | Missing | Unsupported/blocked |

## 3. Missing capabilities to build

1. **Voice-control foundation**: explicit Start listening/Stop listening, browser speech recognition, microphone status, no auto-listen, no Project Second Chance/Anam transmission from the voice control path (browser vendor speech service may process audio), typed-command fallback, clear unsupported-command recovery.
2. **Controlled local command bridge**: allowlisted navigation/back/scroll/read/explain/highlight/focus/pause/repeat/stop and mode switching; no arbitrary page/DOM actions.
3. **Page awareness**: route title, plain-language purpose, current task and supported next actions; re-announce on route change.
4. **Virtual pointer/highlighting**: accessible overlay, scroll-to-target, visual confirmation, no OS/browser/mouse control.
5. **Voice mode control**: switch Guided/On-Demand by voice or manual control; preserve context across route changes.
6. **Voice-assisted entry**: supported onboarding/review fields only, read-back, correction, confirmation; passwords and secrets never captured; sensitive submission remains explicitly confirmed.
7. **Resilience**: misunderstood command recovery, connection failure fallback, pause/resume, repeat, stop, no duplicate action.
8. **Authentic live Myra integration**: owner must add tools to saved persona; app must verify exact persona; live actions stay confirmation-gated.
9. **Independent hands-free verification**: Codex/no-mouse-keyboard journeys per addendum, desktop/tablet/mobile.

## 4. Agent assignments and actual availability

- **DeepSeek (this session)**: landing correction (in progress/completed for the supplied reference), master coordination, local voice-control implementation, local tests, evidence and handoffs. No claim of Claude work.
- **Claude**: the writable Claude worker assigned by the owner is **not available in this environment**. BGLAD Claude is review-only and has repeatedly been process-blocked from running commands. Do not represent Claude as implementing or passing voice control. Owner must provide a writable Claude worker or explicitly accept DeepSeek implementation with independent Codex verification.
- **Codex**: independent verification remains available through BGLAD, but its sandbox cannot launch Chromium. It can inspect source/run unit/type/build checks; independent browser/hands-free PASS cannot be claimed until a browser-capable verifier is provided.
- **Subagents**: only the root and one inactive DeepSeek failover child exist; there is no Claude subagent to delegate implementation to.

## 5. Parallel execution plan

- **Track A (DeepSeek, now)**: build local voice-control foundation and command bridge; no microphone unless the user explicitly presses Start.
- **Track B (DeepSeek, dependent on A)**: page-by-page announcements/mode switching, virtual pointer/highlighting, read/scroll actions.
- **Track C (DeepSeek, dependent on A/B)**: supported field entry with redaction/read-back/correction/confirmation; auth/password paths explicitly unsupported.
- **Track D (owner, blocker)**: add three client tools to saved Anam persona and confirm no unexpected charges; then DeepSeek integrates live Myra actions.
- **Track E (Codex, dependent on browser-capable environment)**: independent hands-free journeys and security/accessibility verification.
- **Track F (documentation, continuous)**: capability matrix, evidence, decision register, limitations.

## 6. Estimated effort and critical path

These are planning estimates, not commitments or accepted completion dates.

| Workstream | Estimate | Dependency |
|---|---|---|
| Voice-control foundation + command bridge | 4–6 h | none |
| App-wide page announcements + Guided/On-Demand voice switching | 4–6 h | foundation |
| Virtual pointer/highlight/scroll | 2–4 h | foundation |
| Voice-assisted supported entry + confirmation | 8–12 h | foundation, safety review |
| Live saved-persona tool integration + verification | 2–4 h after owner enables tools + 15–25 min owner setup | Owner Anam configuration |
| Independent hands-free Codex verification | 4–8 h after browser-capable verifier | Owner browser/verifier decision |
| Accessibility/security verification and evidence | 4–6 h | implementation |

Critical path: voice foundation → app-wide mode/page guidance → supported-entry safety → authentic live tools → independent hands-free verification. The owner Anam configuration and browser-capable verifier are external blockers outside DeepSeek control.

## 7. Provider configuration blockers and owner actions

1. Add these three client tools to saved persona `e2e06a71-3bef-40c6-abe3-629c212c01e8` without changing Mia avatar `e9d42cb2-cfb1-479e-ada5-2b45150d024e`, Dana voice, approved prompt or expressivity:
   - `navigate_to_section`
   - `propose_draft_response`
   - `propose_review_correction`
   Exact steps: `docs/planning/ANAM-SAVED-PERSONA-TOOLS-OWNER-STEPS-2026-12-04.md`.
2. Confirm the Anam account shows no unexpected charge from the authorized one-session recording and no purchase/upgrade.
3. Choose the independent browser verification option in `docs/planning/INDEPENDENT-BROWSER-ENVIRONMENT-OPTIONS-2026-12-04.md`.
4. Decide EXP-05 D1–D5; this is orthogonal to voice control but remains an open high-severity gate.
5. Provide/confirm a writable Claude worker if the owner requires Claude-authored implementation; otherwise accept the reported actual availability and DeepSeek implementation with Codex review.
6. Review and approve landing visual/voice changes.

## 8. Deadline risk

**Feature lock: 2026-12-10.** Current date: 2026-12-04. The local voice foundation can be built now. The authentic live Myra guided-action journey cannot be completed or independently verified until the owner configures the persona tools and enables a browser-capable verifier. The full application-wide, hands-free, Claude-authored requirement as written is **at risk** and cannot be claimed complete on the current timeframe without those dependencies. No silent deferral, safeguard weakening or unsupported claim is permitted.

## 9. Safety constraints for implementation

- Voice is never the only path; text/manual alternatives remain.
- No microphone access without an explicit user Start action and clear listening status.
- Stop listening immediately on request.
- No provider transmission from the local voice-control path.
- No arbitrary OS/browser/mouse control; only allowlisted app actions with validation.
- No auto-submit, deletion, filing, legal decision, password capture or payment action by voice.
- Confirmation before sensitive actions; duplicate/stale/ambiguous commands refused.
- Preserve synthetic-only data, authentication/authorization, and No False Hope.
- Do not claim hands-free operation until independently demonstrated.

## 10. Evidence to update

- `docs/planning/MASTER-DEVELOPMENT-STATUS-2026-12-04.md`
- `docs/planning/CONSOLIDATED-STATUS-REPORT-2026-12-04.md`
- `docs/planning/OWNER-ACTIONS-REQUIRED-2026-12-04.md`
- Land voice implementation evidence under `docs/evidence/`.

## 11. Implementation progress — local voice foundation (2026-12-04 23:50)

Implemented locally, not yet owner-accepted or independently browser-verified:

- New local voice-control component available on the landing page (compact start), inside the dashboard Assistant dock, and inside the sitewide Myra dock for account, legal and cases pages.
- Explicit Start/Stop listening; no microphone access until the visitor acts; visible listening state; typed-command fallback; no Anam/application-provider calls. Browser speech may be processed by the browser vendor; typed commands stay in the browser; read-aloud uses the browser speech-synthesis service and may use a remote voice.
- Allowlisted command parser for read page, explain page, scroll, highlight, back, supported navigation, guided/on-demand mode requests, pause/resume/repeat/stop, and help.
- Controlled virtual pointer and temporary highlights; no OS, browser or unrestricted mouse control.
- Refusals for delete, submit, send, file, pay, passwords and invented legal definitions.
- Guided/On-Demand events now open the existing local guided tour/page guide; guided voice requests also read a short page explanation. Automatic per-page announcements after SPA view changes are partially implemented for the mounted dashboard dock; cross-page persistence and the full guided experience remain to be completed.
- Tests added: parser 5, voice component 6, guided-mode integration 2, allowlisted-history 5, voice-control browser 4. Full unit total is 1433. Voice-assisted entry is implemented for the supported guided manual-entry text question only; registration/sign-in/password fields remain text/manual. Voice-back containment was independently reviewed by Codex and Claude with overall PASS; Claude noted a low non-blocking component-test suggestion.

Still missing/blocked:

- Voice-assisted field entry, correction and confirmation on supported forms.
- Automatic page explanation on every route after Guided Mode is enabled; cross-page context continuity.
- Voice control on the Myra page and any tasks/notifications route not present in the classroom build.
- Authentic live Myra/Dana actions and saved-persona tool verification.
- Independent no-mouse/no-keyboard journeys on desktop/tablet/mobile.
- Browser permission prompt behavior under the owner actual browser configuration.

## 12. Deadline risk after foundation

Feature lock remains 2026-12-10. Local foundation is in place, but the authentic live Myra-controlled journey, full app-wide voice entry, and independent hands-free acceptance remain owner/environment dependent. The requirement as written is still at risk; no completion claim.


## Final privacy wording review — 2026-12-05

- BGLAD Codex + Claude focused review at UI `19bcc53` passed after qualifying read-aloud as potentially remote speech synthesis and adding explicit password/sign-in/secret dictation warnings.
- This closes the focused wording findings only; independent browser/hands-free and full application voice-entry acceptance remain open.
