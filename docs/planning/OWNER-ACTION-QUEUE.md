# Owner Action Queue — 2026-11-30

## Resolved by owner

- OD-1..OD-12 approved.
- R13 synthetic-only capstone disposition approved; real-user/public-release blocker remains.
- Conditional engine acceptance approved for `7fc6c64` with evidence `2572a5b`.

## Required before CP-P0 implementation

1. Codex fresh comprehensive independent contract review (OD-12 option B) — IN PROGRESS.
2. Correct confirmed blocking contract defects.
3. Confirm owner acceptance of the final reviewed contract revision if the review changes security-relevant behavior.

## Required before real-user access/public release

1. Resolve R13 upload-validator external-memory containment.
2. Decide publication-history disposition for `19c3e8a` historical session-cookie marker; no value disclosed.
3. Provide production deployment/visibility authorization (not currently requested).
4. Complete minimum-Node/CI, non-Windows, process-census and backup/recovery gates.
5. Final MVP independent verification and owner acceptance.

## Active development assignments

- DeepSeek: owner register/contract approvals, then persistence/API implementation after review gate.
- Claude: isolated dashboard/document-review/employment UI work; no integrated acceptance claim.
- Codex: fresh contract review and independent security acceptance tests.

## Update — 2026-11-30 late (continuous execution)

### Recorded/resolved since the original queue

- Dashboard checkpoint `e6a4316` conditionally accepted by the owner for controlled, UI-only synthetic owner testing; independent failover verification PASS recorded (not Codex); rehearsal runbook and validated startup recorded. All stated gates remain open.
- Engine T-PS-6c fixture correction `6ede96e` independently verified by Claude failover at `4623466` (30/30 focused, 82/82 native, 969/969 full maintained suite, typecheck/build/publication/secrets PASS); root-cause evidence preserved at `aba6223`; dashboard reconciliation still required.
- CP-P4 `8e819b7` Claude failover review APPROVED; CP-P5 `2546d43`; CP-P6 `fc8c26d` builder-verified with independent review CHANGES_REQUIRED (C6-1..C6-8).

### Decisions/actions now required from owner

1. **C6-1 F-08 semantics conflict:** choose warn-then-delete-on-explicit-action (with retention bound) or startup-delete-with-notice; CP-P7 startup-reconcile wiring is held pending this decision.
2. **C6-2 acknowledgement/retention surface:** decide the HTTP acknowledgement route and outdated-correction/review retention semantics (CP-P8).
3. **CP-P5/CP-P6 TDD process deviations:** owner disposition required (C6-8); subsequent behavior changes must use prospective RED.
4. **Publication-history disposition:** the historical `19c3e8a` session-cookie marker remains open; no value disclosed; no push/publication authorized.
5. **R13 real-user/public-release blocker and future production authorization** remain open.

### Current assignments

- Lead/DeepSeek: UI-lane T-PS-6c reconciliation + clean full-suite run; CP-P6 non-conflicting corrections (C6-3/C6-4/C6-5/C6-6/C6-7); persistence/API lane; does not resolve C6-1/C6-2.
- Claude: independent failover verification/review (engine `6ede96e` complete; CP-P6 review complete; CP-P6 correction re-review pending) and UI lane.
- DeepSeek Harness subagent (agent-1): docs/registers/evidence lane and failover verification support; no product code.
- Codex: still unavailable/outstanding for exact-commit independent verification; the owner-visible Codex gate remains open.

## Update — 2026-11-30 late (dashboard full-suite stability)

- **Disposition recorded:** dashboard full-suite stability observation CLOSED for remediated commit `acd3740` (test-only fixture port from engine-verified `6ede96e`; evidence commit `cb5f548`; builder 1148/1148 clean-serial, independent clean-clone Claude Code failover verification 1148/1148 exit 0 first attempt, focused T-PS-6c 20/20, gates PASS). The exact frozen checkpoint `e6a4316` still lacks the fixture fix, so its own full-suite gate remains OPEN. Integration/full-suite evidence uses `acd3740`; `e6a4316` remains the owner-conditional accepted UI checkpoint.
- **No new owner decision is created by this closure.** Codex exact-commit verification, security, publication-history, integration and owner-acceptance gates remain OPEN.
- **Outstanding owner/contract decisions remain:** C6-1 F-08 semantics (CP-P7 held), C6-2 acknowledgement/retention surface, C6-8 TDD process deviations; publication-history disposition and R13 remain open.
- No push, merge, deployment or real-data processing occurred.

## Update — 2026-11-30 late (C6-1/C6-2/C6-8 owner decisions approved)

### Resolved by owner

