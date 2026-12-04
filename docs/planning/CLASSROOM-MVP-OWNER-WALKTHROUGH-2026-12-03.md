# Classroom MVP owner walkthrough and startup guide (2026-12-03)

Status: synthetic-only, local, nonpublic. Owner hands-on evaluation draft. This is not production readiness or final classroom acceptance. Accepted baseline: backend `4c60089`, UI `4843b34`, frozen fallback `e6a4316`. Optional mocked preview: Myra UI `70f2865`.

Do not use real documents, real personal information, owner runtime data, production keys, live providers or external vendor services.

## 1. Start the accepted baseline (primary)

Open two PowerShell windows.

### Window A — backend (`4c60089`)

```powershell
$backend = '<accepted-backend-worktree>'
$runtime = Join-Path $env:TEMP ('psc-owner-classroom-' + [guid]::NewGuid().ToString('N'))
$env:PSC_RUNTIME_DIR = $runtime
$env:PSC_E2E_NO_KEY = '1'
$env:PSC_EXTRACTION_ENABLED = '1'
$env:PORT = '3001'
Push-Location $backend
npm.cmd run dev:api
```

Leave this window running. Expected: local API on `http://127.0.0.1:3001`, synthetic/no-provider mode.

### Window B — UI (`4843b34`)

```powershell
$ui = '<accepted-ui-baseline-worktree>'
Push-Location $ui
npm.cmd run dev:web
```

Open `http://127.0.0.1:5173/`.

### Stop/cleanup

Stop both servers with `Ctrl+C`; verify ports 3001 and 5173 are free; remove the isolated `$runtime` directory after the walkthrough. Never point `PSC_RUNTIME_DIR` at owner data.

## 2. Owner hands-on walkthrough

Use fictional data only.

1. **Account** — open `/account`; create a fictional `@example.test` account; sign in.
2. **Synthetic document** — open `/cases`; create a fictional case; upload a small synthetic PDF (create a simple fictional notice; never a real personal document).
3. **Review extracted context** — open `/dashboard/live`; select the case/document; run local document review; inspect provenance; confirm or correct one field. Confirm the correction/confirmation is visible and attributed.
4. **Manual detail** — add a fictional manual detail; edit/confirm it; confirm it is labelled as provided by you; stop using it if desired.
5. **Employment notice** — open Employment notice; use the synthetic sample/live case; review/confirm a detail; read the plain-language summary. Open the draft; verify Copy draft is disabled until the review acknowledgement is checked. Confirm there is **no send/file/submit** control.
6. **Court help** — open Court records help; search a fictional name (for example Rivera); note ambiguous possible matches are explicitly selected for the session only/not attached. Use the guided official lookup fallback. Do not describe results as live court data.
7. **Privacy** — open Privacy; confirm AI sharing is Off with no enable control; read local encrypted storage and `/cases` deletion information. Do not claim backup/recovery is connected.
8. **Synthetic legal information** — open `/legal`; search `notice copy` in Georgia; verify source authority/version, synthetic URL label and SYNTHETIC DEMONSTRATION SOURCE. Review uncertainty/abstention behavior.
9. **Accessibility/responsiveness** — keyboard-only: tab through controls, open menus, submit forms, verify visible focus. If feasible, narrow the window to a mobile width and check no horizontal scrolling. Reduce motion at OS/browser level and verify no essential content is lost.
10. **Consent/context** — where Myra guidance is available, verify permission is explicit and revocable; with permission off, confirm document details are not used.

## 3. Optional mocked Myra conversation preview

Use a separate UI worktree at `70f2865`; do not replace the accepted baseline. The accepted backend can remain running.

```powershell
$preview = '<optional-myra-preview-worktree>'
Push-Location $preview
npm.cmd run dev:web
```

Open `http://127.0.0.1:5173/myra`; choose the simulated conversation preview.

- The preview must display a clear **simulated/no-AI-provider/messages-not-sent** notice.
- Verify consent/context copy does not claim the preview read confirmed details.
- Send a synthetic question; observe loading then a scripted reply.
- Ask an eligibility/deadline/outcome question; verify a labelled **safe fallback** with no invented citation.
- Verify keyboard send, focus return, single-line question behavior, 320/375 responsiveness and reduced-motion handling.
- Stop the preview and return to the accepted baseline if anything fails. The optional preview must never be the sole Friday demonstration.

