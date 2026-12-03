# Classroom MVP demonstration and 2-minute video runbook (2026-12-03)

Status: planning/runbook only. Synthetic data only; local/nonpublic. Teacher confirmation of restricted classroom scope is pending. This is **not** classroom MVP acceptance, production readiness, owner acceptance, merge, deployment or publication. Preserve accepted baselines `4c60089` backend, `4843b34` UI, `e6a4316` frozen fallback.

## 1. Candidate modes

### Primary classroom candidate (only if independently verified before use)
- Backend: accepted `4c60089` synthetic/local runtime.
- UI: mocked conversation candidate `6b3afc0` (browser spec at `ae03f0a`) or later verified equivalent.
- Required before primary use: independent Codex classroom-boundary/browser verification of the exact candidate; classroom walkthrough of upload → extraction/review → confirmed context → employment guidance → simulated Myra conversation; no unverified functionality substituted for the accepted baseline.
- Do not merge the UI branch; run local worktrees over loopback.

### Safe fallback (default until primary verification completes)
- Backend `4c60089` + UI `4843b34` accepted integrated candidate.
- Frozen UI-only fallback `e6a4316` for `/dashboard` if the integrated candidate fails.
- State explicitly: frozen fallback is UI-only synthetic, no API/provider.

## 2. Start/stop commands (from owner rehearsal runbook)

Use a clean synthetic runtime; never owner runtime or real records.

```powershell
# Backend: persistence worktree at 4c60089
$runtime = Join-Path $env:TEMP ('psc-classroom-' + [guid]::NewGuid().ToString('N'))
$env:PSC_RUNTIME_DIR = $runtime
$env:PSC_E2E_NO_KEY = '1'
$env:PSC_EXTRACTION_ENABLED = '1'
$env:PORT = '3001'
Push-Location '<persistence-worktree>'
npm.cmd run dev:api
```

```powershell
# UI: primary candidate worktree at 6b3afc0, or accepted fallback 4843b34
Push-Location '<ui-worktree>'
npm.cmd run dev:web
```

Open `http://127.0.0.1:5173/`. For frozen fallback use a separate `e6a4316` worktree and `/dashboard`. Stop both processes and remove the isolated temp runtime after rehearsal. Verify ports 3001/5173 are released.

## 3. Five-to-six-minute presentation outline

| Time | Content |
|---|---|
| 0:00–0:40 | Problem and objective: clarity/support for people facing confusing employment notices; synthetic/local classroom scope; not legal advice. |
| 0:40–2:00 | Demo: synthetic account → case → PDF upload → extraction/review → confirm/correct a detail; show provenance and consent. |
| 2:00–3:00 | Employment-notice path: confirmed details → plain-language guidance → editable draft/copy-only gate; no send/file/submit. |
| 3:00–4:10 | Myra: provider-independent simulated conversation preview; loading/response/safe fallback; consent/context boundaries; clearly label simulated/no provider/no network. |
| 4:10–5:10 | Design rationale: confirm-before-use context, citations/synthetic source labels, consent, local-only architecture, fail-safe fallbacks, no false legal claims; responsive/accessibility evidence. |
| 5:10–5:50 | Verified facts/figures and status: accepted baseline UI 1287/1287, Playwright 28/28, Codex PASS; mocked conversation scoped 52/52 and full 1339/1339; browser 9/9 builder (not yet independent); explicit open gates and production separation. |
| 5:50–6:00 | Close: classroom MVP synthetic/nonpublic; production readiness separate and not claimed. |

## 4. Two-minute video storyboard

- **0:00–0:15** title and synthetic-only disclosure.
- **0:15–0:45** upload/review of a clearly fictional PDF; confirm one detail; provenance label.
- **0:45–1:10** employment notice guidance and copy-only draft gate.
- **1:10–1:35** simulated Myra conversation: consent off/on, scripted reply, safe fallback, prominent simulated/no-provider label.
- **1:35–1:50** privacy/limits: local synthetic, no real data/provider, legal information not advice; gates open/production separate.
- **1:50–2:00** verified evidence/production separation; close.

