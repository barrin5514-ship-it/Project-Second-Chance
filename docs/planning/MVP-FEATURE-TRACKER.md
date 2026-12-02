# MVP Feature Tracker — 2026-11-30

Statuses distinguish implemented / locally verified / independently verified / owner accepted / future. Percentages are feature-weight estimates, not test counts.

## Approved MVP features

| Feature | Status | Evidence / next |
|---|---|---|
| Accounts, auth, sessions, private cases, encrypted documents | Implemented; locally and independently verified for accepted baseline | `33e9831`; production/private record use not authorized |
| MYRA-L1 legal intelligence and adaptive retrieval | Implemented; independently verified; local accepted baseline | `33e9831`, A7 candidate `68944b2` |
| MYRA-L2 extraction engine | Implemented; exact independent verification passed; conditional owner acceptance | Tested `7fc6c64`, evidence `2572a5b`; synthetic only |
| Encryption/persistence for extraction records | Not implemented | CP-P0/P1; owner decisions approved; awaits Codex fresh contract review |
| Extraction API/corrections | Not implemented | CP-P2..P5 |
| Document-review interface | In progress by Claude (UI-only worktree) | `feature/myra-l2-dashboard-ui`; no integrated acceptance |
| Authorized case context for Myra | Not implemented | CP-P6; reviewed entries only per OD-6 |
| Employment-notice assistance journey | UI preparation in progress | Requires persistence/API gates |
| Myra conversational integration | Prototype only | Existing Mira connection; case-aware integration not built |
| Court/official-resource guidance | Bounded research/fallback foundation only | No live court access; official lookup fallback required |
| Privacy controls, deletion, backup/recovery | Partial/existing private-document controls | R13 open; E1-S3 recovery work not complete |
| Mobile/accessibility | Existing responsive baseline; new dashboard/review UI in progress | Browser checks required |

## Owner product preferences mapped to PRD

In-scope for capstone only where dependencies permit: dashboard Option 3 professional/welcoming Myra, sidebar navigation, dedicated/floating assistant access, interactive document assistance, guided employment journey, privacy controls, responsive mobile, professional compassionate tone.

Future backlog (not authorization for scope expansion): optional Myra-guided onboarding, multilingual support, customizable notifications, progress tracking, personalized action plans, comprehensive legal-assistance referrals, full personalized dashboard, advanced voice modes, broader court assistance.

## Status update — 2026-11-30 late (continuous execution)

Current status by feature; the original table above is historical and unchanged.

| Feature | Current status | Evidence / next |
|---|---|---|
| Extraction engine | Implemented; `6ede96e` fixture correction independently verified by Claude failover at `4623466` (30/30 focused, 82/82 native, 969/969 full maintained, typecheck/build/publication/secrets PASS); conditional owner acceptance at `7fc6c64`/`2572a5b` preserved; reconciliation of the test-only fix to the dashboard path in progress as a new UI-lane commit | `6ede96e`, `aba6223`, `4623466`; never amend frozen `e6a4316` |
| Encryption/persistence for extraction records | CP-P0–CP-P6 implemented on `feature/myra-l2-persistence` (CP-P6 `fc8c26d`); independent review CHANGES_REQUIRED; corrections in progress; CP-P7 held on the C6-1 owner/contract decision | `8e819b7`, `2546d43`, `fc8c26d`; independent re-review after corrections |
| Extraction API/corrections | CP-P4 at `8e819b7` (Claude failover review APPROVED), CP-P5 at `2546d43`; CP-P6 corrections next; exact Codex verification open | Corrections + independent re-review |
| Document-review interface | UI implemented and independently failover-verified at `e6a4316` (web 413/413, browser 27/27, meaningful RED on base); conditional owner acceptance for UI-only synthetic testing; not wired to the API; frozen for Dec 3/Dec 4 | `e6a4316`; UI/API integration blocked on CP-P6/P7 |
| Authorized case context for Myra | CP-P6 implementation committed `fc8c26d`; independent review CHANGES_REQUIRED; corrections next; CP-P7 production wiring/startup reconcile pending C6-1 | Corrections; no unapproved retention semantics |
| Employment-notice assistance journey | UI-only synthetic journey in the frozen checkpoint; persistence/API integration not started | Requires CP-P7 and UI/API integration |
| Myra conversational integration | Optional Mira prototype only; case-aware integration not built | Future prerequisite gates |
| Court/official-resource guidance | Bounded synthetic/local fallback only; no live court access | R01/R02 remain open |
| Privacy controls, deletion, backup/recovery | Partial existing controls; R13 and E1-S3 recovery remain open | R12/R13/R18/R19 open |
| Mobile/accessibility | Dashboard checked in Chromium at 320/375/1280; no screen-reader or non-Chromium verification | R20 remains open for full conformance |