## 4. Owner evaluation checklist

Mark each item:

- [ ] Synthetic account/case/document flow works.
- [ ] Extraction review shows provenance; confirm/correct works.
- [ ] Employment guidance is understandable; draft is copy-only; no send/file.
- [ ] Court fallback is clearly synthetic/manual lookup, not live court data.
- [ ] Privacy page is accurate; AI sharing Off; no backup claim.
- [ ] Synthetic legal source labels/citations are clear; no false legal advice.
- [ ] Consent is explicit and revocable; context is not used when off.
- [ ] Keyboard/focus checks pass; responsive layout acceptable.
- [ ] Optional Myra preview is clearly simulated and falls back safely.
- [ ] No real records, provider calls or external vendor services were used.

## 5. Failure/fallback procedure

1. If the accepted integrated candidate fails: stop both processes and use the frozen fallback worktree at `e6a4316`, start `npm.cmd run dev:web`, open `http://127.0.0.1:5173/dashboard`. State clearly that this is a frozen UI-only synthetic fallback.
2. If only the optional preview fails: leave the accepted baseline running; stop the preview; do not mention a failed preview as a classroom success.
3. If API/UI ports are occupied or startup fails: stop the conflicting process only if it is yours; otherwise use the frozen fallback.
4. Do not attempt live provider/avatar/court integration as a workaround.
5. Record the failure and evidence limitation; do not claim classroom acceptance.

## 6. Evidence/claims to use

- Accepted baseline prior evidence: UI 1287/1287, dashboard Playwright 28/28, Codex PASS at `4843b34`; fresh controlled baseline E2E rehearsal 88 passed/2 skipped/0 failed.
- Optional preview independent evidence at `70f2865`: 9/9 browser tests, targeted 369/369, typecheck, normal exit/cleanup; mocked API only.
- Extraction/PDF correction independent evidence at `39d6091`: 1205/1205 maintained, 971/971 API, 114/114 extraction, PDF/upload 15/15, Helvetica 2459 ms vs unchanged 8000 ms.
- Do not claim production readiness or full classroom acceptance; teacher confirmation and owner final acceptance are pending.

## 7. Sign-off (owner)

- Owner name/date:
- Accepted baseline started cleanly: yes/no
- Synthetic walkthrough completed: yes/no
- Optional preview evaluated separately: yes/no/N/A
- Accessibility/responsive issues observed:
- Defects requiring correction:
- Classroom MVP decision: accept / return for correction
- Notes:

## 8. Final demo integration addendum — UI `1bc6d89` with sitewide simulated Myra (2026-12-03)

This is a dated addition; the earlier accepted-baseline instructions remain historically accurate. The new candidate is **not merged**, **not owner-accepted** and **not production-ready**. It is a synthetic classroom demonstration candidate only.

### Candidate pair

- **UI:** `1bc6d89` on `feature/myra-l2-dashboard-ui` (refreshed dashboard plus sitewide simulated Myra). Parent: `70f2865`.
- **Backend:** `8661ec9` on `feature/myra-l2-persistence` (existing Myra consent/session routes; isolated runtime). Do not use owner runtime data.
- **Accepted fallback baseline:** backend `4c60089`, UI `4843b34`.
- **Frozen fallback:** `e6a4316` UI-only dashboard.

### Start the candidate

Window A (backend, persistence worktree):

```powershell
$backend = '<persistence-worktree>'
$runtime = Join-Path $env:TEMP ('psc-final-demo-' + [guid]::NewGuid().ToString('N'))
$env:PSC_RUNTIME_DIR = $runtime
$env:PSC_E2E_NO_KEY = '1'
$env:PSC_EXTRACTION_ENABLED = '1'
$env:PORT = '3001'
Push-Location $backend
npm.cmd run dev:api
```

Window B (UI, UI worktree):

```powershell
$ui = '<ui-worktree>'
Push-Location $ui
npm.cmd run dev:web
```

Open `http://127.0.0.1:5173/`. Both servers are loopback-only. No provider, external vendor, court system or real record is contacted.

### Suggested classroom demo sequence (about 5 minutes)