Record via screen capture or hybrid AI/screen; captions recommended; no real names/records; do not show owner paths, keys, secrets or runtime directories.

## 5. Verified facts to cite (exact scope)

- Accepted UI `4843b34`: maintained UI suite **1287/1287**; dashboard Playwright **28/28**; Codex exact-commit PASS; integrated Chromium/Firefox probe passed (per owner rehearsal evidence).
- Mocked Myra UI `6b3afc0`: Myra **52/52**; full UI **1339/1339**; independent Codex scoped PASS (no full browser/visual).
- Bounded Chromium builder run `ae03f0a`: **9/9** at 300 s cap; ports/processes clean; independent verification pending.
- Backend Myra route/corrections: targeted **79/79** and **52/52**-scoped account/Myra checks across prior snapshots; typecheck PASS. Do **not** claim a current full backend suite PASS: PDF correction full-suite runs are RED with 11 extraction-related failures and residual stuck-worker containment HIGH.
- C1/OD-27 accepted completed earlier; do not repeat as new work.

Do not cite unverified production security, backups/recovery, EXP-05, real-law accuracy, provider availability, avatar licensing or full E1-S3 as completed classroom facts.

## 6. Known limitations to state in the presentation

- Synthetic fixtures only; no real legal sources/human legal review; legal information, not advice.
- Court search is fictional/local with guided official lookup fallback; no live court integration.
- Employment draft is copy-only; no send/file/submit; no deadline calculation.
- Myra conversation is deterministic/local mock; no AI provider, no network, no live model.
- New mocked preview has no independent browser/visual acceptance yet; use fallback or label simulated if shown.
- No production security readiness: EXP-05, encrypted recovery/backups/no-resurrection, epoch/CAS, publication history, provider authorization and full independent verification remain OPEN/HIGH.
- Accessibility verification is Chromium-builder-level only; no screen-reader/cross-browser acceptance.

## 7. Fallback/runbook checks

- Before Friday: run accepted baseline end-to-end; then attempt primary candidate only if independently verified.
- Keep frozen `e6a4316` worktree ready at `/dashboard`.
- Rehearse 6-minute timing and 2-minute video; have offline recording/screenshots as backup.
- Verify ports released, no provider/network calls, no real data, synthetic runtime removed after.
- No push, merge, deployment or publication.

## OD-56 Friday Option C decision (2026-12-03)

- **Primary Friday demo:** accepted baseline backend `4c60089` + UI `4843b34`, with frozen `e6a4316` fallback. Friday is **not dependent on unverified functionality**.
- **Mocked preview is optional:** only after a controlled rehearsal and must be clearly labelled simulated. If the preview fails for any reason, **fall back immediately** to the accepted baseline.
- **OD-55 evidence limitation remains OPEN:** independent browser bodies passed 9/9 and targeted UI 369/369, but independent runner teardown/normal-exit evidence is still limited. This conditional acceptance is **not** full independent/classroom/production acceptance.
- Production EXP-05 remains separate/OPEN; no provider/real-data/deployment claims.

## Update — 2026-12-03: extraction correction PASS; PDF containment residual

- **Extraction test determinism correction `39d6091` independently PASS:** sequential maintained suite config (`maxWorkers=1`, `fileParallelism=false`, no assertions/timeouts weakened); targeted **114/114**, PDF/upload **15/15**, Helvetica **2459 ms**, full **1205/1205**, API **971/971**, typecheck PASS, zero new Node processes/ports. Root cause was cross-file CPU contention, not functional regression.
- **PDF containment HIGH remains OPEN:** no child-process hard kill; four-worker admission cap only. Child-process `SIGKILL` evaluation (`0d99541`, 9–18 h) is proposed but **not authorized/implemented**; existing worker design remains fallback.
- Presentation facts may cite the independent sequential-suite PASS; do **not** claim PDF containment is resolved or production-ready. Friday primary remains the accepted baseline; mocked preview remains optional/conditional per OD-55/OD-56.