Readiness: Dec 3 UI-only synthetic owner testing is feasible with the frozen checkpoint and runbook; secure integrated owner testing is at material risk (CP-P7 held on C6-1; UI/API integration not started). Dec 4 classroom demonstration is feasible as a labeled UI-only synthetic walkthrough; an integrated prototype is at risk. Dec 14 secure vertical-slice capstone is plausible only if C6-1/C6-2 are decided promptly and CP-P6 corrections, CP-P7 wiring/startup/lock/real-engine integration, UI/API integration and independent verification complete without new blocking findings. Complete approved MVP remains most likely Dec 20–24 per the classroom-milestone estimate.

## Status update — 2026-11-30 late (dashboard full-suite gate disposition)

| Feature | Current status | Evidence / next |
|---|---|---|
| Document-review interface / dashboard lane | Frozen owner-conditional accepted checkpoint remains `e6a4316` (UI-only synthetic). Remediation commit `acd3740` (child of `e6a4316`, test-only fixture port, +10/−3, blob byte-identical to engine-verified `6ede96e`; launcher/pin/production code/assertions/8,000 ms budget unchanged) plus evidence commit `cb5f548`. **Dashboard full-suite stability observation CLOSED for `acd3740`:** builder clean-serial 1148/1148, 75 files, exit 0; independent clean-clone Claude Code failover verification 1148/1148 exit 0 first attempt (396.49 s), focused T-PS-6c 20/20, typecheck/build/check:publication/verify:secrets PASS, clean clone. `e6a4316` itself still lacks the fixture fix, so its own full-suite gate remains OPEN; integration/full-suite evidence should use `acd3740`. | `acd3740`, `cb5f548`; Codex exact-commit verification, security, publication-history, integration and owner-acceptance gates remain OPEN. Rehearsal remains the frozen `e6a4316` UI checkpoint. |

No other feature status changes in this update. Earlier tracker rows above remain historical and unchanged.

## Status update — 2026-11-30 late (C6-1/C6-2/C6-8 owner decisions)

| Feature | Current status | Evidence / next |
|---|---|---|
| Persistence/API — F-08 upgrade handling and retention | Owner approved **C6-1 Option A** and **C6-2 Option C** (warn before destructive upgrade; max 30-day encrypted retention of outdated data/corrections; persistent warning + deletion date; explicit acknowledgement/authorization; auto-expiry with advance notice; preserve originals; honor user deletion; no charge for system-required reprocessing; no physical-erasure claim). Current `a74fa14` implementation reflects the older retained-unserved interpretation and must be amended to the approved semantics. | Contract/ADR/acceptance-criteria update → independent contract review + findings resolved → CP-P7/CP-P8 implementation with prospective RED and independent behavioral verification. Gates remain OPEN. |
| CP-P7 wiring / CP-P8 acknowledgement | Was held on C6-1/C6-2; decisions remove the decision blocker but **do not authorize implementation before independent contract review**. | Contract-first: update + independent review + resolution, then CP-P7/CP-P8. |
| CP-P9 manual assertions | Preserved/unimplemented; unchanged by these decisions. | Dependency-gated after CP-P7/P8 as before. |
| TDD discipline (CP-P5/CP-P6) | Owner approved **C6-8 Option C**: documented deviations retained, no retroactive TDD-compliant classification, independent behavioral verification required, prospective RED→GREEN→REFACTOR for all subsequent changes, no self-certification, further deviations escalated. | Independent behavioral verification of affected functionality remains required. |