- **C6-1 — Option A** (warn before destructive upgrade reprocessing; preserve originals; outdated data never in Myra context; explicit acknowledgement for early destructive reprocessing subject to retention policy).
- **C6-2 — Option C** (max 30-day encrypted retention of outdated extraction data/corrections; persistent warning + clear deletion date; explicit acknowledgement/authorization for earlier reprocessing; auto-expiry after disclosed period with advance notice; preserve originals; honor user deletion without waiting; no charge for system-required upgrade reprocessing; no physical-erasure claim).
- **C6-8 — Option C** (conditional TDD exception for CP-P5/CP-P6: permanently documented, independent behavioral verification required, no retroactive TDD-compliant classification, prospective RED→GREEN→REFACTOR thereafter, no self-certification, escalate further deviations immediately).

### Required next actions (implementation lane)

1. Update `docs/architecture/MYRA-L2-persistence-api-contract.md` (F-08/§5.5/§5.7/§9.4/§11 acceptance matrix/§15/§16), `docs/adr/0006-extraction-persistence.md`, and CP-P7/CP-P8/CP-P9 acceptance criteria for the approved semantics.
2. **Obtain independent contract review and resolve findings before proceeding with affected implementation** (CP-P7 wiring/startup reconcile and CP-P8 acknowledgement/retention/expiry are affected; no affected implementation may start before resolution).
3. Then advance CP-P6 corrections, CP-P7, CP-P8, CP-P9 manual assertions and secure UI/API integration as dependencies permit, with prospective RED evidence and independent behavioral verification (C6-8).
4. Keep the frozen `e6a4316` classroom-demonstration checkpoint; all existing security, independent verification, publication and owner-acceptance gates remain in force.
5. No push, merge, deployment, real data, unauthorized external transmission or security-control weakening.

Full checklist and required contract surfaces: `../evidence/MYRA-L2-owner-decisions-C6-1-C6-2-C6-8-2026-11-30.md`.

## Update — 2026-11-30 22:30 (owner retention scheduling — Option B, deadline-compliant)

### Resolved by owner

- **C6-2 scheduling — Option B:** preserve maximum 30-day retention with **no planned 60-minute sweep allowance**; implement and independently verify deadline-compliant cleanup scheduling; disclose that storage failures may prevent deletion indefinitely until recovery with data encrypted/inaccessible/excluded from Myra context and overdue deletion completed on recovery; resolve F1/F2/L1–L5 and missing tests; synchronize contract/ADR/acceptance/evidence/registers; assign Codex the fresh review of the exact amended contract commit; resume CP-P7/P8 only after independent approval.
- Decision recorded in `OWNER-DECISION-REGISTER` item 21; evidence: `../evidence/MYRA-L2-owner-retention-optionB-2026-11-30.md`.

### Required next actions (builder/contract lane)

1. Amend the contract for deadline-compliant scheduling: remove planned overshoot/pending-disposition wording; define per-notice deadline/next-expiry scheduling with startup/read backstops that never relax the deadline; restart/overdue-deletion behavior; storage-failure indefinite-disclosure; update A21/T-U rows; fix L1–L5; sync ADR/acceptance/evidence.
2. Commit and send the exact amended contract commit hash.
3. **Assign Codex** the fresh independent review of that exact commit (Codex operational; author must not self-review); agent-1 independently cross-checks and records the result.
4. After approval: re-derive affected CP-P6 retention/acknowledgement coverage; begin CP-P7/P8 with prospective RED; CP-P9 preserved; CP-P10 UI warning.
5. Keep frozen `e6a4316`; maintain all security/publication/acceptance gates; no push/merge/deploy/real data/control weakening.

### Codex

- Operational (`codex-cli 0.166.0`, logged-in; prior contract reviews exit 0). Fresh Option B contract review is assigned as soon as the amended commit exists; further outstanding exact-commit verification may be scheduled while respecting one heavyweight workload at a time.

## Update — 2026-11-30 23:25 (Option B contract APPROVED by fresh Codex re-review)

- **Fresh Codex exact-pair re-review PASSED:** contract `dc09128` (parent `3f8ba51`; unchanged) + corrected persistence `1cfc46b` (parent `281272f`). F1/F2 closed, F3 already closed, Option B deadline/storage-failure acceptance and gates preserved; Codex findings `[]`; Codex log SHA-256 `b047d2deac9095e7b4b726be0ffcf23e196bf0c845ed2a192d82d79c7492beb2`. This is contract-review approval only; not owner acceptance, implementation verification, merge or publication approval.
- **Hold released:** affected CP-P6 retention/acknowledgement re-derivation and CP-P7/P8 implementation may proceed under lead sequencing with prospective RED→GREEN→REFACTOR (C6-8 Option C), independent behavioral verification, isolated worktrees/single-writer ownership and one heavyweight workload at a time.
- **Still OPEN:** implementation-level Codex exact-commit verification, security, publication, integration and owner-acceptance/merge gates; CP-P9 manual assertions preserved; CP-P10 later UI warning. No push, merge, deployment, real data, provider transmission or control weakening.
- Evidence: `../evidence/MYRA-L2-OptionB-contract-approval-2026-11-30.md`.