1. **Landing** — show the app banner and the local **Ask Myra** helper. Open it, read the simulated/local notice, close it. State clearly: no live avatar, microphone or AI provider is connected.
2. **Account** — `/account` → create a fictional `@example.test` account → sign in.
3. **Synthetic case and PDF** — `/cases` → create a case → upload the synthetic employment notice. Confirm the encrypted-upload message.
4. **Document review** — `/dashboard/live` → select the case/document → run the local review. Show page provenance, confirm/correct one detail, and the “Provided by you” manual detail path if demonstrated.
5. **Myra page** — `/myra` → show permission is OFF and revocable. Choose **Conversation preview (simulated)**, ask “What does a notice usually say?”, and show the scripted reply plus the synthetic-source label. Ask “Am I eligible?” and show the safe fallback.
6. **Dashboard** — `/dashboard` → show the refreshed dashboard, open **Ask Myra**, ask a question, then navigate between dashboard views while the assistant panel state remains on the same page. Show the limitation that a full page reload/route outside the dashboard starts a new local session.
7. **Legal information** — `/legal` → run a synthetic Georgia query and show provenance, uncertainty and the SYNTHETIC DEMONSTRATION SOURCE label.
8. **Accessibility** — keyboard-only open/close of the assistants, visible focus, Escape, no horizontal overflow at a narrow width, reduced-motion handling.

### What to say about Myra (and what not to say)

- Say: “Myra is available as a local text guide throughout these pages. In this demonstration her replies are pre-scripted on this device, and she is not connected to a live AI or avatar.”
- Do **not** say: live avatar, live Anam voice, live AI, document-aware chat, or that Myra read the PDF. The current simulated chat does not read case or document context.
- The configured Anam avatar/voice remains **BLOCKED** pending owner spending limits and explicit testing authorization. No live provider session is implemented in this candidate.

### Verification attached to this candidate (builder-executed unless stated)

- Full maintained suite on clean `1bc6d89`: **84 files, 1345/1345 passed**, exit 0.
- Typecheck: exit 0. Production build: exit 0.
- Dashboard/Myra browser suite: **37/37 passed**, exit 0.
- Publication/secret checks: publication PASS; publication tests 12/12; secret scan PASS.
- Integrated rehearsal with `8661ec9` backend and `1bc6d89` UI: account, case, synthetic PDF upload, `/myra` consent + simulated conversation, dashboard assistant conversation, and live local review all loaded and responded in a synthetic account.
- Independent Codex/Claude verification: see the separate verification record when available; do not claim it before it exists.

### Failure/flexibility

- If the candidate UI or backend fails, stop only your own processes and use the frozen `e6a4316` dashboard with `npm.cmd run dev:web`; it needs no API or provider.
- If `/myra` fails, the dashboard’s **Ask Myra** dock and the sitewide helper still provide local pre-written/simulated text.
- If the backend fails, the UI-only dashboard preview (`/dashboard`) remains usable without an API.
- Do not switch to live provider functionality as a workaround.

### Stop/cleanup

Stop both servers; verify ports 3001 and 5173 are free; remove the isolated temporary runtime. Preserve the accepted baseline and all evidence. No push, merge, deploy or provider activation was performed.

## Verification result addendum — UI `0bf618a` (late 2026-12-03)

- The corrected UI checkpoint **`0bf618af29d33d4a56d9e692b091e83d4bd983ef`** passed independent **Codex** verification via BGLAD: clean exact branch/HEAD, **1349/1349 unit tests**, typecheck, build, **41/41 Chromium tests** (including 320px dock bounds/Escape/focus on `/`, `/account`, `/cases`, `/legal`) and publication check. Codex noted a low setup caveat: the test-owned Vite teardown stalled and required PID-validated cleanup after all assertions passed.
- **Claude Code** independently reviewed the same checkpoint and returned **PASS**: no security/privacy defect found; local-only simulation, session-change clearing and viewport-bounded dock confirmed by source and tests. Claude did not run tests or visually review the CSS refresh.
- Residual, nonblocking notes: no original RED/test-first evidence for the F1 correction/regressions (disclosed); browser teardown reliability in unattended verification; BroadcastChannel required for same-page session clearing; sitewide dock submit-level no-network test is optional coverage.
- This verification does **not** grant owner/teacher acceptance, live avatar/provider authorization or production readiness. The candidate UI remains `0bf618a` with evidence docs at `c9ba9f5`; backend code remains `8661ec9` (docs addenda follow).

## Fallback readiness re-check — frozen `e6a4316` (2026-12-04 early morning)

