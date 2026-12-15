# Owner Decision Register — 2026-11-30

Permanent record of owner decisions resolved on 2026-11-30. Historical OD packet: `docs/evidence/MYRA-L2-owner-decision-packet-2026-11-30.md` (commit `8c7338d`). This register does not rewrite the original provenance limitation.

## Decisions

| # | ID | Owner decision | Status |
|---|---|---|---|
| 1 | OD-1 | Separate HKDF-SHA256 subkeys `extraction-key-v1` and `extraction-index-key-v1` from the existing master key; ADR-0003 addendum required. | APPROVED |
| 2 | OD-2 | Persist wall-timeout as retryable error; explicit user retry only; no automatic rerun. | APPROVED |
| 3 | OD-3 | Delete outdated extraction results and corrections after extractor-version upgrades; preserve original documents; warn before correction removal; never charge again for system-upgrade reprocessing. | APPROVED |
| 4 | OD-4 | Block extraction routes while feature inactive; preserve original document access and required deletion purges. | APPROVED |
| 5 | OD-5 | Adjustable 10 extraction starts per 10 minutes per account; 60 PATCH requests per minute per account. | APPROVED |
| 6 | OD-6 | Only reviewed/confirmed extracted information enters Myra personalized case context. | APPROVED |
| 7 | OD-7 | No separate page-text route in this MVP slice; future enhancement. | APPROVED |
| 8 | OD-8 | Defer additional secure_delete/WAL physical-erasure mitigation; mandatory encryption/deletion/authorization/backup/privacy remain; no guaranteed physical-erasure claim. | APPROVED |
| 9 | OD-9 | Single-process lock with concrete safe stale-lock recovery; never silently delete a live lock. | APPROVED |
| 10 | OD-10 | Continue bounded authorized processing after client disconnect; prevent duplicate processing; respect deletion invalidation. | APPROVED |
| 11 | OD-11 | Plaintext generic structural `field_id` labels only; encrypt sensitive values; no personal information in structural labels. | APPROVED |
| 12 | OD-12 | Original 14-finding review unrecoverable; authorize fresh comprehensive Codex independent contract review; preserve provenance limitation. | APPROVED |
| 13 | R13 | Controlled synthetic-only uploads approved for capstone; synthetic-only boundary enforced; no real/untrusted documents; R13 remains blocker before real-user access/public release; no complete upload-memory-containment claim. | APPROVED WITH OPEN BLOCKER |
| 14 | ENGINE | Conditional owner acceptance of technical engine checkpoint `7fc6c64`, evidence commit `2572a5b`, synthetic-only development only. Preserve all residual findings. Evidence-only commit has no runtime changes. | CONDITIONAL |
| 15 | F-09 | Approve a narrow manual-assertion path for unsupported/unreadable documents: distinct from automatic extraction, encrypted, authorized, allowlisted fields, provenance, explicit confirmation required before Myra context, labelled not independently verified, deletion protections, no OCR/new dependencies. Estimated additional work 4–8 active hours; implementation at CP-P9 after core persistence/API. | APPROVED |

## Gate effects

- Gate 2 (OD-1..OD-11) is satisfied by this owner approval.
- Gate 1 provenance action is satisfied by OD-12 option B: fresh comprehensive Codex review is required and must not treat P-01..P-14 as an original mapping.
- Gate 3 engine conditional acceptance is recorded; production/real-record authorization is not granted.
- CP-P0 may start only after the fresh Codex contract review and correction of confirmed blocking defects.

## Boundaries

No push, merge, deployment, publication, owner-runtime access, real records, paid processing or unauthorized external AI. R13 must remain visible as a security blocker.

## 2026-11-30 — dashboard checkpoint, independent-verification failover and continuous execution

| # | ID | Owner decision | Status |
|---|---|---|---|
| 16 | DASHBOARD-UI | Conditional acceptance of dashboard commit `e6a4316ad0c84cb556738d0b8909494981c5f321` (branch `feature/myra-l2-dashboard-ui`, parent `085f6f0`) for controlled, UI-only synthetic owner testing. Codex verification, full-suite stability, integration, security and publication gates are explicitly not waived; no merge approval. | CONDITIONAL |
| 17 | VERIF-FAILOVER | Owner-authorized independent-verification failover where Codex is unavailable: Claude Code independent verification of engine correction `6ede96e` (record commit `4623466`), Claude Code CP-P6 independent review (CHANGES_REQUIRED), and DeepSeek subagent failover verification of dashboard `e6a4316` (record commit `141e24d`, local docs branch). Failover records are not Codex verification; self-certification remains forbidden. | APPROVED |

Owner directive of the same date: keep `e6a4316` frozen for the Dec 3 owner-testing and Dec 4 classroom-demonstration sessions; continue all unblocked lanes (persistence, API, integration); assign T-PS-6c to the extraction engine lane; record the dock button-width issue as a LOW-priority follow-up; maintain the permanent registers and evidence; prioritize Dec 3 owner-testing readiness, Dec 4 classroom demonstration and Dec 14 capstone; maintain at most one heavyweight test workload; no push, merge, deployment, real document processing, unauthorized external transmission, security-control weakening or gate bypass.

**Effect:** no additional gate is satisfied by items 16–17. OD-1..OD-15, R13 and every risk/security blocker status above remain unchanged and visible.

## 2026-11-30 — C6-1, C6-2 and C6-8 owner decisions

| # | ID | Owner decision | Status |
|---|---|---|---|
| 18 | C6-1 | **Option A — warn before destructive upgrade reprocessing.** Preserve original documents; warn before deleting outdated extraction data and corrections; prevent outdated information entering Myra's context; require explicit acknowledgement for early destructive reprocessing, subject to the C6-2 controlled expiration policy. | APPROVED |
| 19 | C6-2 | **Option C — controlled retention.** Retain outdated extraction data and corrections encrypted for a maximum of 30 days; display a persistent warning and clear deletion date; allow explicit acknowledgement/authorization for earlier reprocessing; automatically expire after the disclosed period with advance notice; preserve original documents; honor authorized user-requested deletion without waiting for expiration; never charge users for system-required upgrade reprocessing; no physical-erasure claim for encrypted database or backup remnants. Define and independently review the acknowledgement API, authorization, retention enforcement, restart recovery, expiration behavior and warning semantics before implementation. | APPROVED |
| 20 | C6-8 | **Option C — conditional TDD exception.** Permanently document both CP-P5 and CP-P6 deviations; require independent behavioral verification of affected functionality; preserve existing implementation and evidence; do not retroactively classify either checkpoint as TDD-compliant; require prospective RED → GREEN → REFACTOR for all subsequent behavior changes; prohibit self-certification; immediately escalate any further TDD deviation. | APPROVED |

**Owner execution directive:** update the relevant contracts, ADRs, permanent registers and acceptance criteria; obtain independent contract review and resolve findings **before** proceeding with affected implementation; advance CP-P6 corrections, CP-P7 wiring, CP-P8 acknowledgement functionality, CP-P9 manual assertions and secure UI/API integration as dependencies permit; keep the frozen `e6a4316` classroom-demonstration checkpoint; maintain all existing security, independent verification, publication and owner-acceptance gates; no push, merge, deployment, real data, unauthorized external transmission or security-control weakening.

**Effect:** items 18–20 are decisions, not implementation or verification. Affected CP-P7/CP-P8 implementation remains gated on an independently reviewed and resolved contract/ADR/acceptance-criteria update. No gate or risk is closed. Full checklist and required contract surfaces: `../evidence/MYRA-L2-owner-decisions-C6-1-C6-2-C6-8-2026-11-30.md`.

## 2026-11-30 — C6-2 retention scheduling (Option B, deadline-compliant)

| # | ID | Owner decision | Status |
|---|---|---|---|
| 21 | C6-2-RETENTION | **Option B — deadline-compliant retention.** Preserve the approved maximum 30-day retention; **no additional planned 60-minute sweep allowance is authorized**. Implement deadline-compliant cleanup scheduling and independently verify its behavior. Explicitly disclose that storage failures may prevent deletion indefinitely until recovery; during such failures affected information must remain encrypted, inaccessible and excluded from Myra's context; complete overdue deletion on recovery. Resolve F1, F2, all remaining LOW findings (L1–L5) and missing prospective test requirements. Synchronize contract, ADR, acceptance criteria, evidence and permanent registers. Assign Codex the fresh independent review of the exact amended contract commit. Resume affected CP-P7/CP-P8 implementation only after independent contract approval. Keep unblocked development and independent verification lanes progressing with prospective TDD, single-writer ownership, isolated worktrees and one heavyweight test workload. No push, merge, deployment, real data, unauthorized external transmission or security-control weakening. | APPROVED |

**Effect:** item 21 supersedes the "pending owner disposition" treatment of the ≤60-minute overshoot in the review chain (contracts `a1b0bb7`/`5f6caf7`/`b104278`); no planned overshoot exists to accept. Item 19 (C6-2 Option C) remains historical; item 21 fixes the scheduling interpretation. Affected CP-P7/CP-P8 implementation remains **HELD** until the Option B contract amendment receives a fresh independent review (Codex assigned) with findings resolved. No gate or risk is closed. Evidence: `../evidence/MYRA-L2-owner-retention-optionB-2026-11-30.md`.

## 2026-12-02 — Myra integration and financial/provider authorization

Owner decisions recorded after the Myra phase-1 local implementation and the provider/E1-S3 evidence. These approve bounded local/synthetic scope and continuing E1-S3; they do **not** authorize live provider/model activation, spending, real records, merge or deployment. Prior rows and their effects remain preserved unchanged.

| # | ID | Owner decision | Status |
|---|---|---|---|
| 22 | OD-22 CONTROLLED-MYRA-TEXT | Functional conversational text with RAG/authoritative citations/uncertainty/safe fallback, explicit consent/privacy, synthetic-only initial testing — **bounded approval**. **No model/provider activation; local deterministic implementation only; any live provider/model use remains separate owner approval.** | APPROVED (bounded) |
| 23 | OD-23 CONSENT-DOCUMENT-GUIDANCE | Document-informed guidance only from reviewed/confirmed information with explicit permission; plain-language explanations/legal information/next steps; revoke; no unsupported legal conclusions/outcome guarantees. | APPROVED |
| 24 | OD-24 AVATAR-VOICE | Investigate/integrate the existing Nuance appearance/voice/personality; optional voice; reliable text fallback; verify provider capability/privacy/latency/reliability/cost. **No additional spend/live activation.** | APPROVED |
| 25 | OD-25 PROVIDER-FINANCIAL-LIMIT | No additional spending/subscriptions/paid requests/live provider activation without separate owner approval; determine existing arrangements; local/mocks only; record estimated conversation costs/spending controls only if evidence exists. | APPROVED |
| 26 | OD-26 E1-S3-CONTINUE | Continue authorized E1-S3 account deletion/backup/recovery; account deletion/backup policy decisions below are still required. E1-S3 work is required, not future backlog. | APPROVED |
| — | TDD-MYRA-1 | Initial Myra server/UI scaffolds were implemented before behavioral tests; C6-8 requires immediate escalation; no prospective RED claim for those scaffolds. Subsequent findings V1–V6 used prospective RED. | **ESCALATED — OWNER DISPOSITION REQUIRED, NOT APPROVED.** No self-certification. |

**Owner requirements outstanding after OD-22..OD-26:** no provider/model activation, no live avatar/voice activation, no additional spending/subscriptions/paid requests, no real records, no push/merge/deployment. Account deletion and backup/recovery policy decisions remain required (see the E1-S3 synthetic rehearsal evidence). TDD-MYRA-1 remains an open owner-disposition item; no prospective RED is claimed for the initial scaffolds. No security, publication or acceptance gate is closed by these items.

## 2026-12-02 — Myra phase 2 and E1-S3 policy decisions

Owner policy decisions recorded after the phase-1 Myra authorization and the E1-S3 synthetic rehearsal. **All eight items below are APPROVED at policy level only. Implementation has NOT started and is BLOCKED pending a precise security contract and independent review; no such contract exists yet, and no implementation/verification is claimed.** These decisions do not authorize live provider/model activation, paid requests, subscriptions or spending, real records, push, merge or deployment, and they do not close any security/publication/acceptance gate. Prior rows and effects remain preserved unchanged.

| # | ID | Owner decision | Status |
|---|---|---|---|
| 27 | OD-27 TDD-MYRA-1-CONDITIONAL | **Conditional acceptance** of the initial Myra TDD deviation: permanently document it; require independent **Claude** review and full independent **Codex** regression; resolve cross-tab consent revocation, in-flight responses, initial-load session changes and out-of-order revalidation; **prospective RED→GREEN→REFACTOR from this point onward; do not retroactively claim TDD compliance.** | APPROVED (conditional) |
| 28 | OD-28 PROVIDER-INVESTIGATION-CONTINUE | Approved local development/provider mocks plus investigation of AI model pricing, Nuance plan coverage, privacy terms, and spending limits/safeguards; findings presented for separate owner approval. **No live activation, paid requests, subscriptions or spending authorized.** | APPROVED |
| 29 | OD-29 ACCOUNT-DELETION-AUTH | Account deletion requires recent secure identity verification, explanation of consequences, and typed `DELETE` confirmation. | APPROVED |
| 30 | OD-30 DELETION-SCOPE | Delete account information, documents, cases, extractions, corrections, conversations, action plans and associated private data; revoke permissions and sessions; provide a non-sensitive deletion confirmation; retain only strictly necessary non-identifying security records. | APPROVED |
| 31 | OD-31 BACKUP-RETENTION | Encrypted backups expire within 30 days under normal operation; prevent permanently deleted accounts/information from being resurrected during restoration; restrict backup access to authorized recovery; automatic expiration, failure detection, and truthful disclosure; **no guaranteed physical erasure or successful expiration during unresolved storage failures.** | APPROVED |
| 32 | OD-32 GLOBAL-REVOCATION | Invalidate all sessions/devices; revoke Myra permissions; cancel or safely invalidate pending operations; prevent stale requests from recreating deleted information. | APPROVED |
| 33 | OD-33 ACCOUNT-RECOVERY | Approved **30-day recovery** (not seven days): immediately disable normal access and revoke sessions; retained information encrypted and inaccessible; secure identity verification; automatically complete permanent deletion at the deadline; immediate permanent deletion option; new account required after permanent deletion; recovery period is distinct from the separate 30-day backup retention. | APPROVED |
| 34 | OD-34 PRIVACY-TRANSPARENCY | Plain-language deletion/retention disclosures, scheduled permanent deletion dates, recovery/immediate-deletion options, backup retention/cleanup limitations, Myra permission/revocation information; **never falsely claim physical erasure.** | APPROVED |

**TDD-MYRA-1 status amendment (append-only):** the earlier 2026-12-02 row recording TDD-MYRA-1 as **ESCALATED** is superseded for current status by **OD-27 conditional acceptance**. The original escalation remains visible. Conditional acceptance is **not retroactive TDD compliance**; the unresolved Myra race coverage and the required independent Claude review/full Codex regression remain outstanding.

**Implementation gate:** OD-29..OD-34 approve E1-S3 security/product policy but **implementation is NOT started**. Required next step: a precise security contract covering deletion scope/authentication, recovery state machine, backup retention/no-resurrection/access controls/key custody, global revocation and in-flight cancellation, and truthful disclosures; then independent review; then prospective TDD implementation and independent verification. No contract is claimed to exist and no implementation or verification has been performed. **Effect:** policy approvals only; no gate or risk is closed; no provider spend/live activation; account deletion/recovery/backup are required E1-S3 work, not future backlog.

## 2026-12-02 — E1-S3 contract review decisions

Owner decisions on the four E1-S3 contract-review questions (O-1..O-4). **All four are APPROVED for the synthetic-local contract revision, and implementation remains BLOCKED pending independent re-review of the revised contract with material findings closed, prospective RED→GREEN→REFACTOR, and exact-commit independent verification. No implementation or verification is claimed; the contract remains a proposal, not a reviewed/approved contract.** Prior rows and effects remain preserved unchanged.

| # | ID | Owner decision | Status |
|---|---|---|---|
| 35 | OD-35 TOMBSTONE-RETENTION | Retain minimal authenticated pseudonymous tombstones while any affected backup may exist or cleanup is unverified; after verified retirement and owner-approved review, delete/minimize them; disclose possible retention beyond 30 days; **no unconditional calendar deletion that could enable resurrection.** | APPROVED |
| 36 | OD-36 KEY-CUSTODY | Keep backup keys, ledger authentication/token/anchor keys and the existing shared data keys separate; the synthetic recovery tool runs only under the owner-designated local principal with effective-ACL verification; key loss makes the corresponding backups/recovery unrecoverable; account deletion must not destroy the shared data key; production custody is deferred. | APPROVED |
| 37 | OD-37 RECOVERY-SECRET | Client-generated high-entropy recovery secret displayed and saved before submission; only its hash is sent; a lost deletion response does not lose recovery ability; the secret is sensitive and memory-only (no logs/cache/URL/analytics). | APPROVED |
| 38 | OD-38 BACKUP-SCOPE | Owner-authorized manual backups only for the synthetic demo; no automatic scheduled backups; manual assertions remain excluded under the existing F-09 rule, and backup recovery loss must be disclosed; later inclusion or scheduling requires owner/contract approval. | APPROVED |

**Contract status (append-only):** the E1-S3 security contract at `9a561fa` resolved the Codex **F01–F12** technical findings and isolated the owner decisions; HEAD `42781f4` adds the owner resolutions as contract §14 (O-1..O-4 → OD-35..OD-38). **Independent contract re-review is the next gate and must complete before any E1-S3 code.** The contract is not approved by this record, and no implementation, test, migration or verification exists yet for E1-S3.

**Effect:** OD-35..OD-38 resolve the four owner contract questions for the synthetic-local design only. No security, publication, acceptance, recovery or backup gate is closed; R18/R19, R13, publication-history `19c3e8a`, accessibility/WebKit, security certification and owner acceptance/merge/publication remain OPEN; no provider spend/live activation or real records. E1-S3 deletion/recovery/backup remain required work, not future backlog.

## 2026-12-02 — Owner priority reset: Myra first, E1-S3 paused

**Owner directive (planning/priority only; all prior decisions OD-1..OD-38 remain in force, and no requirement is removed, downgraded or reclassified):**

- **Myra is the highest development priority for the Dec-14 demonstration.** **Myra OD-27 conditional TDD acceptance is still NOT satisfied:** independent Codex full regression on UI `0a47f33`/server `133b41e` returned **CHANGES_REQUIRED** with **F1–F5**, and its full-suite/browser environment was **BLOCKED**. Builder fixes at UI `c03f190` (Myra page **22/22** + client **3/3**, full maintained UI **1312/1312**, Playwright **28/28**, integrated probes PASS) **are not yet independently re-verified**. Independent **Claude** review is in progress and **must not be claimed as complete**. A fresh **full independent Codex regression** remains required.
- **E1-S3 implementation and contract revisions are PAUSED after the safe checkpoint.** E1-S3 remains an **outstanding MVP requirement — NOT abandoned and NOT future backlog**. The independently approved lifecycle contract **`41b81f7`** is preserved; the recovery utility + global session-revocation checkpoint **`1226e74`** is preserved (focused **13/13**, typecheck/build/publication 12/12/secrets; **no full-suite or independent verification**). No further E1-S3 deletion/recovery/backup API, UI, migration or contract revision is authorized while paused. No E1-S3 code exists beyond that utility checkpoint.
- **No provider activation, spending or live voice.** The OD-28 boundary remains: no live provider/model/avatar activation, paid request, subscription or spending.
- Preserved frozen `e6a4316`, rehearsal backend `4c60089` and UI `4843b34`; all **R13/R18/R19**, publication-history, accessibility, security, owner-acceptance and merge gates remain **OPEN**.

