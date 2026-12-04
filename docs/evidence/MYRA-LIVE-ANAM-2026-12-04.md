# Myra live Anam integration — owner-authorized first connection (2026-12-04)

**Status:** live Anam free-tier integration implemented and connected in a real Chromium session. This is a builder-exercised connection, **not** independent verification, owner acceptance, classroom acceptance or production readiness.

## Authorization and boundaries

- Owner explicitly authorized live Anam API integration and free-tier testing on 2026-12-04, superseding the earlier no-live-call restriction for this free tier.
- No paid upgrade, purchase, deposit or overage was made. Free-tier limits: 30 minutes/month, 3 minutes/session, one concurrent session.
- API key was not read into assistant context, printed, logged, returned to the browser or committed. The server reads it from `ANAM_API_KEY` or from the owner `.env` via `ANAM_ENV_PATH`, holds it in a service closure, and only returns short-lived session tokens.
- Synthetic data only. Session privacy options request **no recording and no transcript retention**, and the AI-avatar disclosure is enabled.

## Implementation

- **Backend commit `692fa21`** (`feature/myra-l2-persistence`):
  - `apps/server/src/anam/anamConfig.ts` — key presence/env-file loading (never serialises the key), stock fallback persona, optional `ANAM_PERSONA_ID` / `ANAM_AVATAR_ID` / `ANAM_VOICE_ID` / `ANAM_LLM_ID` overrides, 150-second cap.
  - `apps/server/src/anam/anamGateway.ts` — server-side `POST https://api.anam.ai/v1/auth/session-token`; `maxSessions:1`, 300-second token, no client retry, generic errors.
  - `apps/server/src/anam/anamService.ts` — API key stays in closure.
  - `POST /api/anam/session-token` in `app.ts` — reuses loopback host check, bootstrap cookie, Origin/CSRF checks and the existing one-attempt registry; no concurrent/duplicate mint; provider errors sanitised.
  - 10 focused Anam backend tests pass; typecheck passes.
- **UI commit `3ea964b`** (`feature/myra-l2-dashboard-ui`):
  - Installed `@anam-ai/js-sdk@4.30.1` exactly.
  - Live Myra panel: explicit Start, live video, mic mute/unmute, End, text input, captions, 150-second countdown, no automatic microphone or reconnect.
  - Mounted in the dashboard Ask Myra panel, the sitewide Myra helper and the full `/myra` page; the simulated text guide remains below as fallback.
  - SDK retry disabled (`maxAttempts:1`); one token start; no auto-start.
  - Typecheck and production build pass; existing 41/41 dashboard/Myra browser tests still pass.

## Live connection exercised

- The browser obtained a token from `/api/anam/session-token` (200) and Anam created an engine session (`POST /v1/engine/session` 200), returned a signalling endpoint and SDP answer (201).
- The UI reached the **live** state; the video element reported `readyState:4`, **576×384**, `paused:false`, and an advancing currentTime. Myra's initial greeting appeared in the captions.
- The session was ended explicitly with the UI End control; the app reported the live session ended.
- A second mint for the same attempt returned 409 in a direct route probe, confirming duplicate-session prevention.

## Known configuration gap: exact Mina/Dana identifiers

The owner-stated avatar **Mina** and voice **Dana** are not discoverable with the current API key:

- The key has **no read access** to personas, avatars, voices, LLMs, or sessions (`403` from each endpoint; the Lab API-key permissions would need updating).
- The repository and process environment contain **no Anam persona/avatar/voice ID**; the main `.env` has only `ANAM_API_KEY` and a Nuance persona ID.
- The public Anam galleries do not contain Mina or Dana; they appear to be custom/Lab resources.
- Therefore this first live connection uses a **temporary stock fallback** (Mia avatar and voice, public IDs) with the Myra name and prompt. It is a working live avatar, but **not the owner's configured Mina/Dana persona**.

To use the exact persona, the owner can add **`ANAM_PERSONA_ID`** to the ignored `.env` (preferred), or add `ANAM_AVATAR_ID` + `ANAM_VOICE_ID` + `ANAM_LLM_ID`, and restart the API. Alternatively grant the API key read access and the IDs can be discovered. No further owner *authorization* is required for the live free tier; this is missing configuration.

## Remaining free-tier allowance

The API key cannot read session/billing data, so exact remaining minutes could not be verified through the API. The Anam Lab **Billing and usage** page is the authoritative source. Observed live use in these tests was approximately one minute across a few short starts/stops; no continuous demo-length session was run. Preserve the remaining allowance for the classroom; the app caps sessions at 150 seconds and one active session.

