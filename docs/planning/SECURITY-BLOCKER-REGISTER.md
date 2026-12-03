# Security Blocker Register — 2026-11-30

## Open blockers before real-user access/public release

| ID | Blocker | Status | Required disposition |
|---|---|---|---|
| R13 | Upload validator's PDF.js worker runs outside the extraction Job Object; worker heap bounds are not total-memory containment. | OPEN | Owner approved synthetic-only uploads for capstone. Real/untrusted documents remain blocked. Full upload memory containment required before real users. |
| R12/R14/R16/R18/R19 | Recovery, span/version integrity, prompt-injection grounding, deletion residue, attachment/authorization controls | OPEN until persistence/API implementation and independent verification | Implement CP-P0..P7 controls; do not claim closure early |
| Process census | Codex's exact-run cleanup census had WMI access denied (2 unreadable candidates); no extraction child or listener was found by DeepSeek's final query. | RECORDED, conditional | Preserve limitation; do not claim exhaustive all-process census |
| Publication history | Reachable history contains a historical session-cookie marker at `19c3e8a`; no value disclosed. | OPEN | Owner decision required before push/publication/history change |
| Add-Type artifacts | Native tracked temp artifacts observed and cleaned in isolated test; exhaustive transient-write capture not established. | RESIDUAL | Preserve; no complete claim |
| Non-Windows containment | Fails closed; no containment implementation. | OPEN | Windows-only acceptance boundary |
| Minimum Node version | Independent runs used Node 26.13; minimum `>=22.13` not exercised. | OPEN coverage limitation | Add CI/verification on minimum version |
| Hostile-content test | T-B2-10 verifies successful extraction and safe options; does not instrument every possible side effect. | RESIDUAL | Preserve limitation; independent review noted low severity |

## Enforced boundary

- Synthetic fictional documents only.
- No real records, owner runtime content, external AI transmission, paid processing, push/merge/deployment/publication.
- No complete memory-containment claim for uploads.
- No guaranteed physical-erasure claim (OD-8).

## Update — 2026-11-30 late (continuous execution)

| ID | Blocker | Status | Required disposition |
|---|---|---|---|
| T-PS-6c (containment fixture classification) | Intermittent native-containment classification failure (launcher 13 vs expected 15) caused by the descendant fixture's malformed empty environment on Node 26.13.0/libuv 1.52.1; not a launcher defect and not a containment escape. | ENGINE LANE VERIFIED: test-only correction `6ede96e` independently verified by Claude failover at `4623466` (30/30 focused, 82/82 native, 969/969 full maintained suite). DASHBOARD RECONCILIATION OPEN: frozen checkpoint `e6a4316` lacks the correction, so its full-suite stability gate remains OPEN until a new UI-lane commit ports the fix and a clean independent full-suite run passes. | Preserve the 8,000 ms budget, Job Object limits, assertion 15 and the pinned launcher; no retries-to-pass or assertion weakening. Reconciliation may not amend or move `e6a4316`. |
| CP-P6 C6-1 (F-08 semantics conflict) | Contract §5.5/§5.7/A10 (startup/upgrade deletion) conflicts with OD-3/§17/§18 F-08 warn-before-destructive-delete; the implementation currently retains outdated rows unserved and records a notice instead of unconditional startup deletion. | OPEN — OWNER/CONTRACT DECISION REQUIRED; CP-P7 startup-reconcile wiring held; no unilateral resolution. | Choose warn-then-delete-on-explicit-action (with retention bound) or startup-delete-with-notice; amend contract/ADR-0006 if security-relevant; implement with prospective RED and independent verification. |
| CP-P6 C6-2 (acknowledgement/retention) | No HTTP acknowledgement route; `acknowledgeInvalidation` only stamps and retains outdated corrections/reviews; retention undefined. | OPEN — OWNER/CONTRACT DECISION REQUIRED (CP-P8 surface). | Define the acknowledgement route and deletion/retention semantics before claiming the full "until acknowledged" requirement. |
| CP-P6 C6-3/C6-4 coverage, LOW C6-5..C6-7 | Missing coverage for outdated-row serving/deletion, failed re-extraction, second restart, notice purge, reverted/corrected basis, byte bound with `incomplete`, integrity 503, generation/case/ready exclusions, A10/A12/A16 and T-X-4 hostile verbatim; stale notice `reviewLoss`/`new_version`; response serialization/decryption inefficiency; stale evidence pending-gates line and duplicate heading. | OPEN — corrections in progress; no gate bypass. | Add regression coverage/corrections with prospective RED where behavior changes; dated evidence amendment; do not overwrite history. |
| R23 (TDD process deviations) | CP-P5 and CP-P6 behavior was implemented before its tests; no prospective RED is claimed for those cycles. | OPEN — OWNER DISPOSITION REQUIRED (second consecutive deviation). | Owner decides disposition; all subsequent behavior changes must follow prospective RED/GREEN. |

All earlier blockers remain open, residual or conditionally recorded as above; this update did not weaken any security control, assertion or execution budget.

## Update — 2026-11-30 late — dashboard full-suite stability disposition

| ID | Blocker | Status | Required disposition |
|---|---|---|---|
| T-PS-6c / dashboard full-suite stability | The frozen dashboard checkpoint `e6a4316` carried the stale T-PS-6c native-containment fixture and failed the serialized full maintained suite at 1147/1148 in independent failover verification. | **CLOSED for remediated commit `acd3740`** (test-only fixture port from engine-verified `6ede96e`; sole parent `e6a4316`; launcher/pin/production code/assertions/8,000 ms budget unchanged; evidence commit `cb5f548`). Builder clean-serial full suite: 1148/1148, 75 files, exit 0. Independent clean-clone failover verification (Claude Code; **not Codex, not owner acceptance**): 1148/1148 exit 0 on first and only attempt (396.49 s), focused T-PS-6c 20/20, typecheck/build/check:publication/verify:secrets PASS, clean clone. **The exact frozen checkpoint `e6a4316` still lacks the fixture fix, so its own full-suite gate remains OPEN.** | Integration and full-suite evidence use `acd3740`; `e6a4316` remains the owner-conditional accepted UI checkpoint. **Codex exact-commit verification, security, publication-history, integration and owner-acceptance gates remain OPEN.** Do not broaden this closure. |

Historical failure record: the earlier independent failover run of `e6a4316` was 1147/1148 with the pre-existing unchanged T-PS-6c flake; that historical result is preserved and superseded only for the remediated commit `acd3740`. No control, assertion or execution budget was weakened, and no risk is closed by this disposition.

## Update — 2026-11-30 late — C6-1/C6-2/C6-8 owner decisions

| ID | Blockers now decided | Status | Required disposition |
|---|---|---|---|
| C6-1 F-08 semantics | Owner approved **Option A** (warn before destructive upgrade reprocessing; preserve originals; warn before deleting outdated extraction data/corrections; outdated information must not enter Myra context; explicit acknowledgement for early destructive reprocessing, subject to C6-2 retention). | **DECIDED — IMPLEMENTATION/VERIFICATION PENDING** | Update contract §5.5/§5.7/§9.4/§11/§15/§16 and ADR-0006 D4/addendum; obtain independent contract review and resolve findings before affected implementation. No gate closure. |
| C6-2 acknowledgement/retention | Owner approved **Option C** (controlled retention): outdated extraction data and corrections retained securely encrypted for a **maximum of 30 days**; persistent warning + clear deletion date; explicit acknowledgement/authorization for earlier reprocessing; automatic expiry after the disclosed period with advance notice; preserve originals; honor authorized user deletion without waiting for expiry; no charge for system-required upgrade reprocessing; **no physical-erasure claim** for encrypted DB/backup remnants. | **DECIDED — CONTRACT/INDEPENDENT REVIEW + IMPLEMENTATION PENDING** | Define and independently review acknowledgement API, authorization, retention enforcement, restart recovery, expiration behavior and warning semantics before implementation (CP-P8); add prospective RED acceptance tests; no weakened retention/security controls. |
| C6-8 TDD deviations | Owner approved **Option C** (conditional TDD exception) for CP-P5/CP-P6: permanently documented deviations; independent behavioral verification of affected functionality; existing implementation/evidence preserved; neither checkpoint retroactively TDD-compliant; prospective RED→GREEN→REFACTOR for all subsequent behavior changes; self-certification prohibited; further deviations escalated immediately. | **DECIDED — VERIFICATION/DISCIPLINE REQUIREMENT IN FORCE** | Independent behavioral verification of CP-P5/CP-P6-affected functionality remains required; subsequent behavior changes must show prospective RED; any further deviation is escalated. |

No security control, assertion or execution budget was weakened. Existing open blockers (R13, publication history, R12/R14/R16/R18/R19, Codex exact-commit verification, non-Windows/min-Node/process-census/recovery) remain unchanged and visible. Full checklist: `../evidence/MYRA-L2-owner-decisions-C6-1-C6-2-C6-8-2026-11-30.md`.

## Update — 2026-11-30 22:30 — C6-2 scheduling: owner Option B (deadline-compliant)

| ID | Status | Required disposition |
|---|---|---|
| C6-2 retention scheduling | **OWNER DECIDED — Option B deadline-compliant; contract correction + fresh independent (Codex) review pending** | Maximum 30-day retention preserved; **no planned 60-minute sweep allowance**. Implement deadline-compliant cleanup scheduling and independently verify it. Storage failures may prevent deletion indefinitely until recovery: affected data stays encrypted, inaccessible/never served, excluded from Myra context; capability degraded/disclosed; overdue deletion completes on recovery; **no maximum-retention compliance claim during an unresolved failure**; no physical-erasure claim. |
| F1/F2 + LOW L1–L5 + missing tests | **Contract/acceptance correction pending** | Remove planned overshoot/pending-disposition wording; state unbounded storage-failure retention honestly; sync acceptance A20/A10, CP-P9 ordering, ADR review target, CP-P10/CP-P7 cross-refs, §6.1 limiter-order exception; update prospective T-U-1..T-U-8/tests for deadline-compliant scheduling and storage-failure recovery. |
| Affected CP-P7/P8 | **HELD** | No affected implementation before the amended contract's fresh independent Codex review is resolved; prospective RED required thereafter. |

No security control, assertion or execution budget was weakened; no gate or risk is closed; R13/publication-history/exact-commit Codex gates remain OPEN. Evidence: `../evidence/MYRA-L2-owner-retention-optionB-2026-11-30.md`.

## Update — 2026-11-30 23:25 — C6-2 Option B contract approved by fresh Codex re-review

| ID | Status | Required disposition |
|---|---|---|
| C6-2 retention scheduling | **CONTRACT/ADR/ACCEPTANCE APPROVED** by fresh independent Codex exact-pair re-review PASS (`dc09128` + `1cfc46b`); **implementation/verification pending** | Implement deadline-compliant per-notice scheduling, storage-failure limitation/recovery, acknowledgement/warning/extract-409 controls with prospective RED and independent behavioral verification; no planned 60-minute allowance; no maximum-retention or bounded-recovery claim during unresolved storage failure; data encrypted/inaccessible/never served/excluded from Myra context; overdue deletion on recovery; no physical-erasure claim. |
| Affected CP-P7/P8 + CP-P6 re-derivation | **HOLD RELEASED for implementation** | Prospective RED→GREEN→REFACTOR; independent exact-commit verification still required per checkpoint; all security/publication/integration/owner gates remain OPEN. |

No security control, assertion or execution budget was weakened; no gate or risk is closed. Evidence: `../evidence/MYRA-L2-OptionB-contract-approval-2026-11-30.md`.

## Update — 2026-12-01 13:05 — Task-10 verified state

