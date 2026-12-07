# Classroom MVP acceptance packet — technical evidence and remaining gates (2026-12-03)

Status: **acceptance packet for owner/teacher review. Classroom MVP is not yet accepted.** Synthetic-only, local/nonpublic. Production readiness is a separate, undated workstream and is not claimed.

## 1. Candidate and baseline

| Lane | Commit | Role |
|---|---|---|
| Accepted classroom/rehearsal backend | `4c60089` | Primary demonstration baseline |
| Accepted classroom/rehearsal UI | `4843b34` | Primary demonstration baseline |
| Frozen fallback | `e6a4316` | UI-only fallback |
| Mocked Myra conversation preview | `70f2865` (application `c755f3e`) | Optional preview only; simulated/mock-only |
| Extraction test-determinism correction | `39d6091` | Verification stability; no app behavior change |
| PDF bounded-timeout correction | `468602a` | Stability; residual containment HIGH remains |

No merge/deployment/publication; all work is local feature branches.

## 2. Classroom MVP checklist

| Priority capability | Evidence | Acceptance status |
|---|---|---|
| Approved dashboard + Myra experience | Accepted UI `4843b34`; prior Codex PASS and integrated rehearsal evidence | Ready for owner/teacher demonstration review |
| Provider-independent mocked conversational text | UI `70f2865`: independent Codex normal run **9/9** in 26.9 s, targeted UI **369/369**, typecheck; mocked/no provider/network, disclosure, consent/context, fallback, keyboard/focus, responsive, reduced motion, accessible names | **Independent technical PASS**; optional preview only |
| Backend conversation route | `eea4769` Codex PASS within bounded scope | Route exists; classroom preview uses local mock, not live route |
| Synthetic document upload/extraction/review | Accepted baseline + independently verified extraction/PDF correction suite | Ready for controlled classroom walkthrough |
| Confirmed document context + consent | Existing consent/context tests; independent browser consent checks | Ready for walkthrough |
| Employment-notice guidance + actionable next steps | Accepted baseline deterministic local guidance; prior integrated probe | Ready for walkthrough |
| Privacy safeguards + responsible legal-info boundaries | Local synthetic-only, no provider, disclaimers; preview simulation disclosure | Ready; final classroom copy review pending |
| Responsive design + accessibility | Independent Chromium 320/375, keyboard/focus, reduced motion, accessible names; **no full screen-reader/cross-browser audit** | Partial — classroom limitation disclosed |
| Transparent simulated/incomplete disclosure | Verified in preview | Ready |
| Reliable fallback demonstration | Accepted baseline + frozen fallback; runbook | Ready to rehearse |

## 3. Independent technical evidence

- **Mocked preview UI `70f2865`:** Codex independent external-Vite/spawnSync normal run: wrapper **status 0**, signal null, no error; **9/9** browser tests in **26.9 s**; targeted **369/369**; typecheck PASS; clean Vite/port 5183/process cleanup; worktree clean. Limitations: mocked API only; no live backend/provider/real records; bounded accessibility audit.
- **Extraction/PDF correction `39d6091`:** Codex independent PASS: targeted extraction **114/114**, PDF/upload **15/15**, Helvetica **2459 ms** vs unchanged 8000 ms, full maintained **1205/1205**, API **971/971**, typecheck PASS; no new processes/listeners. Root cause was parallel CPU contention; sequential test config, no assertion/timeout changes.
- **Accepted baseline:** prior UI **1287/1287**, dashboard Playwright **28/28**, Codex PASS at `4843b34`; integrated Chromium/Firefox synthetic probe evidence in owner rehearsal runbook.
- **C1/OD-27** already accepted completed; not reopened.

## 4. Remaining open findings / limitations

- **PDF worker containment HIGH:** no child-process hard kill; four-worker admission cap only. Evaluation at `docs/architecture/PDF-worker-containment-child-process-evaluation-2026-12-03.md`; no implementation authorization. This is production robustness, not a classroom preview failure.
- **EXP-05 production:** OPEN/HIGH; no implementation/migration/restore/pruning/key generation; separate production review required.
- **Accessibility:** no full screen-reader/WCAG/cross-browser audit; classroom disclosure needed.
- **Integrated classroom rehearsal:** accepted baseline flow must be rehearsed end-to-end in the actual presentation environment; optional preview only after controlled rehearsal.
- **Teacher confirmation** of restricted synthetic-only scope pending.
- **Publication history** blocked; no rewrite authorized.
- **Nuance/provider/avatar:** no permission assumed; no live activation/spend; not part of classroom MVP.
- **No production-readiness claim.**

## 5. Recommended acceptance path

1. Teacher confirms restricted synthetic-only classroom scope.
2. Run one controlled end-to-end rehearsal of accepted baseline (`4c60089`/`4843b34`/`e6a4316`) in the demonstration environment.
3. Optionally rehearse the mocked preview separately with explicit simulated/no-provider disclosure; immediate fallback to accepted baseline on any failure.
4. Owner reviews this packet plus the independent evidence and accepts or returns the classroom MVP scope.
5. Freeze feature scope at Dec 10; afterward only corrections, verification, accessibility and demonstration stabilization.

**Do not claim classroom MVP readiness, full independent acceptance or production readiness until owner/teacher acceptance is recorded.**

## Rehearsal evidence — controlled accepted baseline (builder-executed, 2026-12-03)