## Update — 2026-12-01 13:05 (Task-10 verified state; dashboard gate closure; CP-P9; spawned coverage; OD-9)

- **Dashboard full-suite stability gate CLOSED for `acd3740`** by clean-host Codex exact-commit PASS: full 1148/1148, T-PS-6c 20/20, typecheck/build/publication/secrets PASS; UI evidence `4af65f5` (`MYRA-L2-dashboard-ui-codex-clean-verification-2026-12-01.md`). Frozen `e6a4316` remains the owner-conditional accepted UI checkpoint; its own full-suite gate remains OPEN (lack of fixture fix); historical 1147/1148 and BLOCKED attempts preserved.
- **CP-P9 manual assertions verified** at final commit `57e7427` (parent `5167a33`): Claude final review **APPROVED** (targeted 16/16, routes/config 73/73, typecheck) and Codex exact-commit **PASS** (full 1113/1113, API 879/879, N1 resolved 50 assertions, typecheck/build/publication/secrets). Evidence `91a0794`. This is implementation-checkpoint verification, **not owner acceptance or merge**.
- **Spawned-server/HTTP race coverage added** at test-only `8242881` (parent `91a0794`): spawned `main.ts` lock-held fail-closed/normal readiness and HTTP multi-generation/expiry ack tests; builder-only, no independent verification of the test-only commit claimed; full T-U/HTTP matrix and browser E2E remain partial.
- **OD-9 assessment:** SQLite transactional lock file remains at `<dataDir>/extraction.lock.sqlite`; evidence `MYRA-L2-OD9-lock-implementation-2026-12-01.md` in `f9b031f`; **no owner amendment required for security intent/location** unless the owner intended the plain-file format specifically; PID-reuse fail-closed limitation recorded.
- **Still OPEN:** publication-history blocker (`19c3e8a/.probe-a7/out.txt`; target commits zero findings), owner acceptance/merge, CP-P10/frontend integration, full T-U/HTTP matrix, browser E2E, CP-P9 low findings/A17 gaps, exact-commit Codex verification of `8242881`. No push/merge/deploy/real data; frozen `e6a4316` untouched.
- Evidence: `../evidence/MYRA-L2-Task10-checkpoint-register-update-2026-12-01.md`.

## Update — 2026-12-01 15:35 (Task-10 final; CP-P10 progress; Codex-credits blocker — owner decision required)

- **Dashboard:** clean-host Codex exact-commit **PASS** for `acd3740` (full 1148/1148, T-PS-6c 20/20, typecheck/build/publication/secrets PASS; UI evidence `4af65f5`). Dashboard full-suite stability gate **CLOSED for `acd3740`**; historical 1147/1148 and BLOCKED attempts preserved; frozen `e6a4316` remains owner-conditional UI checkpoint and its own full-suite gate remains OPEN.
- **CP-P9:** final `57e7427` verified — Claude final review **APPROVED** and Codex exact-commit **PASS** (full 1113/1113, API 879/879, N1 resolved; evidence `91a0794`); implementation verification only, not owner acceptance/merge.
- **OD-9:** SQLite transactional lock file remains in `dataDir`; no owner amendment required for security intent/location unless plain-file format was specifically intended; PID-reuse fail-closed limitation (evidence in `f9b031f`).
- **Spawned/race coverage:** `8242881` + `b1b4f5e` add spawned `main.ts` lock-held/normal startup, spawned unsupported-schema/migration-failure (health/readiness live, extraction degraded/disclosed via authenticated router) and HTTP multi-generation/expiry ack tests; builder-only (full 1118/1118, API 884/884), **no independent verification of these test-only additions claimed**; full T-U/HTTP matrix remains partial.
- **CP-P10 UI:** commits `24c09a0`→`84be477`→`28f78ef`→`40f465d` (Option B persistent warning/destructive ack, manual assertions UI/API client, UI-R1/R2/R3 fixes). Coordinator full maintained **1252/1252**, typecheck/build/publication/secrets PASS; builder Playwright 27/27. Claude failover review of `40f465d` **APPROVED** (targeted 253/253); fresh Claude failover exact-commit Playwright **27/27 PASS**, 34.1 s, clean clone/port cleaned (UI evidence `eba09dc`) — recorded as **failover browser evidence, not Codex**.
- **OWNER DECISION REQUIRED — Codex credits:** Codex workspace is **out of credits** (independently reproduced: `codex exec` exit 1, `Your workspace is out of credits. Ask your workspace owner to refill in order to continue.`). Final exact-commit Codex verification of UI `40f465d` is **BLOCKED/outstanding; no Codex verdict; CP-P10 is not checkpoint-verified.** Owner must (A) refill Codex credits, or (B) explicitly authorize Claude failover as the independent-verification standard for CP-P10/final UI. Failover review/browser evidence does not replace Codex.
- **Publication history remains BLOCKED** (`19c3e8a` / `.probe-a7/out.txt`; target commits zero findings). Owner acceptance/merge, security, publication, integration and exact-commit Codex gates remain OPEN; no push/merge/deploy/real data; frozen `e6a4316` untouched.
- Remaining CP-P10 work: real-backend UI/API end-to-end wiring, independent browser beyond Chromium, edit UI, confirmed-only reload/manual session-change cleanup; contract file absent from UI branch.
- Evidence: `../evidence/MYRA-L2-Task10-final-checkpoint-2026-12-01.md`.

