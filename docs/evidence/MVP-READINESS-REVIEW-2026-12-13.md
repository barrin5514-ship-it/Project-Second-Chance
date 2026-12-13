# MVP readiness review — December 13, 2026

Reviewer: Claude (Claude Code, model claude-opus-5-5), read-only review at the owner's request.
Feature lock in force: bug fixes and verification only; Google sign-in is the sole approved exception.
This review changed no application code.

**Independence caveat.** Claude built commits 4bc25f3, 2a6a2fa, 05349bb and 58093f0 at the owner's direction.
This review of those changes is therefore not independent of their author. Codex is the independent tester for them.
Older code (up to the integration base 483cdb6) was written by others.

## 1. Verdict

**Not ready to declare the MVP complete.** The automated evidence is strong, but the release gate also needs:
- the integration branch verified as its own plan requires;
- one teardown defect fixed;
- one inaccurate privacy disclosure corrected;
- the owner's walkthroughs and a live Edge session.

**Scope reviewed:** the preview worktree at `dcd8b94`, detached. It contains:
- the integration branch `integration/unified-2026-12-13` at 483cdb6;
- 4bc25f3 and the Myra correction commits up to 58093f0 (tag `checkpoint/myra-codex-fixes-2-2026-12-13`);
- the evidence commits b5ee4dd, 807b158 and dcd8b94.

The preview's uncommitted local launch patches (vite.config.ts, apps/web/index.html, localOrigins.ts) are excluded.

**Limits of this review:**
- I did not re-run each F1–F5 acceptance scenario. Section 4 maps them to existing tests and records.
- I did not read the Anam Lab persona, because that would need the API key.
- I ran no Playwright suite.
- No live session was started.

**State of the code on Git:** the Myra corrections exist only as local tags on a detached HEAD. They are not on `integration/unified-2026-12-13`, which stays at 483cdb6, nor on any branch. Nothing has been pushed.

## 2. Verified answers

### 2.1 Session duration

| Layer | What it does | Where |
|---|---|---|
| Server setting | `ANAM_MAX_SESSION_SECONDS`, default and ceiling 270, floor 30 | `apps/server/src/anam/anamLimits.ts:8-9`, `anamConfig.ts:142-148` |
| Sent to the browser | Each token grant carries `maxSessionSeconds` | `apps/server/src/app.ts:689`, `apps/server/src/main.ts:641` |
| Visible timer | Clamps the grant to 30–270 s, falling back to 270 | `apps/web/src/myra/sessionLimit.ts:8-15` |
| Countdown | Counts from the moment the connection is established, not from token mint. Ends the call at 0 | `AnamMyraPanel.tsx:698-701`, `:853`, `:878-881` |
| Warnings | On-screen warning 30 s before the end (`warningLeadSeconds`). Spoken at 60 s and 15 s | `sessionLimit.ts:18-20`, `AnamMyraPanel.tsx:869-876` |
| Other endings | Quiet 60 s (warning at 45 s); page hidden 30 s; startup timeout 25 s | `AnamMyraPanel.tsx:57`, `:62`, `:77-78` |
| Server controls | Token lives 300 s and allows one session. One attempt per browser session; 3 s restart cooldown | `anamGateway.ts:14`, `:49`; `main.ts:636`; `avatar/attemptRegistry.ts:68-97` |
| Budget | Every start counts 300 s against the allowance: owner 30 min a day, 10 min reserved for Dec 17 | `anamTemporaryAllowance.ts:26-31`; tests `anamTemporaryAllowance.test.ts:57`, `:123` |
| Provider limit | In saved-persona mode the request body contains **only `personaId`**, so the 270 s value is **not sent to Anam** (stock mode would send it). Any provider-side cap comes from the persona's own setting in Anam Lab or from the plan | `anamGateway.ts:30-43`; test `anamGateway.test.ts:64-71` |

Tests covering the timer: `AnamMyraPanel.sessionLimit.test.tsx:177`, `:205`; `AnamMyraPanel.sessionEnd.test.tsx`; `anamGateway.test.ts:43`, `:49`.

**Findings:**
- **The server never ends a running session.** The 270 s limit is enforced only by the browser timer, and the UI says so truthfully (`en.ts:272`: "using a timer in your browser").
- **OD-68 is not applied.** The register says the Anam Lab field is empty (`docs/planning/OUTSTANDING-ITEMS-2026-12-11.md`).
- **The provider cutoff is unverified.** The code states that the plan ends conversations at 300 s (`sessionLimit.ts:4-5`). This review did not verify that figure.
- **A browser that crashes or is closed mid-call** leaves the session to the provider's limit.
- **The provider session runs slightly longer than 4:30.** The countdown starts at connection, so connect time is added on top.