Readiness impact: the owner-decision risk on the Dec 14 critical path is removed; the critical path is now contract update → independent contract review → CP-P7/CP-P8 implementation/verification → UI/API integration. Dec 3 UI-only rehearsal and Dec 4 UI-only classroom demonstration remain feasible with the frozen `e6a4316` checkpoint; secure integrated readiness remains at risk and depends on the reviewed contract and implementation landing without new blocking findings. Full checklist: `../evidence/MYRA-L2-owner-decisions-C6-1-C6-2-C6-8-2026-11-30.md`.

## Status update — 2026-11-30 22:30 (owner retention scheduling Option B)

- **Persistence/API retention scheduling:** owner approved **Option B deadline-compliant retention** (maximum 30 days preserved; no planned 60-minute sweep allowance; storage failures may delay deletion indefinitely until recovery with encrypted/inaccessible/context-excluded data and overdue deletion on recovery). The contract/ADR/acceptance amendment and a fresh independent Codex review are required before CP-P7/P8 implementation. Prospective RED tests for deadline-compliant scheduling, storage-failure recovery, ack/retention and warning remain to be written.
- **CP-P7/CP-P8:** remain HELD until the amended contract is independently approved. **CP-P6** affected retention/acknowledgement re-derivation is held; unrelated persistence/API work may continue.
- **Dec 3/Dec 4:** frozen UI-only checkpoint `e6a4316` unaffected. **Dec 14 capstone:** the owner-decision blocker is removed, but the contract-review cycle remains on the critical path; still at risk and dependent on prompt amendment/review and implementation without new blocking findings.
- No product code changed by this record; no gates/risks closed. Evidence: `../evidence/MYRA-L2-owner-retention-optionB-2026-11-30.md`.

## Status update — 2026-11-30 23:25 (Option B contract approved)

- **Contract/ADR/acceptance synchronized and approved** by fresh independent Codex exact-pair re-review **PASS** on contract `dc09128` (parent `3f8ba51`; unchanged) + corrected persistence `1cfc46b` (parent `281272f`); F1/F2/F3 closed; Option B deadline scheduling, indefinite storage-failure limitation and acceptance gates preserved.
- **CP-P7/P8 and affected CP-P6 retention/acknowledgement re-derivation may proceed** under lead sequencing with prospective RED→GREEN→REFACTOR, independent behavioral verification and one heavyweight test workload at a time. CP-P9 manual assertions preserved; CP-P10 later UI warning.
- **Still OPEN:** implementation-level Codex exact-commit verification, security, publication, integration and owner-acceptance gates; no push/merge/deploy/real data. Dec 3/Dec 4 frozen UI-only checkpoint unaffected. **Dec 14 capstone remains at risk** pending implementation/verification time; contract-review cycle completed without an owner decision.
- No product code changed by this record; no gates/risks closed. Evidence: `../evidence/MYRA-L2-OptionB-contract-approval-2026-11-30.md`.

## Status update — 2026-12-01 13:05 (Task-10 checkpoint)