| ID / area | Status | Disposition |
|---|---|---|
| Dashboard full-suite stability (`acd3740`) | **CLOSED with clean-host Codex exact-commit PASS** (full 1148/1148, T-PS-6c 20/20, typecheck/build/publication/secrets PASS; UI evidence `4af65f5`). Frozen `e6a4316` own full-suite gate remains **OPEN** (its bytes still lack the fixture fix); historical 1147/1148 under contention and BLOCKED attempt preserved, not erased. | Integration/full-suite evidence uses `acd3740`; owner-conditional UI checkpoint remains `e6a4316`. Not owner acceptance/merge. |
| CP-P9 manual assertions | **VERIFIED** at `57e7427` (parent `5167a33`): Claude final review APPROVED (targeted 16/16, routes/config 73/73, typecheck) and Codex exact-commit PASS (full 1113/1113, API 879/879, N1 resolved via 50 assertions, typecheck/build/publication/secrets; evidence `91a0794`). Low findings L1–L3 and A17 coverage gaps preserved; I1 structural plaintext metadata may need owner confirmation if desired. | Implementation verification only; owner acceptance/merge/security/publication gates remain OPEN. |
| Spawned-server/HTTP race coverage | **BUILDER-ONLY** test additions at `8242881` (parent `91a0794`): spawned `main.ts` lock-held fail-closed/normal readiness, HTTP multi-generation/expiry ack. No independent verification of this test-only commit claimed; gaps: migration/reconcile-failure spawned startup, SIGTERM shutdown ordering, extraction-enabled spawned workflow. | Full T-U/HTTP race matrix and browser E2E remain partial/open. |
| OD-9 single-process lock | **IMPLEMENTED NOTE / NO OWNER AMENDMENT REQUIRED** for security intent or location: SQLite transactional lock file at `<dataDir>/extraction.lock.sqlite` with atomic stale recovery and no silent live-lock deletion (evidence `MYRA-L2-OD9-lock-implementation-2026-12-01.md` in `f9b031f`); plain-marker format not mandated unless owner intended that specific format; PID-reuse fail-closed limitation recorded. | Owner ratification only if plain-file format was intended; no gate weakened. |
| Publication history | **BLOCKED** (pre-existing reachable `19c3e8a` / `.probe-a7/out.txt` session-cookie finding; target commits zero findings). | No history rewrite/push; owner decision required before publication. |

No security control, assertion or execution budget was weakened; no gate or risk is closed; R13, R12/R14/R16/R18/R19, integration/publication/owner-acceptance gates remain OPEN. Evidence: `../evidence/MYRA-L2-Task10-checkpoint-register-update-2026-12-01.md`.

## Update — 2026-12-01 15:35 — Task-10 final / CP-P10

| ID / area | Status | Disposition |
|---|---|---|
| CP-P10 final UI commit (`40f465d`) Codex verification | **BLOCKED — Codex workspace out of credits** (independently reproduced: `codex exec` exit 1, "Your workspace is out of credits…"). **No Codex count/verdict; CP-P10 is not checkpoint-verified.** Codex login works but execution fails. | Owner must refill credits or explicitly authorize Claude failover as the independent-verification standard for CP-P10; Claude failover review APPROVED (targeted 253/253) and exact-commit Playwright 27/27 (34.1 s, clean clone) are recorded as **failover evidence, not Codex verification**. No PASS/acceptance claim. |
| CP-P10 remaining | **OPEN** | Real-backend UI/API end-to-end wiring (dashboard main uses synthetic preview), independent browser beyond Chromium, edit UI, confirmed-only reload/manual session-change cleanup; contract file absent from UI branch. |
| Dashboard stability (`acd3740`) | **CLOSED** by clean-host Codex exact-commit PASS (full 1148/1148, T-PS-6c 20/20, gates PASS; UI evidence `4af65f5`). Frozen `e6a4316` own gate remains OPEN. Historical failures preserved. | Integration/full-suite evidence uses `acd3740`; not owner acceptance/merge. |
| CP-P9 manual assertions | **VERIFIED** at `57e7427` (Claude APPROVED + Codex PASS full 1113/1113, API 879/879, N1 resolved; evidence `91a0794`). Low L1–L3/A17 and possible structural-metadata owner confirmation (I1) recorded. | Implementation verification only; security/publication/owner gates remain OPEN. |
| Spawned/HTTP race coverage | **BUILDER-ONLY** additions `8242881`/`b1b4f5e` (spawned lock-held/normal/unsupported-schema migration failure; HTTP multi-generation/expiry ack). No independent verification of test-only additions claimed. | Full T-U/HTTP matrix remains partial; no gate closure. |
| OD-9 lock | **IMPLEMENTED NOTE / NO OWNER AMENDMENT REQUIRED** for security intent/location unless plain-file format was specifically intended; PID-reuse fail-closed limitation preserved (evidence in `f9b031f`). | No gate weakened. |
| Publication history | **BLOCKED** (pre-existing `19c3e8a` / `.probe-a7/out.txt` session-cookie finding; target commits zero findings). | No history rewrite/push; owner decision required before publication. |

No security control, assertion or execution budget was weakened; no gate or risk is closed; R13, R12/R14/R16/R18/R19, integration/publication/owner-acceptance and exact-commit Codex gates remain OPEN. Evidence: `../evidence/MYRA-L2-Task10-final-checkpoint-2026-12-01.md`.

## Update — 2026-12-01 22:00 — CP-P10 final verification PASS

| ID / area | Status | Disposition |
|---|---|---|
| CP-P10 final UI snapshot | **INDEPENDENT-VERIFICATION GATE CLOSED** by Codex exact-commit **PASS** at `97f05b2` (parent app/test snapshot `6b9993b`, full 1264/1264; whitespace-only diagnostic fix reviewed) with UI evidence `74492df`; UI-R4..R9 all closed; independent Chromium and Firefox probes PASS (warningSeen, deletionDate, reviewRan, manualEntry, confirmedManualAssertion, no page errors, ports free). Builder synthetic E2E Chromium/Firefox PASS recorded separately. | This is not owner acceptance, merge approval or security certification; remaining gates OPEN. |
| Codex credits blocker | **RESOLVED** | Credits restored; harmless read-only `codex exec` re-confirmed exit 0 at this checkpoint; no credits blocker remains. |
| WebKit | **OPEN coverage** | Not installed/exercised; Chromium and Firefox are the verified engines. |
| Firefox verification conditions | **LIMITATION** | Independent Firefox run required verifier-sandbox `MOZ_DISABLE_CONTENT_SANDBOX`/GMP/crash-reporter flags; not application behavior and must not be generalized to a security claim. |
| Owner acceptance / merge / security certification / publication / integration | **OPEN** | Final UI snapshot is not owner acceptance; no push/merge/deploy/publication. |
| Publication history | **BLOCKED** (pre-existing `19c3e8a` / `.probe-a7/out.txt` finding; target commits zero findings) | No history rewrite/push; owner decision required before publication. |

No security control, assertion or execution budget was weakened; no risk is closed; dashboard/CP-P9/OD-9/spawned-coverage dispositions remain as previously recorded. Evidence: `../evidence/MYRA-L2-Task10-completion-CP-P10-2026-12-01.md`.

## Update — 2026-12-02 00:20 — new phase: audit, gap implementations, integrated rehearsal candidate

| Area | Status | Disposition |
|---|---|---|
| Approved-MVP coverage/integration audit | **RECORDED** (`MVP-feature-coverage-and-integration-audit-2026-12-02.md` at `fb47588`) | F1/F2/F3/F4/F5 synthetic readiness classified; future/open items explicit; **not owner acceptance or security certification**; Dec-14 five-feature synthetic acceptance still requires owner acceptance and full accessibility/recovery disclosures. |
| New gap implementations (court fictional fallback FR-21–26, employment draft FR-14/15, live privacy FR-04) | **IMPLEMENTED + CODEX-VERIFIED at `1605752`** (parent `8c5f1f8`; full 1278/1278, Playwright 28/28, typecheck/build/publication/secrets PASS; F1–F3 closed; court a11y verified; no scope creep/server changes) | Synthetic-only; no live court/provider/real records. Not a security certification. |
| Integrated synthetic rehearsal candidate (`4c60089` backend + `3879c0b` UI; app source `1605752`) | **CODEX FOCUSED PASS on probe `3654801` for Chromium and Firefox 159.0**; builder Chromium/Firefox PASS; diagnostic auth-header redaction at `3879c0b` (diagnostic-only) | Private synthetic rehearsal candidate only; **not owner acceptance/merge/publication**. Frozen fallback `e6a4316` preserved. |
| WebKit / full WCAG / screen-reader | **OPEN** | Chromium/Firefox are the verified engines; no whole-app WCAG/screen-reader audit; court a11y fix is scoped evidence only. |
| R13 upload-memory containment | **OPEN** | Real/untrusted document processing remains blocked. |
| R19 backup/recovery/account lifecycle | **OPEN** | E1-S3; no backup/restore rehearsal or account-deletion claim; live-only deletion disclosure required. |
| Live court access | **NOT PERMITTED / NOT IMPLEMENTED** | Fictional fallback + official manual lookup only; no paid/automated/live court access. |
| Owner acceptance / merge / security certification / publication / integration | **OPEN** | Final snapshot/candidate is not owner acceptance; no push/merge/deploy. |
| Publication history | **BLOCKED** (`19c3e8a` / `.probe-a7/out.txt`) | No history rewrite/push; owner decision required before publication. |

No security control, assertion or execution budget was weakened; no risk is closed. Evidence: `../evidence/MYRA-L2-new-phase-MVP-audit-rehearsal-2026-12-02.md`.

## Update — 2026-12-02 03:10 — requirement reconciliation and final employment verification

| Area | Status | Disposition |
|---|---|---|
| Requirement reconciliation | **RECORDED** (`MVP-requirements-reconciliation-2026-12-02.md` at `01f049c`) | Corrected classifications without changing approved requirements: Nuance avatar/voice subsequently approved bounded prototype (not five-feature; integration not approved); functional/model-backed Myra text not approved (owner provider/consent/scope decision required); OD-6 constraint approved but document-informed legal guidance feature not approved; standalone F4 RAG required/complete synthetically, Myra RAG integration not approved; F3 plain-language explanations required and now independently verified; personalized action plans/onboarding future backlog; account deletion + backup/recovery approved requirements deferred E1-S3 and OPEN. No security control weakened; no scope expansion authorized. |
| Plain-language employment explanation (F3/FR-12/FR-13) | **VERIFIED at UI `4843b34`** (parent `09f1dfb`): Codex exact-commit PASS (full 1287/1287, Playwright 28/28, typecheck/build/publication 12/12/secrets, 100 targeted negation/date assertions, date provenance, integrated Chromium+Firefox rehearsal probes PASS); earlier `2a96c0d`/`0494404`/`09f1dfb` superseded. | Synthetic UI verification only; not legal review/owner acceptance/publication; no deadline engine. |
| Rehearsal candidate | **backend `4c60089` + UI `4843b34`** (per audit amendment/lead state); runbook corrected at persistence `921cfe7` (Candidate identity UI `4843b34`; verification bullets final Codex PASS 1287/1287; prior `1605752`/`3879c0b`/`3654801` retained as history) | Earlier integrated probe `3654801` applies to the prior snapshot; no stale-table gap remains. Frozen fallback `e6a4316` untouched; candidate private/synthetic only, not owner acceptance. |
| Owner decisions required for scope expansion | **OPEN** | Provider-backed/functional Myra text/conversation; document-informed legal guidance; Myra RAG integration; integrated Nuance avatar/voice (provider terms/consent/scope). None authorized. |
| Account deletion / backup/recovery (FR-04/NFR-05/R18/R19) | **OPEN — approved requirements deferred to E1-S3** | Required for full MVP/Dec-14 acceptance evidence; NOT future backlog and not silently waived; not required for the private synthetic Thursday rehearsal. |
| Publication history | **BLOCKED** (`19c3e8a` / `.probe-a7/out.txt`) | No history rewrite/push; owner decision required before publication. |
| Owner acceptance/merge/security certification/publication/integration | **OPEN** | Final candidate is private/synthetic only and not owner acceptance; no push/merge/deploy. |

No security control, assertion or execution budget was weakened; no risk is closed. Evidence: `../evidence/MYRA-L2-requirements-reconciliation-register-update-2026-12-02.md`.

## Update — 2026-12-02 — Myra local controls, provider boundary and E1-S3 rehearsal