### 2.2 Starting another session

Restart is explicit; nothing restarts automatically. These are verified by tests:

- **No automatic retry.** A failed start is not retried, and the SDK's HTTP retry is off: `sessionLimit.test.tsx:282`, `AnamMyraPanel.tsx:703-708`.
- **After the time limit or a manual End,** "Continue" is offered but starts nothing by itself: `sessionLimit.test.tsx:271`, `:318`.
- **A new start needs consent ticked again and Start pressed,** and then a second token is requested: `sessionLimit.test.tsx:295`.
- **After a lost connection or a provider ending,** the app explains what happened and requests no new token: `sessionEnd.test.tsx:117` and the regression `it.each` over three close codes.
- **A microphone stopped by the SDK cannot be reused:**
  - Start is disabled and "Enable microphone" is shown again: `micGate.test.tsx:103`;
  - a microphone stopped just before Start requests no token: `micGate.test.tsx:140`;
  - code: `AnamMyraPanel.tsx:182`, `:648-650`, `:1647` and `microphoneCheck.ts` (poll).
- **Stale callbacks and late tokens are dropped:**
  - generation checks: `AnamMyraPanel.tsx:689-694`, `:896`;
  - late token on unmount: `AnamMyraPanel.test.tsx:510`;
  - sign-in change: `:414` and `sessionLimit.test.tsx:436`.
- **When a teardown is unconfirmed, the session guard stays held,** with a warning that the microphone may still be on: `safety.test.tsx:568`, `sessionLimit.test.tsx:245`.
- **The server refuses a concurrent second start** with 409 and applies a 3 s cooldown: `attemptRegistry.test.ts:154-195`.

**Not verified by any automated test:**
- **U1 — the whole restart path with a microphone the SDK really stopped:** Enable microphone, voice heard, consent, Start, second token. The shared test fake gives a microphone that never ends (`tests/setup.ts:10`), so `sessionLimit.test.tsx:295` restarts with a microphone that is still live. Each part is tested separately; the whole sequence is not.
- **U2 — Stop pressed while the token is still in flight.** The code handles it (`:689-694`), but only unmount and sign-in change are tested.
- **U3 — a fast double-click on Start in the browser.** It is guarded on the server (409 and cooldown) and by React re-rendering, but no client test covers it.

**Lost stop report.** If the "stop" report for a started conversation never reaches the server, the attempt holds the browser session's slot with no time limit. This is deliberate and pinned by `attemptRegistry.test.ts:182`; the code is `attemptRegistry.ts:172-175`. Every later Start then gets "too many" until the person signs out and in again, or the server restarts. This fails closed. It is listed as owner decision D6.

### 2.3 Consistency and continuity

**Resets at every new session:**
- captions and history;
- queued tool actions and confirmation cards;
- urgent state;
- the tour (`tour.reset()`);
- guidance authorization ("is off again at the next call", `assist.test.tsx:474`; revoked on close, `:492`);
- the consent tick (`AnamMyraPanel.tsx:915`);
- the verified microphone, once the SDK stops it.

See `AnamMyraPanel.tsx:655-681`.

**Can carry over — only the optional continuity note** (`continuityNote.ts`):
- The person sees it word for word and must tick it.
- It is held in memory only and never in browser storage (`sessionLimit.test.tsx:473`).
- It is dropped after 10 minutes, when something urgent happens, or when the sign-in changes (`:410-452`).
- It contains only the page name, whether a draft is open, how the call ended, and, if ticked separately, up to three of the person's own words.

**Other things that persist:**
- the language choice in the UI;
- the text-only preference (`MyraCompanionHost.tsx:90`).

**What Anam keeps:** session options turn off recording and transcripts (`anamGateway.ts` `sessionOptions`). There is no provider memory, and none should be added.

**English and Spanish:**
- The app speaks the fixed greeting in the chosen language through `talk()` (`AnamMyraPanel.tsx:1274`; Spanish text in `es.ts`).
- The spoken warnings exist in Spanish (`sessionLimit.test.tsx:258`).
- A language change during a call is passed to Myra (`conversation.test.tsx:159`).
- The Spanish screen says Myra uses the same voice as in English (`es.ts:276-277`).
- **Unverified:** whether the saved persona actually answers in Spanish and follows the navigation and time instructions. That depends on the Anam Lab prompt and needs a live check. The proposed prompt text is in `docs/planning/OWNER-REVIEW-MYRA-CAPSTONE-2026-12-13.md` section A.

