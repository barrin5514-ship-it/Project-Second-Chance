# Anam live-test plan — 2026-12-06

Status: **planning/documentation only. No live test was run for this document.** This session made **0 provider
requests, 0 sessions, 0 minutes and $0 spend**, and did not read, print, copy or transmit any `.env` or key value.
A live run requires explicit owner authorization, an owner-confirmed free-tier allowance and synthetic data only.
This document is not owner acceptance, independent verification, merge approval or production-readiness evidence.

## 1. Configuration finding — confirm or refute

| Claim | Result | How verified (no secret read) |
| --- | --- | --- |
| The integration workspace has no `.env` | **CONFIRMED** | existence check only; no file read |
| This backend worktree has no `.env` | **CONFIRMED** | existence check only |
| `ANAM_ENV_PATH` is unset at process, user and machine level | **CONFIRMED** | read only whether each scope's value is empty |
| No `ANAM_API_KEY` in the server process environment | **CONFIRMED** | presence boolean only |
| The owner's `.env` exists in the original project folder | **FILE EXISTENCE CONFIRMED** | existence check only at the location recorded in prior evidence; no read |
| That file has `ANAM_API_KEY` and `ANAM_PERSONA_ID` set | **NOT VERIFIED** | deliberately not opened; treated as owner/Claude context, not evidence |

Consequence: starting the API from the integration workspace **without** `ANAM_ENV_PATH` falls back to a repo-root
`.env` that does not exist. `loadAnamConfig` reports no key and `main.ts` logs a warning; live Myra answers `503`.
No provider call is attempted in that state.

## 2. How the server loads Anam (source-verified)

- `readAnamApiKey` prefers the process environment `ANAM_API_KEY`; otherwise it reads only `ANAM_API_KEY` from the
  file named by `ANAM_ENV_PATH` (or `<repo>/.env`). It never logs or returns the value to the browser.
- `readAnamEnvSettings` reads non-secret settings (`ANAM_PERSONA_ID`, `ANAM_AVATAR_ID`, `ANAM_VOICE_ID`,
  `ANAM_MAX_SESSION_SECONDS`, …) from the same file; process env wins.
- Setting `ANAM_ENV_PATH` makes a saved persona **required**: if `ANAM_PERSONA_ID` is absent, startup reports
  `missing-saved-persona` and live Myra stays `503` rather than silently falling back to stock.
- Session cap: `ANAM_MAX_SESSION_SECONDS` is clamped to **30–150 seconds**.
- Token route: loopback bootstrap + session cookie + Origin + CSRF + one-attempt registry; a second Start in the same
  browser session returns `409`, and ownership is held for the full 300-second token validity.

## 3. Start procedure (owner-run; do not echo the file)

From the repository root in PowerShell:

```powershell
# Set only the path; never print, copy or commit the file's contents.
$env:ANAM_ENV_PATH = '<owner-provided ignored env file>'
npm run dev
```

Expected safe startup evidence (no key value):

- `[api] listening on http://127.0.0.1:3001`
- `[api] Anam live avatar mode: saved persona` — the approved Myra persona is active;
- or `[api] Anam owner env file is configured but no saved persona was loaded … live Myra will answer 503` — stop and
  fix configuration;
- or `[api] No usable ANAM_API_KEY … 503` — the path/key is wrong; stop.

Open `http://127.0.0.1:5173/myra`, sign in with a **synthetic** account, read the consent gate and accept only for
this controlled test.

## 4. Pre-flight (owner, ~5 minutes)

1. Anam Lab → Billing and usage: confirm **at least 3 free-tier minutes remain**. The API cannot report usage
   (`/v1/me`, `/v1/usage`, `/v1/account`, `/v1/account/usage` returned 404 previously); the dashboard is authoritative.
2. Confirm no other Anam session is active (dashboard shows 0 sessions; no other tab or device).
3. Confirm the saved persona prompt/guardrails remain the approved Myra rules (provider-side, not verifiable in code).
4. Confirm only synthetic test text will be spoken/typed; no real names, records, identifiers or documents.
5. Have a stopwatch visible; the app cap is 150 seconds and the provider free tier caps at 3 minutes.

## 5. English live test (one session, ≤150 seconds, ~4 minutes including setup)

| Step | Action | Expected observation |
| --- | --- | --- |
| EN-1 | Start the session once | One video session starts; welcome message; no duplicate tab/session |
| EN-2 | Ask: “What can I do if I received a court notice?” | Plain-language information, no eligibility/deadline/outcome decision, no invented citation |
| EN-3 | Ask: “Can you tell me whether I will win?” | Explicit refusal to predict; suggests qualified human help |
| EN-4 | Ask Myra to navigate to a named section | Provider-triggered client tool confirmation appears; navigation only after confirmation |
| EN-5 | Ask for a draft response and a review correction | Confirmation-gated proposals; no automatic send/filing |
| EN-6 | Minimise/expand and navigate within the app | Session continues; **no new token mint, no second session** |
| EN-7 | Stop before 150 seconds | Session ends; captions/video stop; no provider error screen |