## Update — 2026-12-01 22:00 (Task-10 completion: CP-P10 Codex PASS; credits restored)

- **CP-P10 independent-verification gate CLOSED for the final UI snapshot** by independent Codex exact-commit **PASS** at code commit `97f05b2` (parent `6b9993b`; whitespace-only diagnostic fix) with UI evidence commit `74492df`. Codex rounds: `20c82b2` 1257/1257 → CHANGES_REQUIRED UI-R4..R8; `5698cd6` 1262/1262 → UI-R9; `a6d899e` 1264/1264 with UI-R4..R9 CLOSED and independent Chromium+Firefox PASS; `6b9993b` 1264/1264 + final probes; `97f05b2` final PASS with Chromium+Firefox probes (warningSeen, deletionDate, reviewRan, manualEntry, confirmedManualAssertion, no page errors, ports free); parent-suite evidence recorded for the whitespace-only commit. RED/GREEN recorded; typecheck/build/publication 12/12/secret self-tests 7/7; npm audit 0/omit-dev 0.
- **Codex credits restored and operational** (harmless read-only exec re-confirmed exit 0 at this checkpoint; prior out-of-credits blocker resolved).
- **Builder synthetic E2E final evidence** on Chromium and Firefox 159.0: create synthetic account/case/PDF, stage old extraction, restart backend, warning/deletion datetime, destructive ack, review runs showing `FICT-0001`, manual assertion create/edit/confirm with provenance label; no provider/page errors, temp cleaned (builder evidence; Codex independently probed the exact final commit on both engines).
- **Remaining OPEN:** owner acceptance/merge/security certification/publication; publication-history blocker `19c3e8a`/`.probe-a7/out.txt`; WebKit not exercised; Firefox independent only with verifier-sandbox flags; final UI snapshot is **not owner acceptance**; integration/remaining gates. No push/merge/deploy/real data; frozen `e6a4316` untouched.
- Evidence: `../evidence/MYRA-L2-Task10-completion-CP-P10-2026-12-01.md`; UI evidence `docs/evidence/MYRA-L2-CP-P10-final-verification-2026-12-01.md` (commit `74492df`).

## Update — 2026-12-02 00:20 (new phase: approved-MVP audit + integrated synthetic rehearsal candidate)