| Area | Status | Disposition |
|---|---|---|
| Myra local text/consent controls | **IMPLEMENTED + TARGETED CODEX-VERIFIED within scope** (server `133b41e`; UI `b1309ca`): per-account revocable consent; confirmed/corrected/manual-only context; claim-gated citations; no consent = no document context; safe no-claim/unavailable fallbacks; no provider/network; bounded input/output; session/consent generation fail-closed; CSRF/Origin/loopback/auth/rate controls. | Targeted PASS only (Myra 17/17 UI, 15/15 server, typecheck, Chromium+Firefox integrated probes, no high/medium findings); full suites/build/publication/secrets builder-run, not independently rerun; Claude review not run. Not owner acceptance/security certification. |
| Provider-backed model / live avatar voice | **NOT ACTIVATED** | Requires separate owner approval for plan/pricing, spend cap, provider controls, terms/privacy and explicit bounded live activation. No cost estimate or spend claim established; local/mocks only. |
| E1-S3 synthetic backup/restore | **SYNTHETIC REHEARSAL ONLY** (`66accb8`) | Restored login/case/PDF SHA matched; missing-key readiness 503 fail-closed; temp cleaned. **R19 remains OPEN**; no production backup, restore authorization, key custody/escrow, retention/versioning, monitoring or disaster runbook. |
| Account deletion/backup policy | **OPEN — OWNER POLICY DECISIONS REQUIRED** | Reauth/grace; deletion scope/audit; backups-on-deletion/restore; global session invalidation/UX; undo/recovery; user disclosure. Required E1-S3 work, not future backlog. |
| Existing blockers | **OPEN** | R12/R14/R16/R18/R19; R13; publication-history `19c3e8a`; owner acceptance/merge/security certification/publication. R19 is not closed by the synthetic rehearsal; deletion residue, restore authorization and key custody unresolved. |
| Missing verification coverage | **OPEN** | Cross-tab revoke/in-flight responses; initial-loading races; overlapping/out-of-order session revalidation; full WCAG/screen-reader; WebKit. |

No security control, assertion or execution budget was weakened; no risk is closed. Initial Myra scaffolds implemented before behavior tests remain an escalated owner-disposition item (TDD-MYRA-1), not a TDD-compliant claim. Evidence: `../evidence/MYRA-L2-owner-authorization-register-update-2026-12-02.md`.

## Update — 2026-12-02 — Myra phase 2 / E1-S3 policy decisions

| Area | Status | Disposition |
|---|---|---|
| E1-S3 policy | **APPROVED (policy only; implementation NOT started)** | OD-29..OD-34 approve deletion authentication/scope, encrypted 30-day backup expiration/no-resurrection/access restrictions, global revocation, 30-day recovery state machine, and truthful disclosures. Implementation is BLOCKED pending a precise security contract and independent review; no contract exists yet. |
| R18/R19 backup/recovery | **OPEN until implementation + independent verification** | Backup retention/no-resurrection enforcement, access control, key custody, restore authorization, expiration failure detection and deletion residue all remain unresolved. Synthetic rehearsal `66accb8` does not close R19. |
| Myra race coverage | **OPEN — required work, not accepted complete** | Cross-tab consent revocation, in-flight responses, initial-load session changes and out-of-order session revalidation remain unresolved; TDD-MYRA-1 conditional acceptance (OD-27) does not close them and requires independent Claude review + full independent Codex regression. |
| Provider/model/live voice | **NOT ACTIVATED** | No live activation, paid requests, subscriptions or spending authorized; provider investigation continues mocks/synthetic only (OD-28). |
| Existing blockers | **OPEN** | R12/R14/R16/R18/R19, R13, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication. |

No security control, assertion or execution budget was weakened; no risk is closed; no implementation or verification is claimed. Evidence: `../evidence/MYRA-L2-owner-phase2-e1s3-authorization-2026-12-02.md`.

## Update — 2026-12-02 — E1-S3 contract review decisions and Myra race hardening

| Area | Status | Disposition |
|---|---|---|
| E1-S3 contract | **REVISION UNDER INDEPENDENT RE-REVIEW; IMPLEMENTATION BLOCKED** | Contract revision `9a561fa` resolves Codex F01–F12 technical findings and isolates owner decisions; HEAD `42781f4` §14 records owner resolutions O-1..O-4 as OD-35..OD-38 (conditional tombstone retention, separate key custody/owner principal, client-generated recovery secret, owner-authorized manual backups with manual assertions excluded). Contract remains a proposal; **independent contract re-review is the next gate before any E1-S3 code.** No implementation/verification claimed. |
| R18/R19 backup/recovery | **OPEN** | Retention/no-resurrection enforcement, access control, key custody, restore authorization, expiration failure detection and deletion residue remain unresolved; no E1-S3 code exists. |
| Myra races (OD-27) | **PARTIALLY ADDRESSED — BUILDER ONLY** | Race-hardening commit `0a47f33` (builder full UI 1307/1307, Playwright 28/28, probes PASS) addresses cross-tab revocation, initial-load session changes and out-of-order revalidation, but **full independent Codex regression and independent Claude review are still required**; remaining edge interleavings and real multi-tab behavior not covered. OD-27 is not satisfied. |
| Provider/model/live voice | **NOT ACTIVATED** | Mocks/investigation only; no live activation, paid request, subscription or spend (OD-28). |
| Existing blockers | **OPEN** | R12/R14/R16/R18/R19, R13, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication. |

No security control, assertion or execution budget was weakened; no risk is closed; no E1-S3 implementation or verification is claimed. Evidence: `../evidence/MYRA-L2-owner-e1s3-contract-decisions-2026-12-02.md`.

## Update — 2026-12-02 — owner priority reset (Myra first; E1-S3 paused)

| Area | Status | Disposition |
|---|---|---|
| Myra OD-27 | **NOT SATISFIED — INDEPENDENT REGRESSION REQUIRED** | Codex full regression on UI `0a47f33`/server `133b41e` returned CHANGES_REQUIRED F1–F5 with full-suite/browser environment BLOCKED. Builder fixes at UI `c03f190` (Myra 22/22 page + 3/3 client, full UI 1312/1312, Playwright 28/28, probes PASS) are not independently re-verified. Claude review in progress — not claimed. Fresh full independent Codex regression required. |
| E1-S3 | **PAUSED — SAFE CHECKPOINT PRESERVED; STILL A REQUIRED MVP ITEM** | Approved lifecycle contract `41b81f7` preserved (independent Codex PASS at `a804423`); checkpoint `1226e74` preserves recovery-secret utility + global session revocation (focused 13/13, typecheck/build/publication/secrets; no full or independent verification). No E1-S3 code beyond the utility. R18/R19 remain OPEN; no implementation/verification claim. |
| Provider/model/live voice | **NOT ACTIVATED** | No live activation, paid request, subscription or spend; mocks/synthetic only. |
| Existing blockers | **OPEN** | R12/R14/R16/R18/R19, R13, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication. |

No security control, assertion or execution budget was weakened; no risk is closed; no verification beyond the cited builder-focused checkpoint is claimed. Evidence: `../evidence/MYRA-L2-priority-reset-checkpoint-2026-12-02.md`.

## Update — 2026-12-02 — OD-27 verification closure status

| Condition | Status | Disposition |
|---|---|---|
| OD-27 independent Claude review | **SATISFIED — APPROVED** | Claude Code `claude-opus-5.5`, exact UI `c03f190` + server `133b41e`, read-only/no edits, targeted Myra **25/25**; low **C1** (UI busy/consent consistency window; server re-checks consent, no disclosure) remains LOW/unclosed; C2/C3 informational. Claude did not run full suite/Playwright/build/probes/server tests; no full-regression claim. Evidence `bda8d1a`/`01cfb8a`. |
| OD-27 full independent Codex regression | **NOT SATISFIED — BLOCKED BY VERIFIER ENVIRONMENT** | Actual independent results: UI full **1312/1312**, Myra **25/25**, F1–F5 diagnostics **5/5**, Chromium integrated probe PASS; 28 Playwright cases reported passing but teardown stalled (no dashboard PASS claimed); Firefox target crashed; server full/API stalled (earlier API 898/899 with only the disposable directory-name failure; config 8/8). No aggregate Codex PASS; remaining work is environment stabilization + fresh full pass, not a new Myra finding. Evidence `b0ed793`. |
| E1-S3 | **PAUSED — CHECKPOINT/CONTRACT PRESERVED** | Checkpoint `1226e74` (recovery utility + session revocation; focused 13/13, gates PASS; no full/independent verification) and approved contract `41b81f7` preserved; no code beyond utility. R18/R19 and all existing security/publication/accessibility/owner gates remain OPEN. |
| Provider/model/live voice | **NOT ACTIVATED** | No live activation, paid request, subscription or spend. |

No security control, assertion or execution budget was weakened; no risk is closed; no gate is closed; no owner acceptance/merge/provider spend is claimed. Evidence: `../evidence/MYRA-L2-priority-reset-checkpoint-2026-12-02.md` and `../evidence/MYRA-L2-OD27-verification-2026-12-02.md` (commit `b0ed793`).

## Update — 2026-12-02 — OD-27 browser gate PASS; full regression still unsatisfied

| Area | Status | Disposition |
|---|---|---|
| Independent Codex browser probes | **PASS — Chromium 159.0 + Firefox 159.0** | Exact UI `c03f190`/server `133b41e`; Myra consent/guidance/revoke flags true, no page errors. Required documented verifier flags: clone-local browser cache, `MOZ_DISABLE_CONTENT_SANDBOX/GMP/GPU=1`, `MOZ_CRASHREPORTER_DISABLE=1`, `MOZ_HEADLESS=1`, `LIBGL_ALWAYS_SOFTWARE=1`. Earlier Firefox crash was environmental; no application source changed. |
| Independent targeted suites | **PASS** | Myra targeted **25/25**, server Myra **15/15**, server typecheck PASS; exact UI full **1312/1312** previously independently passed. |
| Full independent Codex regression | **NOT SATISFIED** | Dashboard Playwright all 28 cases reported passing but runner teardown stalled with non-zero aggregate exit (no dashboard PASS claimed); full server/API execution incomplete. **OD-27 remains unsatisfied; C1 LOW/unclosed.** No closure claim. |
| E1-S3 | **PAUSED — CHECKPOINT/CONTRACT PRESERVED** | Checkpoint `1226e74` and approved contract `41b81f7` preserved; no E1-S3 code beyond recovery utility/session revocation; no implementation/verification claim. |
| Provider/model/live voice | **NOT ACTIVATED** | No live activation, paid request, subscription or spend. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed. Evidence: `../evidence/MYRA-L2-priority-reset-checkpoint-2026-12-02.md`; UI evidence `8529dd1` / prior `b0ed793` (`docs/evidence/MYRA-L2-OD27-verification-2026-12-02.md`).

## Update — 2026-12-02 — OD-27 dashboard harness PASS; UI/browser scope satisfied, overall pending owner decision

| Area | Status | Disposition |
|---|---|---|
| Independent Codex dashboard harness | **PASS** | Exact UI `c03f190`/server `133b41e`: dashboard Playwright **28/28 exit 0** (verification-only config, externally started Vite, no managed webServer teardown); Chromium+Firefox integrated Myra probes PASS; Myra **25/25**; server Myra **15/15**; typecheck PASS; prior independent UI full **1312/1312** carried. Evidence UI `c2fef8b`. |
| OD-27 UI/browser scope | **SATISFIED** | Fresh independent Codex evidence on exact commits. |
| OD-27 overall | **UNSATISFIED — OWNER DECISION REQUIRED** | Server full maintained/API still blocked (sharded attempt stalled after Vitest banner with zero test count; no full server/API PASS claimed). Owner must decide whether UI/browser full + server-targeted evidence suffices or a clean server full/API run is required. C1 remains LOW/unclosed. Do not claim closure. |
| E1-S3 | **PAUSED — CHECKPOINT/CONTRACT PRESERVED** | Checkpoint `1226e74` and approved contract `41b81f7` preserved; no E1-S3 code beyond recovery utility/session revocation; no implementation/verification claim. |
| Provider/model/live voice | **NOT ACTIVATED** | No live activation, paid request, subscription or spend. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed; no owner acceptance/merge/provider spend is claimed. Evidence: `../evidence/MYRA-L2-priority-reset-checkpoint-2026-12-02.md`; UI `c2fef8b` / `8529dd1` / prior `b0ed793` (`docs/evidence/MYRA-L2-OD27-verification-2026-12-02.md`).

## Update — 2026-12-02 — OD-27 verification conditions SATISFIED