## Update — 2026-12-03: independent technical checkpoint (mocked preview normal run)

- **UI `70f2865` independent normal-run PASS:** external Vite PID 5952; Playwright wrapper status 0/signal null/error null/host exit 0; **9/9 in 26.9 s, no retries**; targeted UI 369/369, typecheck PASS; simulation/no-provider, mock/no conversation request, consent/context, fallback/no citations, keyboard/focus, 320/375, reduced motion, accessible names and badge verified; Vite stopped, port 5183 free, no new processes, worktree clean. **Limits:** mocked API only; no live backend/provider/real records; bounded accessibility audit.
- **Extraction/PDF correction `39d6091` independently PASS (bounded):** targeted 114/114, PDF/upload 15/15, Helvetica 2459 ms vs 8000 ms, full 1205/1205, API 971/971, typecheck, zero new Node/listeners. **PDF containment HIGH remains OPEN** (no child-process hard kill; cap only; evaluation no authorization).
- **Presentation constraints:** cite independent mocked-preview technical evidence only with explicit simulated/no-provider/no-record disclosure; optional preview only after controlled rehearsal and immediate fallback; Friday primary remains accepted baseline. This is **not owner/teacher/full classroom/production acceptance**; teacher confirmation/owner acceptance pending; Dec 10 lock.

## Update — 2026-12-03: acceptance packet and presentation/video script

- **Acceptance packet:** `CLASSROOM-MVP-ACCEPTANCE-PACKET-2026-12-03.md` (`ed2a6cc`) — candidate `4c60089`/`4843b34`/`e6a4316`; optional preview `70f2865`/`c755f3e`; independent evidence green (preview 9/9 normal exit/369/369; extraction 1205/1205/API 971/971; accepted UI 1287/1287/dashboard 28/28); limitations (PDF containment HIGH, EXP-05 production OPEN, no full accessibility audit, integrated rehearsal/teacher confirmation pending, publication history blocked, no provider); recommended acceptance path. **No classroom/production acceptance claim.**
- **Presentation/video script:** `docs/presentation/CLASSROOM-MVP-5MIN-PRESENTATION-AND-VIDEO-SCRIPT-2026-12-03.md` — 5–6 minute slide-by-slide with verified figures and 2-minute video script; synthetic-only, simulated-preview disclosure, accepted-baseline fallback, production separation.
- **Status:** technical evidence green; owner/teacher acceptance pending. Friday Option C accepted baseline primary; optional preview only after controlled rehearsal/simulated disclosure/immediate fallback; Dec 10 lock; production EXP-05 separate/OPEN. Preserved baselines/gates; no provider/spend.

## Update — 2026-12-03: controlled accepted-baseline rehearsal

- **Evidence:** `docs/evidence/CLASSROOM-BASELINE-CONTROLLED-REHEARSAL-2026-12-03.md` (`a267c38`; path redaction `8c6c8c7`).
- **Run:** isolated accepted UI worktree at exact `4843b34`, junction/preinstalled browser cache; main E2E config with isolated synthetic API/UI runtime. `npm run test:e2e` → **88 passed, 2 skipped** (existing narrow-viewport bfcache cases), **0 failed**, **exit 0**, **2.2 min**; ports 3001/5173 clean; synthetic-only, no provider/owner runtime/listeners.
- **Use:** this supports Friday Option C with the accepted baseline as the primary demonstration and prepared fallback. It is **builder-executed only**, not independent/owner/teacher/full classroom/production acceptance; accepted baseline retains prior independent Codex PASS.
- **Constraints unchanged:** optional mocked preview only after controlled rehearsal/simulated disclosure/immediate fallback; owner/teacher acceptance pending; Dec 10 lock; production EXP-05/PDF containment OPEN; no provider/spend/real data/deployment.

## Update — 2026-12-03: OD-57 conditional technical acceptance and owner walkthrough

