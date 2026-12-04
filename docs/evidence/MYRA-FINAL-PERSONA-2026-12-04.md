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

## Independent verification results — final persona (2026-12-04)

- **Codex PASS** at clean checkpoint `e224aec`: focused Anam/app-route/registry tests, typecheck and publication check passed. Its synthetic probe with the exact new IDs confirmed `mode=persona`, `personaConfig` exactly `{personaId}`, missing-persona fail-closed behavior and startup mode logging.
- **Claude PASS** at the same clean checkpoint (BGLAD reviewer): HEAD/branch/clean status confirmed; no application/test code changed after `5bd02ed` (only documentation). Traced source confirms the exact new persona ID, persona-only request body, fail-closed guard, E2E no-file-read and key isolation; no security/privacy defect found.
- **Parallel independent review:** a direct Claude Code review was run concurrently with the BGLAD Codex verification. It also returned **PASS** on the same checkpoint. Its tool permissions blocked command execution, so its test evidence relies on Codex; it independently confirmed the source-level configuration and persona-only request.
- **Builder-run evidence:** full backend suite **1226/1226 passed** before the environment-only change; running API logs saved-persona mode; server token mint returned 200 with JWT `personaId = e2e06a71-3bef-40c6-abe3-629c212c01e8` (exact match). No engine/live session was started, so no live conversation minutes were consumed.
- **Low/informational review notes:** the `ANAM_AVATAR_ID` env value alone does not prove the saved Lab persona uses that avatar; the saved persona's Dana voice, facial expressivity and prompt remain Lab-side and unreadable with this API key (403). Existing persona-mode tests use the earlier ID, though the code is ID-agnostic. These are why owner hands-on confirmation is still required.
- **Not verified independently:** external Anam Lab saved-persona avatar/voice/expressivity/prompt fields and the live interaction. Those are explicitly outside the verifier's credential access.

## Final owner test requested

The configuration evidence is complete and verified. The next step is one short owner hands-on test to confirm Mina, Dana, facial expressivity and the approved prompt; no further code correction is outstanding for the current configuration.

## Running-server token verification (no live session)

- After restart, called the actual running API route: `GET /api/avatar/bootstrap` → `POST /api/anam/session-token` with the same-origin cookie and CSRF header.
- Bootstrap **200**; token route **200**; token present; one attempt created.
- Decoded only the JWT claims: `personaId = e2e06a71-3bef-40c6-abe3-629c212c01e8`; exact match **true**.
- No engine or live session was started; no conversation minutes consumed.
- The API was immediately restarted to clear the pending attempt. Startup again logged `[api] Anam live avatar mode: saved persona`; health 200.
- This confirms the **running server**, not only a local config script, mints tokens for the new persona ID.

## Avatar asset validation (no live session)

- Requested a short-lived Anam token with the owner-supplied avatar ID `e9d42cb2-cfb1-479e-ada5-2b45150d024e` in an ephemeral validation configuration (30-second cap, synthetic prompt, no live connection).
- Anam returned **200 TOKEN_OK**, confirming the avatar ID is a recognized asset for this account.
- At the time of this ephemeral-token check, direct persona/avatar reads were 403. The later widget-display check below provides the saved-persona/avatar association evidence.
- No engine/live session was started; no conversation minutes were consumed.

## Saved-persona avatar association verified (no live session)

- Queried the supported Anam widget-display endpoint for the saved persona:
  - `GET /v1/personas/e2e06a71-3bef-40c6-abe3-629c212c01e8/widget`
  - HTTP **200**.
- The returned persona display object reports:
  - name: **Mia** (the Lab display name; flag this to the owner if “Myra” is required)
  - avatar image path: `/api/avatars/e9d42cb2-cfb1-479e-ada5-2b45150d024e/image/landscape`
- The avatar path contains the exact owner-selected avatar ID `e9d42cb2-cfb1-479e-ada5-2b45150d024e`, proving the saved persona references the new avatar asset.
- Downloaded the avatar image without a live session and saved it as evidence:
  - `docs/evidence/assets/anam-persona-avatar-e9d42cb2-2026-12-04.png`
  - SHA-256: `3ED9FA34FB80C835CBAD608820A755E04BA2F7A1C21F939E1FB6D6830C4A5EAD`
- This does **not** verify Dana’s voice, the updated prompt, or facial expressivity. Those remain Lab-side and require the owner’s final hands-on test.
- No engine/live session was started and no conversation minutes were consumed.

## Full-suite confirmation after test hardening

- Full backend suite after the final persona-ID and test-isolation changes: **1226/1226 passed**, 88 files, exit 0.
- No live session, credentials or conversation minutes were used.
- Avatar acceptance remains pending the owner’s hands-on confirmation of Dana voice, the updated prompt and facial expressivity.
