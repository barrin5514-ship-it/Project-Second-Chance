# Classroom MVP tracker — OD-54 Option D (2026-12-03)

Status: **classroom MVP readiness separated from production readiness** (OD-54). This tracker covers the **synthetic-only, local, non-public classroom MVP** only. It is **not production readiness**, security certification, owner acceptance or publication approval. All prior restrictions/gates remain in force.

## Deadlines

| Date | Milestone |
|---|---|
| 2026-12-04 | Rough classroom presentation |
| 2026-12-10 | **Mandatory classroom MVP feature lock** |
| 2026-12-11–13 | Verification, security corrections, bug fixes, stabilization |
| 2026-12-14 | Internal classroom MVP acceptance |
| 2026-12-15 | Official classroom MVP readiness |
| 2026-12-16 | Final rehearsal / video completion |
| 2026-12-17 | **Final Demo Day** |

Presentation: **5–6 minutes** covering implemented features, why the technical/design decisions were made, and verified facts/figures. A **separate 2-minute video** may be AI-generated, a screen recording, or hybrid. **Teacher confirmation of classroom scope is pending.**

## Classroom MVP scope (synthetic-only, local, non-public)

- Approved dashboard/Myra surfaces.
- Provider-independent **mocked** conversational text (no live provider/network).
- Synthetic upload/extraction/review workflow.
- Confirmed-context/consent behavior.
- Employment-notice guidance and actionable next steps.
- Privacy/responsible legal-information boundaries.
- Responsive/accessibility behavior.
- Transparent disclosure that functionality is simulated/incomplete where applicable.

## Excluded from classroom acceptance (production-readiness only)

Production-only mandatory work is tracked separately in `PRODUCTION-READINESS-TRACKER-2026-12-03.md` and is **not waived, canceled or accepted** by classroom MVP readiness:

- EXP-05 authenticated deletion control store/migration (HIGH/OPEN; third review CHANGES_REQUIRED; spin stopped).
- Encrypted recovery identity/control store; encrypted backups/no-resurrection; deletion/recovery safeguards.
- Epoch/CAS late-write enforcement and anti-enumeration.
- Publication-history remediation (BLOCKED HIGH/MEDIUM history findings).
- Provider privacy/licensing/authorization and live provider work.
- Full independent security verification and production acceptance.

## Verification targets before feature lock (realistic independent acceptance)

- [ ] PDF upload-validation bounded fix: corrections `468602a` targeted 15/15 + typecheck; **full/independent re-verification pending**; full-suite/API PASS not claimed.
- [ ] Myra mocked conversation route: backend targeted/independent PASS recorded; keep route scoped evidence current.
- [ ] Myra mocked UI `6b3afc0`: **scoped** independent PASS (Myra 52/52, full 1339/1339, typecheck/build/current publication) but **no browser/E2E/visual verification**; bounded visual/DOM + accessibility/responsive verification required before classroom acceptance.
- [ ] Synthetic-only/classroom security boundary verification (no network/provider/real data; disclosure present).
- [ ] Presentation/demo stability on the accepted baseline; reliable fallback prepared.
- [ ] Transparency: simulated/incomplete disclosure and no misleading production/security claim.

## Presentation/video requirements

- 5–6 minute live/system presentation: implemented features, technical/design rationale, verified facts/figures.
- Separate 2-minute video: AI-generated, screen recording, or hybrid permitted.
- No real records, live provider, production keys or vendor contact.
- Teacher/classroom scope confirmation pending.

## Assignments

- **DeepSeek:** finish PDF bounded correction; classroom backend priorities; recalculate classroom critical path/dependencies/estimates.
- **Claude:** bounded browser/visual Myra verification plus accessibility/responsive/interaction/demo stability.
- **Codex:** verify PDF correction, Myra route/UI, synthetic-only/classroom security boundaries, and report classroom vs production findings separately.
- **agent-1:** maintain this classroom tracker and the production-readiness tracker; preserve findings; update future register; record presentation/video requirements.

## Baselines and restrictions

- Preserve `4c60089`/`4843b34`/`e6a4316`; prepare reliable fallback.
- Synthetic-only; no real records, live provider, spend, production keys, vendor contact, push, merge, deploy, publication, history rewrite, assertion weakening, silent deferral or misleading production/security claims.
- Nuance/avatar: owner contacted directly; no permission assumed; no additional vendor contact; avatar preserved.
- Critical-path/risk linkage: `FEATURE-LOCK-CRITICAL-PATH-2026-12-03.md`; classroom-specific critical path: `CLASSROOM-MVP-CRITICAL-PATH-2026-12-03.md`.
- All gates (EXP-05 HIGH/OPEN, publication history BLOCKED, browser/visual unverified, R13/R18/R19, accessibility/security/owner) remain OPEN.