**Effect:** priority/planning directive only. It does not approve Myra verification, close OD-27, assert any E1-S3 implementation/verification beyond the documented utility checkpoint, or close any gate/risk. No contract or code was changed by this record.

## 2026-12-02 — OD-27 verification status: Claude condition satisfied, Codex condition not

**Append-only status update to OD-27; all prior decisions remain unchanged. OD-27 as a whole is still NOT satisfied because its full independent Codex regression condition is outstanding.**

- **OD-27 Claude-review condition — SATISFIED.** Independent **Claude Code (model `claude-opus-5.5`)** reviewed the exact UI `c03f190` + server `133b41e` in read-only/no-edit mode and ran the targeted Myra suite **25/25**; verdict **APPROVED** for the OD-27 Claude-review requirement. Low **C1** (UI consistency: page can briefly set busy false with the old consent value while revalidation is pending; server re-checks consent per request so no disclosure) remains **LOW/unclosed**; **C2/C3 informational**. Claude did not run the full suite, Playwright, build/probes or server tests and does not claim them. Evidence commits `bda8d1a`/`01cfb8a` (`docs/evidence/MYRA-L2-OD27-verification-2026-12-02.md`).
- **OD-27 full independent Codex regression condition — NOT SATISFIED.** A fresh full independent Codex regression on exact UI `c03f190` + server `133b41e` was attempted and remained **BLOCKED by verifier environment**: actual independent UI full maintained **1312/1312**, Myra targeted **25/25**, F1–F5 diagnostic scenarios **5/5** expected safe observations, **Chromium integrated probe PASS**; all **28 Playwright cases reported passing but the runner stalled during teardown** (no dashboard PASS claimed); **Firefox target crashed** (`browserContext.newPage` tab-subprocess/framebuffer errors; application flow never started); server full/API suites **stalled** after the Vitest banner (an earlier API attempt was **898/899** with the single failure caused only by the disposable directory-name rule; configuration diagnostic 8/8 passed once renamed). No aggregate Codex PASS exists. Evidence commit `b0ed793`.
- **Interpretation:** the remaining work is **verifier environment stabilization and a fresh full independent Codex pass**, not a new Myra architecture/finding. No new Myra defect was reproduced in the final attempt; the F1–F5 fixes are supported by Claude approval, independent source inspection, exact-snapshot UI full-suite/Myra results and the Chromium probe, but that does not satisfy a full independent Codex regression.
- **E1-S3 remains paused** after checkpoint `1226e74`; approved contract `41b81f7` preserved; no E1-S3 code beyond the recovery utility/session-revocation primitive. No provider activation/spend/live voice; no owner acceptance/merge; all R13/R18/R19/publication/accessibility/security/owner gates remain **OPEN**. Preserved `e6a4316`/`4c60089`/`4843b34`.

**Effect:** records verification status only. It does not close OD-27, close C1, approve merge/owner acceptance, authorize provider spend, or claim an E1-S3 implementation beyond the documented checkpoint. No gate/risk is closed.

## 2026-12-02 — OD-27 browser-gate update: probes PASS, full regression still unsatisfied

**Append-only status update; prior OD-27 rows/effects remain preserved and unchanged in substance.**

- **Fresh independent Codex browser gate on exact UI `c03f190`/server `133b41e` now PASSED both Chromium 159.0 and Firefox 159.0 integrated probes** (Myra consent/guidance/revoke flags true, no page errors). This required documented verifier-environment flags: clone-local browser cache plus `MOZ_DISABLE_CONTENT_SANDBOX=1`, `MOZ_DISABLE_GMP_SANDBOX=1`, `MOZ_DISABLE_GPU_SANDBOX=1`, `MOZ_CRASHREPORTER_DISABLE=1`, `MOZ_HEADLESS=1`, `LIBGL_ALWAYS_SOFTWARE=1`. This resolves the earlier Firefox target-crash as a verifier-environment issue, **not an application defect**; no application source changed.
- **Independent results:** Myra targeted **25/25**, server Myra **15/15**, server typecheck PASS; exact UI full **1312/1312** had previously independently passed on the exact commit; **Chromium/Firefox integrated probes PASS**. Dashboard Playwright: **all 28 cases reported passing but the runner stalled during teardown with non-zero aggregate exit — no dashboard aggregate PASS is claimed.** Full server/API execution remains incomplete.
- **OD-27 remains UNSATISFIED:** the required full independent regression still lacks a **clean dashboard runner exit 0** and **full server/API execution**; **C1 remains LOW/unclosed**. Do not claim OD-27 closure or owner acceptance on the basis of the browser probes.
- **E1-S3 remains paused** after checkpoint `1226e74`; approved contract `41b81f7` preserved; no E1-S3 code beyond the recovery utility/session-revocation primitive. **No provider activation/spend/live voice; no owner acceptance/merge; all R13/R18/R19/publication/accessibility/security/owner gates remain OPEN.** Preserved `e6a4316`/`4c60089`/`4843b34`. Evidence: UI docs commit `8529dd1` (`docs/evidence/MYRA-L2-OD27-verification-2026-12-02.md`), prior actual results `b0ed793`.

**Effect:** verification-status record only. Browser probes PASS; full independent regression and OD-27 remain unsatisfied; C1 remains LOW/unclosed; no gate, risk or acceptance condition is closed.

## 2026-12-02 — OD-27 dashboard harness PASS: UI/browser scope satisfied, overall still unsatisfied

**Append-only final verification-status update; prior rows/effects are preserved. No application source changed.**

- **Fresh independent Codex dashboard harness PASSED on exact UI `c03f190` / server `133b41e`:** dashboard Playwright **28/28 passed, exit 0**, using a verification-only harness with an externally started Vite and no managed `webServer` teardown; **Chromium 159.0 and Firefox 159.0 integrated Myra probes PASS** (consent/guidance/revoke flags true, no page errors); independent Myra targeted **25/25**; server Myra **15/15**; UI and server typecheck PASS; the prior independent exact-snapshot UI full maintained **1312/1312** on `c03f190` is carried (not rerun in this final gate). Evidence: UI docs commit **`c2fef8b`**.
- **OD-27 UI/browser scope — SATISFIED.**
- **Server full maintained/API — still BLOCKED:** a sharded attempt stalled after the Vitest banner before any test count, and earlier attempts also stalled in the verifier environment; **no full server/API PASS is claimed** (the server Myra subset is independently **15/15** with typecheck PASS).
- **OD-27 overall — still UNSATISFIED pending an owner decision:** (A) accept the independent UI/browser full regression plus server-targeted evidence as sufficient for OD-27, or (B) require a clean full server/API regression run. This is an owner decision; do not claim OD-27 closure before it.
- **C1 remains LOW/unclosed.** E1-S3 remains paused after checkpoint `1226e74`; approved contract `41b81f7` preserved; no E1-S3 code beyond the recovery utility/session revocation. No provider activation/spend/live voice; no owner acceptance/merge; all R13/R18/R19/publication/accessibility/security/owner gates remain OPEN. Preserved `e6a4316`/`4c60089`/`4843b34`.

**Effect:** verification-status record only. UI/browser scope satisfied; overall OD-27 requires the owner's sufficiency decision, C1 remains LOW/unclosed, and no gate/risk/acceptance condition is closed.

## 2026-12-02 — OD-27 verification conditions SATISFIED

**Append-only verification update. OD-27's required verification conditions are now satisfied for exact UI `c03f190` + server `133b41e`. This is verification evidence only — not owner acceptance, merge approval, security certification or publication approval.**

- **Claude independent review:** **APPROVED** exact UI `c03f190` + server `133b41e`; targeted Myra **25/25**; C1 LOW remains unclosed, C2/C3 informational; Claude did not run full suite/playwright/build/server and does not claim them.
- **Full independent Codex server regression PASS:** full maintained **1133/1133** (76 files, exit 0), API **899/899** (56 files, exit 0), typecheck/build/publication safety/`test:publication` 12/12/secrets PASS. (Full and API suites overlap; counts are not additive.)
- **Independent Codex UI:** full maintained **1312/1312** exact UI; dashboard verification-harness Playwright **28/28 exit 0**; Chromium 159.0 and Firefox 159.0 integrated Myra probes PASS (consent/guidance/revoke flags true, no page errors); Myra targeted **25/25**; server Myra **15/15**.
- **TDD/race conditions:** initial TDD deviation permanently documented and **not retroactively claimed**; required cross-tab consent revocation/in-flight, initial-load session changes and out-of-order revalidation gaps closed with prospective RED tests.
- **C1 remains LOW/unclosed** (UI consistency during consent revalidation: busy can be false with the old consent value; server re-checks consent and returns no document context, so no disclosure).
- No owner acceptance, merge, security certification or publication approval implied; no provider activation/spend/live voice; no real data, push, merge or deployment.
- **E1-S3 remains paused** after checkpoint `1226e74`; approved contract `41b81f7` preserved; E1-S3 remains an outstanding MVP requirement, not abandoned. All R13/R18/R19/publication/accessibility/security/owner gates remain OPEN. Preserved `e6a4316`/`4c60089`/`4843b34`. Evidence: UI docs commit `a008952` (`docs/evidence/MYRA-L2-OD27-verification-2026-12-02.md`).

**Effect:** OD-27 verification conditions satisfied; C1 stays LOW/unclosed as a follow-up; no owner acceptance/merge/security/publication or E1-S3 implementation is claimed; all gates remain OPEN.

## 2026-12-02 — Owner resumes development

Owner authorization to resume development after the paused E1-S3 checkpoint and the OD-27 verification completion. **All items below are APPROVED owner direction; they do not themselves implement anything, close owner acceptance/merge/security/publication gates, or authorize provider purchases, paid requests, live activation or spending.** Prior decisions OD-1..OD-38 remain in force and prior evidence is preserved.

| # | ID | Owner decision | Status |
|---|---|---|---|
| 39 | OD-39 MYRA-VERIFICATION-ACCEPT | Accept OD-27 as satisfied based on the reported independent verification; preserve prior evidence. Authorize the C1 LOW correction with the simplest safe implementation and prospective behavioral TDD; require focused independent verification/regression warranted by the change. | APPROVED |
| 40 | OD-40 CONVERSATIONAL-MYRA-PROVIDER-PREP | Authorize provider investigation and provider-independent integration preparation. Complete the Nuance Labs and affordable conversational-AI provider investigation; the objective is genuine natural conversational intelligence, not a deterministic chatbot. Deliver a concise recommendation covering capabilities, avatar/voice compatibility, existing subscription coverage, actual pricing/usage estimates, privacy/data retention, spending controls, and integration complexity/development time. **No purchases, paid requests, live activation or unauthorized transmission.** | APPROVED |
| 41 | OD-41 E1-S3-STAGED-IMPLEMENTATION | Authorize staged implementation under contract `41b81f7`, resuming from checkpoint `1226e74`. Sequence: account deletion/global session revocation; secure recovery; encrypted backups/no-resurrection; independent security verification. **No silent deferrals or scope reductions; preserve privacy requirements.** | APPROVED |
| 42 | OD-42 PARALLEL-DEVELOPMENT | DeepSeek coordinates, investigates and resumes E1-S3 backend; Claude corrects C1/UI; Codex independently verifies corrections/checkpoints. Prioritize conversational Myra after separate provider activation; integrate Nuance avatar/voice only after conversational intelligence is established. Isolated worktrees, one writer/component, one heavyweight workload. | APPROVED |
| 43 | OD-43 DEMO-READINESS | Preserve backend `4c60089`/UI `4843b34`/frozen `e6a4316`; the Dec 3 owner rehearsal, Dec 4 classroom and Dec 14 capstone must not be jeopardized. | APPROVED |

**Implementation status (explicit):** the C1 correction and E1-S3 continuation are authorized but **NOT started or done** by this record; no code or contract changed. No provider purchase, paid request, live activation, unauthorized transmission or spend occurred or is authorized. No owner acceptance, merge, security certification or publication is implied. Prior verification evidence is preserved and not re-run here.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication. No gate or risk is closed by this authorization. **Effect:** resumes development under the stated sequencing only; implementation and verification remain pending.

## 2026-12-02 — Resume progress: C1 verified/closed, provider recommendation, E1-S3 stage 1 backend checkpoint

**Append-only progress/status record; prior decisions OD-39..OD-43 and earlier rows remain unchanged. None of the items below is owner acceptance, merge, security certification or publication approval.**

- **C1 LOW correction — verified and closed for the authorized implementation.** Claude implemented the test-first UI correction at **`ac6151b`** (parent `a008952`); the test coverage was strengthened at **`dddbadc`** (parent `ac6151b`, test-only). Independent **Codex PASS** on exact **`dddbadc`**: Myra suite **27/27**, focused C1 cases **2/2**, typecheck PASS; full UI **1314/1314**, dashboard **28/28** and Chromium/Firefox probes were carried from `ac6151b` because application source is unchanged (not rerun in the focused verification). Evidence: UI docs commit `4b71e61`. **C1 is closed as a LOW finding; this is not owner acceptance/merge/security/publication.**
- **Conversational provider recommendation recorded** at persistence **`35394f1`** (parent `8db0f8d`), `docs/research/MYRA-provider-recommendation-2026-12-02.md`. Nuance official terms/AUP prohibit professional legal advice and sensitive/other-person data and describe broad recording/biometric/training rights; no public API pricing; current Nuance role is limited to a generic avatar/voice presentation layer. Recommendation: build a **text-only, provider-independent conversational adapter first**; primary paid candidate (separately authorized) Claude Haiku 5.5 at public list **$0.10/M input / $0.50/M output**, OpenAI GPT-5 mini at **$0.25/$2.00** as a fallback (its page lists it deprecated) and GPT-6.1 Terra at **$1.00/$5.00**; documented estimate **~$2 per 1,000 8-turn Haiku conversations** vs **~$6.40** for GPT-5 mini. No API subscription/credit coverage is determined; **no live request, activation, purchase or spend occurred**. Avatar/voice must not receive case/legal data under current Nuance terms; separate terms/activation required.
- **E1-S3 stage 1 backend checkpoint** at **`b81b0db`** (parent `242650e`): lifecycle store, deletion service, purge primitive, reauthentication/deletion HTTP routes, lifecycle auth guard, and global session/Myra revocation. **Builder verification only:** full server **1155/1155**, API **921/921**, typecheck/build/publication 12/12/audit/secrets PASS. **Backend only; no UI, recovery endpoint, encrypted backup/no-resurrection, or independent verification.** The HTTP route scaffold TDD deviation is disclosed and not claimed as prospective RED. **R18/R19 remain OPEN; E1-S3 is not complete and no independent security verification is claimed.**

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; no provider activation/spend. **Effect:** progress/verification status only; C1 closed as LOW, provider recommendation and stage-1 builder checkpoint recorded, and no E1-S3 completion, independent security verification or owner acceptance is claimed.

## 2026-12-02 — E1-S3 stage 1 independent verification; remaining stages and avatar decision

**Append-only status update; prior decisions OD-39..OD-43 remain unchanged. This is not full E1-S3 certification, owner acceptance, merge, security certification or publication approval.**

- **Independent Codex verification of exact E1-S3 stage 1 checkpoint `a0b94ae` — PASS:** targeted **37/37**, typecheck PASS; full server **1162/1162**, API **928/928**; one initial overlapping-run failure is preserved (sequential reduced-concurrency reruns passed with **no assertion or timeout change**); **S1-01..S1-06 VERIFIED FIXED**; **no new HIGH/MEDIUM** findings.
- **Stage 1 is backend only.** Still incomplete: recovery endpoints and encrypted recovery identity; encrypted backups/no-resurrection/retention ledger; privacy/UI disclosures; epoch/CAS enforcement for late writes; runtime browser purge/restore/key-custody rehearsal. **Full E1-S3 is not certified; R18/R19 remain OPEN.**
- **TDD status:** the HTTP route scaffold was implemented before its route tests — that deviation is disclosed and **not claimed as prospective RED**; lifecycle/purge/service tests were prospective. **Do not claim all E1-S3 work is TDD-compliant.**
- **C1:** independently PASS at exact `dddbadc` and closed for the authorized implementation (already recorded; not owner acceptance/merge/security/publication).
- **Provider/Nuance boundary:** Nuance terms/AUP prohibit professional legal advice and sensitive/other-person data; **avatar/voice must not receive case/legal information** under current terms; no public API pricing. Recommendation remains a **text-only provider-independent adapter first** (Claude Haiku 5.5 primary at public list $0.10/M input/$0.50/M output; OpenAI GPT-5 mini $0.25/$2.00 fallback listed deprecated; GPT-6.1 Terra $1.00/$5.00); estimates documented; **no API subscription/credit coverage determined; no live activation, purchase or spend**. This creates an **open owner/architecture decision:** use a generic non-case avatar only, or replace/seek written Nuance terms permitting the intended data/use.
- **Preserved:** backend `4c60089`, UI `4843b34`, frozen `e6a4316`; Dec 3 owner rehearsal and Dec 4 classroom must not be jeopardized.
- **Remaining estimates (planning approximations, not commitments):** recovery **~20–32 h**; backups/no-resurrection **~30–50 h**; UI/privacy **~8–16 h**; epoch/CAS late-write enforcement **~8–16 h**; independent verification **~12–20 h**; Myra provider-backed text **~24–46 h** plus separate provider activation. Full E1-S3/Myra-provider readiness remains at risk.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; avatar owner/architecture decision open. **Effect:** verification/progress status only; no gate, risk or acceptance condition is closed.

## 2026-12-03 — E1-S3 stage 2 recovery backend verified (PASS with limitations)

**Append-only status update; prior decisions and records remain unchanged. This is not full E1-S3 certification, owner acceptance, merge, security certification or publication approval.**

- **Independently verified exact server `8ddc258b8813645a3d01818f0eda5388e4c92c49`** (parent `e8c28e0`; evidence docs commit `3e5c9a8`): **PASS with limitations**. Targeted account/auth tests **44/44**, typecheck PASS; full maintained suite **1173/1173**, API **939/939** (sequential reduced-concurrency reruns after initial overlapping-run failures were preserved); **S2-01..S2-09 all RESOLVED**; **no new HIGH/MEDIUM in the verified scope**.
- **Implemented recovery backend:** lifecycle recovery with revocation marker and exact generation/deletion-request/verifier CAS; `AccountStore.enable`; `auth.establishSession` fresh Passport session/CSRF; `POST /api/account/recovery/verify` with client-hash-only secret, deadline enforcement, generic failures, throttling, concurrent-winner preservation, rollback and post-login provenance.
- **Limitations:** duplicate-marker regression is independently probed but not yet a committed direct test; the immediate-deletion probe reaches the purge hook but not full encrypted-file erasure through production startup wiring; no recovery UI/deadline sweep/encrypted recovery identity/control store, backups/no-resurrection/ledger, epoch/CAS enforcement or anti-enumeration timing. **R18/R19 remain OPEN; full E1-S3 is not certified.**
- **Remaining sequence:** (1) encrypted backups/no-resurrection/retention ledger/key custody; (2) 30-day deadline sweep, encrypted recovery identity/control store, UI/privacy disclosures; (3) epoch/CAS late-write enforcement; (4) independent verification. Estimates remain planning approximations.
- **Provider/Nuance/C1:** already recorded; no provider activation/spend; avatar owner/architecture decision remains open. Preserved `4c60089`/`4843b34`/`e6a4316`; Dec 3/Dec 4 must not be jeopardized.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; avatar decision open. **Effect:** verification/progress status only; no gate, risk or acceptance condition is closed.