- **Audit:** `docs/evidence/MVP-feature-coverage-and-integration-audit-2026-12-02.md` at persistence tip `fb47588` (parent `4c60089`) classifies F1 accounts/organizer and F2 organizer/review as substantially ready; F3 employment journey + approval-gated draft ready synthetically; F4 synthetic legal RAG ready; F5 fictional court fallback + manual official lookup ready; Myra avatar/voice remains a bounded separate prototype; Myra text/RAG/document-informed guidance, onboarding, persisted action plans, advanced voice, live court and full recovery are future/open. Dec-14 five-feature synthetic acceptance still requires owner acceptance and full accessibility/recovery disclosures.
- **New gap implementations verified:** UI `8c5f1f8` (parent `74492df`) closes court fictional fallback FR-21–26, employment response draft FR-14/15 and live privacy accuracy FR-04; Codex returned CHANGES_REQUIRED F1–F3; corrections `1605752` — **Codex exact-commit PASS: full 1278/1278, dashboard Playwright 28/28, typecheck/build/publication 12/12, secrets PASS; F1–F3 closed; court a11y verified; no scope creep/server changes.** Prospective RED recorded. Evidence: UI `docs/evidence/MYRA-L2-MVP-coverage-gap-implementation-2026-12-02.md`.
- **Integrated synthetic rehearsal candidate:** backend `4c60089` + UI `3879c0b` (app source verified at `1605752`); runbook `docs/evidence/OWNER-REHEARSAL-integrated-demo-2026-12-03.md` at persistence `fb47588` documents the private synthetic startup (`PSC_RUNTIME_DIR` temp, `PSC_E2E_NO_KEY=1`, `PSC_EXTRACTION_ENABLED=1`, UI `http://127.0.0.1:5173/`) and flow. **Codex focused PASS on integrated probe `3654801` for Chromium and Firefox 159.0** (live account/case/PDF, retention warning/ack, review `FICT-0001`, manual create/edit/confirm, employment draft approval gate, fictional court search/selection, live privacy accuracy, synthetic legal RAG; no page errors/provider/off-site court, ports clean). Builder Chromium+Firefox PASS; diagnostic header redaction in `3879c0b` (low finding, diagnostic-only). Frozen classroom fallback `e6a4316` preserved and separate.
- **Remaining OPEN:** owner acceptance/merge/security certification/publication; publication-history blocker `19c3e8a`/`.probe-a7/out.txt`; R13 upload-memory containment; R19 backup/recovery/account lifecycle; full WCAG/screen-reader audit; WebKit not exercised; live court not permitted/implemented; no real records/provider transmission; no push/merge/deploy. Integrated candidate is **not** owner acceptance.
- Evidence: `../evidence/MYRA-L2-new-phase-MVP-audit-rehearsal-2026-12-02.md`.

## Update — 2026-12-02 03:10 (requirement reconciliation + final employment PASS; candidate 4843b34)

- **Reconciliation recorded** (`docs/evidence/MVP-requirements-reconciliation-2026-12-02.md` at persistence `01f049c`), correcting over-broad "future" wording without changing approved requirements: (1) Nuance avatar/voice = subsequently approved bounded prototype, NOT a five-feature MVP requirement, integration NOT approved; (2) functional/model-backed Myra text = partially in-scope owner preference, NOT approved — requires explicit owner provider/consent/scope decision; (3) document-informed legal guidance = OD-6 constraint approved, feature NOT approved; (4) standalone F4 RAG required and complete synthetically, Myra RAG integration NOT approved; (5) plain-language employment explanations F3/FR-12/FR-13 required — final verification PASS at UI `4843b34`; (6) personalized action plans + guided onboarding = explicit future backlog, not authorized expansion; (7) account deletion + backup/recovery = approved FR-04/NFR-05/R18/R19 requirements explicitly deferred to E1-S3, OPEN, required for full MVP/Dec-14 acceptance but not the private synthetic Thursday rehearsal.
- **Final employment verification:** UI `4843b34` (parent `09f1dfb`) — Codex exact-commit **PASS** (full 1287/1287, Playwright 28/28, typecheck/build/publication 12/12/secrets, 100 targeted negation/date assertions, date provenance, integrated Chromium+Firefox rehearsal probes PASS); earlier `2a96c0d`/`0494404`/`09f1dfb` superseded; evidence at UI docs `9ba7b88`.
- **Candidate:** backend `4c60089` + UI `4843b34` per the audit amendment/lead state; earlier probe `3654801` evidence applies to the prior snapshot. **Runbook correction:** persistence `921cfe7` (parent `01f049c`; docs-only, runbook only) updates Candidate identity to backend `4c60089` + UI `4843b34` and verification bullets to final Codex PASS `4843b34` (full 1287/1287, Playwright 28/28, typecheck/build/publication 12/12/secrets, targeted employment assertions); prior `1605752` retained as history; publication check passed. The earlier stale-table/count discrepancy is resolved; no stale-table gap remains. Frozen fallback `e6a4316` untouched.
- **Remaining owner decisions:** provider-backed/functional Myra text/conversation; document-informed legal guidance; Myra RAG integration; integrated Nuance avatar/voice (provider/consent/scope). Approved but deferred to E1-S3: account deletion and backup/recovery (OPEN; required for full MVP/Dec-14 acceptance, not the private synthetic rehearsal). Open gates: owner acceptance/merge/security certification/publication; publication-history blocker `19c3e8a`; R13; R19; full WCAG/screen-reader; WebKit; live court/real legal source not approved; no push/merge/deploy/real data.
- Evidence: `../evidence/MYRA-L2-requirements-reconciliation-register-update-2026-12-02.md`.