| Area | Status | Disposition |
|---|---|---|
| OD-27 verification conditions | **SATISFIED** | Claude independent review APPROVED exact UI `c03f190`/server `133b41e` (targeted Myra 25/25; C1 LOW, C2/C3 info). Full independent Codex server regression PASS (full 1133/1133, 76 files, exit 0; API 899/899, 56 files, exit 0; typecheck/build/publication 12/12/secrets PASS). Independent Codex UI full 1312/1312, dashboard harness 28/28 exit 0, Chromium+Firefox probes PASS, Myra 25/25, server Myra 15/15. Initial TDD deviation permanently documented; race gaps closed with prospective RED; no retroactive TDD claim. |
| C1 (LOW) | **UNCLOSED** | UI consistency during consent revalidation (busy can be false with old consent value; server re-checks consent and returns no document context → no disclosure). Follow-up remains open. |
| Owner acceptance / merge / security certification / publication | **OPEN** | Verification conditions satisfied only; this is not owner acceptance, merge, security certification or publication approval. No provider activation/spend/live voice/real data/push. |
| E1-S3 | **PAUSED — CHECKPOINT/CONTRACT PRESERVED** | Checkpoint `1226e74` and approved contract `41b81f7` preserved; E1-S3 remains an outstanding MVP requirement, not abandoned; no E1-S3 code beyond recovery utility/session revocation. |
| Other gates | **OPEN** | R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security and owner gates. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed; no owner acceptance/merge/provider spend is claimed. Evidence: `../evidence/MYRA-L2-priority-reset-checkpoint-2026-12-02.md`; UI `a008952` (`docs/evidence/MYRA-L2-OD27-verification-2026-12-02.md`).

## Update — 2026-12-02 — owner resumes development

| Area | Status | Disposition |
|---|---|---|
| Myra verification / C1 | **OD-39: verification accepted; C1 authorized but NOT implemented** | OD-27 accepted as satisfied based on reported independent verification; prior evidence preserved. C1 LOW remains unclosed until corrected with the simplest safe implementation + prospective behavioral TDD, then focused independent verification/regression. No implementation claim. |
| Provider investigation | **OD-40: investigation only** | Authorized provider investigation + provider-independent prep; recommendations on capabilities/avatar-voice/subscription coverage/pricing/usage/privacy/spending controls/integration complexity. **No purchases/paid requests/live activation/unauthorized transmission/spend.** |
| E1-S3 | **OD-41: staged implementation authorized, NOT started** | Under contract `41b81f7` from checkpoint `1226e74`: account deletion/global session revocation → secure recovery → encrypted backups/no-resurrection → independent security verification. No silent deferrals/scope reductions; privacy preserved. R18/R19 remain OPEN until implemented and independently verified. |
| Parallel lanes / demo readiness | **OD-42/OD-43 recorded** | DeepSeek E1-S3 backend; Claude C1/UI; Codex independent verification; conversational Myra after separate provider activation, Nuance avatar/voice after intelligence established; one writer/component and one heavyweight workload. Preserve `4c60089`/`4843b34`/`e6a4316`; Dec 3/Dec 4/Dec 14 not jeopardized. |
| Existing blockers | **OPEN** | R12/R14/R16/R18/R19, R13, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed; no implementation, provider spend or owner acceptance is claimed. Evidence: `../evidence/MYRA-L2-owner-resume-authorization-2026-12-02.md`.

## Update — 2026-12-02 — resume progress: C1 closed, provider recommendation, E1-S3 stage 1 backend

| Area | Status | Disposition |
|---|---|---|
| C1 (LOW) | **CLOSED for authorized implementation — independently verified** | Claude test-first fix `ac6151b` + strengthened test `dddbadc`; independent Codex PASS exact `dddbadc` (Myra 27/27, focused C1 2/2, typecheck). Full UI 1314/1314, dashboard 28/28 and Chromium/Firefox probes carried from unchanged source `ac6151b` (not rerun in focused verification). Not owner acceptance/merge/security/publication. |
| Provider recommendation | **RECORDED — no activation/spend** | `docs/research/MYRA-provider-recommendation-2026-12-02.md` at `35394f1`: Nuance terms/AUP prohibit professional legal advice and sensitive/other-person data; broad recording/biometric/training; no public pricing; generic avatar/voice presentation only. Text-only provider-independent adapter recommended first; Claude Haiku 5.5 public list $0.10/M input/$0.50/M output, OpenAI GPT-5 mini $0.25/$2 fallback (deprecated) / GPT-6.1 Terra $1/$5; ~$2 per 1,000 8-turn Haiku conversations vs ~$6.40 GPT-5 mini. No API subscription/credit coverage determined; no live request/purchase/spend. Avatar/voice must not receive case/legal data under current Nuance terms. |
| E1-S3 stage 1 backend | **BUILDER CHECKPOINT — NOT COMPLETE, NOT INDEPENDENTLY VERIFIED** | `b81b0db` (parent `242650e`): lifecycle store, deletion service, purge, reauth/deletion HTTP routes, lifecycle auth guard, global session/Myra revocation. Builder full server 1155/1155, API 921/921, typecheck/build/publication/audit/secrets PASS. Backend only; no UI, recovery endpoint, encrypted backup/no-resurrection or independent verification; route scaffold TDD deviation disclosed. R18/R19 OPEN; no security closure. |
| Open gates | **OPEN** | R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed. Evidence: `../evidence/MYRA-L2-resume-progress-2026-12-02.md`.

## Update — 2026-12-02 — E1-S3 stage 1 independent verification; remaining stages and avatar decision

| Area | Status | Disposition |
|---|---|---|
| E1-S3 stage 1 checkpoint | **INDEPENDENTLY VERIFIED — BACKEND ONLY** | Exact `a0b94ae`: Codex PASS, targeted 37/37, typecheck; full server 1162/1162, API 928/928; one initial overlapping-run failure preserved (sequential reduced-concurrency reruns passed, no assertion/timeout change); **S1-01..S1-06 VERIFIED FIXED**; no new HIGH/MEDIUM. **Not full E1-S3:** recovery endpoints/encrypted recovery identity, encrypted backups/no-resurrection/retention ledger, privacy UI, epoch/CAS late writes and runtime browser purge rehearsal remain incomplete. R18/R19 OPEN. |
| TDD | **PARTIAL/DISCLOSED** | HTTP route scaffold implemented before route tests — not claimed as prospective RED; lifecycle/purge/service tests prospective. Do not claim all E1-S3 work TDD-compliant. |
| C1 | **CLOSED for authorized implementation** | Independently PASS at exact `dddbadc` (already recorded); not owner acceptance/merge/security/publication. |
| Provider/Nuance avatar | **NO ACTIVATION/SPEND; OWNER/ARCHITECTURE DECISION OPEN** | Nuance terms/AUP prohibit professional legal advice and sensitive/other-person data; avatar/voice must not receive case/legal information; no public pricing. Text-only provider-independent adapter recommended first (Haiku 5.5 public list $0.10/$0.50 per MTok primary; GPT-5 mini $0.25/$2 fallback deprecated; GPT-6.1 Terra $1/$5); no subscription coverage determined; no live activation/purchase/spend. Owner must choose generic non-case avatar only or replace/seek written Nuance terms. |
| Remaining estimates | **PLANNING APPROXIMATIONS** | Recovery ~20–32 h; backups/no-resurrection ~30–50 h; UI/privacy ~8–16 h; epoch/CAS ~8–16 h; independent verification ~12–20 h; Myra provider-backed text ~24–46 h + separate activation. |
| Open gates | **OPEN** | R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed. Evidence: `../evidence/MYRA-L2-resume-progress-2026-12-02.md` (addendum) and `../evidence/E1-S3-stage1-deletion-global-revocation-2026-12-02.md` at `a0b94ae`.

## Update — 2026-12-03 — E1-S3 stage 2 recovery backend independently verified (PASS with limitations)

| Area | Status | Disposition |
|---|---|---|
| Stage 2 recovery backend | **INDEPENDENTLY VERIFIED — PASS WITH LIMITATIONS** | Exact server `8ddc258` (parent `e8c28e0`; evidence `3e5c9a8`): targeted 44/44, typecheck; full server 1173/1173, API 939/939 (sequential reduced-concurrency reruns; initial overlapping failures preserved); **S2-01..S2-09 RESOLVED**; no new HIGH/MEDIUM in verified scope. Revocation marker + generation/deletion-request/verifier CAS; account enable; fresh session/CSRF; recovery verify API with hash-only secret, deadline, generic failures, throttle, concurrent-winner preservation, rollback, post-login provenance. |
| Limitations | **OPEN** | Duplicate-marker direct committed regression absent (independently probed); immediate-deletion probe reaches purge hook, not full encrypted-file erasure through production startup; no UI/deadline sweep/encrypted recovery identity/control store, backups/no-resurrection/ledger, epoch/CAS or anti-enumeration timing. **Full E1-S3 not certified; R18/R19 OPEN.** |
| Remaining sequence | **PENDING** | Encrypted backups/no-resurrection/retention ledger/key custody → 30-day deadline sweep/encrypted recovery identity/control store/UI-privacy → epoch/CAS late-write enforcement → independent verification. Provider/Nuance/C1 already recorded; no provider activation/spend; avatar owner/architecture decision open. |
| Open gates | **OPEN** | R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed. Evidence: `../evidence/E1-S3-stage2-recovery-backend-2026-12-02.md` at `3e5c9a8`; `../evidence/MYRA-L2-resume-progress-2026-12-02.md` (addendum).

## Update — 2026-12-03 — Myra provider strategy approvals and boundaries

| Area | Status | Disposition |
|---|---|---|
| Avatar/voice strategy (OD-44) | **INVESTIGATION ONLY — NO VENDOR CONTACT/ACTIVATION** | Preserve visual identity/voice/personality where possible; investigate Nuance written commercial terms for legal-information use; independently verify reported legal/privacy restrictions; evaluate alternative avatar providers as contingency; continue conversational intelligence independently. No avatar replacement, vendor contact, activation or case-information transmission without separate authorization. |
| Text-provider verification (OD-45) | **VERIFICATION/PREP ONLY — RECOMMENDATION PENDING** | Independently verify Anthropic/OpenAI and compare current non-deprecated models on conversation quality, RAG/structured responses, pricing/availability, API privacy/retention/training, legal-information AUP, latency/reliability, enforceable spending controls, subscription/API credits and integration complexity; recommend one provider+model; continue provider-independent mocked implementation; preserve the twelve previously approved conversational design decisions. |
| Testing budget (OD-46) | **$5 CEILING APPROVED — NOT AN ACTIVATION AUTHORIZATION** | Initial text-only trial ceiling $5 total; no auto-replenishment, uncontrolled retries, duplicate paid requests or unauthorized charges; enforceable safeguards must be verified before activation, distinguishing provider usage limits from hard spend caps. No purchases/deposits/live requests/activation; avatar/voice expenses separate. |
| Provider privacy (OD-47) | **SYNTHETIC ONLY — PRIVACY REVIEW REQUIRED** | Verify API privacy/retention/training/AUP; never transmit real personal information/legal records/credentials/raw documents; separate privacy/security review before real users; preserve consent/session isolation, confirmed-context boundaries, citation validation, uncertainty and safe fallback. |
| E1-S3 continuation (OD-48) | **STAGE 2 CONTINUES; STAGE 1 PRESERVED** | Continue stage 2 recovery under approved contract; preserve stage 1 `a0b94ae` and evidence; no silent deferrals; R18/R19 OPEN; no full E1-S3 certification. |
| C1/OD-27 | **ACCEPTED COMPLETED per reported verification — do not repeat** | Prior independent evidence preserved. |
| Open gates | **OPEN** | R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed. **No provider/vendor contact, activation, purchase, deposit, paid request, spend or case-information transmission is authorized or claimed.** Evidence: `../evidence/MYRA-provider-strategy-owner-authorization-2026-12-03.md`.

## Update — 2026-12-03 — provider verification/recommendation and mocked adapter