- **Evidence:** `docs/evidence/CLASSROOM-BASELINE-CONTROLLED-REHEARSAL-2026-12-03.md` (`a267c38`; path-redaction follow-up `8c6c8c7`).
- **Setup:** isolated accepted UI worktree at exact `4843b34`, junction dependencies/preinstalled browser cache; main E2E config starts its own isolated synthetic API/UI runtime; no owner runtime/provider/real data.
- **Result:** `npm run test:e2e` → **88 passed, 2 skipped** (existing narrow-viewport bfcache cases), **0 failed**, **exit 0**, **2.2 minutes**; ports 3001/5173 clean; synthetic-only; no provider contact or lingering listeners.
- **Boundary:** builder-executed rehearsal only — not independent verification/owner/teacher/full classroom/production acceptance. The accepted baseline retains its prior independent Codex PASS. Owner/teacher acceptance remains pending; Dec 10 lock; production EXP-05/PDF containment OPEN.
- Friday primary remains accepted baseline `4c60089`/`4843b34`/`e6a4316`; optional preview `70f2865` only after controlled rehearsal/simulated disclosure/immediate fallback.

## Conditional technical acceptance — OD-57 (2026-12-03)

- **Owner decision:** **Option B conditional technical acceptance** for the synthetic-only classroom MVP, based on independent Myra browser **9/9 normal exit/cleanup**, targeted UI **369/369**, maintained **1205/1205**, API **971/971**, extraction **114/114**, PDF/upload **15/15**, Helvetica **2459 ms vs unchanged 8000 ms**. **Browser teardown and extraction regression blockers recorded resolved.**
- **This is not final classroom MVP acceptance or production security acceptance.** Required before final acceptance: actual demo-environment integrated rehearsal; synthetic upload/extraction/review; employment guidance/actionable steps; Myra/fallback; privacy/consent/accessibility checks; owner hands-on evaluation; teacher confirmation.
- **Controlled rehearsal authorized:** primary `4c60089`+`4843b34`/`e6a4316`; optional Myra UI `70f2865`; preserve baseline, explicit simulated disclosure, immediate fallback. Owner walkthrough: `CLASSROOM-MVP-OWNER-WALKTHROUGH-2026-12-03.md`. Accepted backend smoke health 200; accepted UI E2E 88 passed/2 skipped/0 failed.
- **Production remains separate/undated:** PDF containment HIGH; EXP-05 OPEN/HIGH; encrypted recovery/backups/no-resurrection; epoch/CAS; publication history BLOCKED; provider authorization; full security verification. No EXP-05/key/restore/pruning authorization; PDF child-process evaluation-only pending owner authorization.

## Owner hands-on evaluation environment (2026-12-03)

- **Environment:** accepted backend `4c60089` PID **31692** at `http://127.0.0.1:3001` (health **200**, disposable synthetic runtime); accepted UI `4843b34` PID **42844** at `http://127.0.0.1:5173` (**200**); synthetic-only.
- **Scenario:** external non-committed `OWNER-EVALUATION-SCENARIO.txt` and `Synthetic-Employment-Notice.pdf`; fictional account/case/PDF; flow covers dashboard/Myra/document/review/employment/next steps/privacy/consent/accessibility. Optional preview switch to UI `70f2865` on same 5173 only after baseline, clearly simulated, immediate fallback; no simultaneous preview due accepted API origin constraint.
- **Evidence/cleanup:** `docs/evidence/CLASSROOM-MVP-OWNER-EVALUATION-ENVIRONMENT-2026-12-03.md` records PIDs/URLs and stop instructions. After evaluation, stop only owned PIDs 31692/42844 and any separately started preview UI; verify identity, ports 3001/5173 released, remove disposable runtime; do not kill unrelated processes.
- **Boundary:** OD-57 conditional technical acceptance retained; **final classroom MVP acceptance not granted; teacher confirmation pending**; production/PDF containment/EXP-05 remain separate/OPEN.

## Final demo integration candidate addendum — UI `1bc6d89` (late 2026-12-03)

- **Candidate (not merged, not accepted):** UI `1bc6d8926c6ca2b179452290a1e110480573e547` on `feature/myra-l2-dashboard-ui`; persistence backend HEAD `8661ec9` on `feature/myra-l2-persistence`; isolated temporary `PSC_RUNTIME_DIR`; `PSC_E2E_NO_KEY=1`; `PSC_EXTRACTION_ENABLED=1`.
- **Scope:** visual refresh of approved dashboard concept using the owner-supplied images as references only; inline icons; interactive local simulated Myra in the dashboard dock; shared sitewide simulated helper on `/`, `/account`, `/cases`, `/legal`; Myra page visual/form consistency; shared palette on existing pages. No layout redesign, provider call, token mint, live avatar, microphone, real record, credential access, merge, push or deploy.
- **Builder verification on exact checkpoint:** full maintained **84 files / 1345 tests passed**, exit 0; typecheck exit 0; production build exit 0; dashboard/Myra browser **37/37**, exit 0; publication check PASS; publication tests **12/12**; secret scan PASS.
- **Integrated rehearsal:** synthetic account, case, PDF upload, `/myra` consent + simulated conversation, dashboard assistant conversation and live local document review all loaded in Chromium against the candidate pair. No provider/off-site request was made and no real record was used.
- **Evidence:** `docs/evidence/CLASSROOM-MVP-final-demo-integration-1bc6d89-2026-12-03.md` in the UI worktree; owner walkthrough and presentation script have dated addenda. Independent Codex/Claude verification is recorded separately when available.
- **Limitations:** live Anam avatar/voice remains **BLOCKED** (no spending/session authorization); Myra conversation is local pre-scripted text, not AI and not document-aware; no full WCAG/screen-reader audit; new UI tests lack original RED test-first evidence (disclosed); owner/teacher/final classroom acceptance pending.
- **Recommendation:** use the candidate as the primary classroom demonstration only after the actual demonstration environment rehearsal; keep the accepted baseline `4c60089`/`4843b34` and frozen fallback `e6a4316` ready. Do not claim live avatar, production readiness or final acceptance.

## Independent verification result — UI `0bf618a` (2026-12-03)

