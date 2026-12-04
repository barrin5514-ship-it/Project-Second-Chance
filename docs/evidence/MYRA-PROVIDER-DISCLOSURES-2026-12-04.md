# Myra provider disclosures — Anam correction (2026-12-04)

## Scope

The owner identified outdated Nuance Labs references on Myra's connection/testing page and asked for an application-wide audit before the December 4 classroom presentation. This change updates **active user-facing disclosures** from Nuance/Mira to the current Anam-backed Myra, without rewriting historical project records.

## Official Anam sources checked (2026-12-04)

- **Anam Privacy Policy:** https://anam.ai/privacy-policy
- **Anam Terms of Service:** https://anam.ai/terms-of-service
- **Anam Data Processing Addendum:** https://anam.ai/data-processing
- **Anam privacy documentation (technical):** https://anam.ai/docs/security/privacy
- **Anam session recordings/transcripts documentation:** https://anam.ai/docs/personas/session/recordings

Key verified points used in the UI copy:

- Anam processes microphone audio and typed messages to produce the live avatar response.
- By default Anam keeps a session recording and transcript unless the integration disables them. This app requests `recording: false` and `transcripts: false` in `sessionOptions.dataRetention`.
- Anam's documentation explicitly says that disabling recording/transcripts is **not** Zero Data Retention; Anam still stores the rest of the session report. Non-ZDR recordings, when enabled, are retained for up to 30 days; session reports can remain until the customer deletes them.
- Zero Data Retention is an Enterprise feature and is not enabled for this classroom integration.
- This app does not turn on the user's camera; the video is Anam's generated avatar.
- The live avatar is not case-aware and does not receive local case/document details.

## Application changes

- **Live Myra panel:** now names **Anam AI Ltd**, explains microphone audio/typed-message processing, camera-off behavior, recording/transcript request, the non-ZDR limitation, Anam's possible session-report/operational retention, and links to Anam's Privacy Policy, Terms of Service and DPA. Consent explicitly names Anam and says the user can end the session at any time.
- **Privacy page:** replaced the outdated "Sharing with an AI service: Off / pending owner decision" copy with two accurate sections: **Live Myra avatar and Anam** and **Local text guide**. It states what Anam receives, what it does not receive, retention limits and the user's controls. The local text guide is clearly separated as microphone-free and Anam-free.
- **Dashboard/assistant/sitewide copy:** removed claims that no live avatar/microphone/provider exists; distinguished the optional live Anam avatar from the local text guide; removed "nothing is sent" claims that would be false during a live session; retained camera-off and consent language.
- **Myra page:** removed the old link to the Nuance `/mira` prototype and replaced it with Anam provider/consent wording and links in the live panel.
- **Foundation landing:** the optional section now links to the Anam-backed `/myra` page instead of the Nuance prototype.
- **`/mira` route:** retired; it redirects to `/myra`. No Nuance SDK is loaded from the active route. The historical Nuance prototype source/tests remain in the repository for project history, explicitly marked as retired, and are not routed or bundled.

## Verification

- Builder unit suite: **1365/1365 passed**, 85 files.
- Builder browser suite: **43/43 passed**.
- Typecheck: passed. Build: passed.
- Built `dist/web` bundle scan: **no** `nuancelabs`, `Nuance Labs`, `Mira connection prototype` or old Nuance policy URL hits; Anam policy links are present.
- Focused independent Codex + Claude verification was run through BGLAD against the committed UI checkpoint; see the append-only result addendum below.

## Remaining outdated references / unresolved claims

- **Historical only, not active:** `apps/web/src/App.tsx`, `apps/web/src/avatar/*`, `App.test.tsx`, the `@nuancelabs/js-sdk` dependency, and old historical docs still mention Nuance/Mira. They are retained deliberately for project records; the active route does not import or bundle them. The old Nuance tests in `App.test.tsx` still exercise the retired component in the unit suite.
- **Backend legacy Nuance prototype:** old Nuance avatar routes/configuration remain in the persistence repository and are not used by the current Anam-backed Myra UI. Removing them is a separate cleanup decision.
- **`.env`:** a legacy `NUANCE_PERSONA_ID` may remain; the Anam path does not read it. Do not print or commit env values.
- **Unresolved privacy claim:** this integration has no Anam Zero Data Retention agreement. We can accurately say we request no recording/transcripts and no camera; we cannot claim Anam stores nothing. Anam's Privacy Policy and agreement govern the rest.
- **Unresolved guardrail claim:** the saved Anam persona's prompt/guardrails live in Anam's dashboard; the repository cannot verify them. Owner confirmation is still requested that the dashboard prompt matches the repository No False Hope / not-legal-advice / no-real-personal-data rules.
- **Free-tier minutes:** exact remaining allowance is only visible in Anam Lab billing; the API key cannot read it.

## Sources and dates

All policy checks were performed on **2026-12-04**. Official pages can change; re-check links before any future live use or publication.

## Addendum — disclosure verification and avatar root cause (2026-12-04)

- **UI disclosures at `89678d4` independently PASSED focused Codex and Claude verification.** Codex confirmed active source/bundle identify Anam, official Anam Privacy Policy/Terms/DPA links, local-text vs live-audio distinction, no Zero Data Retention claim, `/mira` redirect, and no Nuance references in the bundle. It checked the backend retention flags at the independently verified dependency commit `3fc4231` (recording/transcripts false).
- **Avatar root cause found and fixed at backend `250ad67`:** `ANAM_ENV_PATH` was used only for the API key; `ANAM_PERSONA_ID` and other non-secret settings were read only from `process.env`, so the server silently stayed in ephemeral stock mode (wrong avatar and repository greeting). The fix loads non-secret settings from the env file, preserves process-env precedence, sends only `personaId` in saved-persona mode, and logs the active mode. Runtime check: `mode=persona`, `personaMatchesOwner=true`; running server token JWT contains the exact owner persona ID. No live session/minutes used.
- **Backend `250ad67` independently PASSED** focused Codex (57 tests, typecheck, publication) and Claude review. Claude recorded that the API key cannot read the Lab-side avatar/voice/prompt (403), so those fields still require owner confirmation.
- **Not complete:** owner has not yet confirmed Mina/Dana and the updated prompt through hands-on testing. The next evidence needed is one short owner live check (or persona read permission) after the corrected backend restart.