## Known limitations

- User-spoken turn-taking and audio output were not independently verified in a real microphone conversation; the browser test used a fake microphone and the greeting/video stream. The owner should perform one short real-mic test.
- Text submission to the live avatar was sent in test, but a complete user-turn response was not captured within the test window. The local text guide remains available.
- Conversation continuity is preserved across internal dashboard view changes because the assistant dock stays mounted hidden; full-page navigation to other app roots ends the session (the page architecture has separate roots).
- No full accessibility/mobile audit of the live video panel; existing browser tests pass with the panel idle.
- No independent Codex/Claude verification of these live commits yet.
- No production readiness claim; EXP-05, PDF containment, recovery/backups, publication history and full security verification remain separate/open.

## Correction addendum — lifecycle hardening and persona configuration (2026-12-04)

- **UI lifecycle corrections** at `cf869d6`: pending startup is invalidated on close/unmount; a token that arrives after cancellation is released without creating a client; `Live` is claimed only from `CONNECTION_ESTABLISHED` with a 25-second startup deadline; stop holds a `stopping` guard until `stopStreaming` completes; teardown failure keeps the attempt guarded and requires a reload; six synthetic lifecycle tests cover no auto-start, connecting-before-live, delayed-token cancellation, delayed stream teardown, connection-event gating and transcript rendering.
- **Backend ownership correction** at `1d1abad`: after minting completes, the attempt's start deadline is extended by the full 300-second token validity, covering provider mint latency. Fake-clock regression covers the delayed-mint and expiry boundary. Prior corrections (loopback Host, 150-second ephemeral cap, E2E no-provider credential suppression, duplicate prevention) remain.
- **Correction to persona configuration:** a saved `ANAM_PERSONA_ID` is **rejected** because the session-token API does not accept a session-length cap for saved personas. Use `ANAM_AVATAR_ID`, `ANAM_VOICE_ID` and `ANAM_LLM_ID` with the ephemeral Myra prompt to use the exact Mina/Dana assets while keeping the enforceable 150-second cap. The previous “add ANAM_PERSONA_ID” instruction is withdrawn.
- **Post-fix live re-test:** the hardened panel connected in **4.9 s**, video reported 576×384 playing, and End completed cleanly in **6.8 s**. This was another very short free-tier session; exact remaining minutes still require the Anam Lab billing page.
- Independent re-verification of the corrected live commits is in progress; do not claim it yet. No paid upgrade, purchase or overage occurred.

## Backend independent verification — `1d1abad` (2026-12-04)

- **Codex PASS** on clean branch `verify/anam-backend` at exact `1d1abad74c08f571e9b81e1a7ded5d511f4ad074`: **54 focused tests passed**, typecheck, publication check and supplemental synthetic probes passed. Probes rejected eight unauthorized Anam requests and two unauthorized bootstrap requests without minting; concurrent duplicate rejected; after mint completion at t=10s, a fresh start was blocked at +299,999 ms and +300,000 ms and permitted only at +300,001 ms; consumed identity stayed rejected.
- **Claude Code PASS**: source review found no confirmed security/privacy defect. It confirmed the delayed-mint deadline extension uses the same 300-second constant as token expiry, inclusive-boundary behavior, Host/Origin/cookie/CSRF ordering, ephemeral-only 150-second cap, saved-persona rejection, E2E credential suppression, key closure isolation and sanitised provider errors.
- Non-blocking review notes: no observed RED run for the delayed-mint regression (only fresh GREEN evidence; report honestly), and the `keySource` diagnostic label is 'none' when the default project-root `.env` is used (key still not exposed). Both recorded as limitations, not defects.
- The live UI verification of `cf869d6` was still running when this note was written; do not mark the whole live integration independently verified until both records exist.

## Final independent verification status — 2026-12-04

### Backend — independently PASSED

- Exact checkpoint `1d1abad74c08f571e9b81e1a7ded5d511f4ad074` on `verify/anam-backend`.
- Codex: **PASS** — 54 focused tests, typecheck, publication and synthetic probes; ownership covers delayed minting and the full token validity window; unauthorized Host/Origin/cookie/CSRF requests rejected without minting.
- Claude Code: **PASS** — no confirmed security/privacy defect; source review confirmed key isolation, 150-second ephemeral cap, saved-persona rejection, E2E credential suppression and deadline extension.
- Non-blocking process note: no historical RED/TDD sequence for the correction; only fresh GREEN evidence.