Codex independently **PASSED** `0bf618af29d33d4a56d9e692b091e83d4bd983ef` via BGLAD: 1349/1349 unit tests, typecheck, build, 41/41 Chromium tests at 320px on all four sitewide routes, publication check; low teardown-setup caveat recorded. Claude Code independently reviewed the same checkpoint and returned **PASS** with no blocking security/privacy finding (source review; did not run tests). The correction loop for F1/F2/F3 is closed for the synthetic UI. No owner/teacher acceptance, live provider/avatar authorization or production readiness is granted.

## Live Anam Myra — owner-authorized free-tier addendum (2026-12-04)

- The owner explicitly authorized live Anam API/SDK testing on the free tier, superseding the earlier no-live-call restriction for this tier only. No paid upgrade, purchase, overage or real-record use occurred.
- Implementation commits: backend `692fa21`, UI `3ea964b`; evidence `docs/evidence/MYRA-LIVE-ANAM-2026-12-04.md`; walkthrough and deck updated.
- Builder-verified live connection in Chromium: token mint 200, Anam engine session 200, SDP answer 201, live video 576×384 playing, Myra greeting, explicit End; duplicate token reuse 409. The app caps live sessions at 150 seconds, permits one active attempt, disables SDK retries and never auto-starts.
- **Exact Mina/Dana IDs remain unresolved:** the API key has no persona/avatar/voice read permission and no IDs are stored. The current connection uses a temporary stock avatar/voice. Add `ANAM_PERSONA_ID` (preferred) or avatar/voice IDs to the owner `.env` and restart; alternatively grant read access. This is configuration, not new authorization.
- Remaining free-tier minutes cannot be read with this key; the Anam Lab **Billing and usage** page is authoritative. Preserve classroom minutes.
- Known limitations: real-microphone user-turn and complete live text-response round trip not fully verified; full-page navigation ends the live session; stock persona; independent verification of the live commits and owner/teacher acceptance pending. No production-readiness claim.

- **Correction:** use `ANAM_AVATAR_ID` + `ANAM_VOICE_ID` (+ optional `ANAM_LLM_ID`), not `ANAM_PERSONA_ID`; saved-persona mode is rejected because it cannot enforce the 150-second cap. Lifecycle hardening commits: UI `cf869d6`, backend `1d1abad`; re-verification in progress.

## Final Anam verification closure — focused gate (2026-12-04)

- Backend `1d1abad`: independent **Codex PASS** (54 focused tests/probes) and **Claude PASS**; 150-second cap, saved-persona rejection, delayed-mint ownership, Host/Origin/CSRF/E2E guards and key isolation verified.
- UI `2caf742`: focused independent **Codex PASS** (10 lifecycle tests, typecheck, build, publication) and **Claude PASS** (source review; no blocking security/privacy defect). Builder full UI suite **1356/1356** and browser suite **41/41** pass, but independent full-suite/browser completion is **not claimed**: the isolated verifier harness stalled on those commands (runner environment, not a reproduced app failure).
- Current environment: UI `2caf742`, API `1d1abad`, health 200. Exact Mina/Dana assets still require owner configuration (`ANAM_AVATAR_ID` + `ANAM_VOICE_ID`); `ANAM_PERSONA_ID` is rejected. Remaining free-tier minutes must be read from Anam Lab billing.
- No owner/teacher acceptance, production readiness or further live-session spend is implied by this focused gate.

## Final Myra verification closure — 2026-12-04

- **Backend `3fc4231`:** independent Codex + Claude **PASS**. Saved Mina/Dana persona is sent as `personaId`; privacy options and key isolation verified.
- **UI `6cc2ce6`:** independent Codex + Claude **PASS** (13 focused tests; consent, session-change cancellation, transcript clearing, 150s cap, no auto-start/retry). Builder full unit **1362/1362**, browser **41/41**.
- **Live voice turn verified:** synthetic microphone speech transcribed and Myra replied in the configured persona.
- **Owner confirmations requested:** dashboard persona prompt should match the repository guardrails; check remaining Anam free-tier minutes in Lab Billing; visual refresh stays scheduled after the classroom presentation.
- Current environment: UI `6cc2ce6`, API `3fc4231`, health 200. No paid overage, merge, push or deployment.

## Provider disclosure correction — 2026-12-04

- Active UI disclosures updated from Nuance/Mira to **Anam AI Ltd**, with official Anam Privacy Policy, Terms of Service and DPA links.
- Live panel and Privacy page distinguish optional live Anam audio from the local text guide; camera-off, consent, mute, End and transcript clearing are preserved.
- Anam recording/transcript request is `false` for both, but this is **not** Zero Data Retention; no unsupported "nothing is stored" claim. Details: `docs/evidence/MYRA-PROVIDER-DISCLOSURES-2026-12-04.md`.
- `/mira` now redirects to `/myra`; historical Nuance source/tests are retained but unrouted/unbundled. Owner still needs to confirm the saved persona's provider-side prompt/guardrails and free-tier remaining minutes.

## Avatar root-cause correction — 2026-12-04

- Root cause: `ANAM_ENV_PATH` supplied only the API key; persona/avatar/voice settings were read from process env only, so live Myra silently used the ephemeral stock avatar and repository greeting.
- Fixed at backend `250ad67`: env-file persona settings load correctly, persona requests send only `personaId`, startup log shows saved persona vs stock fallback. Codex 57 focused tests/typecheck/publication PASS; Claude PASS. No live minutes consumed.
- **Owner acceptance still required:** saved Lab avatar/voice/prompt cannot be read with this API key (403); one hands-on test must confirm Mina/Dana and the updated prompt. Not marked complete.

## Fail-closed avatar guard verified — 2026-12-04

- Backend `5bd02ed` independently PASSED Codex and Claude: if an owner `ANAM_ENV_PATH` deployment has no saved persona, live Anam is unavailable/503 instead of silently falling back to stock. Tests cover env-file loading, precedence, E2E no-file-read, persona-only request and missing-persona unavailability.
- Running API logs saved-persona mode; owner config check has no configuration error. Low verifier notes: test hermeticity around a root `.env` and the saved-persona session-cap limitation are recorded, not blockers.
- Avatar acceptance remains pending the owner’s hands-on Mina/Dana/prompt confirmation.

