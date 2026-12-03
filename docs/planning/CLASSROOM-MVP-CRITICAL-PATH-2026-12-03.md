# Classroom MVP critical path and feasibility — Option D (2026-12-03)

Owner decision: **separate classroom MVP readiness from production readiness**. Classroom MVP is synthetic-only, local, nonpublic. Teacher confirmation of scope remains pending. Production readiness has **no approved date** and retains all mandatory security requirements.

## 1. Revised milestone path

| Date | Milestone |
|---|---|
| Dec 4 | Rough classroom presentation — accepted baseline only |
| Dec 10 | **Mandatory classroom MVP feature lock** |
| Dec 11–13 | Verification, security corrections, bug fixes, stabilization |
| Dec 14 | Internal classroom MVP acceptance target |
| Dec 15 | Official classroom MVP readiness deadline |
| Dec 16 | Final rehearsal and 2-minute video completion target |
| Dec 17 | Final Demo Day |

Presentation: **5–6 minutes**, covering implemented features, why key technical/design decisions were made, and verified facts/figures. A separate **2-minute video** may be AI-generated, screen-recorded or hybrid.

## 2. Classroom MVP checklist and realistic acceptance

| Priority capability | Current evidence | Achievable before Dec 10? |
|---|---|---|
| Approved dashboard + Myra experience | Accepted UI baseline `4843b34`; prior verification evidence | **Yes — fallback baseline** |
| Provider-independent mocked conversational text | Mock UI `6b3afc0` scoped Codex PASS (Myra 52/52, full 1339/1339); backend route `eea4769` Codex PASS | **Likely**, but browser/visual verification missing; UI is not merged into accepted baseline |
| Synthetic document upload, extraction, review | Existing accepted backend/UI baseline and full suite; classroom-specific independent boundary verification pending | **Likely**; needs explicit classroom demonstration run |
| Confirmed context + consent controls | Existing consent/context tests; Myra route Codex PASS | **Likely**; needs browser-visible demo proof |
| Employment-notice guidance + actionable next steps | Existing deterministic local guidance; synthetic fixtures | **Likely**; verify UI/browser path |
| Privacy safeguards + responsible legal-information boundaries | Existing disclaimers/local-only boundaries; mock UI adds simulated disclosure | **Likely**; strengthen classroom disclosure and verify |
| Responsive design + accessibility | Scoped tests/additive CSS; **no browser/visual/assistive verification** | **At risk** — highest classroom risk |
| Transparent simulated/incomplete disclosure | Mock UI copy says simulated/no service/no provider; requires browser proof | **Likely**, verify |
| Reliable fallback demonstration | Accepted baseline `4c60089`/`4843b34`/`e6a4316` preserved | **Yes**, must be rehearsed |

**Classroom MVP not dependent on:** EXP-05, encrypted backups/restore, production key custody, provider activation, avatar/voice integration, publication history remediation, real records.

## 3. Mandatory dependencies and critical path

1. **Dec 4 rough presentation:** use accepted baseline only. Do not swap in unverified conversation UI.
2. **PDF timeout correction:** finish bounded-cleanup corrections, run bounded independent verification, and confirm the full maintained suite does not hang. This unblocks reliable verification.
3. **Myra browser/visual verification:** complete one bounded browser smoke of the simulated conversation UI; fix accessibility/responsive/interaction issues only if bounded and verified. If the harness remains unstable, do not force it: use the accepted baseline for classroom MVP and move the unverified preview to marked-simulated optional demo/future.
4. **Classroom integration proof:** demonstrate consent preview, synthetic upload/extraction/review, confirmed context, employment-notice guidance, safe fallback and simulated disclosure in the exact classroom environment.
5. **Independent classroom boundary verification:** Codex verifies synthetic-only enforcement, no network/provider call, no real-record paths, safe fallback, and classroom security boundaries. Separate findings from production EXP-05 findings.
6. **Fallback demonstration:** rehearse accepted baseline plus offline/screen-recorded backup for the 2-minute video.
7. **Dec 10 lock:** freeze the classroom scope; after lock only fixes/security corrections/accessibility/verification/demo stabilization.

## 4. Features at risk before December 10