## 2026-12-03 — Owner Myra provider strategy approvals

**All items below are APPROVED owner direction (OD-44..OD-48). They authorize investigation, verification, planning and provider-independent development only. They do not authorize provider/vendor contact, purchases, deposits, paid requests, live activation, spending or case-information transmission. Nuance restrictions remain to be independently verified; no provider recommendation is final until that verification completes.** Prior decisions and evidence remain preserved.

| # | ID | Owner decision | Status |
|---|---|---|---|
| 44 | OD-44 AVATAR-VOICE-STRATEGY | Preserve Myra's existing visual identity/voice/personality where possible. Investigate whether Nuance offers written commercial terms compatible with legal-information use; independently verify the reported legal/privacy restrictions; evaluate alternative avatar providers as contingency; continue conversational-intelligence work independently. **No replacement of the avatar, vendor contact, service activation or case-information transmission without separate authorization.** | APPROVED |
| 45 | OD-45 TEXT-PROVIDER-VERIFICATION | Independently verify Anthropic and OpenAI as potential text providers and compare current non-deprecated models on natural multi-turn conversation, RAG/structured-response compatibility, current pricing/availability, API privacy/retention/training, acceptable-use restrictions for legal information, latency/reliability, enforceable spending controls, existing subscription benefits/API credits, and integration complexity. Recommend one provider+model. Reuse existing infrastructure; no unnecessary architecture. Continue provider-independent implementation with mocked responses pending activation. **Preserve the twelve previously approved conversational design decisions.** | APPROVED |
| 46 | OD-46 TESTING-BUDGET | Approved proposed ceiling of **$5 total** for the initial text-only trial; no automatic replenishment, uncontrolled retries, duplicate paid requests or unauthorized charges. Verify enforceable safeguards before activation; distinguish provider usage limits from actual hard spending caps. **Does not authorize purchases/deposits/live requests/activation.** Avatar/voice expenses require separate approval. | APPROVED |
| 47 | OD-47 PROVIDER-PRIVACY | **Synthetic information only**; verify API privacy/retention/training/AUP; **never transmit real personal information, legal records, credentials or raw documents**; separate privacy/security review before real users; preserve consent/session isolation, confirmed-context boundaries, citation validation, uncertainty and safe fallback. | APPROVED |
| 48 | OD-48 CONTINUE | **C1 and OD-27 accepted as completed based on reported independent verification; do not repeat that verification.** Continue E1-S3 stage 2 recovery under the approved contract; preserve stage 1 `a0b94ae` and its evidence. Continue provider-independent Myra development in parallel; one writer/component, one heavyweight workload; KISS/YAGNI, prospective TDD and independent verification; preserve security/MVP obligations and no silent deferrals. Preserve `4c60089`/`4843b34`/`e6a4316`; Dec 3/Dec 4/Dec 14. | APPROVED |

**Explicit boundaries:** no provider/vendor contact, service activation, purchase, deposit, paid request, spending or case-information transmission is authorized. Nuance terms/privacy restrictions are to be independently verified; the text-provider recommendation is pending that verification. No owner acceptance, merge, security certification or publication is implied, and no gate/risk is closed.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; avatar decision open. **Effect:** strategy/investigation authorization only; implementation and provider activation remain pending.

## 2026-12-03 — Provider verification/recommendation and provider-independent adapter

**Append-only status record for the OD-44/OD-45 verification work. Prior approvals remain unchanged. This records a documentary recommendation and a mocked module checkpoint only — it is not provider activation, purchase, owner acceptance, merge, security certification or publication approval.**

- **Recommendation documented** (`docs/research/MYRA-provider-verification-and-recommendation-2026-12-03.md` at persistence `90fd87d`): **Claude Haiku 5.5 (`claude-haiku-5-5`) primary**, **OpenAI GPT-6 Luna (`gpt-6-luna`) fallback**; both current Latest, **$0.10/1M input + $0.50/1M output** (≤100k Claude prompt; ≤272k OpenAI short context). Sources are official model/pricing/AUP/commercial/your-data pages.
- **Privacy/legal constraints:** Anthropic commercial terms do not train on Customer Content; OpenAI API does not train by default, abuse logs up to 30 days, ZDR/MAM by approval. Both legal AUPs prohibit tailored/licensed advice without human professional involvement; general legal information is permissible. **Myra must remain general-information/document-comprehension support, not tailored legal advice.**
- **$5 text-only trial plan:** estimated **~$0.0024 per 8-turn Haiku conversation** (12k input/2.4k output); test cap **1,000 conversations (~$2.40)** with **$4.50 soft / $5 hard** limits; max 8 turns, 1,200 input/400 output per call, 1 concurrent, no auto-retry/duplicates, auto-reload disabled. Provider usage limits are **not** hard spend caps; OpenAI minimum is $5 prepaid, Anthropic minimum unverified. **No purchase, deposit, activation or spend is authorized by this record.**
- **Existing subscription/credits unknown, not assumed:** no owner provider account/credits/Console accessed; Claude Max/Ultra/Team may include monthly API credits if a Console org is linked; OpenAI subscriptions do not evidence API credits; Nuance evidence remains 10→9 credits from one rehearsal.
- **Nuance verified:** Terms/AUP prohibit professional/situation-specific advice, sensitive personal data and other-person data; terms discourage reliance for legal-impact purposes and describe broad training/recording; no written commercial terms found and no vendor contact authorized. **Current avatar can only be generic and non-case** (no legal/case content).
- **Alternative avatar providers documented only** (Simli, Synthesia, Tavus, D-ID, HeyGen) as contingency; none can preserve Nuance Mira identity/voice without rights. **No vendor contact, activation or spend.**
- **Provider-independent implementation checkpoint:** `conversationOrchestrator`/`conversationProvider` mock with **5/5 tests**, consent-gated confirmed facts, bounded history/question/facts/claims, supported-citation filtering, timeout/error/empty safe fallback, no network; **not wired to UI/API**, not independently verified, no provider SDK/key.
- **E1-S3 stage 2** recovery backend remains independently PASS with limitations at `8ddc258` (already recorded); C1/OD-27 accepted; R18/R19 OPEN; full E1-S3 not certified. Preserved `4c60089`/`4843b34`/`e6a4316`.

**Explicit boundaries:** no provider/vendor contact, activation, purchase, deposit, paid request, spend or case-information transmission is authorized. Provider activation/procurement and avatar strategy remain separate owner decisions. **Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication. No gate, risk or acceptance condition is closed.

## 2026-12-03 — E1-S3 stage 2 recovery deadline sweep; EXP findings and open EXP-05

**Append-only status update; prior decisions and records remain unchanged. Not full E1-S3, owner acceptance, merge, security certification or publication approval.**

- **Deadline-sweep implementation checkpoint `8e1b4ef`** (prospective TDD): lifecycle `listPurgeWork`/`beginExpiredPurge` with expiry CAS; recovery-expiry service claims expired recoveries, revokes sessions/Myra/pending extraction, purges, then marks deleted; retries in-progress `deleting` accounts; failures remain `deleting` for the next sweep; startup sweep plus 60-second unref'd interval; reuses stage-1 purge/revocation primitives.
- **Independent Codex review of `8e1b4ef` found:** EXP-02 swallowed discovery errors; EXP-03 retry starvation; EXP-04 non-resumable partial purge; EXP-05 **HIGH** raw owner tombstone / no independently reviewed HMAC control-record/retention ledger; plus credential-cleanup gaps.
- **Corrections `c10115f` + `6c517fe`:** `discoveryFailed`, persisted `last_purge_attempt_at` rotation, resumable partial purge, clear verifier/marker on completion, scrub legacy deleted tombstones, and record attempts before expiry claim (RV-01).
- **Codex re-review of `c10115f`:** EXP-02 and EXP-04 **RESOLVED**; EXP-03 only **partially resolved**; RV-01/RV-02 corrected afterward; **EXP-05 remains OPEN (HIGH)**; independent re-verification of the RV fixes is pending.
- **Builder after RV corrections:** full server **1190/1190**, API **956/956**, targeted account **48/48**, typecheck/build/publication/audit/secrets PASS. Builder-only; no independent PASS claimed for the pending re-verification.
- **Not done:** recovery UI, encrypted recovery identity/control store, encrypted backups/no-resurrection/retention ledger/key custody, epoch/CAS late-write enforcement, anti-enumeration timing. **R18/R19 remain OPEN; full E1-S3 is not certified.**
- **Also recorded:** provider-independent orchestrator checkpoint `90fd87d` (5/5 tests, mocked provider, not wired) and provider verification/recommendation at `90fd87d`/`4467ebf` were already registered; no provider activation/spend. Preserved `4c60089`/`4843b34`/`e6a4316`.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; avatar decision open. **Effect:** progress/verification status only; EXP-05 remains open, R18/R19 remain open, and no gate or risk is closed.

## 2026-12-03 — Provider-independent conversation route checkpoint; E1-S3 sweep status

**Append-only status update; prior decisions and records remain unchanged. Not provider activation, owner acceptance, merge, security certification or publication approval.**

- **Myra provider-independent conversation route checkpoint `d67ebc6`:** `POST /api/myra/conversation` sits behind the existing Myra auth/loopback/Origin/CSRF/rate-limit/no-store boundary; consent gates confirmed context; approved synthetic legal citations only; bounded history (max 8 turns/1,000 chars); **deterministic mock provider only (no network/live provider)**; safe fallback on provider failure; unknown/malformed/no-provider paths covered. **Myra tests 24/24; full server 1194/1194, API 960/960; typecheck/build/publication/audit/secrets PASS.** **Not independently verified; no UI integration/streaming/session persistence; no provider activation/spend.**
- **E1-S3 recovery expiry sweep status (unchanged):** corrections `c10115f`/`6c517fe`; **EXP-02/EXP-04 RESOLVED**, **EXP-03 partially** and **RV-01/RV-02 corrected but not independently re-verified**; **EXP-05 HIGH remains OPEN** — raw owner tombstones and no approved HMAC control-record/retention ledger/key custody. Builder after RV: full server **1190/1190**, API **956/956**, targeted account **48/48**, typecheck/build/publication/audit/secrets PASS. **R18/R19 OPEN; full E1-S3 not certified.**
- **C1 and OD-27** remain accepted completed based on prior reported independent verification (not repeated). Provider recommendation and mocked orchestrator checkpoints (`90fd87d`/`4467ebf`) remain registered; no provider activation/spend. Preserved `4c60089`/`4843b34`/`e6a4316`.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; avatar decision open. **Effect:** progress/verification status only; conversation route remains mocked/not independently verified; EXP-05 and R18/R19 remain OPEN; no gate or risk is closed.

## 2026-12-03 — Deletion ledger/key custody checkpoint; full-suite stability blocker

**Append-only status update; prior decisions and records remain unchanged. Builder checkpoint only — not independent verification, full E1-S3 certification, owner acceptance, merge, security certification or publication approval.**

- **Checkpoint `412d7a9`:** append-only HMAC-SHA-256 pseudonymous `deletion_ledger_events` (domain-separated token only; never email/name/plaintext owner id); separate 32-byte ledger key file in the private key directory with fail-closed loading (missing/malformed key disables deletion/recovery/expiry in main with sanitized logging); deletion service records the initial deletion event before revocation and `deleted` after purge; recovery records `active`; expiry records `deleting`/`deleted`. Tests cover ledger token privacy/append-only/key create/reload/fail-closed and service/recovery/expiry ledger events.
- **Verification:** targeted account/Myra **77/77**, typecheck/build/publication PASS. **Full-suite attempt was interrupted after an existing PDF upload-validation test hung for ~6.8 hours** (24,588,485 ms) despite the configured test timeout; **no assertion or timeout was changed**. It is reported as an **environmental/stability blocker**, not a PASS; **full/API suites are not claimed**.
- **EXP-05 remains OPEN/HIGH:** `account_lifecycle` still retains the raw owner id in its tombstone row; restore-time ledger suppression/no-resurrection is not implemented; ledger backup exclusion, key rotation/loss procedure and independent security review remain pending. **Full E1-S3 is not certified.**
- Preserved `4c60089`/`4843b34`/`e6a4316`; **R18/R19 OPEN**; no provider/spend/real data/push/merge. Dec 3 rehearsal and Dec 4 demo must be protected.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; avatar decision open. **Effect:** progress/verification status only; ledger checkpoint is builder-verified only, EXP-05 remains HIGH/open, and no gate or risk is closed.

## 2026-12-03 — Owner directive: EXP-05 design direction, Myra frontend assignment, Nuance contact

**All items below are APPROVED owner direction. They are not implementation authorization, independent verification, owner acceptance, merge, security certification or publication approval.** Prior records remain preserved.

| # | ID | Owner decision | Status |
|---|---|---|---|
| 49 | OD-49 EXP-05 DESIGN | **Architecture direction approved** for the recommended token-keyed lifecycle + append-only HMAC ledger design: separate key ring/custody; 90-day minimum / default-indefinite non-identifying tombstones; backup exclusion and fail-closed restore suppression; transactional migration/cleanup of raw tombstones; failure/rotation handling and acceptance criteria. Proposal: `docs/architecture/EXP-05-deletion-control-record-design-proposal-2026-12-03.md` at `a6c00a7` (alternatives/risks/estimate **~42–72 h**). **Final design, implementation and restoration authorization remain pending owner review.** Current ledger checkpoint `412d7a9` exists; **EXP-05 remains OPEN/HIGH until approved, implemented and independently verified.** | APPROVED (direction only) |
| 50 | OD-50 MYRA FRONTEND | **Claude assigned** to integrate the provider-independent Myra conversation UI **with mocked provider only**: loading/error/safe fallback, consent/context display, responsive/accessibility, classroom stability; preserve the existing design. Work started in the UI worktree; **no result yet**. No provider activation/spend, no real data, no expansion beyond mocked UI. | APPROVED (assignment) |

- **Nuance/avatar:** the owner has contacted Nuance directly. Preserve the Myra avatar; **no permission is assumed**, **no additional vendor contact is authorized**, and response monitoring is active. Case/legal data must not be sent under current terms; avatar remains generic/non-case unless written terms are obtained and separately approved.
- **Demo protection:** Dec 3 owner rehearsal, Dec 4 classroom and Dec 14 capstone; preserve demo baseline `4c60089`/`4843b34`/`e6a4316`; synthetic/mock only with explicit disclosure.
- **Full-suite stability blocker:** the existing PDF upload-validation test hung ~6.8 h despite its configured timeout; no assertion/timeout changes. **Do not claim full/API PASS.** Targeted account/Myra **77/77**, typecheck/build/publication passed only.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; avatar Nuance response pending. **Effect:** direction/assignment only; EXP-05 remains OPEN/HIGH, no implementation/verification/closure is claimed.

## 2026-12-03 — Codex verification of Myra route `d67ebc6` and corrections `eea4769`

**Append-only verification/status record; prior decisions and records remain unchanged. Not owner acceptance, merge, security certification or publication approval.**

- **Scope A — Myra conversation route:** Codex independently verified exact `d67ebc6`; targeted **72/72** (Myra 24, account 48), typecheck PASS; consent/context gating, bounds, citation filtering, safe fallback and no-network behavior verified. **Findings:** **MYRA-01 MEDIUM blocking** — a malformed/null provider result was read outside the try boundary and could throw instead of safe fallback; **MYRA-02 LOW** — `usedConfirmedEntries` reported full context rather than the 20-fact provider cap; citation prose not semantically validated; no full/auth integration.
- **Scope B — expiry corrections: ACCEPTED_CORRECTIONS_ONLY.** Codex verified `c10115f`/`6c517fe` corrections (discoveryFailed, rotation, RV-01, resumable purge, RV-02/credential scrub) as corrections only; **EXP-05 HIGH remains OPEN** (raw tombstones, no ledger at that snapshot); full expiry sweep not accepted.
- **Corrections in `eea4769`:** orchestrator validates the provider result object before access; regression tests cover null/undefined/string/array; `usedConfirmedEntries`/facts capped at **20** with a 25-entry route test. **Myra 26/26, typecheck PASS. Independent re-verification remains pending.**
- **Claude UI workstream:** still running in the UI worktree with new untracked files and **no commit**; its files were not included or modified by this record.
- Preserve `4c60089`/`4843b34`/`e6a4316`; R18/R19/publication/accessibility/security/owner gates remain OPEN; no provider activation/spend or heavyweight suites.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; EXP-05 HIGH OPEN. **Effect:** verification/status only; MYRA-01/MYRA-02 corrections are not yet independently re-verified, no gate/risk is closed, and no owner acceptance/merge/security/publication is claimed.

## 2026-12-03 — Re-verification of `eea4769` PASS; Myra UI initial commit findings

**Append-only verification/status update; prior records remain unchanged. Not owner acceptance, merge, security certification or publication approval.**

- **Codex independent re-verification of exact `eea4769` — MYRA-01 PASS and MYRA-02 PASS:** malformed `null`/`undefined`/string/array provider results safely fall back; timeout/rejection/empty fallback verified; 25 confirmed entries correctly produce **20 facts** and `usedConfirmedEntries = 20`. Targeted **79/79**, typecheck PASS; **no new findings**; bounded correction scope only. **Full suite/UploadValidation was not run** in this re-verification.
- **Claude UI initial integration commit `feb6a5d`** has **two independent MEDIUM findings:** (1) the **Shift+Enter hint conflicts with the newline rejection** behavior; (2) the **permission-ON copy conflicts with the conversation-preview “no details” copy**. Claude resumed to fix; **no result/fix commit yet**.
- **EXP-05 remains HIGH/OPEN**, pending final owner authorization/design decision and implementation/independent verification.
- Preserved `4c60089`/`4843b34`/`e6a4316`; R18/R19/publication/accessibility/security/owner gates remain OPEN; no provider activation/spend; no heavyweight suites.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; EXP-05 HIGH OPEN. **Effect:** verification/status only; UI findings remain open pending fix, EXP-05 remains HIGH/OPEN, and no gate/risk or owner acceptance is closed.

## 2026-12-03 — Final owner checkpoint: backend/UI verification status and publication-history blocker

**Append-only final checkpoint record; prior records remain unchanged. This is not owner acceptance, merge, security certification or publication approval.**