## Final Myra persona selection — 2026-12-04

- New owner-selected persona `e2e06a71-3bef-40c6-abe3-629c212c01e8` and avatar `e9d42cb2-cfb1-479e-ada5-2b45150d024e` are configured in the existing `.env`; API key preserved.
- Backend restarted in saved-persona mode. A session token was minted without a live session; its JWT `personaId` exactly matches the new ID. `personaConfig` contains only `personaId` (no stock overrides).
- No live conversation minutes consumed. Full backend suite before the environment-only change: 1226/1226.
- Dana voice, facial expressivity and the approved prompt remain Lab-side and cannot be read with this API key (403); final owner hands-on confirmation is still required. Independent Codex/Claude config verification is running in parallel.

## Final persona verification closure — 2026-12-04

- Final owner-selected persona `e2e06a71-3bef-40c6-abe3-629c212c01e8` / avatar `e9d42cb2-cfb1-479e-ada5-2b45150d024e` configured; backend saved-persona mode; token JWT personaId exact; no stock overrides; no live minutes.
- Independent **Codex PASS** and **Claude PASS** at `e224aec`, plus a parallel direct Claude review PASS. Full backend suite 1226/1226. Low notes: Lab-side Dana/expressivity/prompt cannot be read with the API key; owner hands-on test remains required.
- Evidence: `docs/evidence/MYRA-FINAL-PERSONA-2026-12-04.md`. Avatar integration is still not marked complete pending owner confirmation.

## Myra sitewide video companion — owner requirement (2026-12-05)

**Owner clarification recorded here immediately:** Myra must be a persistent, voice-first, **animated video companion
throughout the application**, not a floating chatbot. This is now part of MVP acceptance. Recording it does not mark
it implemented or accepted.

### Acceptance checklist (all items currently PENDING)

| # | Requirement | Acceptance evidence needed | Status |
|---|---|---|---|
| M1 | **Desktop:** persistent picture-in-picture avatar alongside the main application, with adjustable size | Browser evidence on a desktop viewport showing the video companion present on authenticated pages and a size control that resizes it | PENDING |
| M2 | **Mobile:** responsive video companion positioned so it does not obstruct important content | Browser evidence at 375×667 and a narrow viewport showing no overlap with primary controls and no horizontal overflow | PENDING |
| M3 | Approved **Mia** avatar and **Dana** voice retained | Persona/avatar identifiers unchanged; no stock override; provider-side voice identity confirmed by the owner | PENDING |
| M4 | **Continuity across authenticated pages** | One session survives client-side navigation between authenticated pages without reconnecting or re-minting a token | PENDING |
| M5 | **Minimize, expand, restore** without unnecessarily restarting the session | Browser evidence that minimise/expand/restore keeps the same session and transcript state | PENDING |
| M6 | **Voice-first** navigation, dictation, document assistance, explanations, form guidance and action planning | Browser evidence of each supported voice interaction, with the existing safe refusals for deletion/passwords/submission intact | PENDING |
| M7 | Typing, **captions**, keyboard navigation and manual controls as accessible alternatives | Unit/browser evidence for captions, keyboard operability, focus order and accessible names | PENDING |
| M8 | Explicit **consent**, privacy controls and mandatory security confirmations preserved | Existing consent tests plus browser evidence that no session starts without consent and no confirmation is bypassed | PENDING |
| M9 | **Truthful fallback** when the live avatar or information retrieval is unavailable | Evidence of an explicit, non-deceptive fallback state that never substitutes a stock avatar/voice or claims an action occurred | PENDING |
| M10 | No session restart on page navigation; no unnecessary provider token mints | Probe or browser evidence counting token mints across navigation | PENDING |

### Boundaries that still apply

- Synthetic-only data; no real or untrusted documents; no additional live provider sessions without separate owner
  approval; existing provider spending limits unchanged.
- No weakening of consent, privacy, accessibility, security confirmations or existing test assertions to satisfy these
  items. No redesign beyond what the requirement needs.
- The presence of the requirement does not change the standing classroom-MVP limitation that no full screen-reader or
  cross-browser audit exists.

### Status

Requirement recorded 2026-12-05 on the integration line `integration/e1-s3-ui-2026-12-05`. Architecture assessment,
implementation and independent verification are outstanding; the pending owner decision on the legacy phone-viewport
disclosure assertion is tracked separately in `docs/process/AGENT-COORDINATION-2026-12-05.md`.

## Myra sitewide companion — implementation round 1 verification (2026-12-05)

Commit `77b7f16` implements the persistent shell and companion host. Independent Codex verification returned
**CHANGES_REQUIRED**; evidence `docs/evidence/CODEX-VERIFY-MYRA-COMPANION-77b7f16-2026-12-05.md`.

| Check | Result |
| --- | --- |
| Typecheck / build | exit 0 / exit 0 |
| Full unit suite | **stalled, no completed totals** — interrupted, uncertified |
| Publication scanner | exit 1; three findings all inside the injected `.pw-browsers` artifact |
| Custom companion browser probe | 14 observations passed, 3 failed, 1 uncertified |
| Native Playwright regression | **10 passed / 56 failed / 2 skipped**; teardown stalled, no natural exit |