| Area | Status | Disposition |
|---|---|---|
| Text-provider recommendation | **DOCUMENTED — ACTIVATION/PROCUREMENT PENDING OWNER APPROVAL** | Claude Haiku 5.5 (`claude-haiku-5-5`) primary, OpenAI GPT-6 Luna (`gpt-6-luna`) fallback; both current Latest, $0.10/1M input + $0.50/1M output (≤100k Claude prompt; ≤272k OpenAI short context); official sources. No provider account/credits/Console accessed; subscription/API-credit coverage unknown and not assumed. |
| Privacy/legal AUP | **CONSTRAINT RECORDED** | Anthropic commercial no training on Customer Content; OpenAI API no training by default, abuse logs up to 30 days, ZDR/MAM by approval. Both AUPs prohibit tailored/licensed advice without human professional involvement; general legal information only → Myra must remain general-information/document-comprehension, no tailored legal advice. |
| $5 trial safeguards | **PLANNED — NOT ACTIVATED** | ~$0.0024/8-turn Haiku conversation (12k input/2.4k output); cap 1,000 conversations (~$2.40), $4.50 soft/$5 hard; max 8 turns, 1,200 input/400 output per call, 1 concurrent, no auto-retry/duplicates, auto-reload off; usage limits are not hard spend caps; OpenAI $5 prepaid minimum, Anthropic minimum unverified. No purchase/deposit/activation/spend. |
| Nuance/avatar | **VERIFIED RESTRICTIVE — GENERIC NON-CASE ONLY** | Terms/AUP prohibit professional/situation-specific advice, sensitive personal and other-person data; broad training/recording; no written commercial terms found; no vendor contact authorized. Alternative providers documented as contingency only; none preserve Mira identity without rights. Avatar strategy remains an owner decision. |
| Provider-independent adapter | **MOCK MODULE ONLY — NOT WIRED/INDEPENDENTLY VERIFIED** | `conversationOrchestrator`/`conversationProvider`, 5/5 tests, consent-gated facts, bounded history, supported-citation filtering, timeout/error/empty safe fallback, no network. No provider SDK/key/activation/spend. |
| E1-S3 stage 2 / C1 / OD-27 | **UNCHANGED** | Stage 2 backend PASS with limitations at `8ddc258`; C1/OD-27 accepted; R18/R19 OPEN; full E1-S3 not certified. |
| Open gates | **OPEN** | R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed. **No provider/vendor contact, activation, purchase, deposit, paid request, spend or case-information transmission occurred or is authorized.** Evidence: `../evidence/MYRA-provider-strategy-owner-authorization-2026-12-03.md` (new section).

## Update — 2026-12-03 — E1-S3 stage 2 recovery deadline sweep; EXP-05 open

| Area | Status | Disposition |
|---|---|---|
| Deadline-sweep backend | **BUILDER CHECKPOINT — PARTIALLY INDEPENDENTLY REVIEWED** | `8e1b4ef` implementation (prospective TDD): expiry CAS/list-purge work; expiry service claims, revokes sessions/Myra/pending work, purges, marks deleted; retries in-progress deletions; startup sweep + 60 s interval. Corrections `c10115f`+`6c517fe`: discoveryFailed, persisted last_purge_attempt_at rotation, resumable partial purge, verifier/marker clearing, legacy deleted-tombstone scrub, record attempts before expiry claim (RV-01). |
| EXP findings | **EXP-05 HIGH REMAINS OPEN** | Codex: EXP-02/EXP-04 RESOLVED; EXP-03 partially resolved; RV-01/RV-02 corrected; **EXP-05 HIGH remains open — raw owner tombstones and no independently reviewed HMAC control-record/retention ledger**. Independent re-verification of RV fixes pending. |
| Builder verification | **BUILDER ONLY** | Full server 1190/1190, API 956/956, targeted account 48/48, typecheck/build/publication/audit/secrets PASS. No independent PASS claimed for pending re-verification. |
| Outstanding E1-S3 | **OPEN** | Recovery UI, encrypted recovery identity/control store, encrypted backups/no-resurrection/retention ledger/key custody, epoch/CAS late-write enforcement, anti-enumeration timing remain incomplete. R18/R19 OPEN; full E1-S3 not certified. |
| Provider/orchestrator | **UNCHANGED** | Mocked orchestrator `90fd87d` (5/5 tests, not wired); provider recommendation `90fd87d`/`4467ebf` registered; no activation/spend. Preserved `4c60089`/`4843b34`/`e6a4316`. |
| Open gates | **OPEN** | R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed; EXP-05 remains a HIGH open finding. Evidence: `../evidence/E1-S3-stage2-recovery-expiry-sweep-2026-12-03.md` at `6c517fe`; `../evidence/MYRA-L2-resume-progress-2026-12-02.md` (addendum).

## Update — 2026-12-03 — Myra conversation route checkpoint; E1-S3 sweep status

| Area | Status | Disposition |
|---|---|---|
| Myra conversation route | **MOCKED MODULE/ROUTE CHECKPOINT — NOT INDEPENDENTLY VERIFIED** | `d67ebc6`: `POST /api/myra/conversation` reuses existing auth/loopback/Origin/CSRF/rate-limit/no-store; consent-gated confirmed context; approved synthetic legal citations; bounded history 8 turns/1,000 chars; deterministic mock provider only (no network/live provider); safe provider-failure fallback; malformed/unknown/no-provider paths covered. Myra 24/24, full server 1194/1194, API 960/960, typecheck/build/publication/audit/secrets PASS. No UI/streaming/session persistence; no provider activation/spend. |
| E1-S3 expiry sweep | **PARTIALLY INDEPENDENTLY REVIEWED — EXP-05 HIGH OPEN** | EXP-02/EXP-04 RESOLVED; EXP-03 partial; RV-01/RV-02 corrected but not independently re-verified; **EXP-05 HIGH remains OPEN** (raw owner tombstones/no approved HMAC control-record retention ledger/key custody). Builder after RV: full 1190/1190, API 956/956, targeted 48/48. R18/R19 OPEN; full E1-S3 not certified. |
| C1/OD-27 | **ACCEPTED COMPLETED per prior reported verification** | Not re-run here; evidence preserved. |
| Provider recommendation/orchestrator | **PREVIOUSLY REGISTERED — NO ACTIVATION/SPEND** | `90fd87d`/`4467ebf` already recorded; mocked only. Preserved `4c60089`/`4843b34`/`e6a4316`. |
| Open gates | **OPEN** | R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed; EXP-05 remains a HIGH open finding. Evidence: `../evidence/MYRA-provider-independent-conversation-orchestrator-2026-12-03.md` at `d67ebc6`; `../evidence/MYRA-L2-resume-progress-2026-12-02.md` (addendum).

## Update — 2026-12-03 — deletion ledger/key custody; EXP-05 status; full-suite stability

| Area | Status | Disposition |
|---|---|---|
| Deletion ledger/key custody | **BUILDER CHECKPOINT — NOT INDEPENDENTLY VERIFIED** | `412d7a9`: append-only HMAC-SHA-256 pseudonymous ledger; separate 32-byte ledger key file in private key dir with fail-closed loading; main disables deletion/recovery/expiry if ledger unavailable; deletion records before revocation/after purge; recovery records active; expiry records deleting/deleted. Targeted account/Myra 77/77, typecheck/build/publication PASS. |
| EXP-05 | **OPEN/HIGH** | Raw `account_lifecycle` tombstone still retains the owner id; restore-time ledger suppression/no-resurrection not implemented; ledger backup exclusion, key rotation/loss procedure and independent security review pending. Full E1-S3 not certified. |
| Full-suite stability | **NOT PASS — ENVIRONMENTAL/STABILITY BLOCKER** | Full-suite attempt interrupted after an existing PDF upload-validation test hung ~6.8 h (24,588,485 ms) despite configured timeout; no assertion/timeout changed. Full/API suites not claimed; targeted suites only. |
| Preserved / gates | **OPEN** | Preserved `4c60089`/`4843b34`/`e6a4316`; R18/R19 OPEN; no provider/spend/push/merge; R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification and owner acceptance/merge/publication remain OPEN. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed; EXP-05 remains HIGH/open. Evidence: `../evidence/E1-S3-stage2-deletion-ledger-key-custody-2026-12-03.md` at `412d7a9`; `../evidence/MYRA-L2-resume-progress-2026-12-02.md` (addendum).

## Update — 2026-12-03 — EXP-05 design direction, Myra frontend assignment, Nuance contact

| Area | Status | Disposition |
|---|---|---|
| EXP-05 design (OD-49) | **DIRECTION APPROVED — FINAL AUTHORIZATION/IMPLEMENTATION PENDING; EXP-05 OPEN/HIGH** | Proposal at `docs/architecture/EXP-05-deletion-control-record-design-proposal-2026-12-03.md` (`a6c00a7`): token-keyed lifecycle + append-only HMAC ledger; separate key ring/custody; 90-day minimum/default-indefinite non-identifying tombstones; backup exclusion + fail-closed restore suppression; transactional migration/cleanup of raw tombstones; failure/rotation handling; acceptance criteria; alternatives/risks/estimate ~42–72 h. **Final design, implementation and restoration authorization remain pending owner review; no implementation/verification claim. Current ledger checkpoint `412d7a9`.** |
| Myra frontend (OD-50) | **ASSIGNED — MOCKED PROVIDER ONLY; NO RESULT YET** | Claude integrating provider-independent conversation UI with mocked provider only (loading/error/safe fallback, consent/context, responsive/a11y, classroom stability), preserving design; started in UI worktree. No provider activation/spend, real data or expansion beyond mocked UI. |
| Nuance/avatar | **NO PERMISSION ASSUMED; NO ADDITIONAL CONTACT** | Owner contacted Nuance directly; preserve avatar; response monitoring active; no additional vendor contact; case/legal data must not be sent under current terms; generic/non-case only until written terms and separate approval. |
| Full-suite stability | **NOT PASS — ENVIRONMENTAL/STABILITY BLOCKER** | Existing PDF uploadValidation test hung ~6.8 h despite configured timeout; no assertion/timeout changed; full/API not claimed. Targeted account/Myra 77/77 + typecheck/build/publication only. |
| Demo / open gates | **OPEN** | Preserve `4c60089`/`4843b34`/`e6a4316`; Dec 3/Dec 4/Dec 14 protected; synthetic/mock with disclosure. R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication remain OPEN. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed; EXP-05 remains HIGH/open. Evidence: `../evidence/E1-S3-stage2-deletion-ledger-key-custody-2026-12-03.md` at `412d7a9`; proposal at `a6c00a7`.

## Update — 2026-12-03 — Codex verification of Myra route and expiry corrections

| Area | Status | Disposition |
|---|---|---|
| Myra route `d67ebc6` | **VERIFIED WITH FINDINGS; CORRECTIONS PENDING RE-VERIFICATION** | Targeted 72/72 (Myra 24, account 48), typecheck PASS; consent/context gating, bounds, citation filtering, safe fallback, no network verified. **MYRA-01 MEDIUM blocking** (malformed/null provider result read outside try); **MYRA-02 LOW** (usedConfirmedEntries full context vs 20-fact cap); citation prose not semantically validated; no full/auth integration. Corrections `eea4769`: result-object validation, null/undefined/string/array regression tests, 20-fact cap with 25-entry route test; Myra 26/26, typecheck PASS; **independent re-verification pending.** |
| Expiry corrections `c10115f`/`6c517fe` | **ACCEPTED_CORRECTIONS_ONLY; EXP-05 HIGH OPEN** | discoveryFailed, rotation, RV-01, resumable purge, RV-02/credential scrub verified as corrections only; raw tombstones/no ledger at that snapshot; full expiry sweep not accepted. EXP-05 remains OPEN/HIGH. |
| Claude UI workstream | **RUNNING SEPARATELY — NOT INCLUDED** | New untracked files in UI worktree, no commit; not modified/included by this docs record. |
| Preserved / gates | **OPEN** | Preserve `4c60089`/`4843b34`/`e6a4316`; R18/R19, EXP-05, publication-history, accessibility/WebKit, security certification, owner acceptance/merge/publication remain OPEN; no provider activation/spend; no full/API PASS. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed; EXP-05 remains HIGH/open. Evidence: `../evidence/MYRA-L2-resume-progress-2026-12-02.md` (addendum); `../evidence/MYRA-provider-independent-conversation-orchestrator-2026-12-03.md` at `d67ebc6`.

## Update — 2026-12-03 — `eea4769` re-verification PASS; Myra UI findings

| Area | Status | Disposition |
|---|---|---|
| Myra route corrections `eea4769` | **INDEPENDENT RE-VERIFICATION PASS** | MYRA-01 PASS (null/undefined/string/array malformed results safe fallback; timeout/rejection/empty fallback verified); MYRA-02 PASS (25 confirmed entries → 20 facts and usedConfirmedEntries=20). Targeted 79/79, typecheck PASS; no new findings; bounded correction scope only; full/UploadValidation not run. |
| Myra UI initial integration `feb6a5d` | **OPEN — TWO MEDIUM FINDINGS; FIX IN PROGRESS** | (1) Shift+Enter hint conflicts with newline rejection; (2) permission-ON copy conflicts with conversation-preview “no details” copy. Claude resumed to fix; **no result/commit yet**. No claim of UI acceptance or independent verification. |
| EXP-05 | **OPEN/HIGH** | Pending final owner authorization/design decision and implementation/independent verification; raw tombstones etc. remain unresolved. |
| Preserved / gates | **OPEN** | Preserve `4c60089`/`4843b34`/`e6a4316`; R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication remain OPEN; no provider activation/spend; no full/API PASS. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed; UI findings and EXP-05 remain OPEN. Evidence: `../evidence/MYRA-L2-resume-progress-2026-12-02.md` (addendum).