- **Backend re-verification (already recorded):** Codex exact `eea4769` PASS — MYRA-01 malformed provider results safely fallback; MYRA-02 20-fact cap; targeted **79/79**, typecheck PASS; bounded correction scope only; **full/UploadValidation not run**.
- **Myra mocked UI — initial `feb6a5d`, fix `6b3afc0`:** simulated multi-turn Myra conversation, **mock-only/no network**, consent/session guards, loading/error/safe fallback, accessibility/responsive/additive styles, no server changes. The prior two **MEDIUM** findings were fixed: single-line/Shift+Enter consistency and permission-ON vs conversation-preview copy conflict. **Independent Codex exact `6b3afc0` PASS is scoped:** Myra **52/52**, typecheck/build PASS, full **1339/1339**, current publication checks **12/12**. **No browser/E2E/visual testing was performed.**
- **Publication history remains BLOCKED:** existing **HIGH** history finding at `19c3e8a` (`.probe-a7/out.txt` session-cookie marker; validity not investigated) and **MEDIUM** absolute-user-path finding at `bda8d1a`; **no history rewrite is authorized**. Current-file publication checks do not clear history.
- **Nuance:** owner contacted Nuance directly; response-monitoring active; **no permission assumed**, **no additional vendor contact** authorized, **avatar preserved**; no case/legal data.
- **EXP-05:** proposal `a6c00a7`; final design/implementation authorization pending owner review; **EXP-05 HIGH OPEN**.
- Preserved `4c60089`/`4843b34`/`e6a4316`; Dec 3 rehearsal/Dec 4 demo/Dec 14 capstone protected. R13/R18/R19, publication-history, accessibility/WebKit, security certification, owner acceptance/merge/publication remain OPEN; no provider activation/spend, push/merge/deploy.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; EXP-05 HIGH OPEN. **Effect:** final verification/status record only; UI verification is scoped and not owner acceptance, history remains blocked, EXP-05 remains HIGH/OPEN, and no gate/risk is closed.

## 2026-12-03 — Conditional owner decision OD-51: EXP-05 Option B and retention conditions

**Append-only record of owner decision OD-51; prior records remain unchanged. This is a conditional architecture/retention decision, not implementation or restore authorization.**

| # | ID | Owner decision | Status |
|---|---|---|---|
| 51 | OD-51 EXP-05 OPTION B | Owner selects **Option B**: HMAC deletion control records; separate local owner-controlled key custody; key separation/rotation; resurrection prevention; fail-closed restoration; controlled migration/cleanup of raw tombstones. **Retention conditions:** owner requires justification for the 90-day minimum, indefinite retention, finite retention tied to backup expiration/restoration eligibility, privacy implications and key-compromise risks. **Indefinite retention is NOT approved.** Revised proposal at `05460bf` adds the 90-day rationale (backup windows/audit margin), finite safety conditions, indefinite only as an unapproved fail-safe, recommendation of **90-day floor + verified backup-ineligibility continuation + explicitly approved fail-safe**, key-compromise/privacy analysis and alternatives. **Codex review is assigned; final implementation/restore authorization remains pending owner after review.** | CONDITIONAL APPROVAL |

- **PDF hang diagnosis recorded** (`docs/evidence/E1-S2-pdf-timeout-hang-diagnosis-2026-12-03.md`): root cause is the timeout path awaiting unbounded `worker.terminate()`; proposed two-phase timeout, child-process hard stop, worker/process registry/cleanup, outer bounded test guard and acceptance criteria; estimated implementation **4–8 h** (+ independent verification 2–4 h, stability confirmation 2–4 h). **No assertions or tests changed; diagnosis is separate from the protected rehearsal.**
- **Myra UI `6b3afc0`:** independently scoped Codex PASS (Myra 52/52, full 1339/1339, typecheck/build/current publication checks; no browser/E2E/visual). A new Claude browser-smoke task is assigned/in progress; **no result yet**. Backend `eea4769` remains Codex PASS bounded.
- **Publication history remains BLOCKED:** existing HIGH at `19c3e8a` and MEDIUM at `bda8d1a`; **no history rewrite authorized**.
- **Nuance:** owner contacted directly; response monitoring active; **no permission assumed; no additional vendor contact**; avatar preserved.
- Preserved `4c60089`/`4843b34`/`e6a4316`; Dec 3/Dec 4/Dec 14 protected; R13/R18/R19/publication-history/accessibility/security/owner gates remain OPEN; **EXP-05 remains HIGH/OPEN**.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; EXP-05 HIGH OPEN pending Codex review and final owner authorization. **Effect:** conditional direction/retention requirements only; no implementation/restore authorization, no gate/risk or owner acceptance is claimed.

## 2026-12-03 — Independent Codex review of EXP-05 proposal `05460bf`: CHANGES_REQUIRED

**Append-only review record; prior decisions/records remain unchanged. This is not approval, implementation or restore authorization.**

- **Verdict: CHANGES_REQUIRED** on the exact revised EXP-05 proposal at `05460bf`. **HIGH findings:** **R01** ledger lacks an authenticated event chain/external freshness anchor (HMAC binds only account id; latest selected by max id; tampering/truncation undetected). **R02** restore omits `deleting`, token absence, resource tombstones, generation and recovery-completion authority. **R03** no intent-first protocol and completion-publication retry/crash gaps (deletion moves lifecycle before ledger; purge marks deleted before final append; recovery can return 503 after activation). **R04** runtime rotation conflicts with the contract's single-version MVP and cross-version ordering/re-tokenization. **R05** key custody/initialization gaps (auto-create with existing ledger; exclusive publication/temp cleanup/ACL verification; custody separation). **R06** migration is not crash-safe; v1 authority after cutover, retention of active raw mappings and historical-copy cleanup unresolved.
- **MEDIUM findings:** **R07** 90-day floor not contract-derived; needs request-time/permanent-deletion examples and discretionary-floor framing. **R08** pruning vs authenticated chain/compaction/audit linkability. **R09** “pseudonymous, not PII” terminology, key-compromise and event-auth integrity. **R10** acceptance negative paths, provisional estimate and dependent checkpoints.
- **Recommended policy direction:** retire a tombstone only after verified last-archive destruction/cryptographic ineligibility, authenticated completion and an approved finite period; enforce 30-day archive eligibility; retain minimum suppression while unresolved with an explicit owner decision/review; **no pruning before authenticated compaction, late-archive rejection and independent restore tests.** **Indefinite retention is not approved.**
- **Status:** the proposal must be revised and reviewed again before final owner approval. **No EXP-05 implementation or restore authorization is granted; EXP-05 remains HIGH/OPEN.** Preserved `4c60089`/`4843b34`/`e6a4316`; R13/R18/R19/publication-history/accessibility/security/owner gates remain OPEN; no provider activation/spend.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; EXP-05 HIGH OPEN. **Effect:** independent review findings/status only; no approval, implementation, restore authorization or gate closure is claimed.

## 2026-12-03 — Owner schedule update (OD-52 DEADLINES)

| # | ID | Owner decision | Status |
|---|---|---|---|
| 52 | OD-52 DEADLINES | **Revised owner schedule:** **December 4** — rough classroom presentation (protect the existing accepted demonstration baseline for Friday); **December 15** — official MVP readiness deadline; **December 17** — Final Demo Day; presentation duration **~6 minutes**; **December 14** remains an internal completion target/buffer before the official MVP deadline. **All previous owner decisions/restrictions and security/privacy/acceptance gates remain in force; these dates do not relax requirements.** | APPROVED |

**Effect:** schedule direction only; no requirement, gate or risk is relaxed or closed. Preserve demo baseline/freeze commits backend `4c60089`, UI `4843b34`, frozen `e6a4316`. Current statuses remain: **EXP-05 HIGH/OPEN**, **publication history BLOCKED**, browser/visual verification unverified, R13/R18/R19/publication/accessibility/security/owner-acceptance gates OPEN. No implementation, provider activation/spend, push, merge or deployment is authorized by this schedule.

## 2026-12-03 — OD-53 official feature-lock schedule and critical-path decision

| # | ID | Owner decision | Status |
|---|---|---|---|
| 53 | OD-53 OFFICIAL FEATURE-LOCK SCHEDULE | **Dec 4** rough classroom presentation; **Dec 10** mandatory feature lock; **Dec 11–13** security verification/bug fixes/regression; **Dec 14** internal MVP acceptance; **Dec 15** official MVP readiness; **Dec 16** final rehearsal; **Dec 17** Final Demo Day; **~6-minute presentation**. **After Dec 10: no new features/scope expansion; only necessary bug fixes, security corrections, accessibility, verification and demo stabilization.** Unfinished nonessential features must move to the future-enhancement register; **mandatory security must not be silently deferred.** | APPROVED |

- **Critical-path/risk document:** `docs/planning/FEATURE-LOCK-CRITICAL-PATH-2026-12-03.md` at `2dc5493`. Remaining mandatory scope is roughly **~120–220 h single-writer**, exceeding the available **~5 working days** before feature lock. **At critical risk:** EXP-05 authenticated ledger/anchor + tokenized migration, encrypted backups/no-resurrection, encrypted recovery identity/control store, recovery/deletion/privacy UI, epoch/CAS late-write enforcement, and independent verification. PDF hang fix estimated **4–8 h + 2–4 h** verification.
- **Owner decision required (critical path; not made by this record):** **Option A** security-first scope reduction with an explicit post-MVP security completion plan and **no MVP-readiness claim**; **Option B** explicitly incomplete-security demo (not recommended); **Option C** extend feature lock/internal acceptance to preserve all mandatory security (recommended if mandatory security is non-negotiable). **No deferral is authorized by this document; the owner must choose.** Per the critical-path document, the decision should be made before Dec 5.
- **Preserved:** `4c60089`/`4843b34`/`e6a4316`; **EXP-05 HIGH/OPEN**; **publication history BLOCKED**; browser/visual unverified; R13/R18/R19/publication/accessibility/security/owner-acceptance gates OPEN; no provider activation/spend, push, merge or deployment.

**Effect:** feature-lock schedule/rules only. It does not authorize scope reduction, incomplete-security acceptance, deferral, implementation, provider activation or gate closure; the critical-path option remains an open owner decision.

## 2026-12-03 — EXP-05 Revision 2 submitted for Codex re-review

**Append-only status record; prior decisions/records remain unchanged. This is a proposal revision only — no implementation, restore, migration or pruning is authorized.**

- **Revision 2** at `docs/architecture/EXP-05-deletion-control-record-design-revision-2-2026-12-03.md` (`9de74c5`, parent `f7f13a8`) responds to Codex **R01–R10**: canonical authenticated event chain + external freshness anchor; complete restore decision table including `deleting`, resource tombstones, quarantine and pre-deadline recovery authority; intent-first ordering and crash reconciliation; **single-version MVP/no runtime rotation**; key custody/initialization with **no auto-create**; crash-safe migration/cutover/raw-mapping retirement; **90-day discretionary floor** with pruning preconditions and **no pruning without authenticated compaction**; pseudonymous-linkable terminology; expanded negative-path acceptance and dependent checkpoints; **provisional estimate 107–180 h**. It supersedes conflicting portions of the `05460bf` proposal; contract `41b81f7` controls where silent. The existing `deletion_ledger_events` table is a transitional prototype, not the final authenticated ledger.
- **Codex re-review is assigned.** **No implementation, restore, migration or pruning authorization is granted; EXP-05 remains HIGH/OPEN** pending review, owner final approval and the feature-lock schedule/scope decision.
- **Myra browser smoke:** Claude’s task was interrupted by the owner-side lead after **>25 minutes with no result/commit**; the untracked E2E spec remains uncommitted and excluded from docs. Myra UI remains a **scoped PASS without browser/visual verification**.
- **OD-53 critical path already recorded:** owner must choose **A/B/C** before implementation; no deferral authorized. Preserved `4c60089`/`4843b34`/`e6a4316`; publication history BLOCKED, gates OPEN; no provider activation/spend.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; EXP-05 HIGH OPEN. **Effect:** revision/review status only; no approval, implementation, restore/pruning authorization or gate closure is claimed.

## 2026-12-03 — EXP-05 Revision 3; third review running; proposal-spin stop condition

**Append-only status record; prior decisions/records remain unchanged. Proposal addendum only — no implementation, restore, migration, pruning or key-generation authorization.**

- **Revision 3** at `docs/architecture/EXP-05-deletion-control-record-design-revision-3-2026-12-03.md` (`fb0e2e8`, parent `22d7b7c`) responds to the Codex second review: exact canonical event hash/MAC framing, genesis/linkage and known-answer/negative test requirements; contract-aligned event vocabulary including recovery events, `ledger_baseline`/`account_baseline`/`resource_baseline` and generation reconciliation; atomic recovery completion under the deadline with deletion-mode branching and live external-authority checks; authenticated migration marker with staged-event non-operative authority and abort semantics; retention start at permanent deletion completion, 90-day discretionary floor and review cadence; **pruning remains unauthorized**. Where conflict exists, this addendum controls; contract `41b81f7` remains authoritative.
- **Codex third review is running.** **No implementation, restore, migration, pruning or key-generation authorization; EXP-05 remains HIGH/OPEN.**
- **Proposal-spin stop condition:** the lead will **stop further proposal spin after this third review if findings persist**, and will report the blocker/redirection instead of continuing revision cycles.
- **Feature-lock critical path/OD-53 remains:** owner must choose **A/B/C** before implementation; mandatory security is not deferred.
- **Myra browser smoke:** interrupted after >25 minutes with no result; untracked E2E spec remains excluded; Myra UI remains a scoped PASS **without browser/visual verification**.
- Preserved `4c60089`/`4843b34`/`e6a4316`; publication history BLOCKED; all gates OPEN; no provider activation/spend, push, merge or deployment.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; EXP-05 HIGH OPEN. **Effect:** proposal/review status only; no approval or authorization is claimed.

## 2026-12-03 — Codex third EXP-05 review CHANGES_REQUIRED; proposal spin stopped; redirect

**Append-only review/blocker record; prior decisions/records remain unchanged.**

- **Codex third review of exact `fb0e2e8` — verdict CHANGES_REQUIRED.** **R01-M:** canonical serialization profile/closed schemas still underspecified. **R02-H:** incomplete event-to-state reducer/generation/restore distinction between historical and contradictory authority. **R03-H:** the claimed “atomic transaction” wrongly includes external anchor advancement; the contract requires the SQLite commit followed by anchor advancement (not one transaction). **R02-M:** restore historical-generation distinction. **Resolved at design level:** R06/R07. **Resolved:** R04/R05/R08/R09/R10.
- **Corrective-attempt rule:** two corrective attempts (**Revision 2 `9de74c5`**, **Revision 3 `fb0e2e8`**) have not cleared review. Per the owner corrective-attempt rule, **further proposal spin is stopped pending an owner/contract/security decision**; Codex recommends a separate owner/contract clarification for the remaining protocol conflicts.
- **Authorization status:** **no implementation, restore, migration, pruning or key-generation is authorized; EXP-05 remains HIGH/OPEN.**
- **Redirect recommendation:** proceed with the **PDF timeout bounded-execution fix** (authorized nonblocked stability work, estimated **4–8 h + 2–4 h** verification) and/or **bounded Myra UI DOM verification**; the owner **feature-lock Option A/B/C** decision is still required; **no new features after Dec 10**.
- Preserved `4c60089`/`4843b34`/`e6a4316`; publication history BLOCKED; all R13/R18/R19/accessibility/security/owner gates OPEN; no provider activation/spend.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; EXP-05 HIGH OPEN. **Effect:** review/blocker status only; no approval, implementation, restore/pruning/key-generation authorization or gate closure is claimed.

## 2026-12-03 — PDF timeout fix checkpoint and review status

**Append-only status record; prior decisions/records remain unchanged. Not a security, acceptance or closure claim.**

- **Initial builder fix `1eab8d6`:** added bounded worker termination (`boundedTerminate`, 250 ms grace), `unref()` on bounded/rejected termination, active-worker diagnostics; **no assertion weakening**. Builder full maintained **1205/1205**, API **971/971**; targeted **15/15**.
- **Independent Codex review of exact `1eab8d6` — CHANGES_REQUIRED:** **HIGH** upload capacity was released while an unconfirmed-terminated stuck worker could still consume resources; **MEDIUM** rejected terminate was not unref’d; **MEDIUM** cleanup assertion measured bookkeeping rather than actual exit; the full run had **2 load flakes** (extractionEngine/route) while API **971** passed. The never-resolving terminate was confirmed bounded in **~276 ms**.
- **Corrections `468602a`:** active workers are retained until an actual `exit`; rejected terminate is unref’d; `PDF_MAX_ACTIVE_WORKERS = 4` with fail-closed `unavailable` before spawn (no spawn-then-reject leak); test cleanup adjusted. Targeted PDF/upload **15/15**, typecheck PASS.
- **Residual limitations:** no child-process hard kill (`SIGKILL`); a worker stuck in synchronous native code may remain unref’d and count against the cap until exit; **full-suite/independent re-verification of the corrections is pending**, so no full/API PASS is claimed for `468602a`.
- **EXP-05 status unchanged:** third review **CHANGES_REQUIRED**; two corrective revisions failed; proposal spin stopped pending owner/contract/security decision; no implementation/restore/migration/pruning/key-generation authorization; **EXP-05 HIGH/OPEN**. **OD-53 feature-lock A/B/C decision required.**
- **Myra:** Claude browser smoke interrupted/no result; UI remains scoped PASS **without browser/visual verification**. Preserved `4c60089`/`4843b34`/`e6a4316`; publication history BLOCKED; gates OPEN; no provider activation/spend.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; EXP-05 HIGH OPEN. **Effect:** PDF-fix builder/review status only; no full-suite/independent PASS, no security acceptance, no gate/risk closure.

## 2026-12-03 — OD-54 OPTION D: classroom MVP readiness separated from production readiness

| # | ID | Owner decision | Status |
|---|---|---|---|
| 54 | OD-54 OPTION D | **Classroom MVP readiness is separated from production readiness.** Deadlines: **Dec 4** rough classroom presentation; **Dec 10 mandatory classroom MVP feature lock**; **Dec 11–13** verification/security corrections/bug fixes/stabilization; **Dec 14** internal classroom MVP acceptance; **Dec 15** official classroom MVP readiness; **Dec 16** final rehearsal/video completion; **Dec 17** Final Demo Day. Presentation **5–6 minutes** covering implemented features, technical/design rationale and verified facts/figures; a separate **2-minute video** may be AI-generated, screen recording or hybrid. Teacher confirmation of classroom scope pending. | APPROVED (Option D; teacher confirmation pending) |

- **Classroom MVP scope (synthetic-only, local, non-public):** approved dashboard/Myra; provider-independent mocked conversational text; synthetic upload/extraction/review; confirmed context/consent; employment-notice guidance/actionable next steps; privacy/responsible legal-information boundaries; responsive/accessibility; transparent simulated/incomplete disclosure. Identify what can realistically be independently accepted before feature lock.
- **Production readiness is separate with no date:** preserve mandatory EXP-05/key custody, encrypted recovery identity/control store, encrypted backups/no-resurrection, deletion/recovery safeguards, epoch/CAS/anti-enumeration, publication-history remediation, provider privacy/licensing/authorization and full independent security verification. **Not canceled, waived or accepted by classroom MVP.** EXP-05 remains **HIGH/OPEN**; no implementation/migration/restore/pruning pending contract clarification, independent design acceptance and owner approval.
- **Assignments:** DeepSeek — finish PDF bounded correction, classroom backend priorities, recalculate critical path/dependencies/estimates. Claude — bounded browser/visual Myra verification plus accessibility/responsive/interaction/demo stability. Codex — verify PDF correction, Myra route/UI, synthetic-only/classroom security boundaries, and report classroom vs production findings separately. agent-1 — maintain separate classroom and production trackers, preserve findings, update future register, record presentation/video requirements.
- **Preserve** `4c60089`/`4843b34`/`e6a4316`; prepare reliable fallback. **Restrictions:** synthetic-only; no real records, live provider, spend, production keys, vendor contact, push, merge, deploy, publication, history rewrite, assertion weakening, silent deferral or misleading production claims. **Nuance pending:** owner contacted directly; preserve avatar; no permission assumed; no additional vendor contact.
- **Trackers:** `CLASSROOM-MVP-TRACKER-2026-12-03.md` and `PRODUCTION-READINESS-TRACKER-2026-12-03.md`; critical-path linkage `FEATURE-LOCK-CRITICAL-PATH-2026-12-03.md`.

