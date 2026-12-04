# Final Myra persona selection — configuration verification (2026-12-04)

## Owner-selected identifiers

- **Persona ID:** `e2e06a71-3bef-40c6-abe3-629c212c01e8`
- **Avatar ID:** `e9d42cb2-cfb1-479e-ada5-2b45150d024e`
- Saved persona retains its configured facial expressivity, Dana voice and approved Myra system prompt with legal/privacy safeguards.

## Environment update

- Updated the existing owner `.env` in place without reading or printing the API key:
  - `ANAM_PERSONA_ID` now equals the new persona ID.
  - `ANAM_AVATAR_ID` now equals the new avatar ID.
  - API key presence and other settings were preserved.
- No stock avatar/voice/prompt overrides are sent in saved-persona mode.
- Backend restarted; startup log: `[api] Anam live avatar mode: saved persona`.
- Configuration check: `mode=persona`, new persona matches, new avatar setting matches, `configurationError=null`, key present.

## Session-token verification (no live session/minutes)

- Built the exact saved-persona request: `personaConfig` contains **only** `personaId` (no avatar/voice/prompt/name fields).
- Requested a session token from Anam and decoded only the JWT claims; the token itself was not printed or stored.
- Token status **200**; claim `personaId = e2e06a71-3bef-40c6-abe3-629c212c01e8`; exact new-persona match **true**.
- No engine/live session was started; therefore no live conversation minutes were consumed.

## Preserved safeguards

- Saved-persona mode is used; fail-closed remains active if an owner deployment has no persona.
- API key remains server-side and was not printed, logged or committed.
- Privacy/consent controls, no-real-data boundary, free-tier one-session/150-second client cap, dashboard layout and approved functionality are unchanged.
- The saved Lab persona's Dana voice, facial expressivity and prompt cannot be read with this API key (403). The owner's final hands-on test remains required to confirm those Lab-side fields; this configuration evidence proves the correct persona ID is now used and is present in the session token.

## Verification status

- Full backend suite before this environment-only change: **1226/1226 passed**, exit 0.
- Independent Codex and Claude config verification is running in parallel; results are appended below when available.
- No live session or conversation minutes used in this check.