## 3. Defects, by priority

### B1 — Medium (pre-existing; present at 483cdb6): a signalling failure leaves the call and microphone open

**Cause:**
- The panel's `CONNECTION_CLOSED` handler (`AnamMyraPanel.tsx:894-919`; at 483cdb6, `:838`) clears its state and sets the phase to stopped. It never calls `stopStreaming()`.
- SDK 4.30.1 shuts itself down after a server-closed or WebRTC-failure close (`StreamingClient.js:544-547`, `:1150-1154`).
- When the signalling client gives up, it emits `CONNECTION_CLOSED` with **no** shutdown (`SignallingClient.js:352-357`, `:444-447`). The SDK expects the listener to call `stopStreaming()` (`AnamClient.js:497`).

**Effect:**
- The microphone track and peer connection can stay open while the screen says the call has ended.
- Because the track stays live, Start can be re-enabled after consent alongside the old connection.

**Reproduction (mock level):**
1. Add a probe test to the clean copy at 58093f0, using the helpers from `AnamMyraPanel.sessionEnd.test.tsx`.
2. Go live.
3. Emit `CONNECTION_CLOSED` with `CONNECTION_CLOSED_CODE_SIGNALLING_CLIENT_CONNECTION_FAILURE`.
4. Expect `client.stopStreaming` to have been called.

Result: 3 of 3 failed, one per close code. The probe was then deleted and the copy is clean again. In a real browser it needs a network fault; whether Anam keeps billing in that state is unverified.

**Violates:**
- the owner-approved privacy wording (Dec 11) and the owner's microphone directive: the microphone is used only during a session;
- NFR-13 (actionable, accurate failure states);
- the PRD's privacy and consent section.

**Fix (DeepSeek, test-first):**
- On any remote `CONNECTION_CLOSED`, call the existing `stopStreamingBounded(client)`.
- Keep the session guard held until it confirms, as on the local stop path.
- Request no token.
- Tests: the probe above for each close code; plus "the guard is released only after confirmed teardown" and "an unconfirmed teardown shows the microphone warning".

### B2 — Medium (introduced Dec 13 by 4bc25f3): microphone disclosure no longer matches behaviour

These lines say the microphone is used only after consent and Start:
- `en.ts:267`, `en.ts:272`, `en.ts:981`;
- `es.ts:270`, `es.ts:275`, `es.ts:978`.

Since 4bc25f3, the microphone turns on at "Enable microphone" for a local voice check, before consent. Audio still goes to Anam only after consent and Start.

- **Violates:** the accuracy of the privacy wording the owner approved on Dec 11 (commit 1617310); NFR-06 and NFR-16 in spirit.
- **Fix:** the owner approves the wording (proposals in `OWNER-REVIEW-MYRA-CAPSTONE-2026-12-13.md` section B), then a text-only change with the matching wording tests.

### Not defects

- "Ask Myra" styling (deferred; no acceptance criterion requires the pill).
- The A13-1 navigation tool and persona prompt (owner step in Anam Lab).
- Typed-assistant keyword recognition, and the other known limitations in `OUTSTANDING-ITEMS-2026-12-11.md`.

## 4. MVP acceptance map (baseline v1.1, section 7)