**Effect:** classroom MVP readiness is a synthetic/local acceptance track only; production readiness remains mandatory, separate and undated. EXP-05 HIGH/OPEN, publication history BLOCKED, browser/visual unverified and all R13/R18/R19/security/accessibility/owner gates remain OPEN. No production/security claim may be made from classroom evidence.

## 2026-12-03 — PDF correction re-review RED; bounded Chromium verification

**Append-only status record; prior decisions/records remain unchanged.**

- **PDF correction `468602a` independent Codex verification:** targeted/typecheck **PASS (15/15)**; lifecycle, admission-cap and settlement behavior verified; **no assertion weakening**. However the **full maintained suite is RED**: **11 failures** (extractionEngine 5, extractionIntegration 1, extractionRoutes 5), including one reproducible Helvetica **8000 ms budget overrun (8505/8043 ms)** under one worker; the other 10 passed in a single-worker subset. **Residual HIGH:** no child-process hard kill; up to **4 stuck workers** can consume capacity. **No merge/full PASS; PDF work remains CHANGES_REQUIRED.**
- **Claude bounded browser verification of UI exact `ae03f0a`** (parent `6b3afc0`; **spec only, no app code**): single Chromium run **9/9 in 43.8 s under a 300 s cap**; mocked `/myra` conversation preview with network blocked/mock API; consent/context copy, loading/reply/citation, safe fallback, keyboard/focus, **320/375 responsive no horizontal scroll**, reduced motion, accessible names; ports 3001/5173/5183 free with no residual processes. **Limitations:** Chromium only; error state not browser-tested; safe-fallback badge styling gap; no full UI Playwright rerun/full Vitest; **independent verification pending; not classroom or production acceptance.**
- **Classroom MVP / production trackers and OD-54** are recorded; classroom critical path `f2b7ed7`; production remains **separate/undated** with **EXP-05 HIGH/OPEN and no authorization**. **Owner decisions remain:** teacher confirmation, demo UI choice (accepted baseline vs unverified mocked preview), and fallback/demo selection.
- Preserved `4c60089`/`4843b34`/`e6a4316`; publication history BLOCKED; no provider activation/spend, real data, push, merge, deploy, publication or history rewrite.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; EXP-05 HIGH OPEN. **Effect:** verification/status only; PDF remains CHANGES_REQUIRED and no classroom/production acceptance is claimed.

## 2026-12-03 — Classroom demo/video runbook; independent classroom verification BLOCKED

**Append-only status record; prior decisions/records remain unchanged. No classroom or production acceptance is claimed.**

- **Runbook recorded** at `docs/planning/CLASSROOM-MVP-DEMO-AND-VIDEO-RUNBOOK-2026-12-03.md` (`7396c4b`): **primary candidate requires independent verification** (UI `6b3afc0`/spec `ae03f0a` + backend `4c60089`); **safe fallback** is accepted backend `4c60089` + UI `4843b34`/frozen `e6a4316`; includes 5–6 minute presentation outline, 2-minute video storyboard, exact local start/stop commands, verified facts and known limitations. It makes **no acceptance claim**.
- **Codex classroom verification of exact `ae03f0a`:** targeted Myra **52/52**; source boundaries/informational checks pass; **browser verification BLOCKED by sandbox `EPERM` on Chromium executables** (two attempts, no install/retry; ports/processes cleaned up). **Independent browser acceptance was NOT obtained**; the builder Chromium **9/9** remains builder-only. **Classroom verdict: BLOCKED**; accepted baseline preserved.
- **PDF correction** independent review remains **full-suite RED**: **11 extraction-related failures** (extractionEngine 5, extractionIntegration 1, extractionRoutes 5) with a reproducible **8000 ms budget overrun** under one worker; residual HIGH no child-process hard kill. **No full PASS is claimed; PDF remains CHANGES_REQUIRED.**
- **Next/assignments:** Claude bounded visual polish; DeepSeek/agent-1 maintain demo runbook/trackers; await **teacher confirmation**, **demo UI choice** and **fallback owner decision**; feature lock **Dec 10**. No production claims; EXP-05 remains separate/OPEN.
- Preserved `4c60089`/`4843b34`/`e6a4316`; publication history BLOCKED; gates OPEN; no provider activation/spend, real data, push, merge, deploy, publication or history rewrite.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; EXP-05 HIGH OPEN. **Effect:** planning/verification-status only; classroom verification remains BLOCKED and no gate/acceptance is closed.

## 2026-12-03 — Bounded visual polish `c755f3e`; independent classroom browser verification still BLOCKED

**Append-only status record; prior decisions/records remain unchanged. No classroom or production acceptance is claimed.**

- **Claude bounded visual polish `c755f3e`** (parent `ae03f0a`; CSS + browser spec): safe-fallback badge is now styled on `/myra` by extending the approved `.manual-badge` rule to `.myra-page`; **no redesign/global leak**. Browser builder **9/9 after the fix**; the before-fix computed-style test failed as expected. Myra/dashboard **369/369** after an initial unexplained one-off `DashboardLivePage` failure that passed alone and on re-run; typecheck/build/publication 12/12 PASS. **Chromium only, mocked, not independently verified, not classroom acceptance.**
- **Codex independent classroom browser verification remains BLOCKED:** two attempts; sandbox **`EPERM` on Chromium executables despite the preinstalled cache**; no installs/retries; ports/processes cleaned. Targeted Myra **52/52** and source-boundary checks passed, but **no independent browser/visual acceptance** was obtained. **Codex static/targeted verification of `c755f3e` is assigned/running.**
- **Runbook `7396c4b` is planning-only:** primary candidate requires independent verification; fallback is accepted backend `4c60089` + UI `4843b34`/frozen `e6a4316`. **Owner decisions pending:** teacher confirmation, primary vs fallback UI, fallback policy; feature lock **Dec 10**.
- **PDF correction remains CHANGES_REQUIRED:** full-suite RED with 11 extraction-related failures and a reproducible 8000 ms overrun; residual HIGH no child-process hard kill. **No full PASS is claimed.** Production EXP-05 track remains separate/OPEN.
- Preserved `4c60089`/`4843b34`/`e6a4316`; publication history BLOCKED; gates OPEN; no provider activation/spend, real data, push, merge, deploy, publication or history rewrite.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; EXP-05 HIGH OPEN. **Effect:** visual-polish/verification status only; no classroom acceptance or gate closure is claimed.

## 2026-12-03 — Playwright teardown fix `46c6990`; independent normal-exit browser acceptance still BLOCKED

**Append-only status record; prior decisions/records remain unchanged. No classroom or production acceptance is claimed.**

- **Playwright teardown fix UI `46c6990`** (parent `c755f3e`): **test-only config change** replacing the `npx` shell wrapper with direct `node node_modules/vite/bin/vite.js`; **no app/assertion changes**. Builder browser run **9/9 exit 0 in 28.7 s**, port 5183 released.
- **Independent Codex exact `46c6990` with preinstalled public browser cache:** browser test **bodies 9/9 passed** (mock/no-provider disclosure, replies, consent/context, fallback, keyboard/focus, 320/375, reduced motion, accessible names), targeted UI **369/369**, typecheck PASS. **BUT the runner did not exit normally:** external timeout; teardown/descendant cleanup unconfirmed (`taskkill` access denied; port briefly held). **Classroom verdict BLOCKED.** This is a **persistent Codex sandbox/process-teardown environment blocker after multiple attempts** — stop retries and report rather than claim independent normal-exit browser acceptance. Builder normal-exit evidence exists; browser assertions are otherwise covered.
- **CSS visual fix `c755f3e` scope PASS; targeted tests now 369/369; no independent normal-exit browser acceptance.**
- **Classroom checklist:** accepted baseline ready/fallback; mocked Myra builder-browser and independent test bodies pass; **independent browser normal-exit BLOCKED**; synthetic upload/review on accepted baseline; **PDF full suite RED + residual HIGH no hard kill**; pending owner decisions teacher confirmation/demo UI/fallback; Dec 10 lock; production EXP-05 separate/OPEN.
- Preserved `4c60089`/`4843b34`/`e6a4316`; publication history BLOCKED; gates OPEN; no provider activation/spend, real data, push, merge, deploy, publication or history rewrite.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; EXP-05 HIGH OPEN. **Effect:** teardown/verification-status only; no independent normal-exit browser acceptance, classroom acceptance or gate closure is claimed.

## 2026-12-03 — External-server test mode `70f2865`; behavior PASS but normal-exit evidence still missing

**Append-only status record; prior decisions/records remain unchanged. No classroom or production acceptance is claimed.**

- **UI test-only fix `70f2865`** (parent `46c6990`; `playwright.ui.config.ts` only): adds `PSC_E2E_EXTERNAL_SERVER=1` mode so the independent verifier owns Vite, avoiding the Playwright `webServer` teardown hang; **default behavior unchanged**. Builder external-server run **9/9 exit 0 in 25.4 s**, port released; typecheck PASS.
- **Independent Codex exact `70f2865`** with preinstalled public browser cache + external Vite: **browser behavior 9/9 passed (22.5 s, no external timeout)**, targeted UI **369/369**, typecheck PASS; mocked/no-provider disclosure, consent/context, fallback, keyboard/focus, 320/375, reduced motion and accessible names verified; cleanup via `Stop-Process` on owned PIDs, port 5183 free, no owned processes. **However PowerShell returned no runner exit-code value; Codex classroom acceptance remains BLOCKED pending a confirmed Chromium runner exit 0**, even though behavior is PASS within tested scope and no classroom behavior failures were found. This is the remaining **verification-administration blocker**; **stop further browser spin unless a simple exit-code wrapper is available.**
- **Classroom status:** accepted baseline fallback ready; mocked preview behavior independently PASS; **normal-exit evidence still missing**; teacher confirmation/demo UI/fallback owner decisions; **Dec 10 feature lock**. **PDF full-suite RED/residual HIGH no hard kill; no full PASS.** Production EXP-05 separate/OPEN.
- Preserved `4c60089`/`4843b34`/`e6a4316`; publication history BLOCKED; gates OPEN; no provider activation/spend, real data, push, merge, deploy, publication or history rewrite.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; EXP-05 HIGH OPEN. **Effect:** verification-administration status only; behavior PASS but no independent normal-exit/classroom acceptance or gate closure is claimed.

## 2026-12-03 — OD-55 Myra mock conditional acceptance; OD-56 Friday Option C

| # | ID | Owner decision | Status |
|---|---|---|---|
| 55 | OD-55 MYRA MOCK | **Conditionally accepts** the mocked Myra conversation for the **synthetic classroom preview** based on independent browser **bodies 9/9**, targeted UI **369/369**, typecheck PASS and builder normal exit 0. **The independent runner teardown limitation remains OPEN.** This is **not** full independent, classroom or production acceptance. Record the evidence limitation; continue in a suitable independent environment **without repeating unsuccessful attempts**. | CONDITIONAL ACCEPTANCE |
| 56 | OD-56 FRIDAY OPTION C | **Friday presentation Option C:** accepted baseline primary (`4c60089`/`4843b34`/`e6a4316`); mocked interface is **optional only after a controlled rehearsal and clearly labelled simulated**; fall back immediately if the preview fails. **Friday is not dependent on unverified functionality.** | APPROVED |

- **Assignments/status:** **DeepSeek extraction diagnosis:** targeted extraction files (engine/integration/routes) **114/114 PASS**; Helvetica case **2270 ms vs 8000 ms budget**; full parallel-run failures attributed to **cross-file CPU contention, not functional regression**. Correction is **pending**: vitest config sequential `maxWorkers=1`/`fileParallelism=false` preserving assertions/timeouts; **full sequential verification is running** and no full PASS is claimed. **Claude:** investigate intermittent `DashboardLivePage`, stabilize preview, accessibility/responsive and optional rehearsal. **Codex:** alternative browser environment plus extraction/PDF containment verification. **agent-1:** update classroom checklist, critical path, runbook and separate registers.
- **Production EXP-05 unchanged:** OPEN/HIGH, no implementation/restore/migration/pruning authorization.
- Preserved `4c60089`/`4843b34`/`e6a4316`; publication history BLOCKED; gates OPEN; no provider activation/spend, real data, push, merge, deploy, publication or history rewrite.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; EXP-05 HIGH OPEN. **Effect:** conditional classroom-preview acceptance and Friday baseline decision only; no full independent/classroom/production acceptance or gate closure is claimed.

## 2026-12-03 — Sequential extraction correction PASS; PDF containment evaluation

**Append-only status record; prior decisions/records remain unchanged.**

- **Extraction diagnosis/root cause:** targeted extraction **114/114 PASS**; Helvetica **2270 ms builder vs 8000 ms budget**; full parallel failures attributed to **cross-file CPU contention, not functional regression**. Correction **`39d6091`**: vitest config **`maxWorkers=1`/`fileParallelism=false`**; **no assertions/timeouts weakened**.
- **Independent Codex exact `39d6091` PASS for the regression correction:** targeted **114/114**, PDF/upload **15/15**, Helvetica **2459 ms**, full maintained **1205/1205** (86 files), API **971/971** (66 files), typecheck PASS, **zero new Node processes/ports**. **Residual PDF containment HIGH remains OPEN:** no child-process hard kill; the four-worker admission cap is only a capacity bound.
- **Child-process hard-stop evaluation** (`docs/architecture/PDF-worker-containment-child-process-evaluation-2026-12-03.md`, `0d99541`): recommends a **bounded child process with `SIGKILL`/TerminateProcess**, full acceptance tests, estimate **9–18 h**; **no implementation authorization or change**; existing worker design remains as fallback until independently verified.
- **OD-55/OD-56 recorded:** mocked preview conditional evidence (independent 9/9 bodies, targeted 369/369, typecheck; runner exit-code/teardown limitation OPEN); **Friday accepted baseline primary**; optional preview only after controlled rehearsal, simulated label and immediate fallback.
- **Claude/Codex next:** dashboard intermittent diagnosis/preview stabilization; alternative independent browser exit-code evidence; extraction/PDF containment verification. **Production EXP-05 unchanged (OPEN/HIGH).**
- Preserved `4c60089`/`4843b34`/`e6a4316`; publication history BLOCKED; gates OPEN; no provider activation/spend, real data, push, merge, deploy, publication or history rewrite.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; EXP-05 HIGH OPEN. **Effect:** regression-correction/evaluation status only; PDF containment HIGH remains OPEN and no classroom/production acceptance or gate closure is claimed.

## 2026-12-03 — Final independent technical checkpoint recorded

**Append-only status record; prior decisions/records remain unchanged. This establishes independent mocked-preview technical evidence and extraction-correction PASS — not owner/teacher acceptance, full classroom MVP acceptance or production readiness.**

- **UI `70f2865` — Codex independent normal run PASS:** external Vite (PID 5952); Playwright wrapper `status 0`, signal null, error null, host exit 0; **9/9 in 26.9 s, no retries**; targeted UI **369/369**, typecheck PASS. Verified simulation/no-provider disclosure, mock/no conversation request, consent/context, fallback/no citations, keyboard/focus, 320/375, reduced motion, accessible names and safe-fallback badge. Cleanup: Vite stopped, port 5183 free, no new processes, worktree clean. **Limitations:** mocked API only; no live backend/provider/real records; accessibility checks bounded, not a full audit.
- **Extraction/PDF correction `39d6091` — independent PASS within bounded scope:** targeted **114/114**, PDF/upload **15/15**, Helvetica **2459 ms vs 8000 ms**, full **1205/1205**, API **971/971**, typecheck PASS, zero new Node processes/listeners. **Residual PDF containment HIGH remains OPEN:** no child-process hard kill; four-worker admission cap only. Evaluation doc only; **no implementation authorization.**
- **Evidence:** `docs/evidence/CLASSROOM-MVP-independent-technical-checkpoint-2026-12-03.md` at `261a910`.
- **Friday Option C remains:** accepted baseline primary (`4c60089`/`4843b34`/`e6a4316`); optional mocked preview only after controlled rehearsal, explicit simulated/no-provider disclosure and immediate fallback. Teacher confirmation and owner acceptance pending; Dec 10 lock. Production EXP-05 separate/OPEN.
- Preserved `4c60089`/`4843b34`/`e6a4316`; publication history BLOCKED; gates OPEN; no provider activation/spend, real data, push, merge, deploy, publication or history rewrite.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; EXP-05 HIGH OPEN. **Effect:** independent technical checkpoint only; no owner/teacher/full classroom/production acceptance or gate closure is claimed.

## 2026-12-03 — Classroom acceptance packet and presentation/video script recorded

**Append-only status record; prior decisions/records remain unchanged. Classroom MVP is not yet accepted.**

- **Acceptance packet** `docs/planning/CLASSROOM-MVP-ACCEPTANCE-PACKET-2026-12-03.md` (`ed2a6cc`): candidate accepted baseline `4c60089`/`4843b34`/`e6a4316`; optional mocked preview `70f2865`/application `c755f3e`; recorded independent evidence (preview **9/9 normal exit**, targeted **369/369**; extraction **1205/1205**, API **971/971**; accepted UI **1287/1287**, dashboard **28/28**); capability checklist; remaining limitations (**PDF containment HIGH**, **EXP-05 production OPEN**, no full accessibility audit, integrated rehearsal pending, teacher confirmation pending, publication history blocked, no provider); recommended owner/teacher acceptance path. **No classroom/production acceptance claim.**
- **Presentation/video script** `docs/presentation/CLASSROOM-MVP-5MIN-PRESENTATION-AND-VIDEO-SCRIPT-2026-12-03.md`: slide-by-slide **5–6 minute** presentation with verified figures and a **2-minute video** script; synthetic-only, simulated-preview disclosure, accepted-baseline fallback and explicit production separation.
- **Status:** independent technical evidence is green; **owner/teacher acceptance remains pending**. Friday Option C: accepted baseline primary; optional mocked preview only after controlled rehearsal/simulated disclosure/immediate fallback. Dec 10 feature lock. Production EXP-05 remains **separate/OPEN**.
- Preserved `4c60089`/`4843b34`/`e6a4316`; publication history BLOCKED; gates OPEN; no provider activation/spend, real data, push, merge, deploy, publication or history rewrite.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; EXP-05 HIGH OPEN. **Effect:** acceptance-preparation/status only; no owner/teacher/full classroom/production acceptance or gate closure is claimed.

## 2026-12-03 — Controlled accepted-baseline rehearsal recorded (builder-executed)

**Append-only status record; prior decisions/records remain unchanged. This is a builder-executed rehearsal only — not independent verification, owner acceptance, classroom MVP acceptance or production readiness.**