- Builder check: created a clean detached worktree at `e6a4316`, started the frozen Vite UI on port 5183 while the candidate stayed on 5173, and loaded `/dashboard` successfully (HTTP 200).
- The frozen UI-only dashboard rendered the older interface, Myra introduction and safety boundaries; no API, provider, real record or live avatar was used. Screenshot (external, synthetic only) SHA-256 `12066a436e1e58e003ff6d4fccf35e0d69242dcf5fca818115ed5c4f23c982f4`.
- Only the fallback server on 5183 was stopped after the check; the candidate on 5173/API 3001 continued running.
- If the candidate fails during the classroom, stop only your own servers, start the fallback worktree with `npm.cmd run dev:web`, open `/dashboard`, and describe it as the **frozen older UI-only fallback** — not the refreshed final candidate. Full record: `docs/evidence/CLASSROOM-FALLBACK-e6a4316-2026-12-04.md` in the UI worktree.

## Live Anam Myra addendum — owner-authorized free-tier testing (2026-12-04)

- **Live implementation commits:** backend `692fa21`, UI `3ea964b`. Evidence: `docs/evidence/MYRA-LIVE-ANAM-2026-12-04.md`.
- **Startup change:** the API now reads `ANAM_API_KEY` server-side. Because the persistence worktree has no `.env`, start it with `ANAM_ENV_PATH` pointing at the owner's ignored `.env`:
  ```powershell
  $env:ANAM_ENV_PATH = '<owner-.env>'
  ```
  Keep the existing `PSC_RUNTIME_DIR`, `PSC_E2E_NO_KEY=1`, `PSC_EXTRACTION_ENABLED=1` and port settings. The key is never printed, returned to the browser or committed.
- **Dashboard test:** open `/dashboard` → **Ask Myra** → **Start live conversation**. Allow microphone if prompted. Use **Mute microphone**, **Unmute microphone**, the text box, and **End live conversation**. The live panel is also on `/myra` and in the sitewide Myra helper on the other pages.
- **Free-tier boundaries:** the app caps a live session at **150 seconds**, mints one token for one start, permits one active attempt per browser session, disables SDK retries and never auto-starts. Do not repeatedly start/stop; preserve minutes for the classroom. The authoritative remaining-minutes display is the **Anam Lab Billing and usage page**; the API key cannot read billing/session data.
- **Exact Mina/Dana configuration is still missing:** the current live connection uses a temporary stock avatar/voice because the API key has no persona/avatar/voice read permission and no IDs are stored. Add `ANAM_PERSONA_ID` (preferred) or `ANAM_AVATAR_ID` + `ANAM_VOICE_ID` + `ANAM_LLM_ID` to the owner `.env` and restart the API to use the configured Myra persona. Alternatively grant read access to the key. This is configuration, not additional live-test authorization.
- **Known limits:** real-microphone user-turn behavior and a full text response round trip were not captured in the automated test; do one short real-mic test. Conversation continuity holds across internal dashboard view changes, but full-page navigation to separate app roots ends the live session. If the avatar fails, the local text guide remains available.

- **Correction:** do **not** use `ANAM_PERSONA_ID`; saved-persona mode is rejected because the 150-second cap cannot be enforced. Use `ANAM_AVATAR_ID` + `ANAM_VOICE_ID` (+ optional `ANAM_LLM_ID`) instead, then restart the API.

## Final live verification addendum (2026-12-04)

- Backend `1d1abad`: independent Codex + Claude **PASS** (54 focused tests/probes; key isolation, 150s cap, delayed-mint ownership, Host/CSRF/E2E guards).
- UI `2caf742`: focused independent Codex + Claude **PASS** (10 lifecycle tests; connection-event gating, cancellation, startup timeout, teardown rejection/timeout guard retention, 150s cap, no key/token exposure).
- Builder full UI suite: **1356/1356 passed**; browser suite **41/41 passed**. Independent full-suite/browser completion is **not claimed**: the isolated verifier harness stalled on those commands (runner environment, not a reproduced app failure).
- Current environment: UI `2caf742`, API `1d1abad`, health 200. Exact Mina/Dana assets still require owner-supplied `ANAM_AVATAR_ID`/`ANAM_VOICE_ID`; `ANAM_PERSONA_ID` is rejected. Remaining free-tier minutes: check Anam Lab billing.