| Risk | Impact | Mitigation |
|---|---|---|
| Browser/visual/accessibility verification not completed | Cannot claim classroom acceptance for new mock UI | Use accepted baseline; bounded browser attempt; if blocked, demo mock only with explicit simulated label or defer UI |
| Playwright/integration harness hung previously | Verification schedule risk | Bounded external timeout + process cleanup; one retry maximum; fallback baseline |
| PDF timeout correction independent re-verification pending | Full-suite confidence and classroom verification risk | Finish targeted review; run bounded full suite; no production claim |
| PDF full-suite load flakes observed independently | Could make classroom verification noisy | Re-run bounded sequential; distinguish known load flakes; no assertion changes |
| New UI not on accepted baseline | Demo switch risk | Keep baseline; demonstrate verified commit only if independent classroom acceptance; otherwise fallback |
| Teacher confirmation pending | Scope may change | Do not claim teacher approval; prepare disclosure/fallback |
| Accessibility/responsive issues | Classroom quality/accessibility gate | Bounded fixes only; no redesign; independent review |
| Presentation/video time | 5–6 min + 2 min video | Freeze script/runbook early; verified facts only |

## 5. Classroom vs production assessment

### Classroom MVP
- **Target:** stable, meaningful, independently verified synthetic demonstration.
- **Realistic verdict:** achievable **if** browser/visual accessibility verification and classroom-boundary verification complete by Dec 10; otherwise use accepted baseline and label the mocked UI simulated/optional.
- **Not required/claimed:** production security, real records, live provider, production keys, EXP-05/full E1-S3, backups/restore, publication clearance.

### Production readiness
- **No approved date.**
- **Not canceled/waived:** EXP-05 authenticated ledger/key custody, encrypted recovery identity/control storage, encrypted backups/no-resurrection, deletion/recovery safeguards, epoch/CAS/anti-enumeration, publication-history remediation, provider privacy/licensing/authorization, full independent security verification.
- **EXP-05 OPEN/HIGH**; proposal spin stopped pending owner/contract clarification; no implementation/migration/restore/pruning.
- Production estimate remains **~120–220h+** with major dependencies and independent verification; not a December 15 claim.

## 6. Estimates

| Workstream | Estimate |
|---|---:|
| PDF correction finalization + independent verification | 3–6 h |
| Bounded full-suite stability confirmation | 2–4 h |
| Claude bounded browser/visual/a11y verification + fixes | 4–8 h (may block) |
| Classroom demo integration/runbook/fallback rehearsal | 4–8 h |
| Codex classroom-boundary verification | 6–10 h |
| Presentation/video preparation | 4–8 h |
| **Classroom critical path total** | **~23–44 h** |

Production readiness remains a later, separately gated milestone; no completion date.

## 7. Owner/teacher decisions still needed

1. Teacher confirmation of classroom scope and synthetic-only disclosure.
2. Choose classroom demo UI: accepted baseline `4843b34`, or verified mock preview `6b3afc0` with explicit simulated label if browser/visual acceptance completes.
3. Approve fallback policy if browser verification fails.
4. Separate production acceptance criteria/date; EXP-05 contract clarification and owner approval remain outstanding.

No live provider, real records, production keys, push/merge/deployment/publication, history rewrite, assertion weakening or production-readiness claim is authorized.

## Update — 2026-12-03: OD-55/OD-56 decisions and extraction diagnosis

- **OD-55:** mocked Myra conversation conditionally accepted for the synthetic classroom preview (independent browser bodies 9/9, targeted UI 369/369, typecheck PASS, builder normal exit 0) with the independent runner teardown limitation still OPEN — not full independent/classroom/production acceptance.
- **OD-56 Friday Option C:** accepted baseline `4c60089`/`4843b34`/`e6a4316` is primary; mocked preview optional only after controlled rehearsal and clearly simulated; fall back immediately on preview failure; Friday not dependent on unverified functionality.
- **Extraction diagnosis:** targeted extraction engine/integration/routes **114/114 PASS**; Helvetica **2270 ms vs 8000 ms** budget; full parallel-run failures attributed to cross-file CPU contention, not functional regression. Sequential vitest config (`maxWorkers=1`, `fileParallelism=false`, assertions/timeouts preserved) pending/full sequential verification running; no full PASS claimed.
- **Assignments:** DeepSeek sequential verification; Claude DashboardLivePage intermittent/stabilize preview/a11y/responsive/optional rehearsal; Codex alternative browser env + extraction/PDF containment; agent-1 checklist/critical path/runbook/separate registers. Production EXP-05 unchanged (OPEN/HIGH); PDF remains RED/residual; gates OPEN.