| Item | Round-1 disposition |
| --- | --- |
| M1 desktop PiP + size | Visible; keyboard sizes 288/384/512 px persisted. **Pointer size control obstructed by the panel body.** |
| M2 mobile unobstructed | Bar, sheet, padding and width verified at 375×667; **expanded sheet covers the primary action** |
| M3 Mia/Dana | Code unchanged; identity **uncertified** (no provider contact) |
| M4 continuity | Same host/panel/document across mocked legal↔account and history; **`/myra` sessions remain page-owned**; live continuity uncertified |
| M5 minimise/expand/restore | Same nodes, marker, consent and zero avatar requests; live transcript uncertified |
| M6 voice-first | **Uncertified** — no microphone or provider used |
| M7 captions/keyboard/manual | Named controls, keyboard sizing and announcement observed; **settled H1 focus fails**; live captions uncertified |
| M8 consent/security | No auto-start; consent gate preserved and persisted; full regression uncertified |
| M9 truthful fallback | Explicit unavailable fallback observed; real backend contract uncertified |
| M10 no navigation restart | Zero bootstrap/token requests during navigation, history and minimise; `/myra` exception open |

**Defects to fix:** pointer access to the size controls; expanded mobile sheet covering a primary action; shell heading
focus overwritten by the account page's asynchronous focus; page-owned `/myra` session; a second exposed `role="status"`
that breaks unscoped existing status assertions (52 of the 56 browser failures); and hidden mounted companion controls
that break the landing no-form assertion (2 failures). The remaining 2 failures are the known, unwaived phone-footer
assertion awaiting an owner decision. Existing assertions must keep their behavioural protection when the status and
form locators are corrected.

**Status: PENDING.** No item above is accepted, no provider session exists, and the regression must be fixed and
independently re-verified before this requirement can be reported as met.

## Myra sitewide companion — implementation round 2 verification (2026-12-05)

Claude's correction `b157cd9` addresses all seven round-1 findings. Independent Codex verification returned
**CHANGES_REQUIRED solely because of the pending phone-footer decision**; evidence
`docs/evidence/CODEX-VERIFY-COMPANION-b157cd9-2026-12-05.md`.

| Check | Result |
| --- | --- |
| Typecheck / build | exit 0 / exit 0 |
| Full unit suite | **1,785/1,785 tests, 126 files, exit 0** — round-1 stall resolved |
| Publication scanner | exit 1; three findings, all inside the injected `.pw-browsers` artifact |
| Browser regression | Chromium 37 passed / 1 failed; narrow 34 passed / 1 failed / 3 skipped |
| Remaining failures | **Only the two known phone-footer assertions**, one per project; **zero status-ambiguity and zero hidden-form failures** |
| Browser teardown | stalled after results in the verifier's environment; Claude's final run exited naturally |

Targeted synthetic browser evidence confirms each correction: pointer-safe size/minimise/expand controls, mobile
sheet clearance with no overflow, settled H1 focus after client-side navigation, single `/myra` session ownership with
one token mint and no stop, persistent companion/panel nodes across navigation and history with zero avatar requests,
and consent-gated truthful 503 fallback.

| Item | Round-2 disposition |
| --- | --- |
| M1 desktop PiP + size | Correction verified with real pointer hit-testing |
| M2 mobile unobstructed | Correction verified at 375×667; no overflow |
| M3 Mia/Dana | **Uncertified** — no provider contact; owner-side identity confirmation still required |
| M4 continuity | Verified with mocked transport and real node identity; live session continuity not reproducible without a key |
| M5 minimise/expand/restore | Correction verified; same nodes, no remint |
| M6 voice-first | **Partial** — command/routing code and refusals pass unit coverage; no live voice turn possible here |
| M7 captions/keyboard/focus | Correction verified; settled focus lands on the new H1; live caption audio uncertified |
| M8 consent/security | Scoped regression evidence; nothing auto-starts |
| M9 truthful fallback | Explicit 503 fallback verified; never pretends a session exists |
| M10 no navigation restart | Zero token/bootstrap requests during navigation, toggling and history |

No E2E assertion was weakened or removed; the only test edits scope existing queries or change the bfcache test's
navigation method with unchanged assertions. Two obsolete unit ownership expectations were replaced and documented.

**Remaining gate:** the owner decision on `tests/e2e/foundation.spec.ts:102`, which requires the footer disclosure to
be inside the initial 375×667 viewport while the owner-approved landing reference places it in the footer. The live
three-minute Myra journey also remains undemonstrated because no `ANAM_API_KEY` exists in this environment and
automation has no microphone. Final owner acceptance is therefore not yet recorded.

## Multilingual assistance and authoritative RAG — implementation 2026-12-06

Owner approved English + Spanish and required authoritative RAG for the six synthetic demo scenarios.

| Area | Status |
| --- | --- |
| Language detection (`navigator.languages`, es-MX → es, unsupported → en) | Implemented (`577922f`), unit-tested |
| Manual selector, persisted override (`psc.language`), `document.lang`, cross-tab | Implemented, unit-tested |
| Translated navigation, landing instructions, page guidance, companion labels, legal disclaimer, deletion essentials | Implemented; Spanish copy is author-written and not human-reviewed |
| Myra voice | Browser read-aloud follows the selected language; live Dana voice remains English and the panel says so truthfully |
| Authoritative source catalog for the six scenarios | Implemented (`4e6c21c`): 6 real official pages, https, reachability-checked, EN + ES summaries, startup guard rejecting placeholders/synthetic URLs |
| Authoritative retrieval | Implemented: weighted bilingual keyword retrieval, jurisdiction filter, bounded limit, explicit insufficient fallback, no invented source |
| `POST /api/legal/official` | Implemented with the same security chain as the synthetic route; every match `origin=authoritative`, `synthetic=false`, real https URL |
| Legal page official-source panel | Implemented (`f229113`): labelled cards, language-aware summaries, limits, safe external links, honest insufficient/sign-in states |
| Synthetic vs authoritative separation | Preserved: the synthetic route remains `syntheticOnly: true`; the official route can never serve synthetic fixtures |

**Fresh results on this candidate:** full unit suite **1,853/1,853 tests, 135 files, exit 0**; browser suite
**73 passed / 0 failed / 3 skipped, natural exit 0**; typecheck 0; publication clean. Independent Codex verification
of the combined multilingual + RAG candidate is the next gate.

