# Myra avatar root cause and correction — 2026-12-04

## Owner report

During hands-on testing the owner saw an avatar that was **not Mina**, and the spoken greeting differed from the updated Anam system prompt. The owner verified these Anam Lab identifiers:

- Persona ID: `902c2ef8-5ce2-422d-be19-370b12b40e9e`
- Mina avatar ID: `65bdc796-f739-47fe-9a48-1134dc3ddae4`
- Intended voice: Dana

The current integration was not accepted. No live session was started during this configuration investigation, so no conversation minutes were used.

## Trace through the integration

1. **Browser → server:** the UI calls `/api/avatar/bootstrap` and `/api/anam/session-token`; it receives only a short-lived token and attempt id. The UI passes the token to the Anam SDK with only retry/metrics options. It does **not** send any avatar, voice or persona override.
2. **Server → Anam:** `buildAnamSessionRequestBody()` has two branches:
   - saved-persona mode: `personaConfig = { personaId }` only;
   - ephemeral fallback: stock/default `avatarId`, `avatarModel`, `voiceId`, `llmId`, `systemPrompt`, `initialMessage` and `maxSessionLengthSeconds`.
3. **Root cause:** `loadAnamConfig()` read `ANAM_PERSONA_ID`, avatar/voice/LLM overrides and the session cap only from `process.env`. `ANAM_ENV_PATH` was used **only by the API-key reader**, not to load the non-secret persona settings. The API process inherited `ANAM_ENV_PATH` but not the persona value from the owner's `.env`. It therefore selected **ephemeral mode** and sent the stock avatar/voice plus the repository prompt/greeting — exactly matching the wrong avatar and different greeting.
4. **Why this was silent:** the server had no startup mode line and the UI did not know the mode. The owner-configured persona was in the file, but the process never read it.

## Correction

Backend commit `250ad6759725db024d3e2eb9aa3a88aa6835c66b`:

- `loadAnamConfig()` now reads non-secret Anam settings from the same ignored env file used for the key: `ANAM_PERSONA_ID`, `ANAM_AVATAR_ID`, `ANAM_AVATAR_MODEL`, `ANAM_VOICE_ID`, `ANAM_LLM_ID`, `ANAM_MAX_SESSION_SECONDS`.
- Valid `process.env` values still win over file values.
- The env file is not read at all when `allowKeyRead:false` (E2E no-provider mode).
- Saved-persona requests still contain **only** `personaConfig.personaId`; stock avatar/voice/prompt fields are not sent in that mode.
- Startup logging now says `Anam live avatar mode: saved persona` or `EPHEMERAL STOCK FALLBACK (not Mina/Dana)`; it does not log the key or persona ID.
- Regression tests cover env-file settings, process-env precedence, no-file-read E2E mode, and the exact persona-only request body.

## Supporting evidence (no live minutes)

- Runtime configuration check with the owner's `ANAM_ENV_PATH`:
  - `mode: "persona"`
  - `personaConfigured: true`
  - `personaMatchesOwner: true`
  - `keyPresent: true`
  - `keySource: "env-file"`
- API startup log after the fix: `[api] Anam live avatar mode: saved persona`.
- Running server token route (bootstrap + CSRF + `/api/anam/session-token`) returned 200; decoding the returned JWT without printing the token showed:
  - `personaId = 902c2ef8-5ce2-422d-be19-370b12b40e9e`
  - exact owner-persona match: `true`
- No live session was started; only a session token was minted for configuration inspection, so no conversation minutes were consumed.
- Focused backend tests: **19/19** before BGLAD; independent Codex verification reports **57 focused tests passed**, typecheck and publication check pass.
- Independent Codex **PASS** and Claude review **PASS** at backend checkpoint `250ad67`. Claude's limitations correctly record that the API key cannot read the saved persona's Lab-side avatar/voice/prompt.

## What is still not externally verified

The current API key returns **403** for persona/avatar reads:

> “This API key does not have read access to personas. Update its permissions in the Lab under API Keys.”

Therefore the repository cannot independently read the saved persona's Mina avatar, Dana voice or updated system prompt. The JWT proves the **persona ID** is active, and the code path proves no stock avatar/voice/prompt is sent in persona mode, but the Lab-side fields must be confirmed by:

- a short owner hands-on test (recommended), or
- granting the API key persona/avatar read access so the fields can be inspected without a live session.

Owner confirmation is also requested for the saved persona's session-length limit; saved-persona mode has no provider-enforced 150-second field from this request, while the UI still caps at 150 seconds and the free tier caps at 3 minutes.

## Owner acceptance

**Not complete.** The corrected configuration and independent code verification are ready, but the owner has not yet confirmed Mina/Dana and the updated prompt through hands-on testing. Do not mark the avatar integration complete until that confirmation.

## Addendum — fail-closed persona guard (2026-12-04)

- Additional backend commit `5bd02ed` hardens the root-cause fix:
  - When `ANAM_ENV_PATH` identifies an owner deployment but no saved persona is loaded, `loadAnamConfig` reports `configurationError: 'missing-saved-persona'`.
  - `createAnamService` marks live Anam unavailable and refuses to mint, so the app cannot silently fall back to the stock avatar/persona.
  - Startup logs a clear error instead of a mode line in this failure case.
  - Non-owner development/E2E ephemeral mode remains available when no `ANAM_ENV_PATH` is set.
- Tests cover missing-owner-persona, service-unavailable behavior, env-file loading, precedence and E2E no-file-read.
- Running API after this change still logs `[api] Anam live avatar mode: saved persona`; owner config check shows `configurationError: null`.
- Independent Codex/Claude verification of `5bd02ed` is running; final result appended below when complete.

### Independent verification of fail-closed guard — `5bd02ed`

- **Codex PASS** on clean `verify/anam-backend` at `5bd02ed6dd248b65184581eb23d11344fd39334e`: focused Anam/app-route/registry tests, typecheck and publication check passed; source tracing confirmed env-file settings loading, process-env precedence, persona-only request body, fail-closed unavailability/503 when an owner deployment lacks a saved persona, and no file read in E2E no-key mode.
- **Claude PASS**: source review found no blocking security/privacy defect; it confirmed the same controls and the API key remains outside the config/closure-only.
- Non-blocking Claude notes:
  - **LOW test hermeticity:** several tests call `loadAnamConfig` without a temporary `rootDir`, so a checkout that has a root `.env` could read it. The isolated verifier had no `.env`; production behavior is unaffected. Recorded as a test-hardening follow-up, not a release blocker.
  - **INFO cost control:** saved-persona mode still does not send a provider-side 150-second cap; the client timer/free-tier limit remain. Owner should confirm the Lab persona session limit.
  - **INFO fallback scope:** fail-closed applies when `ANAM_ENV_PATH` identifies an owner deployment; non-owner development may still use the loudly logged ephemeral fallback.
- The running API was restarted after this commit and logs `[api] Anam live avatar mode: saved persona`; owner config check shows `configurationError: null`.

## Permission recheck — 2026-12-04 (round 32)

- Rechecked the saved persona and Mina avatar reads with the current API key: both still return **403** (“This API key does not have read access to personas/avatars. Update its permissions in the Lab under API Keys.”). No permission change has been made.
- No live session or conversation minutes were used. The API is running in saved-persona mode with no configuration error and no active attempt.
- Because the saved Lab fields remain unreadable, the next required evidence is still the owner’s single hands-on Mina/Dana/prompt confirmation (or a Lab read-permission change). No code correction is outstanding for this blocker.