## Update — 2026-12-03 (PDF re-review RED; bounded Chromium verification)

- **PDF correction `468602a` remains CHANGES_REQUIRED:** targeted/typecheck PASS 15/15 and lifecycle/cap/settlement verified, but the full maintained suite is RED (11 failures across extractionEngine/extractionIntegration/extractionRoutes; one reproducible Helvetica 8000 ms budget overrun under one worker). Residual HIGH: no child-process hard kill; up to 4 stuck workers can consume capacity. **Classroom verification still needs a non-hanging/full-suite confidence path; no full PASS.**
- **Bounded browser verification of UI `ae03f0a`** (spec-only, parent `6b3afc0`): single Chromium **9/9 in 43.8 s** under 300 s cap; mocked `/myra` preview/network blocked; consent/context, loading/reply/citation, safe fallback, keyboard/focus, 320/375 no horizontal scroll, reduced motion, accessible names; ports free/no residuals. **Limitations:** Chromium only; error state not browser-tested; safe-fallback badge styling gap; no full UI Playwright/full Vitest rerun; **independent verification pending; not classroom acceptance.**
- **Owner decisions still pending:** teacher confirmation of classroom scope; demo UI choice (accepted baseline vs unverified mocked preview); reliable fallback/demo selection. Production readiness remains separate/undated; EXP-05 HIGH/OPEN; all gates OPEN.

## Update — 2026-12-03 (runbook; independent classroom verification BLOCKED)

- **Runbook recorded:** `CLASSROOM-MVP-DEMO-AND-VIDEO-RUNBOOK-2026-12-03.md` (`7396c4b`) — primary candidate (UI `6b3afc0`/spec `ae03f0a` + backend `4c60089`) requires independent verification; safe fallback accepted backend `4c60089` + UI `4843b34`/frozen `e6a4316`; 5–6 minute outline, 2-minute video storyboard, exact start/stop commands, verified facts and limitations; no acceptance claim.
- **Independent Codex classroom verification of exact `ae03f0a`:** targeted Myra **52/52** and source boundaries/informational checks pass, but **browser verification was BLOCKED by sandbox `EPERM` on Chromium executables** (two attempts; no install/retry; cleanup). **No independent browser acceptance**; builder Chromium 9/9 remains builder-only. **Classroom verdict: BLOCKED** — use the accepted baseline/fallback until independent verification succeeds.
- **PDF correction remains CHANGES_REQUIRED/full-suite RED** (11 extraction failures; reproducible 8000 ms overrun; residual no hard kill). **Owner decisions pending:** teacher confirmation, demo UI choice, fallback; Dec 10 feature lock; EXP-05/production separate/OPEN.

## Update — 2026-12-03 (bounded visual polish; independent classroom browser still BLOCKED)

- **Claude visual polish `c755f3e`** (parent `ae03f0a`; CSS + spec): safe-fallback badge styled on `/myra` via approved `.manual-badge` rule extended to `.myra-page`; no redesign/global leak; browser builder **9/9** after fix; before-fix computed-style test failed as expected; Myra/dashboard **369/369** after one-off `DashboardLivePage` failure passed alone/re-run; typecheck/build/publication 12/12. **Chromium only/mocked; not independently verified; not classroom acceptance.**
- **Codex independent classroom browser verification remains BLOCKED:** two attempts; sandbox EPERM on Chromium executables despite preinstalled cache; no installs/retries; cleanup. Targeted Myra 52/52/source boundaries pass; **no independent browser/visual acceptance**; static/targeted verification of `c755f3e` assigned/running.
- **Runbook `7396c4b` planning-only:** primary requires independent verification; fallback accepted `4c60089`+`4843b34`/`e6a4316`. **Pending owner decisions:** teacher confirmation, primary vs fallback UI, fallback policy; Dec 10 lock; PDF RED/residual HIGH; production EXP-05 separate/OPEN.

## Update — 2026-12-03 (Playwright teardown fix; independent normal-exit still BLOCKED)

