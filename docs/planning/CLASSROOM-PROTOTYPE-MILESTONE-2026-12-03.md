# Classroom prototype milestone — owner testing Dec 3, classroom Dec 4

Added 2026-11-30 at owner direction. This is an interim milestone; it does not replace the approved MVP, December 14 capstone target, or security/independent verification gates.

## Targets

- **Thursday, December 3:** owner testing of the classroom prototype.
- **Friday, December 4:** classroom prototype demonstration.
- **December 14:** secure, functional capstone demonstration.
- **Complete MVP:** all approved requirements implemented and independently verified.

## Lane status at addition

| Lane | Current checkpoint | State | Dec 3/4 risk |
|---|---|---|---|
| Persistence | `feature/myra-l2-persistence` `d7a7ad4` | CP-P0–P3 implemented; local 995/995 + 761/761; final independent verification pending | Medium: API integration not started |
| Dashboard/UI | `feature/myra-l2-dashboard-ui` `085f6f0` | Builder UI complete; independent Codex requires floating-assistant/full-suite corrections | Low for UI-only demo; high for API-integrated demo |
| API | Not started | CP-P4/P5 required next | High: Dec 3 integrated owner testing unlikely without immediate implementation |
| Document engine | `feature/myra-l2-document-extraction` `2572a5b` | Conditional owner acceptance; T-PS-6c corrected/verified | Low; maintenance/independent recheck only |

## Honest classroom-prototype boundary

A **UI-only synthetic walkthrough** of dashboard, document review, employment journey, action plan, privacy and court guidance is plausible by December 4 using existing synthetic clients and explicit UI-only labels.

It is **not** an integrated secure end-to-end prototype until:
- CP-P2/P3 exact independent verification passes.
- CP-P4/P5 API routes exist and pass security/contract tests.
- UI API client is wired and independently verified.
- No fake integration, real records or security claims are made.

Owner testing on December 3 must therefore distinguish:
1. synthetic UI walkthrough (achievable but not integrated), and
2. secure integrated prototype (at material risk).

No scope reduction or verification waiver is authorized.

## Critical path to Dec 3 testing

1. Persistence exact independent approval (hours).
2. UI independent corrections/browser verification (hours).
3. CP-P4 capability/extract/read routes (1–2 days).
4. CP-P5 PATCH review route (1 day).
5. Minimal UI API integration for synthetic documents (1–2 days).
6. Independent smoke/security verification (0.5–1 day).

Earliest plausible integrated Dec 3 testing requires immediate API work and no new blocking finding. If CP-P4/P5 or integration verification slips, the Dec 3 session should be presented as a labeled UI-only prototype preview, not an integrated acceptance.

## ETAs

- Persistence independent acceptance: **Dec 1**.
- Dashboard independent acceptance (UI-only): **Dec 1**.
- API routes CP-P4/P5: **Dec 2–3** best case.
- UI/API synthetic integration: **Dec 3–4** best case.
- Integrated classroom prototype: **at risk for Dec 3**, possible Dec 4 only with prompt closure.
- December 14 capstone vertical slice: plausible.
- Complete approved MVP: most likely **Dec 20–24**.

## Progress update — 2026-11-30 evening (continuous execution, no scheduled pauses)