## Update — 2026-12-03 — final owner checkpoint: UI scoped PASS; history blocked

| Area | Status | Disposition |
|---|---|---|
| Backend `eea4769` | **INDEPENDENT RE-VERIFICATION PASS (bounded)** | MYRA-01 malformed provider results safely fallback; MYRA-02 20-fact cap; targeted 79/79, typecheck PASS; bounded correction scope only; full/UploadValidation not run. |
| Myra mocked UI `feb6a5d`/`6b3afc0` | **SCOPED INDEPENDENT PASS — NOT OWNER ACCEPTANCE** | Codex exact `6b3afc0` PASS scoped: Myra 52/52, typecheck/build PASS, full 1339/1339, current publication checks 12/12; prior MEDIUM findings fixed; mock-only/no network, consent/session guards, safe fallback, a11y/responsive/additive styles, no server changes. **No browser/E2E/visual testing.** |
| Publication history | **BLOCKED — HISTORY FINDINGS REMAIN** | Existing HIGH finding at `19c3e8a` (`.probe-a7/out.txt` session-cookie marker; validity not investigated) and MEDIUM absolute-user-path at `bda8d1a`; no history rewrite authorized. Current-file checks do not clear history. |
| Nuance/avatar | **NO PERMISSION ASSUMED; NO ADDITIONAL CONTACT** | Owner contacted directly; response monitoring active; avatar preserved; no additional vendor contact; no case/legal data. |
| EXP-05 | **HIGH OPEN — FINAL AUTHORIZATION PENDING OWNER REVIEW** | Proposal `a6c00a7`; final design/implementation authorization pending owner review; no implementation/verification claim. |
| Preserved / gates | **OPEN** | Preserve `4c60089`/`4843b34`/`e6a4316`; Dec 3/Dec 4/Dec 14 protected; R13/R18/R19, publication-history, accessibility/WebKit, security certification and owner acceptance/merge/publication remain OPEN. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed; publication history remains BLOCKED and EXP-05 HIGH/OPEN. Evidence: `../evidence/MYRA-L2-resume-progress-2026-12-02.md` (addendum).

## Update — 2026-12-03 — conditional OD-51 EXP-05 Option B; PDF hang diagnosis

| Area | Status | Disposition |
|---|---|---|
| EXP-05 (OD-51) | **CONDITIONAL APPROVAL — CODEX REVIEW/FINAL AUTHORIZATION PENDING; EXP-05 HIGH OPEN** | Owner selects Option B: HMAC deletion control records, separate local owner-controlled key custody, key separation/rotation, resurrection prevention, fail-closed restoration, controlled migration/cleanup of raw tombstones. Retention conditions require justification; **indefinite retention NOT approved**. Revised proposal `05460bf` recommends 90-day floor + verified backup-ineligibility continuation + explicitly approved fail-safe, with privacy/key-compromise analysis and alternatives. **Codex review assigned; no implementation/restore authorization.** |
| PDF upload-validation hang | **DIAGNOSED — FIX PROPOSED, NOT IMPLEMENTED** | Root cause: timeout path awaits unbounded `worker.terminate()`; proposal uses two-phase timeout, child-process hard stop, worker/process registry/cleanup, outer bounded test guard and acceptance criteria; estimate 4–8 h implementation (+ verification/stability). No assertions/tests changed; diagnosis separate from rehearsal. |
| Myra UI/backend | **SCOPED PASS / BOUNDED PASS** | UI `6b3afc0` scoped Codex PASS (Myra 52/52, full 1339/1339, typecheck/build/current publication; no browser/E2E/visual); new Claude browser-smoke task in progress, no result. Backend `eea4769` Codex PASS bounded. |
| Publication history | **BLOCKED** | HIGH `19c3e8a`, MEDIUM `bda8d1a`; no rewrite authorized. |
| Nuance/preserved/gates | **OPEN** | Owner contact/response monitoring; no permission assumed; no additional vendor contact; avatar preserved. Preserve `4c60089`/`4843b34`/`e6a4316`; gates OPEN. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed; publication history remains BLOCKED and EXP-05 HIGH/OPEN pending Codex review/final owner authorization. Evidence: `../evidence/MYRA-L2-resume-progress-2026-12-02.md` (addendum); `../evidence/E1-S2-pdf-timeout-hang-diagnosis-2026-12-03.md`.

## Update — 2026-12-03 — EXP-05 proposal review CHANGES_REQUIRED

| Area | Status | Disposition |
|---|---|---|
| EXP-05 proposal `05460bf` independent review | **CHANGES_REQUIRED — REVISION/RE-REVIEW BEFORE FINAL OWNER APPROVAL; EXP-05 HIGH/OPEN** | **HIGH:** R01 no authenticated event chain/external freshness anchor (HMAC only account id; max-id latest; tampering/truncation undetected); R02 restore omits deleting/token absence/resource tombstones/generation/recovery-completion authority; R03 no intent-first protocol and completion-publication retry/crash gaps; R04 runtime rotation conflicts with contract single-version MVP/cross-version ordering/re-tokenization; R05 key custody/initialization gaps; R06 migration not crash-safe. **MEDIUM:** R07 90-day not contract-derived; R08 pruning vs authenticated chain/compaction/audit linkability; R09 pseudonymous-not-PII terminology/key compromise/event-auth integrity; R10 acceptance negative paths/provisional estimate/dependent checkpoints. |
| Recommended policy | **NOT APPROVED — REVISE** | Retire only after verified last-archive destruction/cryptographic ineligibility + authenticated completion + approved finite period; enforce 30-day archive eligibility; retain minimum suppression while unresolved with explicit owner decision/review; no pruning before authenticated compaction/late-archive rejection/independent restore tests. **Indefinite retention not approved.** |
| Implementation/restore authorization | **NONE** | Proposal must be revised and re-reviewed; no implementation or restore authorization; EXP-05 remains HIGH/OPEN. |
| Preserved / gates | **OPEN** | Preserve `4c60089`/`4843b34`/`e6a4316`; R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication remain OPEN. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed; EXP-05 remains HIGH/OPEN. Evidence: `../evidence/MYRA-L2-resume-progress-2026-12-02.md` (addendum); proposal `05460bf`.

## Update — 2026-12-03 — owner schedule update (OD-52 DEADLINES)

| Area | Status | Disposition |
|---|---|---|
| Revised schedule | **APPROVED — NO RELAXATION** | Dec 4 rough classroom presentation (protect existing accepted demonstration baseline for Friday); Dec 15 official MVP readiness deadline; Dec 17 Final Demo Day; ~6-minute presentation; Dec 14 internal completion target/buffer. **All prior owner decisions/restrictions and security/privacy/acceptance gates remain in force; dates do not relax requirements.** |
| Preserved gate status | **UNCHANGED / OPEN** | **EXP-05 HIGH/OPEN**; **publication history BLOCKED** (HIGH/MEDIUM history findings; no rewrite); browser/visual verification unverified; R13/R18/R19, accessibility/WebKit, security certification, owner acceptance/merge/publication remain OPEN. |
| Baseline | **PRESERVED** | Backend `4c60089`, UI `4843b34`, frozen `e6a4316`; Dec 3/Dec 4 rehearsal/demo protected; no provider activation/spend, push, merge or deployment. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed. Schedule note: `../planning/PRESENTATION-DEMO-SCHEDULE-2026-12-03.md`.

## Update — 2026-12-03 — feature-lock schedule and critical-path risk

| Area | Status | Disposition |
|---|---|---|
| Feature-lock schedule (OD-53) | **APPROVED** | Dec 4 rough classroom presentation; Dec 10 mandatory feature lock; Dec 11–13 security verification/bug fixes/regression; Dec 14 internal MVP acceptance; Dec 15 official MVP readiness; Dec 16 final rehearsal; Dec 17 Final Demo Day; ~6 min presentation. After Dec 10 only necessary bug fixes/security corrections/accessibility/verification/demo stabilization; **no new features/scope expansion**. Nonessential work moves to future register; **mandatory security must not be silently deferred**. |
| Critical path (`2dc5493`) | **CRITICAL — OWNER DECISION REQUIRED** | Remaining mandatory scope ~120–220 h single-writer vs ~5 working days. Critical risk: EXP-05 authenticated ledger/anchor + tokenized migration; encrypted backups/no-resurrection; encrypted recovery identity/control store; recovery/deletion/privacy UI; epoch/CAS; independent verification. Options A/B/C recorded; Option B explicitly not recommended; **no deferral authorized; owner decision before Dec 5 per the critical-path document**. |
| Preserved statuses | **UNCHANGED / OPEN** | **EXP-05 HIGH/OPEN**; **publication history BLOCKED** (HIGH/MEDIUM; no rewrite); browser/visual unverified; R13/R18/R19, accessibility/WebKit, security certification, owner acceptance/merge/publication OPEN; baseline `4c60089`/`4843b34`/`e6a4316` preserved; no provider activation/spend. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed or deferred by this record. Evidence: `../planning/FEATURE-LOCK-CRITICAL-PATH-2026-12-03.md`; `../planning/PRESENTATION-DEMO-SCHEDULE-2026-12-03.md`.

## Update — 2026-12-03 — EXP-05 Revision 2; browser smoke interrupted

| Area | Status | Disposition |
|---|---|---|
| EXP-05 Revision 2 (`9de74c5`) | **PROPOSAL REVISION — CODEX RE-REVIEW ASSIGNED; NO IMPLEMENTATION AUTH; HIGH/OPEN** | Responds to R01–R10: canonical authenticated event chain + external freshness anchor; complete restore table incl. deleting/resource tombstones/quarantine/pre-deadline recovery authority; intent-first ordering/crash reconciliation; single-version MVP/no runtime rotation; key custody/init/no auto-create; crash-safe migration/cutover/raw-mapping retirement; 90-day discretionary floor + pruning preconditions/no pruning without authenticated compaction; pseudonymous-linkable terminology; expanded negative-path acceptance/dependent checkpoints; provisional 107–180 h. Supersedes conflicting `05460bf` portions; contract `41b81f7` controls where silent; transitional ledger not final. **No implementation/restore/migration/pruning authorization.** |
| Myra browser smoke | **INTERRUPTED — NO RESULT; UI REMAINS SCOPED PASS WITHOUT VISUAL VERIFICATION** | Claude task interrupted by owner-side lead after >25 min with no result/commit; untracked E2E spec uncommitted/excluded; no browser/E2E/visual verification claimed. |
| Feature-lock/schedule | **OWNER DECISION REQUIRED** | OD-53 critical path requires owner choice A/B/C before implementation; no deferral authorized. |
| Preserved / gates | **OPEN** | `4c60089`/`4843b34`/`e6a4316`; EXP-05 HIGH/OPEN; publication history BLOCKED; R13/R18/R19, accessibility/WebKit, security certification, owner acceptance/merge/publication OPEN; no provider activation/spend. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed; EXP-05 remains HIGH/OPEN. Evidence: `../architecture/EXP-05-deletion-control-record-design-revision-2-2026-12-03.md`; `../planning/FEATURE-LOCK-CRITICAL-PATH-2026-12-03.md`.

## Update — 2026-12-03 — EXP-05 Revision 3; third review running

| Area | Status | Disposition |
|---|---|---|
| EXP-05 Revision 3 (`fb0e2e8`) | **PROPOSAL ADDENDUM — CODEX THIRD REVIEW RUNNING; NO AUTH; HIGH/OPEN** | Responds to Codex second review: canonical event hash/MAC framing/genesis/known-answer + negative tests; contract-aligned vocabulary incl. recovery events and baseline events/generation reconciliation; atomic recovery completion under deadline + mode branching/live external authority; authenticated migration marker/staged non-operative authority/abort; retention start at permanent deletion completion, 90-day discretionary floor/review cadence; pruning unauthorized. Contract `41b81f7` authoritative where silent. **No implementation/restore/migration/pruning/key-generation authorization.** |
| Review-spin stop | **CONDITIONAL** | Lead will stop further proposal spin after this third review if findings persist and report the blocker/redirection; no endless revision cycle. |
| Feature-lock/Myra | **OWNER DECISION REQUIRED / UI UNVERIFIED** | OD-53 A/B/C owner choice before implementation; mandatory security not deferred. Browser smoke interrupted (>25 min, no result); UI scoped PASS without browser/visual verification. |
| Preserved / gates | **OPEN** | `4c60089`/`4843b34`/`e6a4316`; EXP-05 HIGH/OPEN; publication history BLOCKED; R13/R18/R19, accessibility/WebKit, security certification, owner acceptance/merge/publication OPEN; no provider activation/spend. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed; EXP-05 remains HIGH/OPEN. Evidence: `../architecture/EXP-05-deletion-control-record-design-revision-3-2026-12-03.md`; `../planning/FEATURE-LOCK-CRITICAL-PATH-2026-12-03.md`.