- **Playwright teardown fix UI `46c6990`** (parent `c755f3e`; test-only config): direct `node node_modules/vite/bin/vite.js` instead of the npx shell wrapper; no app/assertion changes. Builder browser **9/9 exit 0 in 28.7 s**, port 5183 released.
- **Independent Codex exact `46c6990`:** browser **test bodies 9/9 passed**, targeted UI **369/369**, typecheck PASS, but the **runner did not exit normally** — external timeout; teardown/descendant cleanup unconfirmed (`taskkill` denied, port briefly held). **Classroom verdict BLOCKED.** Persistent environment blocker after multiple attempts; **stop retries and report; no independent normal-exit browser acceptance claim.** Builder normal-exit evidence exists; browser assertions otherwise covered.
- **CSS visual fix `c755f3e` scope PASS, targeted 369/369; no independent normal-exit acceptance.**
- **Classroom checklist:** accepted baseline ready/fallback; mocked Myra builder-browser + independent test bodies pass; independent browser normal-exit blocked; synthetic upload/review on accepted baseline; **PDF full suite RED/residual HIGH no hard kill**; pending teacher/demo-UI/fallback owner decisions; Dec 10 lock; production EXP-05 separate/OPEN. Preserve baselines/gates; no provider/spend.

## Update — 2026-12-03 (external-server mode; behavior PASS, normal-exit evidence missing)

- **UI test-only fix `70f2865`** (parent `46c6990`; `playwright.ui.config.ts` only): `PSC_E2E_EXTERNAL_SERVER=1` lets the independent verifier own Vite, avoiding the Playwright `webServer` teardown hang; default unchanged. Builder external-server **9/9 exit 0 in 25.4 s**, port released, typecheck PASS.
- **Independent Codex exact `70f2865` with preinstalled cache + external Vite:** browser behavior **9/9 passed (22.5 s, no external timeout)**, targeted UI **369/369**, typecheck PASS; disclosure/consent/context/fallback/keyboard/focus/320/375/reduced motion/accessible names verified; cleanup via `Stop-Process` owned PIDs, port 5183 free, no owned processes. **But PowerShell returned no runner exit-code value; classroom acceptance remains BLOCKED pending confirmed Chromium runner exit 0.** Behavior PASS within tested scope; no classroom behavior failures. Remaining verification-administration blocker; stop further browser spin unless simple exit-code wrapper available.
- Classroom status: accepted baseline fallback ready; mocked preview behavior independently PASS; normal-exit evidence still missing; pending teacher/demo-UI/fallback owner decisions; Dec 10 lock; PDF RED/residual HIGH; production EXP-05 separate/OPEN. Preserve baselines/gates; no provider/spend.

## Update — 2026-12-03 (OD-55 conditional mock acceptance; OD-56 Friday Option C)

- **OD-55:** mocked Myra conversation is **conditionally accepted for the synthetic classroom preview** based on independent browser bodies 9/9, targeted UI 369/369, typecheck PASS and builder normal exit 0. **The independent runner teardown limitation remains OPEN** — not full independent/classroom/production acceptance. Evidence limitation recorded; continue in a suitable independent environment without repeating unsuccessful attempts.
- **OD-56 Friday Option C:** **accepted baseline is primary** (`4c60089`/`4843b34`/`e6a4316`); mocked interface is **optional only after controlled rehearsal and clearly simulated**; fallback immediately if preview fails; **Friday not dependent on unverified functionality.**
- **Extraction diagnosis:** targeted extraction engine/integration/routes **114/114 PASS**; Helvetica **2270 ms vs 8000 ms** budget; full parallel failures attributed to cross-file CPU contention, not functional regression. Sequential vitest config (maxWorkers=1, fileParallelism=false, assertions/timeouts preserved) is pending/full sequential verification running; no full PASS claimed.
- **Assignments:** Claude `DashboardLivePage` intermittent/stabilize preview/a11y/responsive/optional rehearsal; Codex alternative browser env + extraction/PDF containment; DeepSeek sequential verification pending; agent-1 checklist/critical path/runbook/registers. **Production EXP-05 unchanged (OPEN/HIGH).**
- Preserved `4c60089`/`4843b34`/`e6a4316`; publication history BLOCKED; gates OPEN; no provider activation/spend.

## Update — 2026-12-03 (sequential extraction correction PASS; PDF containment HIGH open)

- **Extraction correction `39d6091` independently PASS:** `maxWorkers=1`/`fileParallelism=false`, no assertion/timeout weakening; targeted **114/114**, PDF/upload **15/15**, Helvetica **2459 ms**, full **1205/1205**, API **971/971**, typecheck PASS, zero new Node processes/ports. Root cause: cross-file CPU contention, not functional regression.
- **PDF containment HIGH remains OPEN:** no child-process hard kill; four-worker admission cap only. Evaluation `0d99541` recommends bounded child process/`SIGKILL` (9–18 h); no implementation authorization; worker remains fallback.
- **OD-55/OD-56:** mock preview conditional (runner exit-code/teardown limitations OPEN); Friday accepted baseline primary; optional preview only after controlled rehearsal/simulated label/immediate fallback. Pending Claude dashboard intermittent/preview stabilization; Codex alternative browser exit-code evidence/containment verification.
- Preserved `4c60089`/`4843b34`/`e6a4316`; publication history BLOCKED; gates OPEN; production EXP-05 separate/OPEN; no provider activation/spend.