- **Persistence/API:** CP-P4 complete at `8e819b7` after two actual-Claude independent review correction rounds; Claude's final independent review returned **APPROVED** under owner-authorized failover (Codex CLI unavailable; exact-commit Codex verification remains open and owner-visible). CP-P5 PATCH review route is implemented with eight new route tests and review-status refinements; targeted extraction suites 75/75 pass; gates, commit and independent verification are in progress.
- **Dashboard:** UI correction commit `e6a4316`. Independent cross-agent failover verification (DeepSeek subagent, explicitly not Codex) returned **PASS**: web 413/413, browser 27/27, typecheck/build/publication PASS, RED reproduced on base `085f6f0`, test counts preserved, CSS side-effect and tab-order observations recorded. Full-suite MEDIUM observation: the UI branch carries older engine code where T-PS-6c is still flaky (pre-existing, unrelated to the UI change).
- **Engine:** T-PS-6c 13-vs-15 flake root-caused to the descendant fixture's empty-environment synchronous spawn failure; test-only fixture correction committed at `6ede96e`; T-PS-6c 30/30 and focused engine suites 82/82 pass; independent Claude re-verification running. T-PS-5 10/10 idle and Codex's four focused failures 12/12 were not reproduced (host-load/timing classification). Owner conditional acceptance at `7fc6c64`/`2572a5b` is preserved; the finding is documented append-only.
- **Next:** CP-P6 case-context + F-08 upgrade-invalidation notice; CP-P7 production wiring (flag default off), single-process lock, startup extraction reconcile, real-engine integration; then UI/API synthetic integration. CP-P9 manual-assertion path remains preserved and unimplemented.
- **Dec 3 owner testing:** a UI-only synthetic walkthrough remains feasible; secure integrated owner testing remains **at risk** until CP-P6/P7, UI wiring and independent verification close. Do not label the UI-only preview as integrated.

## Progress update — 2026-11-30 late (continuous execution)

### Lane state

| Lane | Checkpoint | State | Dec 3/4 risk |
|---|---|---|---|
| Dashboard/UI | frozen `e6a4316` | Owner conditional acceptance for UI-only synthetic testing; independent failover verification PASS (web 413/413, browser 27/27, meaningful RED on base, typecheck/build/publication PASS). Rehearsal runbook `docs/evidence/OWNER-REHEARSAL-dashboard-2026-12-03.md`; Vite-only startup `npm run dev:web` validated returning HTTP 200 at `http://127.0.0.1:5173/dashboard`. T-PS-6c fixture reconciliation in progress as a new UI-lane commit. | LOW for UI-only; HIGH for integrated |
| Engine | `6ede96e` / `aba6223` / `4623466` | Independently verified by Claude failover: 30/30 focused T-PS-6c, 82/82 native files, 969/969 full maintained suite, typecheck/build/publication/secrets PASS; conditional owner acceptance at `7fc6c64`/`2572a5b` preserved; dashboard reconciliation pending. | LOW |
| Persistence/API | `fc8c26d` (CP-P6) | CP-P0–P6 implemented; CP-P6 independent review CHANGES_REQUIRED (C6-1/C6-2 owner/contract decisions; C6-3/C6-4 coverage; LOW C6-5..C6-7; C6-8 TDD deviations). CP-P7 startup wiring/lock/real-engine integration held pending C6-1; CP-P9 manual assertion preserved. | HIGH for integrated; not needed for UI-only |
| UI/API integration | not started | Blocked until CP-P6 corrections and CP-P7 land and are independently verified. | HIGH |

### Updated readiness estimates

- **Dec 3 owner testing:** frozen-checkpoint UI-only synthetic walkthrough is **READY** (startup validated, runbook recorded). Secure integrated owner testing is **NOT ready**; it must not be labeled integrated acceptance while CP-P7 is held and UI/API integration has not started.
- **Dec 4 classroom demonstration:** UI-only synthetic prototype demonstration is **READY**; an integrated secure prototype is **AT RISK** and would require prompt C6-1/C6-2 decisions, CP-P6 corrections, CP-P7 wiring, UI/API integration and independent verification. Scope reduction/gate waiver is not authorized.
- **Dec 14 secure capstone:** **PLAUSIBLE BUT AT RISK.** Critical path: C6-1/C6-2 decisions → CP-P6 corrections + independent re-review → CP-P7 wiring/startup/lock/real-engine integration → UI/API synthetic integration → independent verification of exact commits → merge/owner gates. Any new blocking finding or delayed owner decision compresses the margin.
- **Complete approved MVP:** most likely Dec 20–24 (unchanged).

### Schedule/scope risks requiring owner attention