| Feature | Automated evidence present | Status |
|---|---|---|
| F1 accounts and protection (FR-01–05) | Cross-account tests in auth, case review, documents, drafts, legal and extraction routes; `tests/e2e/auth.spec.ts` | Tests pass (Codex full suite). Deletion: seven days never observed in real time. Owner walkthrough pending |
| F2 documents (FR-06–10) | 21 extraction and upload test files; `private-documents.spec.ts`, `document-assistance.spec.ts` | Synthetic only (R13 open before real users). A sample read can time out under load (known) |
| F3 employment notices (FR-11–15) | `drafts/employmentDraft*.test.ts`, `EmploymentJourney.*.test.tsx`, `draft-approval.spec.ts` | Owner check of letter quality pending |
| F4 legal information (FR-16–20) | `legal/*` including `legalAdversarial.a7.test.ts`; `legal.spec.ts` | Tests pass; human legal review is NFR-21 (before real users) |
| F5 court discovery (FR-21–27) | `CourtSearch*.test.tsx`, `CourtResources.test.tsx` | Fictional search and guided lookup. No dedicated browser spec for court search was found |
| Live Myra (owner decisions OD-63, TA-1–6, OD-68; not in the PRD's five) | See section 2 | Not verified live since 4bc25f3 |

**Process gates:**
- `INTEGRATION-2026-12-13.md` requires Codex (tests, typecheck, build), a Claude review and both browser suites on the exact integration commit. No amendment records them, so the integration branch is **not verified** by its own plan.
- The Codex PASS on 58093f0 covers the full Vitest suite and typecheck. It does not cover the build or the 114 Playwright tests.

## 5. Checks run in this review

| Check | Result |
|---|---|
| Commit lineage | `dcd8b94` → `58093f0` (= tag `checkpoint/myra-codex-fixes-2-2026-12-13`, full hash matches the Codex verdict) → … → 483cdb6 (integration branch) |
| `git diff --stat 58093f0 dcd8b94` | 1 file, evidence note only; matches the claim that dcd8b94 is the addendum |
| Test count consistency | 4,351 = 4,348 at 05349bb + 3 new tests in 58093f0 |
| `vite build` on clean 58093f0, output outside the worktree | exit 0, built in 3.69 s; one chunk-size warning; `git status` clean after |
| B1 probe, 3 close codes | 3 failed, as described in B1 |
| Earlier today, builder (not independent) | Clean copy 2a6a2fa: 4,332/4,332. Clean copy 05349bb: 4,346/4,348 (two extraction timing tests that passed 45/45 alone); Codex's own run of 05349bb passed 4,348/4,348 |

**Gaps:**
- U1–U3 above.
- No Playwright run on 58093f0.
- No full-suite rerun by me on 58093f0; Codex's run is the evidence.
- Anam Lab persona not inspected.
- No live session.

**Discrepancies with the supplied report:**
- "Codex PASS" covers Vitest and typecheck only, not the build or browser suites. The build is now covered by this review's run; the browser suites are not.
- The reviewer-independence limitation above applies.
- Otherwise none.

## 6. Owner decisions and a bounded live test

| # | Decision |
|---|---|
| D1 | Approve microphone wording (B2), section B of the owner review document |
| D2 | Publish persona changes in Anam Lab (section A), and optionally set `maxSessionLengthSeconds` = 270 (OD-68) |
| D3 | Minutes: re-check the billing page, or release part of the Dec 17 reserve. Under current counting the next start is refused |
| D4 | Authorize DeepSeek to fix B1 (bug fix, within the lock), then Codex and Claude |
| D5 | Move the Myra correction commits onto a branch (they are only tags on a detached HEAD), then run the integration verification plan |
| D6 | Keep the open-ended slot hold after a lost stop report (fail closed; recovery is signing out and in), or bound it to the provider maximum plus a margin |
| D7 | Google sign-in: approve the handoff `docs/stories/E1-S4-google-sign-in.md`, including the real-identity data point in its section 2 |

**Live test** (after D1–D4 and the B1 fix are verified; one session is about 300 s of budget, a second start another 300 s):

1. **Setup.** Edge at `http://localhost:5273/dashboard`, signed in, real microphone, recording per section C of the owner review document.
2. **Start once.** Press Enable microphone and confirm the meter moves. Tick consent, then press Start. Expect one start only.
3. **During the call.**
   - Say the nine navigation phrases from section C.
   - Switch language once and ask one question in Spanish.
   - Check Myra replies in Spanish.
4. **Warnings and ending.**
   - Expect the spoken warnings at about 1:00 and 0:15 left, and the ending at 4:30.
   - Check that Edge's microphone indicator goes off within a few seconds.
5. **Optional second start (restart check, U1).** Press Enable microphone again, tick consent, press Start. Expect it to connect, then press End.
6. **Afterwards.** Check that Anam's dashboard shows no active session, and note the minutes used.
7. **Any failure:** stop and record it; do not retry automatically. "Too many" after an ending is the slot hold (D6): sign out and in.

## 7. Deferred features (not to be built)

- Cross-session Myra memory.
- "Ask Myra" pill styling.
- Google account linking or unlinking from Settings (see the handoff).
- The list in `OUTSTANDING-ITEMS-2026-12-11.md` "Intentionally deferred", except Google sign-in (now the approved exception): multiple plans, live court retrieval, demo scenario D, multi-document extraction, reminders, reasoning over documents.
- The "Awaiting owner approval" proposals P1–P5, the mockup extras, and AI-written drafting.
- The adaptive-explanations item and the correction-history screen.
- Spanish video and transcript.