## Update — 2026-12-03: final independent technical checkpoint

- **UI `70f2865` independent normal run PASS:** external Vite PID 5952; Playwright wrapper status 0/signal null/error null/host exit 0; 9/9 in 26.9 s no retries; targeted UI 369/369; typecheck; verified mocked/simulated/no-provider behavior, consent/context, fallback/no citations, keyboard/focus, 320/375, reduced motion, accessible names, badge; clean shutdown/ports/processes. Limits: mocked API only; no live backend/provider/real records; bounded accessibility audit.
- **Extraction/PDF correction `39d6091` independent PASS (bounded):** targeted 114/114, PDF/upload 15/15, Helvetica 2459 ms vs 8000 ms, full 1205/1205, API 971/971, typecheck, zero new Node/listeners. **PDF containment HIGH remains OPEN** (no child-process hard kill; cap only; evaluation no authorization).
- **Acceptance boundary:** independent technical evidence only; not owner/teacher/full classroom/production acceptance. Friday Option C primary accepted baseline; optional preview after controlled rehearsal/simulated disclosure/immediate fallback; teacher/owner acceptance pending; Dec 10 lock; production EXP-05 separate/OPEN. Preserved baselines/gates.

## Update — 2026-12-03: acceptance packet and presentation script

- **Acceptance packet** `CLASSROOM-MVP-ACCEPTANCE-PACKET-2026-12-03.md` (`ed2a6cc`) links the candidate (`4c60089`/`4843b34`/`e6a4316`, optional preview `70f2865`/`c755f3e`), independent evidence (preview 9/9 normal exit/369/369; extraction 1205/1205/API 971/971; accepted UI 1287/1287/dashboard 28/28), capability checklist, remaining limitations (PDF containment HIGH, EXP-05 production OPEN, no full accessibility audit, integrated rehearsal/teacher confirmation pending, publication history blocked, no provider) and recommended owner/teacher acceptance path.
- **Presentation/video script** `docs/presentation/CLASSROOM-MVP-5MIN-PRESENTATION-AND-VIDEO-SCRIPT-2026-12-03.md`: 5–6 minute slide-by-slide with verified figures and 2-minute video script; synthetic-only/simulated disclosure/accepted-baseline fallback/production separation.
- **Status:** technical evidence green; **owner/teacher acceptance pending**. Friday Option C baseline primary; optional preview after controlled rehearsal/simulated disclosure/immediate fallback; Dec 10 lock; production EXP-05 separate/OPEN. Preserved baselines/gates.

## Update — 2026-12-03: OD-57 conditional technical acceptance and owner walkthrough

- **OD-57:** **Option B conditional technical acceptance** for the synthetic-only classroom MVP based on independent Myra browser 9/9 normal exit/cleanup, targeted UI 369/369, maintained 1205/1205, API 971/971, extraction 114/114, PDF/upload 15/15, Helvetica 2459 ms vs unchanged 8000 ms; browser teardown/extraction regression blockers resolved. **Not final classroom MVP or production security acceptance.**
- **Final acceptance path:** actual demo-environment integrated rehearsal, synthetic upload/extraction/review, employment guidance/actions, Myra/fallback, privacy/consent/accessibility checks, owner hands-on evaluation, teacher confirmation. Controlled rehearsal authorized: primary `4c60089`+`4843b34`/`e6a4316`; optional `70f2865` preview with simulated disclosure/immediate fallback.
- **Owner walkthrough** `CLASSROOM-MVP-OWNER-WALKTHROUGH-2026-12-03.md`: startup/fallback commands, synthetic steps, a11y, sign-off; accepted backend smoke health 200; accepted UI E2E 88 passed/2 skipped/0 failed. Production EXP-05/PDF containment and all gates remain OPEN.