**Limits still open:** curated summaries with keyword retrieval (not full-text or embedding RAG); official-source
browser coverage and Spanish layout at 375 px are not yet exercised by Playwright; Spanish copy not human-reviewed;
the recorded intro video/captions, live captions/voice, legal search form labels and several page bodies remain
English.

### Independent verification — Codex PASS at `48b2da6` (2026-12-06)

`docs/evidence/CODEX-VERIFY-I18N-RAG-48b2da6-2026-12-06.md`

| Check | Result |
| --- | --- |
| Unit suite | **1,853 / 1,853, 135 files, exit 0** |
| Typecheck / build / publication | 0 / 0 / 0 findings |
| Browser suite | **73 passed / 0 failed / 3 skipped, NATURAL exit 0** (Chromium 38; narrow 35/3) |
| i18n | Spanish/English selection and persistence, translated landing text, keyboard access and accessible names verified |
| RAG | Spanish official cards, safe catalog links, six-scenario coverage and synthetic separation verified |
| Security | Live local Host/auth/Origin/CSRF/media-type/size/malformed/rate-limit rejections passed |
| Targeted probes | 14/14 (initial probe fixture error preserved as a classification, not a pass) |

**Uncertified by the verifier:** narrow-project skipped combinations, live providers, source reachability and legal
accuracy on the live web, complete accessibility/translation review, publication history, and production readiness.
Translation remains partial: the recorded intro video and captions, live captions/voice, legal search form labels and
several page bodies stay English.

**Live Myra:** still not run — no usage API exists to confirm the free-tier allowance, so the single authorized
session remains unused (0 minutes, $0). Owner acceptance is not yet recorded.

### Translation completion and final PASS — `5c5ec3f` (2026-12-06)

Claude completed the remaining high-value Spanish coverage: legal search form and result labels, account page, cases
page including destructive confirmations, Myra page, dashboard home/navigation, and — after Codex's finding — the
dashboard guidance choice, guided walkthrough, completion/opt-out panels and fictional-case controls. Synthetic case
content stays English and is marked `lang="en"` so screen readers do not treat it as Spanish.

| Check | Result |
| --- | --- |
| Unit suite | **1,878 / 1,878, 137 files, exit 0** |
| Typecheck / build / publication | 0 / 0 / 0 findings |
| Browser suite | **73 passed / 0 failed / 3 skipped, NATURAL exit 0** (desktop 38; narrow 35/3) |
| Dashboard Spanish recheck | Passed: Spanish controls, English fixture tags (`lang="en"`), no overflow at 375×667 |
| Spanish spot checks | Legal labels and official cards, account headings, cases actions and literal DELETE gate, all passed |
| Catalog parity | 501 / 501 English–Spanish keys; no empty Spanish strings |
| Assertion integrity | No existing assertion weakened (verifier-confirmed) |

Codex's intermediate run on `24f4fd7` returned CHANGES_REQUIRED for the dashboard gap; that report is preserved and
the corrected commit passed. Probe-defect outputs from the verifier are preserved separately from the result.

**Certified scope:** the approved multilingual core and the authoritative official-source RAG for the six scenarios,
with synthetic/authoritative separation intact. **Uncertified:** live provider behaviour, source reachability and legal
accuracy on the live web, publication history, production readiness, and narrow-project execution of the three
project-targeted skips. Live Myra remains unused pending the owner's allowance confirmation.

## Owner-approved visual direction — `057acbd` (2026-12-06)

The dashboard now follows the owner reference: three zones with Myra docked as the right-hand welcome card. Claude
implemented the layout; a first independent pass found three issues, and the corrected commit passes their re-check.

| Check | Result |
| --- | --- |
| Unit suite | **1,881 / 1,881, 137 files, exit 0** |
| Typecheck / build | 0 / 0 |
| Publication scan (clean verifier tree) | 0 findings |
| Browser suite | **73 passed / 0 failed / 3 skipped, NATURAL exit 0** |
| Visual probe after fix | **37 / 37 checks**, mobile controls 28/28 |
| Consent block | moved from y≈1232 (out of view) to **y≈454**, grouped with disclosure and Start |
| Docked card height | bottom **950px → 884px**, inside the 1440×900 viewport |
| Mobile | **375px** wide open and closed; every primary control clears the sheet by ≥103px |
| Continuity | same companion element across dashboard → page → dashboard, **zero avatar requests** |
| Security/consent | unchanged; Start disabled until consent; no auto-start; zero provider requests |

Evidence: `docs/evidence/CODEX-VERIFY-VISUAL-057acbd-2026-12-06.md`, its CONFIRM addendum, the earlier
`aae7ba0` CHANGES_REQUIRED report (imported with absolute paths redacted for publication safety), and screenshots in
`docs/presentation/design/2026-12-06-after/`.

**Remaining differences from the stylised reference:** hero art, the "Meet Myra / Talk to Myra" promo, the progress
tracker, Quick Actions and Case Overview were not part of this bounded round; the card's lower details scroll inside
the card; the mobile sheet overlays content by design while every control can be scrolled clear; the small corner
control wraps its title on two lines.

**Uncertified:** the verifier's old-panel mutation assertion (whole-file substitution of the previous panel does not
compile against the newer module surface, and no safe targeted mutation was run); live audio/video/continuity; full
screen-reader and cross-browser audit; publication history; owner acceptance.

## Overnight status — multilingual completeness, source audit, responsiveness (2026-12-06/07)

- **Spanish coverage completed and merged (`f0508bb`):** deletion result panel, deletion dialog failure messages
  (uncertainty distinction preserved), `/dashboard/live`, live-panel labels and alerts, privacy page, shell
  page-load fallbacks. Server/Myra-bound English is tagged `lang="en"`; behaviour unchanged.