1. C6-1 (F-08 semantics) is on the critical path and blocks CP-P7; decision latency is the largest Dec 14 schedule risk.
2. CP-P6 is the second consecutive TDD process deviation (CP-P5/CP-P6) and needs owner disposition.
3. Codex remains unavailable; failover reviews are recorded but exact-commit Codex verification stays open and owner-visible.
4. The frozen dashboard checkpoint's full-suite stability gate remains open until the verified T-PS-6c fixture correction is reconciled and independently re-run (does not block the UI-only walkthrough).
5. Shared-host resource envelope: keep at most one heavyweight test workload at a time to avoid false timing failures.
No scope reduction, gate waiver, push, merge or deployment is authorized.

## Full-suite stability update — 2026-11-30 late

- Remediation commit `acd3740` (child of frozen `e6a4316`; test-only fixture port; launcher/pin/production code/assertions/8,000 ms budget unchanged) with evidence commit `cb5f548` closes the **dashboard full-suite stability observation for `acd3740`**: builder clean-serial 1148/1148 (75 files, exit 0); independent clean-clone failover verification by Claude Code (owner-authorized failover; **not Codex**, not owner acceptance) 1148/1148 exit 0 on the first and only attempt (396.49 s), focused T-PS-6c 20/20, typecheck/build/check:publication/verify:secrets PASS, clean clone with no test-keys.
- **The exact frozen checkpoint `e6a4316` still lacks the fixture fix, so its own full-suite gate remains OPEN.** Integration and full-suite evidence should use `acd3740`; `e6a4316` remains the owner-conditional accepted UI checkpoint and the frozen copy for the Dec 3/Dec 4 UI-only rehearsal.
- Codex exact-commit verification, security, publication-history, integration and owner-acceptance gates remain OPEN. No scope reduction, gate waiver, push, merge or deployment is authorized.

## Owner decisions update — 2026-11-30 late (C6-1/C6-2/C6-8)

- Owner approved **C6-1 Option A** (warn before destructive upgrade reprocessing), **C6-2 Option C** (controlled retention: max 30-day encrypted retention of outdated extraction data/corrections, persistent warning + clear deletion date, explicit acknowledgement/authorization for earlier reprocessing, auto-expiry with advance notice, preserve originals, honor user deletion, no charge, no physical-erasure claim) and **C6-8 Option C** (conditional TDD exception: CP-P5/CP-P6 deviations permanently documented, independent behavioral verification required, no retroactive TDD-compliant classification, prospective RED→GREEN→REFACTOR for all subsequent changes, no self-certification).
- Sequencing: contract/ADR/acceptance-criteria updates → **independent contract review with findings resolved** → affected CP-P7/CP-P8 implementation; CP-P6 corrections, CP-P9 manual assertions and UI/API integration advance as dependencies permit.
- Readiness impact: the owner-decision blocker is removed from the Dec 14 critical path; the remaining critical path is contract update → independent review → CP-P7/P8 implementation/verification → UI/API integration. Dec 3 owner testing and Dec 4 classroom demonstration remain feasible as the frozen `e6a4316` UI-only synthetic checkpoint; secure integrated readiness remains at risk pending the reviewed contract and implementation. All gates remain OPEN; no scope reduction or waiver.

## Task-10 update — 2026-12-01

- **Dashboard:** clean-host Codex exact-commit verification **PASSED** for remediation `acd3740` (full 1148/1148, T-PS-6c 20/20, typecheck/build/publication/secrets PASS); the dashboard full-suite stability observation is **CLOSED for `acd3740`** (UI evidence `4af65f5`). Frozen `e6a4316` remains the owner-conditional accepted UI-only checkpoint for Dec 3 testing/Dec 4 demonstration; its own full-suite gate remains OPEN (no fixture fix in exact bytes); historical 1147/1148 and BLOCKED attempts preserved.
- **CP-P9 manual assertions:** final implementation `57e7427` independently verified (Claude final APPROVED; Codex exact-commit PASS full 1113/1113, API 879/879, N1 resolved; evidence `91a0794`). Not owner acceptance/merge.
- **CP-P7/P8/CP-P6 and integration:** implementation/verification continuing; spawned-server/HTTP race coverage at builder-only test commit `8242881`; CP-P10/frontend integration, full T-U/HTTP matrix and browser E2E remain open. Publication-history blocker remains.
- **Readiness:** Dec 3/Dec 4 remain the frozen UI-only checkpoint path (unchanged, but full-suite evidence now uses `acd3740`); secure integrated classroom readiness remains at risk; Dec 14 capstone remains at risk pending implementation/integration/verification. No gate waiver, push, merge or deployment.