- **OD-57:** owner grants **Option B conditional technical acceptance** for the synthetic-only classroom MVP based on independent Myra browser 9/9 normal exit/cleanup, targeted UI 369/369, maintained 1205/1205, API 971/971, extraction 114/114, PDF/upload 15/15, Helvetica 2459 ms vs unchanged 8000 ms. **Browser teardown/extraction regression blockers resolved.** Not final classroom/production security acceptance.
- **Owner walkthrough** `CLASSROOM-MVP-OWNER-WALKTHROUGH-2026-12-03.md`: exact startup/fallback commands, synthetic hands-on steps, accessibility checks and sign-off. Accepted backend smoke health 200; accepted UI E2E 88 passed/2 skipped/0 failed.
- **Final acceptance still requires:** demo-environment integrated rehearsal, synthetic upload/extraction/review, employment guidance/actions, Myra/fallback, privacy/consent/accessibility checks, owner hands-on evaluation and teacher confirmation. Controlled rehearsal authorized with accepted baseline primary and optional `70f2865` preview under simulated disclosure/immediate fallback. Production EXP-05/PDF containment and all gates remain OPEN.

## Update — 2026-12-03: owner hands-on evaluation environment

- **Running environment:** accepted backend `4c60089` PID **31692** at `http://127.0.0.1:3001` (health **200**, disposable synthetic runtime); accepted UI `4843b34` PID **42844** at `http://127.0.0.1:5173` (**200**); synthetic-only.
- **Scenario:** external non-committed `OWNER-EVALUATION-SCENARIO.txt` and `Synthetic-Employment-Notice.pdf`; flow covers dashboard/Myra/document/review/employment/next steps/privacy/consent/accessibility. Optional preview `70f2865` on same 5173 only after baseline, clearly simulated, immediate fallback; no simultaneous preview due accepted API origin constraint.
- **Evidence/cleanup:** `docs/evidence/CLASSROOM-MVP-OWNER-EVALUATION-ENVIRONMENT-2026-12-03.md` records PIDs/URLs. After evaluation, stop only owned PIDs 31692/42844 and any separately started preview UI; verify identity, ports 3001/5173 released, remove disposable runtime; do not kill unrelated processes.
- **Boundary:** OD-57 conditional technical acceptance retained; final classroom/owner/teacher acceptance not granted; production EXP-05/PDF containment separate/OPEN; no provider/spend/real data/push/merge/deploy.

## Update — 2026-12-03: presentation slide deck

- **Deck:** `docs/presentation/Project-Second-Chance-Classroom-MVP-5MIN-2026-12-03.pptx` — **7 slides, 16:9**, rendered/visually checked.
- **Alignment:** problem, design decisions, demo flow, simulated Myra preview evidence, verified facts and classroom/production boundary; matches the approved 5–6 minute script; synthetic-only, no production-readiness claim.
- **Status preserved:** OD-57 conditional technical acceptance retained; owner evaluation environment PIDs/URL recorded (`31692` backend / `42844` accepted UI on 3001/5173); **final owner/teacher acceptance pending**; production EXP-05/PDF containment OPEN; all gates remain OPEN.

## Update — 2026-12-03: draft silent storyboard video (external, not committed)

- **Draft video:** external owner-evaluation folder; 1280×720 VP9 WebM; exactly **2:00**, **1 fps**, **763,635 bytes**; generated from approved storyboard frames; **no audio/narration**.
- **Limitations:** draft silent storyboard only — **not the final video or presentation acceptance**. Final narrated/screen-recorded video remains pending owner/demo capture; the bundled media tool lacks mp4/concat muxers and **no external installs** occurred.
- Feedback form, evaluation scenario and synthetic PDF remain external/non-committed. Committed deck `f503c7c` (7 slides, 16:9); owner environment PIDs 31692/42844 on 3001/5173 healthy and awaiting Step 1 feedback; no runtime/design changes; OD-57 retained; final owner/teacher acceptance pending; production EXP-05/PDF containment OPEN.