- **Dashboard/UI:** full-suite stability gate **CLOSED for remediation `acd3740`** by clean-host Codex exact-commit PASS (full 1148/1148, T-PS-6c 20/20, typecheck/build/publication/secrets); evidence `4af65f5`. Frozen `e6a4316` remains the owner-conditional accepted UI checkpoint; its exact bytes still lack the fixture fix (own full-suite gate OPEN); historical contention/BLOCKED attempts preserved.
- **CP-P9 manual assertions:** final implementation `57e7427` (parent `5167a33`) verified — Claude final review APPROVED and Codex exact-commit PASS (full 1113/1113, API 879/879, N1 resolved, gates PASS; evidence `91a0794`). Scope includes encrypted manual assertions, pending/confirmed/revoked, CAS, caps, context labelling, deletion cascade, schema v3 forward migration and manual endpoints independent of extraction activation. Not owner acceptance/merge.
- **CP-P7/P8 and affected CP-P6:** implementation/verification continues; Option B contract approved; spawned-server/HTTP race coverage added at test-only `8242881` (builder-only; full T-U/HTTP matrix/browser E2E partial).
- **OD-9:** SQLite transactional lock file in `dataDir`; no owner amendment required for security intent/location unless plain-file format was intended; PID-reuse fail-closed limitation.
- **Open gates:** publication-history blocker (`19c3e8a` finding), owner acceptance/merge, CP-P10/frontend integration, full T-U/HTTP matrix, browser E2E, CP-P9 low/A17 gaps. Dec 3/Dec 4 frozen UI-only checkpoint unaffected; Dec 14 capstone remains at risk pending integration/verification.
- No product code changed by this record; no gates/risks closed. Evidence: `../evidence/MYRA-L2-Task10-checkpoint-register-update-2026-12-01.md`.

## Status update — 2026-12-01 15:35 (Task-10 final; CP-P10 progress; Codex-credits blocker)

- **CP-P10 UI/frontend:** commits `24c09a0`→`84be477`→`28f78ef`→`40f465d` integrate Option B persistent warning/destructive acknowledgement, manual assertions UI/API client and UI-R1/R2/R3 fixes; coordinator full maintained 1252/1252, typecheck/build/publication/secrets PASS; builder Playwright 27/27. Claude failover review of `40f465d` APPROVED (targeted 253/253) and a fresh Claude failover exact-commit Playwright run passed **27/27 (34.1 s, clean clone)** — recorded as **failover evidence, not Codex verification** (UI evidence `eba09dc`).
- **BLOCKER:** Codex workspace out of credits (independently reproduced error); final exact-commit Codex verification of `40f465d` is BLOCKED/outstanding, **no Codex verdict, CP-P10 not checkpoint-verified**. Owner must refill credits or explicitly authorize Claude failover as the independent-verification standard.
- **Remaining CP-P10:** real-backend UI/API end-to-end wiring (dashboard main still synthetic preview), independent browser beyond Chromium, edit UI, confirmed-only reload/manual session-change cleanup; contract file absent from UI branch.
- **Dashboard:** stability gate closed for `acd3740` by clean-host Codex PASS (1148/1148, T-PS-6c 20/20); frozen `e6a4316` own gate open. **CP-P9:** verified at `57e7427` (Claude APPROVED + Codex PASS). **OD-9:** SQLite lock file note; no owner amendment required unless plain-file format intended. **Spawned/race coverage:** builder-only `8242881`/`b1b4f5e` (full 1118/1118, API 884/884); no independent verification claimed.
- **Open gates:** Codex exact-commit CP-P10 verification (credits), publication-history blocker (`19c3e8a`), owner acceptance/merge, security/publication/integration, full T-U/HTTP matrix/browser E2E. No product code changed by this record; no gates/risks closed. Dec 14 remains at risk pending CP-P10 verification/integration. Evidence: `../evidence/MYRA-L2-Task10-final-checkpoint-2026-12-01.md`.

## Status update — 2026-12-01 22:00 (Task-10 completion: CP-P10 verified)