- **Rehearsal evidence:** `docs/evidence/CLASSROOM-BASELINE-CONTROLLED-REHEARSAL-2026-12-03.md` (`a267c38`; path-redaction follow-up `8c6c8c7`). Isolated accepted UI worktree at exact **`4843b34`**, junction dependencies/preinstalled browser cache, main E2E config with its own isolated synthetic API/UI runtime.
- **Result:** `npm run test:e2e` → **88 passed, 2 skipped** (existing narrow-viewport bfcache cases), **0 failed**, **exit 0**, **2.2 minutes**; ports 3001/5173 clean after completion; synthetic-only, no provider/owner runtime, no lingering listeners. This supports Friday Option C using the accepted baseline as primary with prepared fallback.
- **Scope boundary:** builder-executed only; the accepted baseline retains its prior independent Codex PASS, but this specific run is not independently verified. **Owner/teacher acceptance remains pending.** No full accessibility audit, production readiness, EXP-05 or PDF containment closure is claimed.
- **Friday Option C:** accepted baseline primary (`4c60089`/`4843b34`/`e6a4316`); optional mocked preview `70f2865` (independent PASS) only after controlled rehearsal with explicit simulated/no-provider disclosure and immediate fallback.
- **Dec 10 feature lock** stands; **production EXP-05 and PDF containment remain OPEN**; publication history BLOCKED; gates OPEN; preserved baselines; no provider activation/spend, real data, push, merge, deploy, publication or history rewrite.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; EXP-05 HIGH OPEN. **Effect:** rehearsal/status only; no independent/owner/teacher/full classroom/production acceptance or gate closure is claimed.

## 2026-12-03 — OD-57 CONDITIONAL TECHNICAL ACCEPTANCE (owner)

| # | ID | Owner decision | Status |
|---|---|---|---|
| 57 | OD-57 CONDITIONAL TECHNICAL ACCEPTANCE | **Approves Option B conditional technical acceptance** for the **synthetic-only classroom MVP**, based on independent Myra browser **9/9 normal exit/cleanup**, targeted UI **369/369**, maintained **1205/1205**, API **971/971**, extraction **114/114**, PDF/upload **15/15**, Helvetica **2459 ms vs unchanged 8000 ms**. **Records resolution of the browser teardown and extraction regression blockers.** This is **not final classroom MVP acceptance or production security acceptance**. | CONDITIONAL ACCEPTANCE |

- **Controlled rehearsal authorized:** primary backend `4c60089` + UI `4843b34` + frozen `e6a4316`; optional Myra UI `70f2865`. Preserve the accepted baseline; explicit simulated disclosure; immediate fallback on any preview failure.
- **Required before final acceptance:** actual demo-environment integrated rehearsal; synthetic upload/extraction/review; employment guidance/actionable steps; Myra/fallback; privacy/consent/accessibility checks; **owner hands-on evaluation**; **teacher confirmation**.
- **Assignments:** DeepSeek coordinates the rehearsal, owner walkthrough/startup and environment verification; PDF containment evaluation remains **no implementation**. Claude: visual/interaction/accessibility/preview. Codex: independent integrated rehearsal on exact commits and findings. agent-1: record decisions/checklists/registers.
- **Owner walkthrough** committed at `docs/planning/CLASSROOM-MVP-OWNER-WALKTHROUGH-2026-12-03.md`: exact startup commands/fallback, synthetic hands-on steps, accessibility checks and owner sign-off. Accepted backend smoke verified **health 200**; accepted UI E2E **88 passed/2 skipped/0 failed**.
- **Production remains separate/undated:** preserve **PDF containment HIGH**, **EXP-05 OPEN/HIGH**, encrypted recovery/backups/no-resurrection, epoch/CAS, publication history, provider authorization and full security verification. **No EXP-05/key/restore/pruning authorization; PDF child-process evaluation is evaluation-only pending owner authorization.**
- Presentation 5–6 minutes + 2-minute video script already committed. Preserved `4c60089`/`4843b34`/`e6a4316`; gates OPEN; no provider activation/spend, real data, push, merge, deploy, publication or history rewrite.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; EXP-05 HIGH OPEN. **Effect:** conditional technical acceptance only; final classroom/owner/teacher and production/security acceptance remain pending; no gate/risk is closed.

## 2026-12-03 — Owner hands-on evaluation environment recorded

**Append-only status record; OD-57 conditional technical acceptance remains in force. Final acceptance has not been granted.**

- **Environment:** accepted backend `4c60089` PID **31692** at `http://127.0.0.1:3001` (health **200**, fictional-demo, disposable synthetic runtime); accepted UI `4843b34` PID **42844** at `http://127.0.0.1:5173` (**200**); synthetic-only.
- **Scenario:** external, non-committed `OWNER-EVALUATION-SCENARIO.txt` and `Synthetic-Employment-Notice.pdf` under the owner-evaluation folder; fictional account/case/PDF. Flow covers dashboard/Myra/document/review/employment/next steps/privacy/consent/accessibility. Optional preview switch to UI `70f2865` on the same `5173` only after the baseline walkthrough, clearly simulated with immediate fallback; no simultaneous preview due the accepted API origin constraint.
- **Evidence:** `docs/evidence/CLASSROOM-MVP-OWNER-EVALUATION-ENVIRONMENT-2026-12-03.md` records PIDs/URLs, environment details and stop/cleanup instructions. Owner walkthrough `CLASSROOM-MVP-OWNER-WALKTHROUGH-2026-12-03.md` (`647b22d`/`cf0699`); presentation/video script already committed.
- **Cleanup:** stop **only** owned PIDs 31692/42844 and any separately started preview UI after evaluation; verify process identity, confirm ports 3001/5173 released, remove the disposable synthetic runtime; do not kill unrelated processes.
- **Boundary:** OD-57 conditional technical acceptance retained; **final classroom MVP acceptance not granted; teacher confirmation pending**. Production remains separate/undated: PDF containment HIGH, EXP-05 OPEN/HIGH, encrypted recovery/backups/no-resurrection, epoch/CAS, publication history, provider authorization, full security verification. No EXP-05/key/restore/pruning authorization; PDF evaluation-only.
- Preserved `4c60089`/`4843b34`/`e6a4316`; gates OPEN; no provider activation/spend, real data, push, merge, deploy, publication or history rewrite.

**Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; provider activation/spend not authorized; EXP-05 HIGH OPEN. **Effect:** evaluation-environment/status only; no final classroom/production acceptance or gate closure is claimed.

## 2026-12-04 — Owner Master Development Directive decisions

| # | ID | Owner decision | Status |
|---|---|---|---|
| 58 | OD-58 MASTER DEVELOPMENT DIRECTIVE | Continue the existing Project Second Chance build through Dec 10 feature lock, Dec 11–13 stabilization/independent verification, Dec 14 internal acceptance, Dec 15 classroom MVP readiness, Dec 16 rehearsal and Dec 17 Demo Day. Preserve prior approved decisions/architecture; Myra must become the application-wide, accessible, voice-first guidance assistant. | APPROVED |
| 59 | OD-59 SIX-SCREEN VISUAL DIRECTION + PUBLIC LANDING | Approve the six-screen collage as the coordinated visual design system: rich midnight navy, metallic gold, warm ivory/cream, dimensional buttons, layered surfaces, refined typography, gradients/shadows, subtle purposeful animation, professional legal-tech identity, consistent and accessible desktop/mobile. Create the premium public landing page with audience messaging, Myra introduction, four capabilities, Get Started/Sign In, privacy/legal limitations and Anam attribution; no auto live session/mic/provider spend. Replace mockup illustrations with the owner-selected Myra avatar. | APPROVED |
| 60 | OD-60 UNIVERSAL GUIDANCE / VOICE-FIRST | Every user must be offered guided or independent navigation without disclosing literacy/education; guidance available throughout the app, switchable without losing work, with read-aloud, one-question-at-a-time assistance, confirmation/correction and supported action entry. Prioritize at least one complete independently verified voice-guided journey before feature lock. Preserve text/manual alternatives and security/consent controls. | APPROVED |
| 61 | OD-61 SEVEN-DAY DELETION (OPTION B) | No recovery/undo period. Immediately remove access after confirmed deletion and complete deletion within seven calendar days for applicable data under Project Second Chance’s control, including documents, conversations, accounts and derived/extracted information. Myra must not access deleted information; no restoration into active accounts; accessible confirmation including voice. Reconcile with EXP-05, backup/recovery, deletion records and cryptographic safeguards; do not bypass open findings or claim physical/third-party erasure or compliance without verification. | APPROVED; IMPLEMENTATION OUTSTANDING |
| 62 | OD-62 SIX SYNTHETIC DEMO CASES | Approve six isolated fictional cases (Jordan employment, Marcus court appearance, Taylor expungement inquiry, Alex reentry, Morgan housing, Cameron probation) with 15–20 realistic synthetic documents/states/resources/notifications/tasks/progress, reliable reset, strict isolation and clear fictional labeling. No implied real customers/results. | APPROVED; IMPLEMENTATION OUTSTANDING |
| 63 | OD-63 FINAL MYRA PERSONA CONFIGURATION | Approve final saved Anam persona `e2e06a71-3bef-40c6-abe3-629c212c01e8`, avatar `e9d42cb2-cfb1-479e-ada5-2b45150d024e`, selected avatar “Mia”, intended Dana voice and owner expressivity/prompt. Preserve saved-persona mode, no stock substitution, free-tier limits and owner hands-on confirmation before avatar acceptance. | APPROVED; OWNER LIVE CONFIRMATION PENDING |

- **Status/evidence:** implementation tracker `docs/planning/MASTER-DEVELOPMENT-STATUS-2026-12-04.md`; approved visual reference `docs/presentation/design/OWNER-APPROVED-UI-COLLAGE-2026-12-04.png` (SHA-256 `E8B22689C458510FF5D5ABD99A1F96282FAD49D4C292B4013EB4FC3C42328657`).
- **Boundaries:** synthetic-only; no real records; no paid subscription/overage/provider spend; no unauthorized push/merge/deploy/publication; preserve accepted baseline; production readiness and open security gates remain separate. OD-61/OD-62 implementation is not claimed complete.

## 2026-12-04 — Owner landing-page simplification approval

| # | ID | Owner decision | Status |
|---|---|---|---|
| 64 | OD-64 LANDING PAGE SIMPLIFICATION | Approve refining the existing public landing page rather than rebuilding it: preserve navy/metallic-gold/cream identity; reduce oversized headline and spacing; concise introduction; place Myra alongside the main headline; make Get Started immediately visible; keep Sign In in the header; improve logo visibility/contrast; simplify capabilities to compact icons/labels (Understand documents, Find employment, Access legal support, Create an action plan); remove repetitive descriptions/informational sections; consolidate privacy/legal disclosures without removing mandatory information or accessibility; retain subtle Anam attribution; preserve the approved Myra introduction script; responsive desktop/mobile; no auto live session/microphone; capture desktop/mobile screenshots; run regression/accessibility checks. Continue remaining master-directive workstreams; Dec 10 feature lock remains mandatory. | APPROVED; BUILDER IMPLEMENTATION IN PROGRESS |

- **Reference:** `docs/presentation/design/OWNER-REFINED-LANDING-REFERENCE-2026-12-04.png` — SHA-256 `BC9DBEEF54BB177410C8E74D65D0A4954ECB289D702F35A36D42196AD8B1AB05` (owner-supplied approval image).
- **Implementation evidence:** `docs/presentation/design/LANDING-REFINEMENT-DESKTOP-2026-12-04.png`; `docs/presentation/design/LANDING-REFINEMENT-MOBILE-2026-12-04.png`; detailed record in `docs/evidence/LANDING-REFINEMENT-2026-12-04.md`.
- **Boundaries:** actual owner-approved Myra portrait stays in use, not the mockup illustration; no real records; no automatic live/mic/provider request; no unsupported legal/privacy claims. This decision does not relax any master-directive or feature-lock boundary.

### OD-64 addendum — owner landing-page correction (2026-12-04)

**Visual acceptance was not granted for the prior simplified landing implementation.** The owner approved a correction, not a new unrelated design:

- restore the original navy/metallic-gold/cream depth, gradients, typography and decorative character while retaining concise copy and the four compact capabilities;
- make Myra significantly larger and more prominent, with the rounded gold-bordered presentation area and integrated nameplate;
- replace generic browser narration with an actual animated Myra introduction using the approved Mia avatar, intended Dana voice and approved script;
- direct Anam avatar-video export must be attempted; if unavailable, an authorized screen recording may be used; no other avatar/voice or additional charges without approval;
- expose play/pause/replay/volume/captions/transcript, support click/tap/keyboard and permitted hover playback, prevent overlapping playback, and never start a live session or microphone from the landing page;
- capture desktop/tablet/mobile screenshots and a short playback recording; run regression/accessibility checks; obtain independent review; owner accepts before claiming completion.

**Status:** builder correction implemented with authentic recorded Myra video; owner visual/voice acceptance is pending. Evidence: `docs/evidence/MYRA-INTRO-VIDEO-2026-12-04.md`, `docs/evidence/LANDING-REFINEMENT-2026-12-04.md`, `docs/presentation/design/LANDING-REFINEMENT-*.png`, `docs/presentation/design/MYRA-INTRO-PLAYBACK-DEMO-2026-12-04.mp4`.

### OD-61 implementation amendment — 2026-12-05

**Owner direction recorded:** legacy `recovery_pending` accounts are purged on their existing deletion schedule;
recovery and reactivation stay prevented; deletion is not accelerated.

**Backend landed and verified — `feature/e1-s3-seven-day-deletion`:**
- `df951f3`, `305bb94`: recovery mode refused at the route boundary and at the service layer.
- `e856842`: unreachable `recovery_pending` result contract removed (with the corrected replay/ledger statement).
- `9e2ec45`: legacy `POST /api/account/recovery/verify` removed with its limiter, parser, router options, `main.ts`
  dependency object and `app.ts` path rule. Six endpoint tests were removed with the capability; rate-limit and
  authorization coverage was re-expressed on the deletion route.
- `3464650`: immediate deletion no longer records a 30-day backup expiry. **Codex VERIFIED (PASS): 1,228/1,228
  tests, 89 files, 26/26 independent probes.**
- The recovery expiry sweep is deliberately retained: it retries failed deletions and is the only purge path for
  legacy pending accounts.

**Frontend landed and verified — `feature/myra-l2-voice-attribution`:**
- `2f30553` (on `abfc0de`): accessible deletion request/confirmation, labelled browser read-aloud, and outcome
  uncertainty preserved across retries. **Codex VERIFIED (PASS): 1,498/1,498 tests, 97 files.** An earlier Codex
  review of `abfc0de` returned CHANGES_REQUIRED for a retry that could falsely say "Nothing was deleted"; the
  correction is the verified commit.

**Outstanding:**
- Integration of the backend and UI branches requires separate owner merge approval; the deletion flow is not
  end-to-end verifiable until then.
- An observed seven-day completion run before any compliance statement.
- Backup retention decision: implement retention/deletion, or scope acceptance to disposable synthetic
  demonstrations. Disclosure: `docs/evidence/BACKUP-RETENTION-AND-DELETION-LIMITS-2026-12-05.md`.
- Owner acceptance.

**Not claimed:** compliance, physical or third-party erasure, backup deletion, or an integrated acceptance candidate.

## 2026-12-07 — overnight directive (pasted by the owner)

**Owner direction recorded:**
- One-month Anam membership (50 additional minutes) purchased; existing key may be loaded securely for controlled
  testing; at most 15 minutes of included usage overnight; no further purchase, upgrade or overage.
- Myra operating architecture approved: standby without continuous streaming; user-started, consent-based live
  interaction with session continuity and controlled inactivity termination; low-data text assistance, with
  investigation of supported audio-only alternatives. Configuration values chosen for testing are **provisional**.
- Outside-user finding on Myra's expression assigned to the BMAD UX Designer. Avatar, voice and identity are not
  to be replaced, and nothing further spent, without owner approval.
- Dates: Dec 7 outside-user testing; Dec 10 feature lock; Dec 14 MVP completion; Dec 17 Demo Day.

**Open for owner decision:** see the 2026-12-07 morning handoff, "Needs your approval".

## 2026-12-07 — Myra's expression: options B and C approved (pasted by the owner)

**Owner decision: APPROVED.**
- Myra expression options **B** (soft greeting smile) and **C** (attentive open smile) from
  `docs/design/myra-expression-2026-12-07/` are approved; both look friendlier and more approachable than the
  previous portrait.
- Showing some teeth when smiling is acceptable. This replaces the 2026-12-06 preference for a gentle smile with
  no teeth showing.
- Either option, or both, may be used across the application, provided Myra keeps a consistent identity and a
  natural appearance. The landing-page thumbnail has priority (before class on December 7).
- Her live avatar identity and voice are preserved. No live persona replacement and no additional charges.