## Persona and privacy corrections — 2026-12-04

- Owner supplied the Anam persona ID and instructed applying it; `ANAM_PERSONA_ID` is configured in the existing `.env`, API key preserved, API restarted.
- Backend supports saved-persona mode; ephemeral fallback remains. Saved-persona sessions are capped client-side at 150 seconds; the provider free tier caps at 3 minutes and no paid overage is authorized.
- Live voice turn verified with synthetic microphone speech: transcription appeared and Myra replied.
- UI now requires explicit consent before Start, stops/clears on session change, and offers Clear live transcript. Builder full suite 1361/1361 and browser 41/41 passed.
- Independent focused verification of these final commits was running at the time of this note.

## Owner confirmation needed — saved persona guardrails

In saved-persona mode the Anam dashboard owns Myra's system prompt and guardrails; the repository no longer sends `MYRA_ANAM_SYSTEM_PROMPT`. Before classroom use, please confirm the dashboard persona prompt is equivalent to the repository rules: no eligibility/deadline/outcome decisions, no invented citations, no requests for real personal data, legal information not legal advice, No False Hope. The 150-second cap is client-enforced in this mode (provider free tier caps at 3 minutes); no paid overage is authorized.

## Provider disclosure correction — 2026-12-04

- The active Myra application now identifies **Anam AI Ltd** as the live avatar/voice provider and links Anam's official [Privacy Policy](https://anam.ai/privacy-policy), [Terms of Service](https://anam.ai/terms-of-service) and [Data Processing Addendum](https://anam.ai/data-processing).
- The live panel and Privacy page distinguish the **local text guide** (no microphone, no Anam) from the **optional live Anam avatar**; camera-off behavior, consent, mute, End and transcript clearing are stated.
- Anam's documentation was checked on 2026-12-04: the app requests `recording:false` and `transcripts:false`, but this is **not** Zero Data Retention; Anam may still keep the rest of the session report, analytics and operational data under its policy. No "nothing is stored" guarantee is made.
- The old `/mira` Nuance route redirects to `/myra`; the historical Nuance prototype source is retained for project history but is not routed or bundled. Active bundle scan found no Nuance policy links.
- Builder verification: 1365/1365 unit, 43/43 browser, typecheck, build. Independent Codex/Claude review through BGLAD is recorded separately.
- **Owner confirmation still requested:** the saved Anam persona's dashboard prompt/guardrails are provider-side and cannot be verified from the repository; confirm they match the No False Hope / not-legal-advice / no-real-personal-data rules. Check remaining free-tier minutes in Anam Lab.
- Details: [MYRA-PROVIDER-DISCLOSURES-2026-12-04.md](../evidence/MYRA-PROVIDER-DISCLOSURES-2026-12-04.md).

## Avatar configuration correction — 2026-12-04

- Root cause: `ANAM_ENV_PATH` was used only for the API key; `ANAM_PERSONA_ID`/avatar/voice settings were read only from `process.env`, so the server silently used the ephemeral stock avatar and repository greeting. This explains the owner's wrong avatar and different greeting.
- Fixed at backend `250ad67`: env-file settings are loaded for persona/avatar/voice/LLM (process env wins), saved-persona requests send only `personaId`, and startup logging names saved persona vs explicit stock fallback.
- Evidence without live minutes: runtime mode `saved persona`, owner persona ID matches, running server token JWT contains exact persona ID. Backend focused Codex 57 tests/typecheck/publication PASS; Claude PASS. No live session or conversation minutes used.
- Still unverified: saved Lab persona's Mina avatar, Dana voice and updated prompt. The API key has no persona/avatar read permission (403). **Owner hands-on confirmation is required before acceptance**; optionally grant persona/avatar read access or provide the Dana voice ID for pre-live inspection. No completion claim.
- Details: `docs/evidence/MYRA-AVATAR-ROOT-CAUSE-2026-12-04.md`.

## Final Myra persona configuration — 2026-12-04

- Updated `.env` to the owner-selected persona/avatar IDs; key preserved; backend restarted.
- Verified saved-persona mode, exact new persona in the session-token JWT, persona-only request body and no stock overrides. No live minutes consumed.
- Dana voice/expressivity/prompt remain saved-persona Lab fields; owner hands-on confirmation required.
- Evidence: `docs/evidence/MYRA-FINAL-PERSONA-2026-12-04.md`.