- **CP-P10 UI/frontend:** independent-verification gate **CLOSED** — Codex exact-commit PASS at `97f05b2` (parent app/test snapshot `6b9993b`, full 1264/1264; whitespace-only diagnostic fix) with UI evidence `74492df`; UI-R4..R9 closed; independent Chromium + Firefox probes PASS. Builder synthetic E2E on Chromium/Firefox 159.0 PASS (account/case/PDF, staged old extraction, backend restart, persistent warning/deletion datetime, destructive ack, review runs FICT-0001, manual assertion create/edit/confirm provenance); security checks npm audit 0/omit-dev 0, secret self-tests 7/7, publication 12/12. This is not owner acceptance/merge/security certification.
- **Codex credits:** restored and operational (harmless exec re-confirmed exit 0); prior credits blocker resolved.
- **Other lanes:** dashboard stability CLOSED for `acd3740` (Codex 1148/1148); CP-P9 verified at `57e7427`; OD-9 documented; spawned/API builder coverage at `b1b4f5e` (server 1118/1118, API 884/884; no independent verification of test-only additions).
- **Remaining OPEN:** owner acceptance/merge/security certification/publication; publication-history blocker (`19c3e8a`); WebKit not exercised; Firefox independent only with verifier-sandbox flags; integration/remaining gates. Dec 14 remains at risk pending owner gates; no push/merge/deploy/real data; frozen `e6a4316` untouched.
- Evidence: `../evidence/MYRA-L2-Task10-completion-CP-P10-2026-12-01.md`; UI `docs/evidence/MYRA-L2-CP-P10-final-verification-2026-12-01.md` (commit `74492df`).

## Status update — 2026-12-02 00:20 (new phase: MVP audit + integrated synthetic rehearsal candidate)

- **Audit recorded** (`docs/evidence/MVP-feature-coverage-and-integration-audit-2026-12-02.md` at `fb47588`): F1 accounts/private organizer and F2 organizer/review substantially ready; F3 employment journey + approval-gated draft ready synthetically; F4 synthetic legal RAG ready; F5 fictional court fallback + manual official lookup ready. Future/open: Myra text/RAG/document-informed guidance, onboarding, persisted personalized action plans, advanced voice, live court adapters, full recovery, full upload-memory containment. Dec-14 five-feature synthetic acceptance still requires owner acceptance, accessibility and recovery disclosures.
- **New gap implementations verified:** UI `8c5f1f8` → corrections `1605752` close court fictional fallback (FR-21–26), employment response draft (FR-14/15) and live privacy accuracy (FR-04). **Codex exact-commit PASS at `1605752`**: full 1278/1278, dashboard Playwright 28/28, typecheck/build/publication 12/12/secrets; F1–F3 closed; court a11y verified; no scope creep/server changes; prospective RED recorded.
- **Integrated synthetic rehearsal candidate:** backend `4c60089` + UI `3879c0b` (app source `1605752`); runbook `docs/evidence/OWNER-REHEARSAL-integrated-demo-2026-12-03.md` (private synthetic startup: temp `PSC_RUNTIME_DIR`, `PSC_E2E_NO_KEY=1`, `PSC_EXTRACTION_ENABLED=1`, UI at `http://127.0.0.1:5173/`). **Codex focused PASS on integrated probe `3654801` for Chromium and Firefox 159.0** (account/case/PDF, retention warning/ack, review `FICT-0001`, manual create/edit/confirm, employment draft approval gate, fictional court search/selection, live privacy, synthetic legal RAG; no page errors/provider/off-site court, ports clean). Builder Chromium/Firefox PASS; diagnostic header redaction `3879c0b` (diagnostic-only). Frozen fallback `e6a4316` preserved.
- **Open gates:** owner acceptance/merge/security certification/publication; publication-history blocker `19c3e8a`; R13; R19 backup/recovery; full WCAG/screen-reader; WebKit not exercised; live court not permitted; integration/remaining gates. No product code changed by this record; no push/merge/deploy/real data. Evidence: `../evidence/MYRA-L2-new-phase-MVP-audit-rehearsal-2026-12-02.md`.

## Status update — 2026-12-02 03:10 (requirement reconciliation; final employment PASS)