- **Authoritative catalog re-audited (`33b76ed`):** six of six URLs HTTP 200 with expected authority titles; no
  catalog change and no new claim.
- **Narrow-layout defect found and fixed (`be16b1a`):** `/myra` overflowed 5px at 375px from content-box sizing;
  now border-box with a Playwright regression test. Nightly probe across 6 pages × 2 viewports: **12/12 clean**
  (one visible H1, no horizontal overflow, companion present, no unexpected console errors).
- **Regression:** unit **1,930/1,930**; browser **75/0/3 natural exit 0**; typecheck/build/publication clean.
- **Still gated pending owner approval:** UI/UX refinement package, legal navigator expansion, justice-system and
  document-type addendum. Assessments are recorded; no code was written for them.

## Final UI/UX directive — implementation checkpoint `3fabc60` (2026-12-06 evening)

All seven owner decisions (OD-1..OD-7) were resolved and implementation authorized.

- **Completed:** one Myra on `/dashboard` (duplicate hero removed); Small/Medium/Large removed; "Your choice" banner
  removed in favour of one compact guidance line; FLIP slide/shrink between the docked card and the corner PiP
  (same node, 300 ms, instant under reduced motion); accessibility tooling installed with axe **0 violations / 12
  page-viewport combinations**; landing name mismatch and dashboard demo-card contrast fixed with RED-first guards.
- **Independent verdict: PASS at `3fabc60`.** Typecheck/build/publication 0; unit **1,940/1,940, 142 files**; browser
  **80 passed / 0 failed / 4 skipped, natural exit 0**; reduced-motion race fixed and mutation-sensitive test verified.
- **Blocked (OD-1):** Spanish spoken Myra. The current Anam key returns 403 for persona and voice reads, so Dana's
  Spanish compatibility and any Spanish voice cannot be selected. See `docs/evidence/ANAM-MULTILINGUAL-2026-12-06.md`.
- **Not yet implemented:** terminology sweep, progress steppers, unified Document Assistance, corrections/editor
  redesign, saved resources, legal-navigator expansion, provider-backed drafting.
- **Uncertified:** live provider behaviour/spoken Spanish, four narrow-project skips, full manual accessibility and
  cross-browser audit, publication history, production security, owner acceptance.

## Final consolidated scope — requirement coverage classification (2026-12-05)

This classification follows an inspection of the integrated tree at `affa5a4` / implementation `b157cd9`. It records
what exists, what is verified, and what is genuinely missing before any further implementation. No code was changed
to produce it.

### Implemented and independently verified

| Requirement | Evidence |
| --- | --- |
| Registration, authentication, session isolation | E1-S1 verified checkpoints; integrated unit suite |
| Private encrypted cases/documents, extraction, review, correction | E1-S2 verified checkpoints and later extraction work; integrated suite |
| Accessible account deletion, immediate and irreversible | `2f30553` Codex PASS; integrated E2E deletion probe |
| Seven-day deletion backend, recovery endpoint removed, legacy purge on schedule without acceleration | `3464650` Codex PASS, 32/32 probe assertions |
| Integration of the two verified source branches | `d9f9e92` baseline; unit 1,758/1,758, browser clean apart from the footer case |
| Six isolated synthetic demo cases and seed tooling | `DemoCases.tsx`, `seed-six-demo-accounts.mjs`, `seed-synthetic-demo.mjs` |
| Privacy/security controls, consent gating, truthful deletion limits | Verified suites and disclosure record |

### Implemented, awaiting verification

| Requirement | Status |
| --- | --- |
| Sitewide persistent adjustable Myra video companion | `b157cd9`: six targeted corrections independently verified; **sole remaining product failure is the pending footer decision**; live video/voice uncertified |
| Single session owner across pages, minimise/expand without remint | Verified with mocked transport and real node identity |
| Truthful provider-unavailable fallback | Verified with synthetic 503 |

### Partially implemented

| Requirement | What exists | What is missing |
| --- | --- | --- |
| Page-aware guidance and plain-language help | Local deterministic page guides, explanations, refusals | No live-session verification; no adaptive "explain more simply" loop |
| Voice-first navigation and dictation | Navigation, back, read, explain, scroll, highlight, guidance mode, help; one supported answer field can be dictated | General dictation into forms; voice input for document review fields; multilingual voice |
| Legal explanations and citations | Retrieval service, source registry/repository, claim-support model, citation display, adversarial and evidence-integrity tests | Grounding is a **synthetic corpus**; no authoritative jurisdiction sources or verified real citations |
| Resource assistance | Legal-aid, court, employment and reentry content with services and links; limitations stated | Verified telephone numbers, eligibility rules and application instructions are incomplete; no verified-source provenance for every card |
| Important dates and deadline guidance | Guidance identifies dates and explicitly refuses to calculate deadlines | Must reconcile the new "identify important dates" requirement with the existing safe refusal wording |
| Document workflow, action plans, accessible onboarding | Implemented and covered by the integrated suite | Owner hands-on confirmation |

### Outstanding or blocked

| Requirement | Reason |
| --- | --- |
| **Multilingual usability** — automatic detection, manual selection, preference persisted across pages, multilingual guidance/voice | **Not implemented.** No i18n, no `navigator.language` detection, no language selector, no persisted preference; UI and narration are English only |
| **Authoritative RAG** with official court/government sources and independently verified claim-to-source accuracy | Architecture exists; authoritative corpus, source authorization and real-citation verification do not |
| **Verified resource data** (phones, eligibility, application steps) | Requires an approved authoritative source and verification pass |
| **Complete voice-guided journey demonstration** | Blocked: no `ANAM_API_KEY` in this environment, no microphone in automation |
| **Live Anam verification** (Mia/Dana, three Client Tools, continuity, consent) | Blocked: key absent, free-tier allowance unconfirmable; the single authorized session remains unused and unspent |
| **Final owner acceptance** | Blocked on the footer decision and on owner hands-on testing of the integrated build |