## Update — 2026-12-03 — EXP-05 third review CHANGES_REQUIRED; spin stopped

| Area | Status | Disposition |
|---|---|---|
| EXP-05 third review (`fb0e2e8`) | **CHANGES_REQUIRED — SPIN STOPPED; HIGH/OPEN** | R01-M canonical serialization/closed schemas underspecified; R02-H incomplete reducer/generation/restore historical-vs-contradictory authority; R03-H claimed atomic transaction wrongly includes external anchor advancement (contract requires SQLite commit then anchor); R02-M restore historical-generation distinction. R06/R07 resolved at design level; R04/R05/R08/R09/R10 resolved. **Two corrective attempts (Revision 2/Revision 3) not cleared; per owner corrective-attempt rule, stop proposal spin pending owner/contract/security decision.** Codex recommends separate owner/contract clarification for remaining protocol conflicts. |
| Authorization | **NONE** | No implementation, restore, migration, pruning or key-generation authorization; EXP-05 remains HIGH/OPEN. |
| Redirect recommendation | **RECOMMENDED** | PDF timeout bounded-execution fix (authorized nonblocked stability work; 4–8 h + 2–4 h verification) and/or bounded Myra UI DOM verification; owner feature-lock Option A/B/C still required; no new features after Dec 10. |
| Preserved / gates | **OPEN** | `4c60089`/`4843b34`/`e6a4316`; publication history BLOCKED; R13/R18/R19, accessibility/WebKit, security certification, owner acceptance/merge/publication OPEN; no provider activation/spend. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed; EXP-05 remains HIGH/OPEN and proposal spin is stopped. Evidence: `../architecture/EXP-05-deletion-control-record-design-revision-3-2026-12-03.md`; `../planning/FEATURE-LOCK-CRITICAL-PATH-2026-12-03.md`.

## Update — 2026-12-03 — PDF timeout fix and review corrections

| Area | Status | Disposition |
|---|---|---|
| Builder fix `1eab8d6` | **BUILDER-VERIFIED; REVIEW CHANGES_REQUIRED** | Bounded worker termination + unref, no assertion weakening; builder full 1205/1205, API 971/971, targeted 15/15. |
| Codex review `1eab8d6` | **CHANGES_REQUIRED** | HIGH capacity released while stuck worker may live; MEDIUM rejected-terminate not unref’d; MEDIUM cleanup assertion measured bookkeeping not actual exit; full run had 2 load flakes (extractionEngine/route) while API 971 passed; never-resolving terminate bounded ~276 ms. |
| Corrections `468602a` | **BUILDER-VERIFIED TARGETED; RE-VERIFICATION PENDING** | Retain active workers until actual exit; unref rejected terminate; `PDF_MAX_ACTIVE_WORKERS=4` fail-closed `unavailable` before spawn; test cleanup; targeted 15/15, typecheck. **Residual:** no child-process hard kill; stuck native worker may remain unref’d/count against cap; full/independent re-verification pending; no full/API PASS claimed. |
| EXP-05/feature-lock | **CHANGES_REQUIRED / SPIN STOPPED / DECISION REQUIRED** | Third review CHANGES_REQUIRED; two revisions failed; proposal spin stopped pending owner/contract/security decision; no implementation/restore/migration/pruning; EXP-05 HIGH/OPEN; OD-53 A/B/C owner decision required. |
| Preserved / gates | **OPEN** | `4c60089`/`4843b34`/`e6a4316`; publication history BLOCKED; R13/R18/R19, accessibility/WebKit, security certification, owner acceptance/merge/publication OPEN; no provider activation/spend. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed; no full-suite/independent PASS is claimed for `468602a`. Evidence: `../evidence/E1-S2-pdf-timeout-hang-fix-2026-12-03.md`; `../evidence/MYRA-L2-resume-progress-2026-12-02.md` (addendum).

## Update — 2026-12-03 — OD-54 classroom MVP vs production readiness

| Area | Status | Disposition |
|---|---|---|
| Classroom MVP track | **SYNTHETIC/LOCAL ONLY — NOT PRODUCTION READINESS** | Scope: approved dashboard/Myra, provider-independent mocked conversational text, synthetic upload/extraction/review, confirmed context/consent, employment guidance/next steps, privacy/legal-info boundaries, responsive/a11y, transparent simulated/incomplete disclosure. Dec 10 feature lock; Dec 11–13 verification/corrections; Dec 14 internal acceptance; Dec 15 official classroom readiness; Dec 16 rehearsal/video; Dec 17 Demo Day. Presentation 5–6 min + optional separate 2-min video; teacher confirmation pending. |
| Production readiness | **SEPARATE, UNDATED, NOT WAIVED** | Mandatory: EXP-05/key custody, encrypted recovery identity/control store, encrypted backups/no-resurrection, deletion/recovery safeguards, epoch/CAS/anti-enumeration, publication-history remediation, provider privacy/licensing/authorization, full independent security verification. Classroom MVP does not accept/waive any of it; no production/security claim from classroom evidence. |
| Critical blockers | **OPEN** | **EXP-05 HIGH/OPEN** (third review CHANGES_REQUIRED; spin stopped; contract clarification/design acceptance/owner approval needed; no implementation/migration/restore/pruning); **publication history BLOCKED**; browser/visual unverified; R13/R18/R19, accessibility/WebKit, security certification, owner acceptance/merge/publication OPEN. |
| Restrictions / baselines | **PRESERVED** | `4c60089`/`4843b34`/`e6a4316`; synthetic-only; no real records/live provider/spend/production keys/vendor contact/push/merge/deploy/publication/history rewrite/assertion weakening/silent deferral/misleading production claims; Nuance avatar preserved/no permission assumed/no additional contact. |

No security control, assertion or execution budget was weakened; no risk, gate or production-readiness condition is closed by classroom MVP scope. Evidence: `../planning/CLASSROOM-MVP-TRACKER-2026-12-03.md`; `../planning/PRODUCTION-READINESS-TRACKER-2026-12-03.md`; `../planning/FEATURE-LOCK-CRITICAL-PATH-2026-12-03.md`.

## Update — 2026-12-03 — PDF re-review RED; bounded Chromium verification

| Area | Status | Disposition |
|---|---|---|
| PDF correction `468602a` | **CHANGES_REQUIRED — FULL SUITE RED** | Targeted/typecheck PASS 15/15; lifecycle/admission-cap/settlement verified; no assertion weakening. Full maintained suite RED: 11 failures (extractionEngine 5, extractionIntegration 1, extractionRoutes 5), including a reproducible Helvetica 8000 ms budget overrun (8505/8043 ms) under one worker; 10 others passed single-worker subset. Residual HIGH: no child-process hard kill; up to 4 stuck workers can consume capacity. No full/merge PASS. |
| Claude bounded browser verification `ae03f0a` | **BOUNDED CHROMIUM PASS — LIMITATIONS; NOT INDEPENDENT/CLASSROOM/PRODUCTION ACCEPTANCE** | Spec-only commit (parent `6b3afc0`); Chromium 9/9 in 43.8 s under 300 s cap; mocked preview/network blocked; consent/context, loading/reply/citation, safe fallback, keyboard/focus, 320/375 no horizontal scroll, reduced motion, accessible names; ports free/no residuals. Limits: Chromium only, error state untested in browser, safe-fallback badge styling gap, no full UI Playwright/full Vitest rerun, independent verification pending. |
| Classroom/production status | **UNCHANGED** | Classroom trackers/OD-54 recorded; production separate/undated; EXP-05 HIGH/OPEN/no auth; teacher confirmation/demo UI choice/fallback owner decisions pending. Preserved `4c60089`/`4843b34`/`e6a4316`; publication history BLOCKED; gates OPEN; no provider activation/spend. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed. Evidence: `../evidence/E1-S2-pdf-timeout-hang-fix-2026-12-03.md`; `../evidence/MYRA-L2-resume-progress-2026-12-02.md` (addendum).

## Update — 2026-12-03 — classroom runbook; independent classroom verification BLOCKED

| Area | Status | Disposition |
|---|---|---|
| Classroom runbook `7396c4b` | **PLANNING ONLY — NO ACCEPTANCE** | Primary candidate (UI `6b3afc0`/spec `ae03f0a` + backend `4c60089`) requires independent verification; safe fallback accepted backend `4c60089` + UI `4843b34`/frozen `e6a4316`; 5–6 min outline, 2-min video storyboard, start/stop commands, verified facts/limitations. |
| Codex classroom verification `ae03f0a` | **BLOCKED — NO INDEPENDENT BROWSER ACCEPTANCE** | Targeted Myra 52/52; source boundaries/informational pass; browser BLOCKED by sandbox EPERM on Chromium executables (two attempts, no install/retry; cleanup). Builder Chromium 9/9 remains builder-only; classroom verdict BLOCKED. |
| PDF correction | **CHANGES_REQUIRED — FULL SUITE RED** | 11 extraction-related failures (extractionEngine 5, extractionIntegration 1, extractionRoutes 5); reproducible 8000 ms budget overrun under one worker; residual HIGH no child-process hard kill; no full PASS. |
| Next/owner decisions | **PENDING** | Claude bounded visual polish; DeepSeek/agent-1 runbook/trackers; teacher confirmation, demo UI choice and fallback owner decision; Dec 10 feature lock. Production EXP-05 remains separate/OPEN. |
| Preserved / gates | **OPEN** | `4c60089`/`4843b34`/`e6a4316`; publication history BLOCKED; R13/R18/R19, accessibility/WebKit, security certification, owner acceptance/merge/publication OPEN; no provider activation/spend. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed; classroom verification remains BLOCKED. Evidence: `../planning/CLASSROOM-MVP-DEMO-AND-VIDEO-RUNBOOK-2026-12-03.md`; `../planning/CLASSROOM-MVP-TRACKER-2026-12-03.md`.

## Update — 2026-12-03 — bounded visual polish; independent classroom browser still BLOCKED

| Area | Status | Disposition |
|---|---|---|
| Visual polish `c755f3e` | **BUILDER-VERIFIED — NOT INDEPENDENT/CLASSROOM ACCEPTANCE** | CSS-only + spec: safe-fallback badge styled via approved `.manual-badge` rule on `.myra-page`; no redesign/global leak; browser builder 9/9 after fix; before-fix computed-style test failed as expected; Myra/dashboard 369/369 after one-off DashboardLivePage failure passed alone/re-run; typecheck/build/publication 12/12. Chromium only/mocked. |
| Codex classroom browser verification | **STILL BLOCKED** | Two attempts; sandbox EPERM on Chromium executables despite preinstalled cache; no installs/retries; cleanup. Targeted Myra 52/52/source boundaries pass; no independent browser/visual acceptance; static/targeted verification of `c755f3e` assigned/running. |
| Runbook/owner decisions | **PENDING** | Runbook `7396c4b` planning-only; primary requires independent verification; fallback accepted `4c60089`+`4843b34`/`e6a4316`; pending teacher confirmation, primary vs fallback UI, fallback policy; Dec 10 feature lock. |
| PDF/production/gates | **OPEN** | PDF CHANGES_REQUIRED/full-suite RED + residual HIGH; production EXP-05 separate/OPEN; publication history BLOCKED; gates OPEN; preserved baselines; no provider activation/spend. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed; classroom verification remains BLOCKED. Evidence: `../evidence/MYRA-L2-resume-progress-2026-12-02.md` (addendum).

## Update — 2026-12-03 — Playwright teardown fix; independent normal-exit still BLOCKED