## Task-10 final update — 2026-12-01 15:35

- **Dashboard:** clean-host Codex exact-commit PASS for `acd3740`; dashboard stability gate CLOSED for `acd3740` (UI evidence `4af65f5`); frozen `e6a4316` own full-suite gate remains OPEN; historical attempts preserved.
- **CP-P9:** verified at `57e7427` (Claude final APPROVED + Codex exact-commit PASS; evidence `91a0794`); implementation verification only.
- **CP-P10 UI/frontend:** integration commits `24c09a0`→`84be477`→`28f78ef`→`40f465d` (Option B warning/destructive ack, manual assertions UI/API client, UI-R1/R2/R3 fixes); coordinator full 1252/1252 and builder Playwright 27/27; Claude failover review APPROVED (targeted 253/253) and fresh Claude failover exact-commit Playwright **27/27 PASS** (34.1 s, clean clone; UI evidence `eba09dc`) — **failover evidence, not Codex verification**.
- **BLOCKER:** Codex workspace out of credits (independently reproduced exact error); final exact-commit Codex verification of UI `40f465d` is outstanding, no Codex verdict; **CP-P10 is not checkpoint-verified**. Claude failover does not replace Codex; owner must refill credits or explicitly authorize the failover standard.
- **Remaining CP-P10:** real-backend UI/API end-to-end wiring (dashboard main still synthetic preview), independent browser beyond Chromium, edit UI, confirmed-only reload/manual session-change cleanup; contract file absent from UI branch.
- **Spawned/race coverage:** builder-only `8242881`/`b1b4f5e` (full 1118/1118, API 884/884; no independent verification claimed); OD-9 lock note (no owner amendment required unless plain-file format intended). Publication-history blocker remains. All owner acceptance/merge/security/publication/integration gates OPEN. No push/merge/deploy.
- **Readiness:** Dec 3/Dec 4 frozen UI-only checkpoint path unchanged; secure integrated demonstration remains at material risk; Dec 14 capstone remains at risk pending Codex CP-P10 verification and real-backend integration.

## Task-10 completion update — 2026-12-01 22:00

- **CP-P10 final UI snapshot independently verified:** Codex exact-commit **PASS** at `97f05b2` (parent app/test snapshot `6b9993b`, full 1264/1264; whitespace-only diagnostic fix) with UI evidence `74492df`; UI-R4..R9 closed; independent **Chromium + Firefox** probes PASS (warning/deletion datetime/review/manual assertion/no page errors/ports free). Builder synthetic E2E Chromium/Firefox 159.0 PASS; npm audit 0/0, secrets 7/7, publication 12/12. Codex credits restored.
- **Remaining OPEN:** owner acceptance/merge/security certification/publication; publication-history blocker (`19c3e8a`); WebKit not exercised; Firefox independent only with verifier-sandbox flags; final UI snapshot is **not owner acceptance**. Dashboard stability remains closed for `acd3740`; CP-P9 verified at `57e7427`; OD-9 documented; spawned/API coverage builder-only at `b1b4f5e`.
- **Readiness:** Dec 3/Dec 4 frozen UI-only checkpoint unchanged; secure integrated demonstration remains at material risk; Dec 14 capstone remains at risk pending owner gates and remaining integration. No gate waiver, push, merge or deployment.

## New-phase update — 2026-12-02 00:20 (MVP audit + integrated rehearsal candidate)