### Live UI — focused independent PASSED; full-suite/browser independent completion BLOCKED by verifier harness

- Exact checkpoint `2caf742005937859b708ba3b22da09e098dc44bc` on `verify/demo-1bc6d89`.
- Codex focused: **PASS** — ten synthetic lifecycle tests, typecheck, build and publication; source inspection confirmed connection-event gating, disabled session-start retries, guard retention across pending/failed teardown and preserved text fallback.
- Claude Code focused: **PASS** — review-only; no confirmed security/privacy defect. It noted the permission layer blocked npm runs, so it relied on Codex for those results, and recorded the missing historical RED/TDD evidence as a process note.
- **Limitation:** the isolated verifier harness stalled on the full UI unit suite and on Playwright shutdown; this is a runner/environment problem, not a reproduced application failure. The builder ran the full UI suite **1356/1356 passed** and the browser suite **41/41 passed** on the same source state. Do not claim an independently completed full-suite/browser run.
- Post-lifecycle-fix live smoke: connected in **5.5 s**, video **576×384** playing, End completed in **6.8 s**. The UI checkpoint now includes only additional tests after that smoke.

### Current live environment

- UI `2caf742` (via Vite) on 5173; API backend `1d1abad` on 3001; API health 200.
- Anam is enabled (no `PSC_E2E_NO_KEY`) and reads the owner key via `ANAM_ENV_PATH`; the key remains server-side.
- Exact Mina/Dana assets still require owner configuration (`ANAM_AVATAR_ID` + `ANAM_VOICE_ID`; `ANAM_PERSONA_ID` is rejected because the 150-second cap cannot be enforced in saved-persona mode). Current live avatar is the disclosed stock fallback.
- Remaining free-tier minutes are still only visible in the Anam Lab Billing and usage page; exact value not exposed by this key. Use the environment sparingly and preserve classroom minutes.

## Owner persona applied and live conversation verified — 2026-12-04

- Owner supplied Anam persona ID `902c2ef8-5ce2-422d-be19-370b12b40e9e` and instructed applying it. `ANAM_PERSONA_ID` is now present in the existing owner `.env`; the API key was preserved.
- **Environment incident (repaired, no value exposed):** the first append attempted to add the persona line to an `.env` whose last line lacked a newline, which concatenated the persona text onto the API-key value. A programmatic check detected the corruption; the key value was split back to its original boundary and the persona line was written separately. The key was not printed, logged or committed. Both an ephemeral token request and a saved-persona token request then returned **200 TOKEN_OK**, and live sessions worked.
- Backend `3fc4231` supports saved-persona mode: the token request sends `personaConfig.personaId` plus the privacy session options; ephemeral fallback still supports a provider-enforced 150-second cap. **Residual limitation:** a saved persona does not accept `maxSessionLengthSeconds`, so the 150-second classroom cap is enforced by the client timer; the provider free tier itself caps sessions at 3 minutes. No paid overage is authorized.
- API restarted with the persona configuration; health 200.
- **Live voice turn verified:** with a synthetic microphone WAV (“What should I do first with this notice?”), the live session connected in ~1.4 s, transcribed the user speech, displayed it in captions, and Myra began a spoken reply. This is the first verified voice-turn interaction, not only a greeting.
- **Privacy/consent corrections** at UI `0cd1162`: explicit consent is required before Start (live AI avatar, microphone after Start, Anam processing, synthetic-only/no real personal data); Start is disabled until consent; authentication/session change stops the live session, clears the transcript and resets consent; a Clear live transcript control is present; the 150-second cap, startup/teardown guards and text fallback remain.
- Builder full UI suite after consent changes: **1361/1361 passed**; browser suite **41/41 passed**.
- Independent focused Codex+Claude verification of the persona backend and consent UI is running; this addendum will be updated with the verdicts.
- Approximate live free-tier use observed in this work: under ~2 minutes total; exact remaining minutes are still only visible in the Anam Lab Billing and usage page.

## Saved-persona guardrail disclosure (Claude review follow-up) — 2026-12-04