| Area | Status | Disposition |
|---|---|---|
| Teardown fix `46c6990` | **TEST-ONLY FIX — BUILDER NORMAL EXIT** | Replaces npx shell wrapper with direct `node node_modules/vite/bin/vite.js`; no app/assertion changes. Builder browser 9/9 exit 0 in 28.7 s, port 5183 released. |
| Independent Codex exact `46c6990` | **TEST BODIES PASS — RUNNER NORMAL EXIT BLOCKED** | Browser bodies 9/9 passed (mock/no-provider disclosure, replies, consent/context, fallback, keyboard/focus, 320/375, reduced motion, accessible names), targeted UI 369/369, typecheck PASS; external timeout; teardown/descendant cleanup unconfirmed (taskkill denied, port briefly held). **Classroom verdict BLOCKED.** Persistent environment blocker — stop retries; no independent normal-exit browser acceptance claim. |
| Visual polish `c755f3e` | **SCOPE PASS — NO INDEPENDENT NORMAL-EXIT BROWSER ACCEPTANCE** | Targeted now 369/369; CSS scope pass; acceptance limitation remains. |
| Classroom checklist | **MIXED / OWNER DECISIONS PENDING** | Accepted baseline ready/fallback; mocked Myra builder-browser and independent bodies pass; independent normal-exit blocked; synthetic upload/review accepted baseline; PDF full suite RED/residual HIGH no hard kill; teacher confirmation/demo UI/fallback pending; Dec 10 lock; production EXP-05 separate/OPEN. |
| Gates | **OPEN** | Preserved `4c60089`/`4843b34`/`e6a4316`; publication history BLOCKED; R13/R18/R19, accessibility/WebKit, security certification, owner acceptance/merge/publication OPEN; no provider activation/spend. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed; independent normal-exit browser acceptance remains BLOCKED. Evidence: `../planning/CLASSROOM-MVP-TRACKER-2026-12-03.md`; `../evidence/MYRA-L2-resume-progress-2026-12-02.md` (addendum).

## Update — 2026-12-03 — external-server test mode; behavior PASS, normal-exit evidence missing

| Area | Status | Disposition |
|---|---|---|
| External-server fix `70f2865` | **TEST-ONLY — BUILDER NORMAL EXIT** | `playwright.ui.config.ts` only: `PSC_E2E_EXTERNAL_SERVER=1` lets independent verifier own Vite, avoiding Playwright webServer teardown hang; default unchanged. Builder external-server 9/9 exit 0 in 25.4 s, port released, typecheck. |
| Independent Codex exact `70f2865` | **BEHAVIOR PASS — RUNNER EXIT-CODE VALUE MISSING; CLASSROOM BLOCKED** | Browser behavior 9/9 passed (22.5 s, no external timeout), targeted UI 369/369, typecheck PASS; disclosure/consent/context/fallback/keyboard/focus/320/375/reduced motion/accessible names verified; cleanup via Stop-Process owned PIDs, port 5183 free, no owned processes. PowerShell returned no runner exit-code value → no confirmed normal exit 0; no classroom acceptance. Stop further browser spin unless simple exit-code wrapper available. |
| Classroom/production | **PENDING/OPEN** | Accepted baseline fallback ready; mocked preview behavior independently PASS; normal-exit evidence missing; teacher/demo-UI/fallback owner decisions; Dec 10 lock. PDF RED/residual HIGH; production EXP-05 separate/OPEN. Preserved baselines; publication history BLOCKED; gates OPEN; no provider/spend. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed; independent normal-exit browser acceptance remains BLOCKED pending confirmed runner exit 0. Evidence: `../planning/CLASSROOM-MVP-TRACKER-2026-12-03.md`; `../evidence/MYRA-L2-resume-progress-2026-12-02.md` (addendum).

## Update — 2026-12-03 — OD-55/OD-56 classroom decisions and extraction diagnosis

| Area | Status | Disposition |
|---|---|---|
| OD-55 mocked Myra | **CONDITIONAL ACCEPTANCE — EVIDENCE LIMITATION OPEN** | Synthetic classroom preview only; based on independent browser bodies 9/9, targeted UI 369/369, typecheck PASS, builder normal exit 0. **Independent runner teardown limitation remains OPEN; not full independent/classroom/production acceptance.** No security closure. |
| OD-56 Friday Option C | **APPROVED — BASELINE PRIMARY** | Accepted baseline `4c60089`/`4843b34`/`e6a4316` is primary; mocked interface optional after controlled rehearsal and clearly simulated; fall back immediately on preview failure; Friday not dependent on unverified functionality. No security gate effect. |
| Extraction diagnosis | **TARGETED PASS; FULL-SEQUENTIAL PENDING** | Targeted extraction engine/integration/routes 114/114 PASS; Helvetica 2270 ms vs 8000 ms budget; full parallel failures attributed to cross-file CPU contention, not functional regression. Sequential vitest config pending/full verification running; assertions/timeouts preserved; no full PASS claim, PDF/E1-S3 security remains open. |
| Production/EXP-05 | **UNCHANGED / OPEN** | EXP-05 HIGH/OPEN; no implementation/restore/migration/pruning authorization; publication history BLOCKED; gates OPEN; preserved baselines; no provider activation/spend. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed. Evidence: `../evidence/MYRA-L2-resume-progress-2026-12-02.md` (addendum); classroom trackers/runbook.

## Update — 2026-12-03 — sequential extraction correction PASS; PDF containment HIGH open

| Area | Status | Disposition |
|---|---|---|
| Extraction test determinism `39d6091` | **INDEPENDENT CODEX PASS — REGRESSION CORRECTION** | `maxWorkers=1`/`fileParallelism=false`, assertions/timeouts unchanged; targeted 114/114, PDF/upload 15/15, Helvetica 2459 ms, full 1205/1205 (86 files), API 971/971 (66 files), typecheck PASS, zero new Node processes/ports. Root cause: cross-file CPU contention, not functional regression. |
| PDF containment residual | **HIGH OPEN** | No child-process hard kill; four-worker admission cap is only a capacity bound; a stuck native worker may consume capacity until exit. Evaluation `0d99541` recommends bounded child process/`SIGKILL` (9–18 h), no implementation authorization; worker remains fallback. |
| OD-55/OD-56 | **RECORDED — LIMITATIONS/PENDING DECISIONS** | Mock preview conditional (independent 9/9 bodies, 369/369, typecheck; runner exit-code/teardown OPEN); Friday accepted baseline primary; optional preview after rehearsal/simulated/fallback. |
| Production/gates | **OPEN** | EXP-05 HIGH/OPEN unchanged; publication history BLOCKED; R13/R18/R19, accessibility/WebKit, security certification, owner acceptance/merge/publication OPEN; preserved baselines; no provider activation/spend. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed; PDF containment HIGH remains OPEN. Evidence: `../evidence/E1-S2-extraction-test-determinism-fix-2026-12-03.md`; `../architecture/PDF-worker-containment-child-process-evaluation-2026-12-03.md`.

## Update — 2026-12-03 — final independent technical checkpoint

| Area | Status | Disposition |
|---|---|---|
| UI `70f2865` | **INDEPENDENT NORMAL-RUN PASS — MOCKED PREVIEW ONLY** | External Vite PID 5952; Playwright wrapper status 0/signal null/error null/host exit 0; 9/9 in 26.9 s no retries; targeted UI 369/369; typecheck; simulation/no-provider, mock/no request, consent/context, fallback/no citations, keyboard/focus, 320/375, reduced motion, accessible names, badge verified; clean shutdown/ports/processes. Limits: mocked API only; no live backend/provider/real records; bounded accessibility audit. |
| Extraction/PDF correction `39d6091` | **INDEPENDENT PASS — RESIDUAL CONTAINMENT HIGH OPEN** | Targeted 114/114, PDF/upload 15/15, Helvetica 2459 ms vs 8000 ms, full 1205/1205, API 971/971, typecheck, no new Node/listeners. Root cause cross-file CPU contention, not functional regression. **PDF containment HIGH remains OPEN:** no child-process hard kill; four-worker cap only; evaluation only/no authorization. |
| Acceptance/status | **NOT OWNER/TEACHER/FULL CLASSROOM/PRODUCTION ACCEPTANCE** | Independent technical evidence only. Friday Option C primary accepted baseline; optional preview after controlled rehearsal/simulated disclosure/immediate fallback; teacher/owner acceptance pending; Dec 10 lock; production EXP-05 separate/OPEN. Preserved baselines; publication history BLOCKED; gates OPEN; no provider activation/spend. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed; PDF containment HIGH remains OPEN. Evidence: `../evidence/CLASSROOM-MVP-independent-technical-checkpoint-2026-12-03.md` at `261a910`.

## Update — 2026-12-03 — OD-57 conditional technical acceptance

| Area | Status | Disposition |
|---|---|---|
| Classroom technical acceptance | **CONDITIONAL — NOT PRODUCTION/SECURITY ACCEPTANCE** | OD-57 approves Option B conditional technical acceptance for the synthetic-only classroom MVP based on independent Myra browser 9/9 normal exit/cleanup, targeted UI 369/369, maintained 1205/1205, API 971/971, extraction 114/114, PDF/upload 15/15, Helvetica 2459 ms vs unchanged 8000 ms. Browser teardown/extraction regression blockers resolved. **Final classroom/owner/teacher acceptance and production security acceptance remain pending.** |
| Controlled rehearsal | **AUTHORIZED — PENDING ACTUAL DEMO-ENVIRONMENT RUN** | Primary `4c60089`+`4843b34`/`e6a4316`; optional Myra UI `70f2865`; preserve baseline, simulated disclosure, immediate fallback. Required: demo-environment integrated rehearsal, synthetic upload/extraction/review, employment guidance/actions, Myra/fallback, privacy/consent/accessibility checks, owner hands-on evaluation, teacher confirmation. |
| Owner walkthrough | **COMMITTED** | `docs/planning/CLASSROOM-MVP-OWNER-WALKTHROUGH-2026-12-03.md`: startup/fallback commands, synthetic hands-on steps, a11y, sign-off; accepted backend smoke health 200; accepted UI E2E 88 passed/2 skipped/0 failed. |
| Production gaps | **OPEN** | PDF containment HIGH; EXP-05 OPEN/HIGH; encrypted recovery/backups/no-resurrection; epoch/CAS; publication history BLOCKED; provider authorization; full security verification. No EXP-05/key/restore/pruning authorization; PDF child-process evaluation-only pending owner authorization. |
| Gates | **OPEN** | R13/R18/R19, publication history, accessibility/WebKit, security certification, owner acceptance/merge/publication. Preserved `4c60089`/`4843b34`/`e6a4316`; no provider activation/spend. |

No security control, assertion or execution budget was weakened; no risk, gate or production/security acceptance condition is closed. Evidence: `../planning/CLASSROOM-MVP-ACCEPTANCE-PACKET-2026-12-03.md`; `../planning/CLASSROOM-MVP-OWNER-WALKTHROUGH-2026-12-03.md`.

## Update — 2026-12-03 — owner hands-on evaluation environment

| Area | Status | Disposition |
|---|---|---|
| Evaluation environment | **ACTIVE — SYNTHETIC ONLY** | Accepted backend 4c60089 PID 31692 at `http://127.0.0.1:3001` (health 200, disposable synthetic runtime); accepted UI 4843b34 PID 42844 at `http://127.0.0.1:5173` (200); synthetic-only; external non-committed scenario files. |
| Optional preview switch | **CONDITIONAL** | UI `70f2865` on same 5173 only after baseline walkthrough, clearly simulated with immediate fallback; no simultaneous preview due accepted API origin constraint. |
| Stop/cleanup | **REQUIRED AFTER EVALUATION** | Stop only owned PIDs 31692/42844 and any separately started preview UI; verify process identity, confirm ports 3001/5173 released, remove disposable synthetic runtime; do not kill unrelated processes. |
| Acceptance/security status | **UNCHANGED — OPEN** | OD-57 conditional technical acceptance retained; final classroom MVP/owner/teacher acceptance not granted; PDF containment HIGH, EXP-05 OPEN/HIGH, encrypted recovery/backups/no-resurrection, epoch/CAS, publication history BLOCKED, provider authorization and full security verification OPEN; no EXP-05/key/restore/pruning authorization; PDF evaluation-only. |
| Preserved baselines/gates | **OPEN** | `4c60089`/`4843b34`/`e6a4316`; R13/R18/R19, publication history, accessibility/WebKit, security certification, owner acceptance/merge/publication OPEN; no provider activation/spend. |

No security control, assertion or execution budget was weakened; no risk, gate or acceptance condition is closed. Evidence: `../evidence/CLASSROOM-MVP-OWNER-EVALUATION-ENVIRONMENT-2026-12-03.md`.