### Schedule risk — reported immediately

The final scope adds two substantial workstreams that are not implemented: **multilingual usability** and
**authoritative, independently verified RAG**. Both need decisions (languages to support; which official sources are
authorized and how they are licensed/accessed) before implementation can be honest. They cannot be completed and
independently verified by **December 10** without either a scope decision to defer them past feature lock, or an
extension. Everything else is implemented, and the companion is one owner decision away from a certified browser pass.

### Decisions required

1. **Footer assertion** — update the obsolete 375×667 viewport assertion to match the approved footer design
   (recommended), or add an above-the-fold phone disclosure.
2. **Anam credential** — provide `ANAM_API_KEY` (or authorize `ANAM_ENV_PATH` to a key file) and confirm free-tier
   allowance, so the single authorized three-minute session can run.
3. **Scope decision** — are multilingual usability and authoritative RAG required before December 14 acceptance, or
   may they be deferred while the verified core ships for Demo Day? Name the target languages and the authorized
   official sources if they are in scope.

## Closeout — 2026-12-05 (integration `651192b`)

| Item | Result |
| --- | --- |
| Owner decision, mobile disclosure | **Option 1 applied.** The obsolete above-the-fold assertion was replaced with presence, readability, scroll-into-view, "No real records" text, `/legal` link and no-overflow checks. Recorded in `docs/evidence/OWNER-APPROVED-LANDING-ASSERTION-2026-12-05.md`. |
| Browser suite | **73 passed, 0 failed, 3 skipped, natural exit 0**, 2.3 minutes. The three skips are intentional project targeting: two legal back/forward-cache tests run only in the full Chromium channel (and passed there), and one desktop picture-in-picture companion test is skipped on the narrow project. |
| Publication safety | Clean. `.pw-browsers/` is now ignored as generated tooling; the scanner itself is unchanged. |
| Anam key | Authorized key read programmatically only; never printed, committed or copied into the repository. A session-token mint succeeded (HTTP 200) with the saved persona **`e2e06a71-3bef-40c6-abe3-629c212c01e8`** exactly, and no stock overrides. |
| Free-tier confirmation | **Not possible.** Anam exposes no usage API (`/v1/me`, `/v1/usage`, `/v1/account`, `/v1/account/usage` all 404). Per the owner's stop condition, **no live session was started**: 0 minutes, $0. |
| Mia avatar, Dana voice, three Client Tools | **Unverified** — these require a live conversation. |
| Owner hands-on guide | `docs/presentation/OWNER-HANDS-ON-TESTING-2026-12-05.md` (startup, URL, synthetic accounts, walkthrough, limitations, acceptance checklist). |

Final owner acceptance is not recorded. Multilingual usability and authoritative RAG remain outstanding; the
companion, deletion, document workflow and privacy controls are implemented and independently exercised apart from the
live provider path.

### Final independent verification, `651192b`

Codex verified the exact commit and returned **CHANGES_REQUIRED** for two residual reasons, neither attributable to
this commit's changes (`docs/evidence/CODEX-VERIFY-FINAL-651192b-2026-12-05.md`):

- A single unit failure in `apps/server/src/private/extractionNativeIndependent.test.ts` — `launcher handle
  duplication error 6` — in its full-suite run. **Characterised as contention flake:** the same test file passed
  **18/18 twice in isolation**, and a clean builder full-suite re-run on the identical commit passed **1,785/1,785,
  126 files, exit 0** in 444.6 s. The commit changes no native code.
- Browser results were **73 passed / 0 failed / 3 skipped**, but its runner's teardown stalled after results with no
  natural exit. A builder run of the same suite on the same commit completed naturally with exit 0 in 2.3 minutes.

Codex confirmed the disclosure assertions, the preserved footer placement, the unchanged safety scanner, the
cache-only ignore addition, and **zero Anam requests**. Uncertified by the verifier: browser teardown completion,
descendant cleanup, live provider behaviour, publication history, supplementary suites, manual visual/accessibility
review and owner acceptance.

**Disposition:** the candidate is green on every executed check in a clean run; the verifier's two residual items are
environmental and independently evidenced as such. A final Codex confirmation run remains desirable before owner
acceptance is declared, but no failed product check is outstanding.

### Second final verification, `5fb64f1` — natural browser exit achieved

`playwright.config.ts` now supports `PSC_E2E_EXTERNAL_SERVER=1`, letting a verifier run the suite against servers it
starts itself (default behaviour, projects, assertions and timeouts unchanged). Evidence:
`docs/evidence/PLAYWRIGHT-EXTERNAL-MODE-2026-12-05.md`.

Codex on `5fb64f1` (`docs/evidence/CODEX-VERIFY-FINAL-5fb64f1-2026-12-05.md`):

| Check | Result |
| --- | --- |
| Typecheck / build | 0 / 0 |
| Publication scan | 0 findings |
| **Browser suite** | **73 passed, 0 failed, 3 skipped, NATURAL exit 0, no intervention** |
| Unit suite | 1,784 passed, 1 failed — `EmploymentJourney.test.tsx` "invalidates draft approval when the draft is edited" timed out at 5,000 ms |

That single timeout is the same contention pattern as the previous verifier run's native-handle failure, but a
different test. In clean runs the same commit passes: the isolated file passed **24/24 twice**, and the full builder
suite passed **1,785/1,785, 126 files, exit 0**. The commit changes no application behaviour in that area.

**Disposition:** every product check passes in clean runs and the browser suite now certifies with a natural exit.
The verifier's verdict remains CHANGES_REQUIRED only for environment-induced single-test timeouts. Before owner
acceptance, one of two things should be decided: either one further confirmation run, or a documented harness
accommodation for the web project's 5 s default (the server project already has a documented 20 s budget) — that
accommodation is a harness bound, not an assertion change, and needs owner approval.