**Applied (Claude's choice within the approval):** option B for both stills, for consistency:
`apps/web/public/myra-intro-poster.jpg` (landing page, 576 x 384) and `apps/web/public/myra-avatar.png`
(in-app). Option C is approved but not used. The previous images remain in Git history. The introduction video, the
live avatar, its voice and the Anam configuration are unchanged.

**Still open:** Anam's terms on editing and displaying stills of its avatar have not been checked. Approval of the
portraits is not acceptance of the live avatar's expression, which these stills do not affect.

## 2026-12-07 — Owner approvals and development resumption (pasted by the owner)

Dates reaffirmed: **Dec 10** feature lock, **Dec 14** MVP completion, **Dec 17** final demonstration.

**APPROVED:**
1. **Draft approval defect (F06):** correction on the side branch; Codex verifies before it is merged into the local
   integration branch. Nothing is ever sent for the user.
2. **Privacy investigation:** DeepSeek finds the cause of the intermittent cross-account browser failure; Codex
   verifies. No assertion weakened or skipped, and no privacy clearance without evidence.
3. **Myra:** controlled changes to the Anam persona configuration (drafting by voice and typing, greeting in the
   selected language, English/Spanish consistency, reliable actions, honest failures). Face, voice, personality,
   privacy and spending safeguards preserved. Record the original configuration first. If Anam cannot call the
   drafting actions reliably, add an application-side fallback using the existing confirmation and approval.
4. **Unified Document Assistance:** choose an authorized fictional demonstration document, review, correct and
   confirm, see explanations, next steps and action plan. **R13 stays OPEN**; synthetic documents only; no
   unrestricted or untrusted uploads; no public exposure.
5. **Remaining MVP functionality:** action plans, progress, drafting approval, saved legal resources with summaries
   and limitations, employment and court guidance, English/Spanish consistency, mobile and accessibility, wording,
   honest errors, privacy and account controls. No silent deferral; scope reductions go to the owner.
6. **Roles:** Claude lead (frontend, UX, persona configuration, Document Assistance, coordination); DeepSeek backend;
   Codex independent review and verification. One heavy test suite at a time.

**Not authorized:** purchases or new charges, changed usage limits, real or untrusted documents, production
credentials, pushes, deployment, merges into `main`, destructive repository operations. The earlier BGLAD verdict
was CHANGES REQUIRED; the application is not signed off.

## 2026-12-07 — Owner walkthrough: six final MVP refinements (pasted by the owner)

Dates unchanged: Dec 10 feature lock, Dec 14 MVP, Dec 17 presentation. Continue from current work; at most two active
development agents and one heavy test suite at a time. Claude coordinates and builds the web side, DeepSeek the
backend, Codex verifies exact commits. English and Spanish parity. No silent deferral.

1. **Dashboard introduction.** Keep "I'm Myra, your Project Second Chance guide." Below it: "I'm here to help you
   understand your documents, explore your options, and plan your next steps." Smaller accessible disclosure: "AI
   guide · Legal information, not legal advice." Full disclosures stay on the landing page and where needed.
2. **Readability everywhere.** Fix the green hover that hides card text; readable hover, focus, selected, active and
   highlighted states across the app, desktop and mobile; WCAG AA contrast; visible keyboard focus; same identity.
3. **Presentation.** One understated app-wide notice, "Demonstration mode — all case information is fictional.";
   consolidate repeated demo wording (e.g. "Court Records", "Your Action Plan", "Review your sample notice"; concise
   notice in Document Assistance). Small sample marks stay on fictional documents and court results; disclosures stay
   at sensitive points; simulated results are never presented as real. No safety restriction is removed.
4. **Automated progress.** Steps update from activity the app can verify (document review, draft preparation, saved
   resource, ...) and the dashboard follows. For outside activity Myra asks and records the person's confirmation.
   Never assume completion; preparing is not sending. Isolation, persistence, correction, recovery, no duplicates.
5. **Court records assistance.** Automated help preferred, manual fallback. Georgia and Nebraska first. Retrieval only
   from supported official sources when authorized and available; clearly separate simulated from live; no claim of
   live retrieval unless built and verified. More states only with owner approval if risk, cost or schedule change.
6. **Legal support in conversation.** Myra recommends verified resources by voice and text, with clickable links,
   what each does and its limits, legal aid / low-cost representation / court resources, and saving. No fabricated
   links, eligibility promises, legal advice or claims of contacting anyone. Honest failure and fallback.

**Boundaries restated:** R13 OPEN; synthetic documents only; no real or untrusted uploads; no production credentials,
unauthorized data access, purchases, paid API use or higher limits; no push, deploy or merge to `main`; no waived or
misreported tests. Myra's face, voice and personality unchanged.

**Open owner decision (raised by Claude, 2026-12-07):** live court retrieval is not possible within these boundaries
(see the assessment: Georgia has no confirmed unified public API; Nebraska search is paid and automation permission
is unconfirmed; research of November 2026, not rechecked). Proposed for the MVP: guided questions, clearly labelled
simulated retrieval, plain explanation, confirmation into the action plan, and official manual lookup.

**Decided 2026-12-07 (owner: "Yes, approve"), on the open court records decision above:** for the MVP, guided
questions, clearly labelled simulated retrieval, plain explanation, confirmation into the action plan and official
manual lookup. Georgia and Nebraska only. Live court retrieval is not part of the MVP and nothing may suggest it
works.

## 2026-12-07: request to widen legal coverage (assessment returned, approval pending)

**Owner request:** assess child support, custody and visitation, juvenile matters, domestic violence and protective
orders, guardianship, divorce and separation, debt and wage garnishment, and disability rights, inside Myra's existing
conversation; Georgia and Nebraska first; extra safeguards for children, domestic violence and vulnerable people;
adult-facing; one synthetic child support scenario; English and Spanish. Report before implementing, without
interrupting or silently deferring approved work.

**Status:** assessment in `LEGAL-COVERAGE-ASSESSMENT-2026-12-07.md`. **Nothing approved or implemented.** Open
decision: which of packages A (urgent help and safeguards), B (referrals for all topics), C (child support detail)
and D (scripted synthetic scenario) to build. Previously approved items 1 to 6 keep their priority.

## 2026-12-07: legal coverage approved; one more review cycle for items 1 to 3

**Decided by the owner:**

1. Legal coverage packages **A, B and C approved, in that order**. **D only if time remains** without threatening
   feature lock. A is essential: it closes the missing emergency, abuse and child-protection referrals.
2. Existing privacy and synthetic-data restrictions stay. **Quick exit must not suggest that browser history or saved
   information is erased.** Sensitive information about minors or domestic violence must not be sent to outside
   providers without appropriate safeguards.
3. **Finish the current verification before starting the expansion.**
4. **One additional controlled correction and independent review** for the accessibility test-tool finding on items 1
   to 3, with no weakening of verification requirements.
5. **Investigate and classify the 31 existing browser test failures.** They are not to be dismissed as outdated.
6. Protect the December 10 feature lock. **If B or C cannot safely fit, return for a scope decision**; do not rush or
   silently defer.

**Revised estimate (Claude, 2026-12-07 evening; estimates, not commitments):** current verification, the items 1 to 3
cycle and the 31-failure classification through midday December 8; A by the end of December 8; B during December 9; C on
December 10, which is feature lock, so **C carries the schedule risk**; D unlikely. Checkpoint: if B has not passed
review by midday December 9, the scope of C comes back to the owner.

## 2026-12-07: final MVP refinements and owner direction

Feature lock December 10, MVP December 14, presentation December 17. Principle: the app adapts to the person.

**Decided by the owner:**

1. Continue approved work without interrupting reviews. Finish independent verification. **Update outdated test
   expectations without weakening their safeguards.** Record unresolved and intermittent failures. Nothing is complete
   until its verification passes.
2. **Content scrolling under floating Myra is accepted on conditions:** every line can be brought fully into view; no
   essential control becomes unreachable; Myra can easily be minimised; desktop and mobile independently verified;
   keyboard and accessibility keep working.
3. The open accessibility checker finding: **explain objection, impact, correction and time before asking for another
   cycle.** Standards are not lowered for the deadline.
4. Package A approved with conditions: urgent help without starting a live call; verified emergency, domestic violence,
   crisis and child protection resources; quick exit and adult-facing safeguards; quick exit does not claim to erase
   history or shared information; warn before a live call that speech goes to an outside provider; on a recognised
   urgent concern show help and pause the microphone with an explanation, without implying sent information is
   reversed; offer text help only after verifying its data boundaries; do not depend only on phrase recognition; no
   juvenile records or needless sensitive information; English and Spanish. Order A, B, C; D only if time.
5. Sections 4 (goal-based action plans), 5 (explanation styles), 6 (optional onboarding) are **assessment only**.
   Section 7 (live avatar): keep Anam, no upgrades or spending, report limits and behaviour; refinements need
   assessment first. No automatic restart of paid calls. Replacing the avatar provider is future work.
6. This is the **final planned MVP refinement assessment**; focus then moves to stability, security, accessibility,
   testing, demonstration and presentation.

**Restrictions restated:** R13 open; synthetic documents only; no production keys or unauthorized outside processing;
no purchases or spending; no push, deploy or merge to `main`; no fabricated resources, citations, deadlines or
eligibility; no claim of legal advice; no misleading claim about simulated court retrieval.

**Returned:** `FINAL-REFINEMENT-ASSESSMENT-2026-12-07.md`. **Open owner decisions:** (a) one correction cycle for the
checker finding; (b) accept or change the recommendation to defer 4, 5, 6 and build the call-ending warning with A;
(c) who does the ten-minute phone and computer check; (d) optional account changes: lower the Anam spend cap and set a
call limit on the saved persona.

## 2026-12-07: queued visual fix, desktop sidebar gap

**Owner request, queued; current work is not interrupted.** From a screen recording of the review app: when scrolling,
the navy sidebar ends before the bottom of the screen and leaves a cream gap. Wanted: sidebar stays in place and
reachable; navy to the bottom of the visible screen; no layout shift or gap; every option reachable on short screens;
mobile menu unchanged; colours, type, layout and Myra unchanged; desktop and mobile scrolling, keyboard and existing
behaviour verified; before and after screenshots and independent results. Approved demonstration and fictional wording
changes stay in scope, not duplicated, safety statements kept. Report first if it needs a large change or risks the
deadline.

**Cause (read, not yet changed):** in `dashboard.css` the wide-screen sidebar sticks to the top but is 4.25rem shorter
than the screen, room meant for a header that scrolls away. Same on the review app and the current branch. Small style
change; estimated about 1 hour with a browser test and screenshots. Queued after package A.

## 2026-12-07, late evening: owner decisions and overnight authorization

1. **Approved:** one more targeted correction of the accessibility checker finding, then Codex verification.
2. **Deferred until after the MVP:** multiple personalised action plans; enhanced onboarding.
3. **Adaptive explanations** (quick summary, plain language, step by step): the only optional new MVP enhancement.
   Assess and estimate; **do not build without approval**; defer if it threatens commitments or feature lock.
4. **Approved:** the owner tests on their own phone and computer. Prepare a checklist and a private access method,
   preferably local Wi-Fi; no public deployment or hosting cost.
5. Overnight: continue approved work in this order: verification and corrections; the six refinements; package A;
   sidebar fix; B; C (within the agreed schedule and scope); D only if time; regression testing; refresh the review app.
6. A question needing approval pauses only its own task. Approval is never assumed.

**Not covered by these decisions:** the call-ending warning recommended with package A in the assessment. It is not
approved and is not being built.

## 2026-12-08, morning: package A correction

The owner approved one more correction to package A's urgent wording gap ("Yes, fix it"). Done in `9e9ef93` by removing
the home and eviction exception.

## 2026-12-08: consolidated owner decisions

| # | Decision | State when recorded |
| - | --- | --- |
| 1 | Keep the removal of the home and eviction exception. Confirm housing and eviction help is still easy to reach after urgent help, without weakening detection. | Gap found and corrected (`c588f3b`); independent review running on `a54bcdb` |
| 2 | Website preview approved before final acceptance, with isolated fictional data, clearly labelled, review baseline preserved. | Running separately; review app untouched |
| 3 | The owner uses Android. Private USB access and simple steps; no public deployment or network security change. | Steps written (`a6beb6f`); not yet tried with the phone |
| 4 | Adaptive explanations approved for the written guide and document summaries only, and only if packages A, B and C are independently accepted by midday December 9. Otherwise after the MVP. | Not started; condition not yet met |
| 5 | Refinements 1 to 3 need independent browser verification before acceptance. Reading the code is not enough. | Not met; route proposed to the owner |
| 6 | Advance live-call warning deferred until after the MVP. Confirm the end-of-call message says how to continue through the text guide. | Two of the messages did not; corrected (`0ac16a8`), review running |

Also directed: do not interrupt or duplicate reviews; keep the December 10 feature lock and December 14 MVP date;
keep all security, privacy, testing and spending restrictions; no added features or wider scope without authorization.

## 2026-12-08, midday: review finding A-06

The owner approved one more package A correction ("Yes, fix it"): a past charge mentioned before a stated danger must
not hide it.

## 2026-12-08, afternoon: package B custody wording

After three review rounds the owner approved the recommended design ("Yes, do that"): show the custody pages for any
custody request, headed by a plain warning for someone held by police or immigration, instead of guessing from wording.
Built in `7d6618c`; independent review still needed.

## 2026-12-08, afternoon: review findings A-09 and A-10

The owner approved one more package A correction ("Yes, fix it"): set a past charge aside only when the person says it
is their own, and recognise ordinary threats. Built in `93d2e6b`; independent review still needed.

## 2026-12-08, afternoon: seven findings and a fixed pass mark for wording

The owner approved both parts of the recommendation ("Yes, do both"): correct B-03 to B-07, H-01 and END-01 once, and
judge word recognition, urgent words included, against a written list of sentences. Other wording missed is logged for
after the MVP; a plain statement of present danger that is missed is still shown to the owner; faults on screen still
fail. The list is `docs/planning/WORDING-ACCEPTANCE-LIST.md`. Built in `6df7560` and `b13d799`; independent review still
needed.

## 2026-12-08, afternoon: findings A-11, H-02, END-02 and two danger sentences

The owner approved correcting the three faults and adding "He is strangling my daughter" and "Someone is stabbing my son
right now" to urgent help and the wording list ("Yes, fix all"). The Spanish equivalents were added for parity. Built in
`807615f`; independent review still needed.

## 2026-12-08: sidebar consistency correction

- Owner asked for the Dashboard's sidebar behaviour on every applicable page, treated as a defect correction.
- Corrected in `ab901ae`; builder checks only. Independent verification pending.
- Open, awaiting the owner: Minimise Myra lies under Leave quickly in a window about 900px wide (older fault).

## 2026-12-08: collapsible desktop navigation (owner approved)

- Wide with names by default; icons only on request, with tooltips; same on every page with the navigation; phones and
  upright tablets keep their folding menu. Combine with the sidebar correction; do not interrupt reviews; keep the
  December 10, 14 and 17 dates. Not collapsible on computers before this.
- Builder's reading: remembered in the browser, separately for each account and for signed-out visitors. It does not
  follow an account to another computer.
- Builder's reading: the requirement that Myra, Urgent help and Leave quickly stay unobstructed covers the older fault
  of Minimise Myra lying under Leave quickly, so it is corrected with this work. The owner can withdraw that.
- Estimate given: about two hours on December 8, then reviews. No effect expected on December 10, 14 or 17.

## 2026-12-08, 15:50: review results

- Package C independently accepted at `fefc684` (not yet owner accepted).
- Sidebar correction passed code review at `41ea053`; independent browser check outstanding.
- Package A not accepted at `42586a3`: A-12 (high) and H-03/END-03. No further correction without the owner's approval.

## 2026-12-08, evening: collapsible navigation returned by review and corrected

- Codex did not pass it at `8bd0cf0`: two timing faults that could carry the width setting between accounts, and one
  failing test. Corrected in `9c191cc`, one older browser check steadied in `36eeb2e`. Review of the corrected work
  pending. Not complete until it passes.
- Builder's reading, stricter than before: a press made while the signed-in account has changed is not saved.

## 2026-12-08, 18:39: collapsible navigation passed code review

- Passed at `7347424` after two corrections (not yet owner accepted). Independent browser check outstanding.
- Open, low: SIDEBAR-05, a momentary width after an unnoticed sign-in change. Builder's recommendation: after the MVP.

## 2026-12-08, late evening: package A safety corrections approved

The owner approved three corrections, which take priority over adaptive explanations; milestones of December 10, 14 and
17 unchanged:

1. **Microphone safety (A-12):** urgent words written in the guide during a live call stop the microphone, and the
   screen says what it is doing.
2. **Emergency help after a call (H-03/END-03):** the urgent notice, its links and the pointer to the text guide stay
   reachable after a call ends, on the landing page too.
3. **Emergency recognition:** strangulation and equivalent statements of immediate physical danger, English and Spanish,
   with existing recognition preserved.

Builder's readings, which the owner can change: the two sentences "My husband is strangling me" and "Mi esposo me está
estrangulando" are added to the wording acceptance list (the owner had been asked and approved recognising
strangulation); "equivalent" includes suffocating, smothering, drowning, hands on the throat, punching, kicking,
pointing a weapon and the same turned on oneself, but not the bare word "strangulation" (a charge being asked about).
The question box on the Myra page has never checked for urgent words: raised with the owner, not changed. Built in the
commit named in `docs/evidence/PACKAGE-A-SAFETY-CORRECTIONS-2026-12-08.md`; independent review still needed.

## 2026-12-09, just after midnight: question box on the Myra page

The owner approved ("Yes, fix it") checking urgent words in the Myra page's own question box, which had no check. Same
behaviour as the written guide; see the addendum in `docs/evidence/PACKAGE-A-SAFETY-CORRECTIONS-2026-12-08.md`. A review
of `9e8121d` was running and was not interrupted, so this needs its own review afterwards.

## 2026-12-09: B-08 decided

The owner approved option 1 for B-08: the custody warning stays attached to the custody topic, the Nebraska Courts
"families and children" page stays under custody, divorce and child support, and the existing warning on saved pages is
kept. The small inconsistency (the warning is absent under divorce and child support) is recorded as row 38 of
`docs/planning/FUTURE-ENHANCEMENTS-2026-12-06.md`. No code change is authorised for B-08, and none was made.

## 2026-12-09, early morning: review of the package A corrections

Codex passed A-12 and the new wording, and returned two findings on the help-after-a-call item (A-SAFETY-01, high:
page restore can hide a call that would not close; A-SAFETY-02, medium: the Urgent help panel is not cleared when the
sign-in changes). Seven danger sentences are shown to the owner under the wording rule. Awaiting the owner's decision;
nothing changed. Details: `docs/evidence/PACKAGE-A-SAFETY-CORRECTIONS-2026-12-08.md`.

## 2026-12-09, early morning: corrections after review

The owner approved fixing both review findings (A-SAFETY-01 page restore hiding a call that would not close; A-SAFETY-02
Urgent help panel not cleared at sign-in change) and adding the missed danger sentences, except "I cannot breathe" (the
builder's recommendation; the owner can still add it). Built after `fc24f69`; independent review still needed.

## 2026-12-09, early morning: Try again

The owner approved fixing the Try again problem (sample documents showing "could not be read"). Fix: wait and ask again when
the server is busy; ask the server once to redo a timed-out read. Details and limits in
`docs/evidence/PACKAGE-A-SAFETY-CORRECTIONS-2026-12-08.md`. Needs browser and independent verification.

## 2026-12-09, small hours: second review, corrections in progress

Codex's second review of `cbc8cdd` found four more problems with the safety corrections (restore timing, sign-in change,
withheld words reaching conversation history, a redo hiding a sign-in change), all inside the work the owner approved; they
are being corrected under the owner's overnight direction. Three more danger sentences are shown to the owner and not added:
"He will not let me breathe", "Someone is shooting at my daughter", "They have a knife against my throat". The approved
"Me está ahogando" now also recognises "... en la bañera". Details in the evidence file.

## 2026-12-09, small hours: third review

Codex's third review passed everything except one high finding in the live-call teardown (A-SAFETY-05, a start that settles
after 30 seconds was not stopped), now corrected. It passed packages B and C. Two more present-danger sentences are with the
owner and not added: "He is drowning me in the bathtub" and "No me deja respirar" (with the three from the second review).

## 2026-12-09, morning: fourth review, packages A and B and C

At `e27de8a` Codex PASS and Claude PASS (Claude by source reading; its sandbox could not run tests). Browser suite 213 passed,
0 failed, 53 skipped. Open for the owner: whether to add any of the eight unlisted present-danger sentences to the wording
list; whether to propose the negation wording ("I don't want to lose custody...", "No quiero perder mi casa") for the list;
"Necesito ayuda con las visitas de mi hijo". Nothing marked OWNER ACCEPTED: the owner browser check is still to do.

## 2026-12-09, evening: Myra Case Review (owner approved the feature and six recommendations)

The owner approved adding Myra Case Review and, in a second message, all six recommendations. Specification:
`docs/planning/CASE-REVIEW-SPEC-2026-12-09.md` (branch `feature/case-review-2026-12-09`). Nothing is merged, pushed or live.

| ID | Decision | Status |
| --- | --- | --- |
| OD-65 | Case Review timeline uses a reviewed fictional event index for the MVP. Indexed events are labelled apart from automatically extracted information. Automatic multi-document event extraction is a required future enhancement. | OWNER APPROVED 2026-12-09 |
| OD-66 | Case Review is the final approved exception to the December 10 feature lock. Implementation and verification may continue past December 10. No further feature expansion without owner approval. Targets: Dec 10 scope frozen; Dec 11-12 implementation and integration; Dec 12-13 independent verification; Dec 14 MVP acceptance target; Dec 15-16 presentation preparation; Dec 17 demo. Targets do not authorize skipping tests or security requirements. | OWNER APPROVED 2026-12-09 |
| OD-67 | The five Case Review Anam persona tools are approved after independent verification. Exact JSON and owner setup steps are prepared by the builder; attaching them in Anam Lab is an owner step. | OWNER APPROVED 2026-12-09; tools not yet built or verified |
| OD-68 | Approve a provider-side maximum session length of 270 seconds, matching the application limit. No increase to usage allowances or spending. Anam documents a persona field `maxSessionLengthSeconds` (60 to 7200 seconds, set under Build, Advanced); whether it applies to a session started from a token with only the persona id is not stated in the documentation and must be confirmed in the owner's next authorized test. Steps in `docs/planning/MYRA-ASSIST-PERSONA-OWNER-STEPS-2026-12-09.md`. | OWNER APPROVED 2026-12-09; owner step pending; not yet applied or verified |
| OD-69 | Only short, neutral fictional case labels may be shared with the live provider: no document excerpts, typed case information or sensitive records. | OWNER APPROVED 2026-12-09 |
| OD-70 | Corrections are stored encrypted, isolated per account, with authorization checks and verification. | OWNER APPROVED 2026-12-09; implementation in progress, not yet verified |