- **Audit:** `docs/evidence/MVP-feature-coverage-and-integration-audit-2026-12-02.md` at persistence `fb47588` (parent `4c60089`) records F1/F2 substantially ready, F3 employment+draft and F4 synthetic legal RAG and F5 fictional court fallback ready synthetically; Myra avatar/voice remains a bounded separate prototype; Myra text/RAG/document-informed guidance, onboarding, persisted action plans, advanced voice, live court and full recovery are future/open. Dec-14 five-feature synthetic acceptance still requires owner acceptance and full accessibility/recovery disclosures.
- **New gap implementations:** UI `8c5f1f8` (parent `74492df`) closes court fictional fallback FR-21–26, employment response draft FR-14/15 and live privacy FR-04; corrections `1605752` — **Codex exact-commit PASS** (full 1278/1278, Playwright 28/28, typecheck/build/publication 12/12/secrets; F1–F3 closed; court a11y verified; no scope creep/server changes).
- **Integrated synthetic rehearsal candidate for Thursday:** backend `4c60089` + UI `3879c0b` (app source `1605752`); runbook `docs/evidence/OWNER-REHEARSAL-integrated-demo-2026-12-03.md` (isolated temp runtime, `PSC_E2E_NO_KEY=1`, `PSC_EXTRACTION_ENABLED=1`, UI `http://127.0.0.1:5173/`, synthetic-only flow). **Codex focused PASS on probe `3654801` for Chromium and Firefox 159.0** (account/case/PDF, retention warning/ack, review `FICT-0001`, manual assertions, employment draft approval gate, fictional court search/selection, live privacy, synthetic legal RAG; no page errors/provider/off-site court, ports clean). Builder Chromium/Firefox PASS; diagnostic auth-header redaction `3879c0b` (diagnostic-only).
- **Frozen fallback:** `e6a4316` is unchanged and remains the separate labeled UI-only classroom fallback.
- **Open gates:** owner acceptance/merge/security certification/publication; publication-history blocker `19c3e8a`; R13; R19 backup/recovery; full WCAG/screen-reader; WebKit not exercised; live court not permitted/implemented; no push/merge/deploy/real records. Dec 3 rehearsal candidate is private/synthetic only; Dec 14 remains at risk pending owner gates.

## Requirement-reconciliation update — 2026-12-02 03:10

- **Classification reconciliation recorded** (`docs/evidence/MVP-requirements-reconciliation-2026-12-02.md` at persistence `01f049c`): no approved requirement downgraded or removed. Nuance avatar/voice is a subsequently approved bounded prototype (not five-feature; integration not approved); model-backed/functional Myra text is an unapproved owner preference requiring explicit owner provider/consent/scope decision; OD-6 constraint approved but document-informed legal guidance feature unapproved; standalone F4 RAG required/complete synthetically with Myra RAG integration unapproved; personalized action plans/guided onboarding explicit future backlog; account deletion + backup/recovery are approved FR-04/NFR-05/R18/R19 requirements explicitly deferred to E1-S3 and remain OPEN (required for full MVP/Dec-14 acceptance, not the private synthetic Thursday rehearsal).
- **F3 plain-language employment explanation (required FR-12/FR-13):** final implementation UI `4843b34` (parent `09f1dfb`) — independent Codex exact-commit **PASS** (full 1287/1287, Playwright 28/28, typecheck/build/publication 12/12/secrets, 100 targeted negation/date assertions, date provenance, integrated Chromium+Firefox rehearsal probes PASS); earlier `2a96c0d`/`0494404`/`09f1dfb` superseded; evidence at UI `9ba7b88`.
- **Thursday rehearsal candidate:** backend `4c60089` + UI `4843b34` per audit amendment/lead state; **runbook corrected at persistence `921cfe7`** (parent `01f049c`; docs-only) — Candidate identity UI `4843b34`, verification bullets final Codex PASS 1287/1287/Playwright 28/28/typecheck/build/publication/secrets and targeted employment assertions; prior `1605752`/`3879c0b`/`3654801` retained as history; no stale-table gap remains. Frozen fallback `e6a4316` untouched.
- **Remaining owner decisions:** provider-backed/functional Myra text/conversation; document-informed legal guidance; Myra RAG integration; integrated Nuance avatar/voice; E1-S3 account deletion/backup-recovery disposition. Open gates: owner acceptance/merge/security certification/publication; publication-history blocker `19c3e8a`; R13/R19; full WCAG/screen-reader/WebKit; live court/real legal source not approved; no push/merge/deploy/real data. Dec 3 candidate remains private/synthetic; Dec 14 remains at risk pending owner gates.