## Update — 2026-12-03 (final independent technical checkpoint)

- **UI `70f2865` independently verified with normal runner exit:** external Vite PID 5952; Playwright wrapper status 0/signal null/error null/host exit 0; **9/9 in 26.9 s, no retries**; targeted UI **369/369**, typecheck PASS; verified simulation/no-provider, mock/no conversation request, consent/context, fallback/no citations, keyboard/focus, 320/375, reduced motion, accessible names, badge; Vite stopped, port 5183 free, no new processes, worktree clean. **Limits:** mocked API only; no live backend/provider/real records; bounded accessibility audit.
- **Extraction/PDF correction `39d6091` independently PASS (bounded):** targeted 114/114, PDF/upload 15/15, Helvetica 2459 ms vs 8000 ms, full 1205/1205, API 971/971, typecheck, zero new Node/listeners. **PDF containment HIGH remains OPEN:** no child-process hard kill; cap only; evaluation only/no authorization.
- **Evidence** `CLASSROOM-MVP-independent-technical-checkpoint-2026-12-03.md` (`261a910`). This establishes independent mocked-preview technical evidence and correction PASS; **not owner/teacher/full classroom/production acceptance.**
- **Friday Option C:** accepted baseline primary; optional mocked preview only after controlled rehearsal/simulated disclosure/immediate fallback; teacher confirmation/owner acceptance pending; Dec 10 lock. Production EXP-05 separate/OPEN; preserved baselines/gates.

## Update — 2026-12-03 (acceptance packet and presentation/video script)

- **Acceptance packet:** `CLASSROOM-MVP-ACCEPTANCE-PACKET-2026-12-03.md` (`ed2a6cc`) — candidate accepted baseline `4c60089`/`4843b34`/`e6a4316`; optional preview `70f2865`/`c755f3e`; independent evidence green (preview 9/9 normal exit/369/369; extraction 1205/1205/API 971/971; accepted UI 1287/1287/dashboard 28/28); capability checklist; limitations (PDF containment HIGH, EXP-05 production OPEN, no full accessibility audit, integrated rehearsal/teacher confirmation pending, publication history blocked, no provider); recommended acceptance path. **No classroom/production acceptance claim.**
- **Presentation/video script:** `docs/presentation/CLASSROOM-MVP-5MIN-PRESENTATION-AND-VIDEO-SCRIPT-2026-12-03.md` — 5–6 minute slide-by-slide with verified figures and 2-minute video script; synthetic-only, simulated-preview disclosure, accepted-baseline fallback, production separation.
- **Status:** technical evidence green; **owner/teacher acceptance still pending**. Friday Option C primary accepted baseline; optional preview only after controlled rehearsal/simulated disclosure/immediate fallback; Dec 10 lock; production EXP-05 separate/OPEN. Preserved baselines/gates; no provider/spend.

## Update — 2026-12-03 (controlled accepted-baseline rehearsal)

- **Rehearsal evidence:** `docs/evidence/CLASSROOM-BASELINE-CONTROLLED-REHEARSAL-2026-12-03.md` (`a267c38`; path redaction `8c6c8c7`) — builder-executed in an isolated accepted UI worktree at exact `4843b34`, junction deps/preinstalled browser cache, main E2E config with isolated synthetic API/UI runtime.
- **Result:** `npm run test:e2e` → **88 passed, 2 skipped** (existing narrow-viewport bfcache cases), **0 failed**, **exit 0**, **2.2 min**; ports 3001/5173 clean; synthetic-only, no provider/owner runtime/listeners. Supports Friday Option C baseline primary with prepared fallback.
- **Boundary:** builder-executed only, not independent verification/owner/teacher/full classroom/production acceptance; accepted baseline retains prior independent Codex PASS. Optional preview `70f2865` remains independent PASS but only after controlled rehearsal/simulated disclosure/immediate fallback.
- **Owner/teacher acceptance pending; Dec 10 lock; production EXP-05/PDF containment OPEN; publication history BLOCKED; preserved baselines/gates; no provider/spend.**

## Update — 2026-12-03 (OD-57 conditional technical acceptance; owner walkthrough)