- **Requirement reconciliation recorded** (`docs/evidence/MVP-requirements-reconciliation-2026-12-02.md` at persistence `01f049c`), correcting over-broad "future" wording without changing any approved requirement: Nuance avatar/voice = subsequently approved bounded prototype (not five-feature; integration not approved); functional/model-backed Myra text = partially in-scope owner preference, not approved (explicit owner provider/consent/scope decision needed); document-informed legal guidance = OD-6 constraint approved, feature not approved; standalone F4 RAG required/complete synthetically, Myra RAG integration not approved; personalized action plans/guided onboarding = explicit future backlog; account deletion + backup/recovery = approved FR-04/NFR-05/R18/R19 requirements explicitly deferred to E1-S3, OPEN, required for full MVP/Dec-14 acceptance but not the private synthetic Thursday rehearsal.
- **F3 employment plain-language explanation (FR-12/FR-13, required):** final UI `4843b34` (parent `09f1dfb`) — Codex exact-commit **PASS** (full 1287/1287, Playwright 28/28, typecheck/build/publication 12/12/secrets, 100 targeted negation/date assertions, date provenance, integrated Chromium+Firefox rehearsal probes PASS); earlier `2a96c0d`/`0494404`/`09f1dfb` superseded; evidence at UI `9ba7b88`.
- **Thursday rehearsal candidate:** backend `4c60089` + UI `4843b34` per audit amendment/lead state; **runbook corrected at persistence `921cfe7`** — Candidate identity UI `4843b34` and final Codex PASS 1287/1287 verification bullets; prior `1605752`/`3879c0b`/`3654801` retained as history; no stale-table gap remains. Frozen fallback `e6a4316` untouched.
- **Remaining owner decisions:** provider-backed/functional Myra text/conversation; document-informed legal guidance; Myra RAG integration; integrated Nuance avatar/voice; E1-S3 account deletion/backup-recovery disposition. Open gates: owner acceptance/merge/security certification/publication; publication-history blocker `19c3e8a`; R13; R19; full WCAG/screen-reader; WebKit; live court/real legal source not approved; no push/merge/deploy/real data. Evidence: `../evidence/MYRA-L2-requirements-reconciliation-register-update-2026-12-02.md`.

## Status update — 2026-12-02 (Myra phase-1 local integration + E1-S3 backup rehearsal)

- **Local Myra controlled text + consent document guidance implemented:** server **`133b41e`** (builder full maintained **1133/1133**, API **899/899**); UI source **`b1309ca`**, UI docs **`29fe9bd`** (builder full **1304/1304**, dashboard Playwright **28/28**). **Final Codex targeted PASS** on exact UI `b1309ca` + server `133b41e`: Myra suite **17/17** UI, **15/15** server, typecheck PASS, integrated **Chromium + Firefox 159.0** probes PASS, no high/medium scope findings. **Full suites/build/publication/secrets were builder-run and were not independently rerun by the final Codex job; Claude review not run/claimed.** Not owner acceptance/merge/security certification.
- **Scope:** explicit per-account revocable consent; confirmed/corrected/manual-only context with labels; claim-gated synthetic legal citations; no consent = no document context; safe no-claim/unavailable fallbacks; no provider/model/network activation; bounded input/output; session/consent generation fail-closed; CSRF/Origin/loopback/auth/rate controls. `/myra` local text guidance is provider-independent; `/mira` remains a separate bounded Nuance prototype and is not part of this local text feature.
- **Provider investigation** (`docs/research/MYRA-provider-capability-cost-investigation-2026-12-02.md` at server `02b3782`): **no live call/spend in this phase**. V0-S1 evidence shows 10→9 credits for one owner rehearsal; **no price/credit conversion, plan, budget, invoice, terms or spend ceiling is established**. Existing local controls: 60 s cap, one session/attempt, no auto-start/reconnect. No spend monitoring/kill-switch; live provider test requires separate owner approval of plan/pricing/budget/terms/privacy/activation.
- **E1-S3 synthetic backup/restore rehearsal** (`docs/evidence/E1-S3-backup-recovery-synthetic-rehearsal-2026-12-02.md` at `66accb8`): temporary loopback server + synthetic account/case/PDF; full runtime snapshot/restore; restored login, case and PDF SHA-256 matched; missing-key readiness returned **503 fail-closed**; temp cleaned. **R19 remains OPEN**; no production backup/restore authorization, key custody/escrow, retention/versioning, monitoring or disaster runbook.
- **Account deletion remains OPEN.** Genuine owner policy decisions still required: (1) re-authentication/confirmation and/or grace period; (2) deletion scope and deletion receipt/audit retention; (3) backup interaction on account deletion/restore and backup retention/key custody; (4) immediate global session invalidation requirements and current-session logout UX; (5) any grace/undo recovery window and who may restore; (6) exact user disclosure of deletion/backup/retention and synthetic-account behavior. Account deletion/backup/recovery are required E1-S3 work, not future backlog.
- **Estimates vs Dec 14:** local synthetic Myra demo ready; provider-backed model/live avatar integration **16–30 h+** and requires separate activation/budget (not authorizable now); account deletion **12–20 h** after policy decisions; backup productization/key custody/restore authorization/monitoring **16–30 h**; cross-tab/initial-loading/out-of-order session race coverage **4–8 h**. A truthful full-MVP account-deletion/backup claim is **at risk** absent the owner policy decisions and independent verification.
- Frozen classroom fallback `e6a4316` and verified rehearsal candidate backend `4c60089`/UI `4843b34` are preserved. No real records, provider activation/spend, push, merge or deployment.