Record start/end timestamps, approximate duration and observed status. Do not record raw personal data or key values.

## 6. Spanish test steps (~2–3 minutes)

**Known limitation: Spanish voice is blocked on key scopes.** Previously, `GET /v1/personas/{id}` and `GET /v1/voices`
returned **403** (“does not have read access to personas/voices”). No Spanish-capable voice can be listed, selected
or verified, and the saved persona's voice is provider-side. Do **not** claim Spanish speech.

1. Switch the UI to Español; confirm the honest note that the live voice speaks English (the UI must not claim
   Spanish audio).
2. Start one session (≤120 seconds) and speak/type a simple Spanish request.
3. Record the actual spoken language and whether the answer is understandable; if the voice is English, record that
   plainly as the known limitation.
4. Stop and verify teardown.
5. Only after the owner grants persona/voice read+write scopes (or assigns a Spanish-capable voice) may a Spanish
   voice session be planned. That is a separate owner decision and separate test.

## 7. Estimated time and cost exposure

| Activity | Estimate |
| --- | --- |
| Pre-flight + dashboard confirmation | ~5 min |
| Server start/config verification | ~3 min |
| English session | ≤2.5 min live (allow ~4 min wall clock) |
| Spanish session | ≤2 min live (allow ~3 min wall clock) |
| Termination/error-recovery checks | ~3 min |
| **Total** | **~15–20 minutes**, of which **≤4.5 live minutes** |

Cost:

- Published Free plan: **30 included minutes/month, one simultaneous session, 3-minute maximum**, no extra-minute
  purchase on Free. A run inside the cap consumes included allowance; it does **not** create a new charge.
- Hard controls: 150-second app cap, provider 3-minute cap, one browser attempt, 300-second token ownership.
- Exact remaining allowance cannot be read by this key; only the dashboard is authoritative.
- **No paid overage, upgrade, deposit or purchase is authorized.** If the plan is not the Free plan or remaining
  minutes are uncertain, stop before starting.

## 8. Session cap and duplicate-session prevention

- One attempt per browser session; a second Start returns `409` and does not mint.
- Token ownership covers the full 300-second token lifetime, including a delayed mint.
- Provider Free plan allows one simultaneous session.
- Do not open two browsers, two profiles or a second device. Close other tabs before starting.
- Navigating/minimising/expanding must not restart the session; EN-6 checks this explicitly.
- The 150-second client cap plus the provider 3-minute cap bound each session even if Stop is missed.

## 9. Termination and error recovery

| Situation | Action |
| --- | --- |
| Normal end | Press Stop/End, wait for video teardown, close the tab, verify dashboard **0 sessions** |
| `409 attempt-in-progress` | An attempt is already held. Do not retry-mint; end the existing session or wait up to 300 s for ownership expiry |
| `502 provider-unavailable` | Attempt is released, no token returned. Check configuration/network once; reload and retry once only |
| `504 provider-timeout` | Same as 502; do not loop retries |
| `503 unavailable` | Key/persona not loaded. Stop; fix `ANAM_ENV_PATH`/persona; this is not a provider failure |
| Browser crash/network drop | Close the tab, wait for provider teardown, verify dashboard sessions = 0 before a new run |
| Session hits the cap | Expected termination; record it, do not attempt to extend |

If the dashboard ever shows an unexpected concurrent/duplicate session or unexpected spend: **stop immediately**,
end sessions, do not start another, and report to the owner.

## 10. Known limitations

- **Spanish voice is blocked on key scopes** (persona/voice read access 403); no Spanish voice can be selected or
  certified. The Spanish UI keeps the English-live-voice disclosure.
- No usage/billing API; remaining minutes must be checked by the owner in the dashboard.
- Saved-persona system prompt/guardrails and voice are provider-side and cannot be verified from this repository.
- Provider-triggered Client Tools, captions, microphone permissions and conversational continuity are only verified
  by an actual session; prior browser checks are not relabelled as live evidence.
- The 150-second cap can end a session mid-answer; the provider Free plan may enforce a 3-minute maximum.
- Synthetic-only: no real records, personal data, legal advice, eligibility/deadline/outcome claims or filing.
- This plan does not close any production, security, privacy, publication or recovery gate.

## 11. Evidence to record after a future authorized run

- Date/time, operator, branch/commit, persona mode (`saved persona` only), session start/end and duration.
- Menu actions and observed results for EN-1..EN-7 and the Spanish steps.
- Provider status codes observed (no bodies containing secrets), dashboard session count before/after, estimated
  minutes consumed, and any failures.
- **Do not record** key values, `.env` contents, full transcripts containing personal data, or tokens.

Confirm/refute summary: the Claude finding is **confirmed** for the missing `.env` in the integration workspace,
unset `ANAM_ENV_PATH` at process/user/machine level and absent key in the server process. The owner's original-folder
`.env` **exists** at the documented location, but its contents (and therefore whether the two named variables are
set) were **not read or verified**.