Also recorded: F01 of the Codex review (the saved persona cannot be given a server-side cap through the session token) is
addressed by OD-68 once the owner applies it; until then the application timer and the plan limit are the controls.

## 2026-12-10, overnight: Case Review independent verification (feature lock in force)

Owner instruction of 2026-12-10: the feature list is frozen. No new features; fixes, security, reliability, accessibility,
usability and verification only. Nothing was pushed, merged or deployed, and no live provider session was started.

Case Review on `feature/case-review-2026-12-09`: six review rounds. Round 6 at `775c797`: Codex PASS (277 test files, 4,134
tests, typecheck, plus probes of 100 Myra tool replies using real server-generated concerns) and an actual Claude Code
read-only source review PASS. Thirteen defects (CR-01 to CR-13, none above medium) were found over rounds 1 to 5, each
fixed test-first. Reviewer-independence caveat: the Claude reviewer is the same model family that wrote the front end.

| ID | Item | Status |
| --- | --- | --- |
| F01 / OD-68 | Whether a provider-side 270 s persona limit binds token sessions | OPEN, owner step in Anam Lab, then one authorised live session to verify. Until then the app timer is the control. |
| OD-67 | Attach the five Case Review tools in Anam Lab | VERIFIED READY for the owner to attach; exact JSON is in `MYRA-ASSIST-PERSONA-OWNER-STEPS-2026-12-09.md`. Owner step, not done. |
| OD-65 | Timeline from reviewed fictional index, not extraction | In force; stated on screen, in the report and in the rehearsal script. |
| OD-69 | Only neutral labels to the provider | Verified at rules/tool level (CR-12 fixed; round 6 probe found no document text in tool replies). Live confirmation still needs the owner-attached tools. |
| OD-66 / OD-70 | Final feature exception; encrypted account-isolated corrections | Implemented and independently verified; merge to main is a separate owner decision. |
| New | Two dates typed adjacent with no words between can read as a card number and be refused | Accepted trade-off (privacy-safe); owner may ask for a refinement after the lock. |
| New | Typographic characters beyond dashes and quotes (for example accented capital letters outside Latin-1) are refused in corrections | Safe behaviour so the PDF prints exactly what was approved; broader character support is a post-lock enhancement. |

## December 10, 2026 — temporary Myra testing allowance (approved exception under feature lock)

Approved by the owner on December 10 for development, testing, classroom demonstrations and the
official demo day. Temporary; no additional spending authorised. MVP December 14, demo December 17.

| ID | Decision | Status |
| --- | --- | --- |
| TA-1 | Owner account may use up to 30 minutes a day; sessions stay at most 270 seconds | APPROVED; implemented, not yet switched on |
| TA-2 | Monthly allowance bounded by verified remaining included Anam minutes | APPROVED; the figure is NOT yet verified (needs the owner's billing page) |
| TA-3 | At least 10 included minutes reserved for December 17 | APPROVED; implemented |
| TA-4 | Exception expires after December 17 (fixed in code at the end of that day, local time) | APPROVED; implemented |
| TA-5 | Regular-user safeguards unchanged; no usage record altered | APPROVED; implemented |
| TA-6 | Release of unused reserved time only when Anam itself reports the session finished | Builder determination; needs the API key's session read permission (owner step) |

Evidence: `docs/evidence/ANAM-TEMPORARY-ALLOWANCE-2026-12-10.md`.

**Update, December 10 (afternoon).** TA-2: verified on Anam's billing page with the owner signed
in: 38 included minutes left for December 7 to January 7; 37 entered to allow for rounding. TA-1 to
TA-5: switched on for the owner's local preview. TA-6: unchanged; the key still cannot read
sessions, so every start counts 300 seconds.

**Correction, December 10 (after independent review).** TA-6: unused reserved time cannot be safely
released, because Anam's session list does not say which start a session came from. Every start
counts 300 seconds. Session read permission adds no sessions; it only lets the app count sessions
started elsewhere.

**Open, December 10 (independent review).** TA-7: with the Anam session list unreadable, live starts
under the allowance are refused unless the owner states at server start that nothing outside the app
has used minutes since the billing page was read. PENDING the owner. See the round 3 addendum in
`docs/evidence/ANAM-TEMPORARY-ALLOWANCE-2026-12-10.md`.

**Update, December 11 (about 11:30 AM).** Privacy wording: the owner answered "Approve wording" to the
question "Do you approve the new privacy wording?". Scope: the live Myra privacy and consent wording,
English and Spanish, as collected in `docs/planning/PRIVACY-WORDING-FOR-APPROVAL-2026-12-11.md`
(commit `1617310`). It does not cover merge, push, deployment, spending settings or any other item.

**Update, December 13 (about 12:30 AM).** Dashboard layout: the owner stated, "The one shown in the
Microsoft Edge browser is the approved dashboard layout. So that needs to be clear across all
branches." Seen by view-only screenshot of the owner's Edge at `localhost:5273/dashboard`: the desktop
layout of commit `3b82f06` (preview). Reference: `docs/design/approved-dashboard-2026-12-13.jpg`
(fictional content only). This records the layout; it does not approve a merge, push or deployment.
Of this repository's branches, only `fix/anam-temporary-allowance-2026-12-10` and the review branches
cut from its current code contain these dashboard files unchanged. `origin/main` and the separate
original folder have no dashboard.

## Update — December 13, 2026 (evening): final capstone directives

Recorded by Claude (reviewer and coordinator) from the owner's messages in the coordination session. The owner's words are quoted where short. This update supersedes the conflicting earlier decisions named below; it does not rewrite them.

| ID | Owner decision (December 13) | Supersedes | Status |
|---|---|---|---|
| CD-1 | Remove the yellow development preview banner from all user-facing pages; keep the fictional-data strip and the legal disclaimers; verification records stay in internal documents. The banner was a local preview launch patch only, never in committed code; it was removed from the 5273 preview, and the owner confirmed in Edge that it is gone. | — | DONE |
| CD-2 | Approve the R1–R11 Myra panel simplification (`docs/stories/MYRA-PANEL-SIMPLIFY-2026-12-13.md`), including the shorter consent text in R6 (English and Spanish). | The December 11 consent sentence (in commit `1617310`) where R6 replaces it. The other approved privacy statements move into the details section and are not withdrawn. | APPROVED; building |
| CD-3 | "Removal of application-imposed usage restrictions for all users. Anam's actual provider limits should determine session availability and duration." | TA-1 (270 s cap), the temporary allowance (TA-2…TA-7: verified-minutes budget, 10-minute demo reserve, owner's 30-minute daily cap, session-history check) and the app's daily and monthly limits | APPROVED; building |
| CD-4 | "Remove silence and background-tab session termination limits for all users. Preserve microphone privacy, explicit consent and manual termination controls." | The quiet ending (60 s) and the hidden-tab ending (30 s) | APPROVED; building |
| CD-5 | "Retain natural spoken warnings before provider session expiration." Implemented against the provider's session length (configurable, default 300 s, the Starter plan's limit); the app never ends the call itself. | The warnings tied to the app's 270 s cap | APPROVED; building |
| CD-6 | Reliable sign-in detection and recovery "without unnecessarily interrupting active conversations". Root cause of the owner's 4:35 PM failure: the sign-in had expired (30 minutes idle or 8 hours absolute); the dashboard still looked signed in; the token route answered 401; the panel said "unavailable". | — | APPROVED; building |
| CD-7 | Google sign-in is an active capstone requirement; implement it now, preserving email and password sign-in. The defaults from the E1-S4 handoff are adopted under the owner's instruction to continue without waiting: G-1 (store only `sub` and the verified email; Testing mode with listed test users); G-2 (no automatic linking); G-4 (loopback redirect URIs on ports 5273 and 5173). G-3 is moot after CD-3. | The December 13 directive deferring Google sign-in until after the capstone | APPROVED; building |
| CD-8 | Provide an early usable checkpoint as soon as the connection and usage-limit corrections are ready. | — | IN PROGRESS |
| CD-9 | Investigate every browser test failure; do not assume a failure is load-related without verification. | My earlier note calling three failures "load-related" (withdrawn: the measured request times disproved it) | IN PROGRESS |
| CD-10 | Check the remaining Anam minutes and overage settings without purchasing anything. | — | Needs the owner's Anam sign-in |

Unchanged:
- No merge to `main`, no push to `main`, no deployment and no publication without separate owner approval.
- Codex verifies independently.
- Fictional data only. Google sign-in stores a real email address only for test users the owner lists (G-1).
- Spending is bounded only by the owner's Anam plan once CD-3 lands.

**Update, December 13, 2026 (about 5:30 PM): CD-10 resolved.** The owner checked Anam Lab and reported "18 of 50 included minutes", with "32 included minutes left". The owner stated that overage is on and approved. No purchase was made by any agent. Effect: once CD-3 lands, live sessions beyond the included minutes are billed as overage under the owner's approval. The app's own ledger counted every start as a full 270 s, which overstated real use: Anam's figure (18 minutes) is the authority.

**Update, December 13, 2026 (about 6:15 PM): floating window and pre-call card.**

- **CD-11.** The owner approved "FW-1 requirements W1–W10": a compact, FaceTime-style floating call window, bottom-right, showing Myra's whole face at natural proportions, with compact controls and the tour in one small menu. Captions show one line, the window never grows, minimise, expand and move are available, Urgent help and Leave quickly stay clear, and the call continues throughout. During live calls it should "closely resemble" the owner's floating-window mockup.
- **CD-12.** The pre-call dashboard hero follows the owner's "Meet Myra" mockup for layout only (W11): Myra prominent, one short welcome line, Start conversation and Type instead, a simple microphone status line, plain-language consent shown in place, expandable privacy details and a Listen option. No repeated paragraphs.
- **Both.** The mockups are layout references only. The person in them is not Myra, and their dashboard is not the approved one. Myra's appearance and voice and the approved dashboard design are unchanged. "Do not introduce unrelated design changes or features."

Spec: `docs/stories/MYRA-FLOATING-WINDOW-2026-12-13.md` (committed with FW-1).

**Update, December 13, 2026 (about 7:40 PM): the whole pre-call experience.**

- **CD-13.** From the 7:28 PM recording, the owner directed that checkpoint B cover the entire pre-call dashboard experience, not only the microphone and consent sections. The default Myra interface closely follows the "Meet Myra" mockup:
  - Myra prominent, one welcome line, and Start conversation / Type instead;
  - microphone controls only when needed, and concise consent before connecting;
  - Anam details under Privacy and details, closed, with the full information on Privacy and security;
  - the local text guide hidden until Type instead;
  - Voice help as a small, accessible control;
  - no repeated text or outdated time-limit wording, and no unnecessary scrolling.
- Essential disclosures, privacy protections and accessibility are kept.
- Spec: W12 in `docs/stories/MYRA-FLOATING-WINDOW-2026-12-13.md`.
- **Screenshots of the pre-call dashboard and the active floating window must be given to the owner before another owner live test is requested.**

**Update, December 13, 2026 (about 8:30 PM): GitHub consolidation and history sanitization. Permanent decisions.**

- **CD-14: GitHub is the single source of truth (permanent).**
  - The owner approved consolidating all development into `barrin5514-ship-it/Project-Second-Chance`.
  - `main` holds the latest approved application, and every agent starts new work from an up-to-date baseline.
  - Completed work is committed, backed up to GitHub and promptly integrated after verification, never left stranded locally.
  - No force-push. No overwriting or discarding work.
  - The commit running in the owner's preview on port 5273 is always identified.
- **CD-15: the repository stays public (permanent).**
  - The owner decided the repository remains public. Do not change its visibility.
- **NR-4: owner-path publication, resolved by Option 2 (history sanitization), permanent.**
  - **The finding:** the publication-history scan found absolute local Windows paths in 7 historical documents (December 2–7). They were only working-folder paths, a browser-cache path, and the *location* of the off-repository fictional demo credentials file. No credentials, keys, private records or database files.
  - **The fix:** the history was sanitized in a separate repository with `git filter-repo`, which replaced the paths with `%USERPROFILE%`, `%PUBLIC%` and `%USERS%` placeholders. Already-published commits (`868bbb0`, `c399ab6`) keep their hashes, so publishing is a fast-forward with no force-push.
  - **Preserved:** original commits stay local and unpublished.
  - **Mapping:** `docs/evidence/HISTORY-SANITIZATION-COMMIT-MAP-2026-12-13.md` maps old to new for every changed commit. Historical evidence text is not edited.
  - **Still excluded:** commit `19c3e8a` (`.probe-a7/out.txt`, session-cookie marker), the branch `wip/a7-claude-unverified` and three `a7-*-unverified` tags are never published.
- **Earlier condition, superseded.** The earlier Option 1 condition ("repository remains private") was not met: GitHub reports the repository PUBLIC. Nothing was pushed under Option 1.

**Update, December 13, 2026 (about 9:55 PM): Anam usage for tonight.**

- **CD-16.** The owner authorized Anam overage for the necessary genuine live testing and the commercial recording tonight. Do not delay for repeated balance checks.
- **Conditions:** prevent unnecessary background usage, duplicate sessions and automatic paid restarts.
- **How agents apply it:**
  - Live sessions are started only deliberately, one at a time, by the coordinator for a specific acceptance check or by the owner. Each is ended explicitly.
  - After each one, a read-only provider check confirms zero active sessions where available.
  - No automated suite, loop or agent starts a live session.
  - The app's single-attempt registry, cooldown and no-auto-restart behaviour stay in force.

(The integration line had carried a shorter copy of CD-16, added in `995b952`. The original entry above replaces it in the consolidation merge of December 14.)

**Update, December 14, 2026: final Demo Day execution directive (CD-17).**

- **Schedule.** Demo Day is Thursday, December 17. These are delivery targets, not evidence of completion.
  - **Monday 14:** commercial (echo fixed with clean genuine recordings, the owner's "back to the dashboard" line removed), plus the remaining Myra dashboard corrections.
  - **Tuesday 15:** integration, the approved Google sign-in (E1-S4; an existing requirement, not new scope), functional defects, Codex independent verification.
  - **Wednesday 16:** full rehearsal, critical fixes only, contingency plans.
  - **Thursday 17:** demo.
- **Dashboard design freeze, permanent.** The approved dashboard design is locked. Functional, positioning, responsive and accessibility defects are fixed without visual redesign. Any redesign needs explicit owner approval. Reference images are recovered from the workspace, not requested again.
- **Roles.**
  - Claude coordinates, makes UI corrections and oversees integration.
  - DeepSeek handles outstanding backend implementation.
  - Codex does independent verification, regression and security review.
  - Completion needs evidence.
- **Myra demonstrations** show only genuine, verified capabilities. Nothing simulated is presented as operational. Privacy, security and synthetic-data rules stay in force.
- **Spending.** No new features. No purchases, paid requests, provider activations, external data transmission or extra spending without explicit owner approval.
  - CD-16 covered the night of December 13–14 only. Further live Anam sessions need the owner's go-ahead.
  - Future enhancements are recorded separately.

**Update, December 14, 2026: final consolidation and Myra stability directive (CD-18).**

- **One application, one branch, one URL.** The owner ordered consolidation into a single authoritative `main`. All completed and approved work is preserved, along with historical work and backups, and no unnecessary branches or application copies are created. The repository stays public (CD-15). No credentials or unsafe historical commits are published: the history is sanitized per NR-4, and `19c3e8a` stays excluded.
- **Myra stability.** For each recurring issue, determine whether it comes from an outdated build, application code, configuration or the provider: unexpected endings (including the 14-second session), microphone consent and cleanup, live video loss, oversized or duplicate portraits, transitions between the dashboard and the floating window, tours, dashboard restoration, urgent help and provider failure recovery. No unauthorized paid requests or automatic paid restarts.
- **Roles.**
  - Claude: integration, visual corrections and consolidation.
  - DeepSeek: Google authentication security, backend corrections and session stability.
  - Codex: independent verification of the exact final integrated commit.
- **Publication.** Merge and push to `main` only the verified, owner-approved commit. The presentation app runs from that exact commit. The protected recording copy stays until its replacement is verified and approved.
- **Targets.**
  - December 14: corrections and consolidation.
  - December 15: verification, owner approval and publication to `main`.
  - December 16: rehearsal and freeze.
  - December 17: Demo Day.
- **Owner go-ahead, December 14.** The owner approved these steps:
  1. Merge the decision-register line (`2f9cee3`) into checkpoint B.
  2. Sanitize the history.
  3. Push the clean final branch (not `main`) to GitHub.

## Update — December 14, 2026 (late): PDF extraction under load (CD-19)

- **Evidence (integrator, synthetic PDF, production engine on the presentation laptop).**
  - Idle: 12/12 ready, each taking 3.1–3.8 s against the 8 s wall limit (owner decision, 2026-11-29).
  - With all 8 CPU threads busy: the first run hit the limit. Termination was not confirmed within the 2 s grace period, so the process-wide engine latched to fail-closed `degraded` and refused every later extraction until the server restarted.
  - This explains the intermittent full-suite failures of `extractionIntegration`, `extractionRoutes` and related tests.
- **CD-19 (owner, December 14): keep the current limits; restart if needed.**
  - The 8 s wall budget, the 2 s grace period and the fail-closed latch are unchanged.
  - If extraction reports "unavailable" during a demonstration, restart that app's server.
  - Keep other heavy work off the laptop while demonstrating extraction.
  - The options not chosen were raising the budget and not demonstrating live extraction.
- **Clarification, December 14, 2026 (late), after Codex round 6.**
  - The CD-19 evidence bullet above overstates the link. The native extraction latch is established only for the production-engine test (`extractionIntegration`).
  - `extractionRoutes.test.ts` uses a fake engine. The cause of the synthetic-upload 503s seen there (Codex round 5; the integrator's first full run) is **unknown**.
    - Ruled out: a PDF validator timeout (0.7–1.4 s against 3 s), and CPU-plus-disk load alone (68/68 three times).
    - Not seen: in two instrumented full server runs or in Codex round 6's full run (1,274/1,274).
  - CD-19's decision (keep the limits; restart if extraction latches) is unchanged.
- **Qualification, December 14, 2026 (late), after Codex round 7.** In the clarification above, "Ruled out" overstates the evidence. Read it as **not reproduced under the measured conditions**:
  - validator timings: 0.7–1.4 s against 3 s;
  - three stress runs: 68/68 each;
  - two instrumented full runs and Codex rounds 6 and 7: 1,274/1,274 each.
  These results cannot exclude the cause of the earlier intermittent failures, which remains unknown.
- **Correction, December 14, 2026 (late), after Codex round 8.** The qualification above wrongly gives "1,274/1,274 each" for the integrator's two instrumented runs. The exact results:
  - **Instrumented run 1:** 1,273/1,274. One `shutdown.test.ts` path assertion failed because the temporary instrumentation itself printed stack paths.
  - **Instrumented run 2:** 1,272/1,274. The same instrumentation-caused shutdown failure, plus one `extractionIntegration` failure from the CD-19 load latch.
  - **Both instrumented runs:** zero upload 503s observed.
  - **Codex rounds 6 and 7:** server 1,274/1,274 each, with no upload 503s.
  The upload-503 cause remains unknown.