## Status update — 2026-12-02 (Myra phase 2 + E1-S3 policy approval; implementation blocked on contract/review)

- **Phase 2 started, policy-only:** Myra local phase-1 targeted **Codex PASS remains UI `b1309ca` + server `133b41e`** (Myra 17/17 UI, 15/15 server, typecheck, Chromium+Firefox probes, no high/medium findings). The unresolved Myra gaps — cross-tab consent revocation, in-flight responses, initial-load session changes, and out-of-order revalidation — remain **required work and are not accepted as complete**; TDD conditional acceptance (OD-27) requires independent Claude review and full independent Codex regression plus prospective RED→GREEN→REFACTOR onward.
- **E1-S3 scope now fully approved at policy level** (OD-29 deletion authentication/consequences/typed confirmation; OD-30 deletion scope/permission/session revocation; OD-31 encrypted 30-day backups/no-resurrection/access restrictions/expiration/failure detection; OD-32 global revocation/in-flight invalidation; OD-33 30-day recovery with deadline deletion/immediate option; OD-34 truthful disclosures). **Implementation is BLOCKED on a precise security contract + independent review per owner instruction; no contract exists yet and no implementation/verification is claimed.** Account deletion/recovery/backup are **required, not future backlog.**
- **Provider investigation continues synthetic/mock only:** no live activation, paid request, subscription, spend or Nuance plan/privacy/price validation; findings remain for separate owner approval (OD-28).
- **Dec 14 critical path:** E1-S3 implementation/verification is now on the critical path. Estimates: initial contract + independent review **4–8 h**; Myra race hardening **4–8 h**; account deletion/global revocation **12–20 h**; 30-day recovery state machine **8–16 h**; backup retention/no-resurrection/access controls **16–30 h**; privacy UI/completion evidence **8–16 h**. Full MVP/Dec-14 readiness is **at risk** absent contract, implementation, independent verification and owner acceptance; provider-backed live model/avatar is **not authorized**.
- Frozen classroom fallback `e6a4316` and verified rehearsal candidate backend `4c60089`/UI `4843b34` remain preserved. No code change, real records, provider calls, push, merge or deployment.

## Remaining high-level work

70–130 active hours depending on scope/parallelism. First secure vertical slice is the critical path: persistence → API → review UI → case context → employment journey → Myra grounding → verification.