- **OD-57 CONDITIONAL TECHNICAL ACCEPTANCE:** Option B conditional technical acceptance for the synthetic-only classroom MVP based on independent Myra browser **9/9 normal exit/cleanup**, targeted UI **369/369**, maintained **1205/1205**, API **971/971**, extraction **114/114**, PDF/upload **15/15**, Helvetica **2459 ms vs unchanged 8000 ms**. **Browser teardown and extraction regression blockers recorded resolved.** Not final classroom MVP acceptance or production security acceptance.
- **Controlled rehearsal authorized:** primary `4c60089`+`4843b34`/`e6a4316`; optional Myra UI `70f2865`; preserve baseline, explicit simulated disclosure, immediate fallback. Required before final acceptance: demo-environment integrated rehearsal, synthetic upload/extraction/review, employment guidance/actionable steps, Myra/fallback, privacy/consent/accessibility checks, owner hands-on evaluation, teacher confirmation.
- **Owner walkthrough:** `CLASSROOM-MVP-OWNER-WALKTHROUGH-2026-12-03.md` — exact startup/fallback commands, synthetic hands-on steps, accessibility checks, owner sign-off; accepted backend smoke health 200; accepted UI E2E 88 passed/2 skipped/0 failed.
- **Assignments:** DeepSeek rehearsal/owner walkthrough/environment verification + PDF containment evaluation-no-implementation; Claude visual/interaction/a11y/preview; Codex independent integrated rehearsal/exact commits/findings; agent-1 registers/checklists.
- **Production remains separate/undated:** PDF containment HIGH, EXP-05 OPEN/HIGH, encrypted recovery/backups/no-resurrection, epoch/CAS, publication history BLOCKED, provider authorization, full security verification. Preserved `4c60089`/`4843b34`/`e6a4316`; gates OPEN; no provider/spend.

## Update — 2026-12-03 (owner hands-on evaluation environment)

- **Environment:** accepted backend `4c60089` PID **31692** at `http://127.0.0.1:3001` (health **200**, disposable synthetic runtime); accepted UI `4843b34` PID **42844** at `http://127.0.0.1:5173` (**200**); synthetic-only.
- **Scenario:** external non-committed `OWNER-EVALUATION-SCENARIO.txt` and `Synthetic-Employment-Notice.pdf` under owner-evaluation folder; fictional account/case/PDF; flow covers dashboard/Myra/document/review/employment/next steps/privacy/consent/accessibility. Optional preview `70f2865` on same 5173 only after baseline, clearly simulated, immediate fallback; no simultaneous preview due accepted API origin constraint.
- **Evidence:** `docs/evidence/CLASSROOM-MVP-OWNER-EVALUATION-ENVIRONMENT-2026-12-03.md` records PIDs/URLs/stop instructions. Owner walkthrough `647b22d`/`cf0699`; presentation/video script committed.
- **Cleanup after evaluation:** stop only owned PIDs 31692/42844 and any separately started preview UI; verify identity, ports 3001/5173 free, remove disposable runtime; do not kill unrelated processes.
- **Boundary:** OD-57 conditional technical acceptance retained; **final classroom MVP acceptance not granted; teacher confirmation pending**. Production PDF containment HIGH/EXP-05 OPEN remains separate; no provider/spend.

## Update — 2026-12-03 (presentation slide deck)

- **Deck:** `docs/presentation/Project-Second-Chance-Classroom-MVP-5MIN-2026-12-03.pptx` — **7 slides, 16:9**, rendered/visually checked.
- **Content/alignment:** problem, design decisions, demo flow, simulated Myra preview evidence, verified facts, classroom/production boundary; matches the approved 5–6 minute presentation script and video script; synthetic-only, no production-readiness claim.
- **Status preserved:** OD-57 conditional technical acceptance retained; owner evaluation environment PIDs/URL recorded (backend 31692, accepted UI 42844 on 3001/5173); **final owner/teacher acceptance pending**; production EXP-05/PDF containment OPEN; preserved baselines/gates; no provider/spend.

## Update — 2026-12-03 (draft silent storyboard video)

- **Draft video (external, not committed):** owner-evaluation folder; 1280×720 VP9 WebM; exactly **2:00**, **1 fps**, **763,635 bytes**; generated from approved storyboard frames; **no audio/narration**.
- **Limitations:** draft silent storyboard only — **not final video/presentation acceptance**. Final narrated/screen-recorded video pending owner/demo capture; bundled media tool lacks mp4/concat muxers; no external installs. Feedback form/scenario/PDF remain external.
- Committed deck `f503c7c` (7 slides, 16:9); owner environment 31692/42844 on 3001/5173 healthy, awaiting Step 1 feedback; no runtime/design changes; OD-57 retained; final owner/teacher acceptance pending; production EXP-05/PDF containment OPEN; preserved gates.