- **Backend saved-persona verification PASSED:** Codex and Claude both passed clean `3fc4231` (focused tests/typecheck/publication; saved-persona request contains only the configured `personaId` plus fixed privacy options; key isolation and duplicate-start controls intact).
- Claude raised a **MEDIUM disclosure/governance** point that needs owner confirmation, not a code fix: in saved-persona mode the repository does **not** send `MYRA_ANAM_SYSTEM_PROMPT` or the initial message. The saved persona's prompt and guardrails therefore live in the Anam dashboard and cannot be verified by repository tests. **Owner confirmation required before classroom use:** the dashboard persona should encode the same rules as `MYRA_ANAM_SYSTEM_PROMPT` — no eligibility, deadline or outcome decisions; no invented citations; no requests for real personal data; legal information, not legal advice; No False Hope. Until the owner confirms, treat this as a disclosure/governance gap.
- Claude's LOW cap-disclosure point is already recorded above: saved-persona mode has no provider-enforced `maxSessionLengthSeconds` from the token request; only the client 150-second timer and the provider free-tier 3-minute cap remain. Paid overage stays unauthorized.
- Claude's LOW test-coverage suggestion (assert the complete saved-persona body) is an optional later hardening, not a current defect.
- UI consent verification found one real race: a session change while the token was still being fetched could still create a late client. Fixed at `6cc2ce6` by always incrementing the generation and clearing timers on every session change, plus a regression test asserting no client creation/streaming and late-attempt release. Focused Codex/Claude re-verification is in progress.

## Final UI checkpoint evidence — 2026-12-04

- UI `6cc2ce6` (consent + pending-token session-change race fix) builder full unit suite: **1362/1362 passed**, 85 files; browser suite **41/41 passed**, exit 0.
- Focused Codex/Claude re-verification is running at this exact commit; the prior focused verifier finding (pending-token session-change race) is covered by a new regression test.
- Environment currently serves UI `6cc2ce6` and backend `3fc4231` with the saved Mina/Dana persona; API health 200. Live voice turn was verified before the race fix, which does not alter normal Start/voice behavior.
- Remaining free-tier minutes are still only visible in Anam Lab Billing/usage; observed usage remains under roughly 3 minutes total. Stop testing when the allowance is uncertain.

## Final verification closure — applied persona, consent and live voice (2026-12-04)

- **Backend `3fc4231` — independent Codex PASS and Claude PASS.** Saved-persona request contains only the configured `personaId` plus fixed privacy options; key isolation, duplicate-start and Host/Origin/CSRF controls remain intact. Claude raised only disclosure/governance notes: (MEDIUM) the saved persona's dashboard prompt/guardrails are provider-side and not verifiable from the repository — **owner confirmation requested** that it matches `MYRA_ANAM_SYSTEM_PROMPT` (No False Hope, no eligibility/deadline/outcome decisions, no invented citations, no real personal-data requests, not legal advice); (LOW) saved-persona mode has no provider-enforced `maxSessionLengthSeconds`, only the client 150-second timer plus the provider free-tier 3-minute cap; (LOW) optional test-body hardening. No blocking defect.
- **UI `6cc2ce6` — independent Codex PASS and Claude PASS.** 13 focused lifecycle tests, typecheck, build and publication passed. The final race fix invalidates every generation on sign-in session change, clears timers, releases a late token without creating a client, and has a regression test. Claude raised only low/info non-blocking notes: a pre-existing fail-safe teardown timeout can be cancelled by a second stop/session change (no new session can start, no data exposed); optional Clear-transcript/re-consent coverage and a cosmetic test formatting nit.
- **Builder final suite:** full unit **1362/1362 passed**, 85 files; browser **41/41 passed**, exit 0.
- **Live voice turn:** synthetic microphone speech was transcribed, displayed in captions, and Myra began a spoken reply in the configured saved persona. Video 576×384 playing; explicit consent required; 150-second client cap; one attempt; no paid overage.
- **Environment:** UI `6cc2ce6`, API `3fc4231`, saved persona configured, API health 200. The owner can now test hands-on.
- **Owner confirmations still requested (not approval to proceed):** (1) confirm the Anam dashboard persona prompt carries the repository guardrails; (2) check remaining free-tier minutes in Anam Lab Billing/usage; (3) keep the approved visual refresh scheduled after the classroom presentation. Exact remaining minutes are not readable by this API key.

## Addendum — final persona supersedes earlier avatar configuration (2026-12-04)

- This document’s earlier persona ID `902c2ef8-…`/avatar `65bdc796-…` entry is historical. The owner subsequently selected the final persona `e2e06a71-3bef-40c6-abe3-629c212c01e8` and avatar `e9d42cb2-cfb1-479e-ada5-2b45150d024e`; the `.env` was updated and the backend restarted in saved-persona mode.
- Final configuration/token verification is in `MYRA-FINAL-PERSONA-2026-12-04.md`. No live session or conversation minutes were consumed for these configuration checks.
