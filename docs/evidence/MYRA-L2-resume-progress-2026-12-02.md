# Resume progress — C1 closure, provider recommendation, E1-S3 stage 1 backend (2026-12-02)

Status: append-only progress/evidence summary after the owner resume authorization (OD-39..OD-43). It is **not owner acceptance, merge approval, security certification, publication approval, E1-S3 completion or independent security verification**. No code or contract changed by this record; no push, merge, deployment, real records, owner-runtime access, provider call, purchase or spending occurred. Preserved: backend `4c60089`, UI `4843b34`, frozen `e6a4316`.

## 1. C1 LOW correction — verified and closed for the authorized implementation

- **Fix:** Claude test-first UI correction at **`ac6151b7b94f4a285325c9cd56305baa15abe544`** (parent `a008952`). Simplest safe implementation: while a cross-tab consent revalidation is pending, sends are blocked (disabled button + direct-form-submit guard), in-flight replies invalidated, and pending clears only for the newest validation; revoked/failed/session-changed outcomes keep permission off and clear private state. No server/API/architecture changes.
- **Strengthened test:** **`dddbadcefe7226d988fdac30ce422f6620909a2b`** (parent `ac6151b`; test-only diff).
- **Independent Codex PASS on exact `dddbadc`:** Myra suite **27/27**, focused C1 cases **2/2**, typecheck PASS. Full UI **1314/1314**, dashboard **28/28** and Chromium/Firefox integrated probes are **carried from `ac6151b`** because application source/dependencies are unchanged; they were not rerun in the focused test-only verification.
- **C1 is verified and closed** for the authorized implementation (LOW UI consistency finding). This is **not owner acceptance, merge, security certification or publication approval**. Evidence recorded at UI docs commit `4b71e61` (`docs/evidence/MYRA-C1-low-correction-2026-12-02.md`).

## 2. Conversational provider recommendation (research only)

- Document: `docs/research/MYRA-provider-recommendation-2026-12-02.md` at persistence **`35394f16196d08a7d587550e4dea2bad02dd8c73`** (parent `8db0f8d`). **No purchase, paid request, API activation, provider-key use, external case-data transmission or spending occurred.**
- **Nuance Labs:** official terms/AUP prohibit professional legal advice and sensitive/other-person data and describe broad recording/biometric/training rights; no public API pricing; current Nuance role should be only an optional **generic, non-case avatar/voice presentation layer**. Case/legal data must not be sent to Nuance under current terms; a separate written commercial agreement and legal/privacy review would be required.
- **Recommendation:** build a **text-only, provider-independent conversational adapter first** (server-only keys, token budgets, consent/session gating, deterministic fallback, mock tests), and do not couple avatar/voice until text conversation is independently verified.
- **Primary paid candidate (separately authorized):** Anthropic **Claude Haiku 5.5** at public list **$0.10 per 1M input / $0.50 per 1M output tokens** (prompts ≤100k); **OpenAI GPT-5 mini** at **$0.25/$2.00** listed as fallback (page marks it deprecated in favor of GPT-6.1 Terra); **GPT-6.1 Terra** at **$1.00/$5.00**.
- **Documented estimate** under ~1,200 input + 250 output tokens per turn × 8 turns (9,600 input + 2,000 output): **~$2.00 per 1,000 Haiku conversations**; **~$6.40 per 1,000 GPT-5 mini conversations**; ~$19.60 for GPT-6.1 Terra. These exclude taxes/minimums/retries/provider changes/avatar/voice.
- **Unknown:** existing API subscription/credit coverage for Anthropic/OpenAI (requires owner console/billing access); Nuance credit-to-price conversion. **No live request, activation or spend is authorized by this record.**

## 3. E1-S3 stage 1 backend checkpoint (builder only; not complete)

- **Checkpoint `b81b0db2be7fb72a2e9ef5e9a1623aff061a8c5c`** (parent `242650e`; feature commits `8c4678b`, `696fbd3`, `242650e`, style-only `b81b0db`).
- **Implemented backend:** account lifecycle store (active/generation-0, recovery-pending with 30-day bounds, deleting, deleted, idempotent/conflicting requests); recent reauthentication route (`POST /api/auth/reauthenticate`, 5-minute marker); account deletion route (`POST /api/account/deletion`, password + typed `DELETE` + consequences acknowledgement + request id, recovery-mode saved-secret acknowledgement/hash, non-sensitive lifecycle response, rate limiting/generic errors); deletion service ordering (lifecycle intent → disable account → destroy all sessions → revoke Myra permission → cancel pending extraction → purge immediate → mark deleted; revocation failure prevents purge; purge failure never claims deletion); account purge primitive (manual assertions first, then cases/documents/blobs through private-store deletion lifecycle, account row last); lifecycle auth guard; global session/Myra revocation.
- **Builder verification only:** full server **1155/1155** (82 files), API **921/921** (62 files), typecheck/build/publication 12/12/secrets PASS, `npm audit` exit 0; focused account/session tests PASS.
- **Not done / not claimed:** no UI or privacy disclosures; no recovery verifier endpoint; no encrypted recovery identity; no backup encryption/expiration/no-resurrection; no deletion ledger/freshness anchor; no epoch/CAS enforcement for late writes; no runtime purge/restore/key-custody rehearsal; **no independent Codex/Claude verification**. The HTTP route scaffold was implemented before its route tests — that TDD deviation is disclosed and those tests are not claimed as prospective RED. **R18/R19 remain OPEN; E1-S3 is not complete.**
- Evidence: `docs/evidence/E1-S3-stage1-foundation-2026-12-02.md`, `docs/evidence/E1-S3-stage1-deletion-global-revocation-2026-12-02.md` at HEAD.

## 4. Preserved state and open gates

- Preserved: backend `4c60089`, UI `4843b34`, frozen classroom fallback `e6a4316`; approved contract `41b81f7`.
- **OPEN:** R13/R18/R19, publication-history blocker `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; E1-S3 recovery/backup/no-resurrection/independent verification; provider activation/spend not authorized.
- No push, merge, deployment, real records, owner-runtime access, provider call, purchase or spending occurred. No gate or risk is closed by this record beyond recording C1's verified closure as a LOW finding.

## 5. Attribution

- C1 fix/test: Claude (test-first) under OD-39; independent verification: **Codex** exact `dddbadc`; carried full/dashboard/browser results from unchanged source `ac6151b`.
- Provider recommendation: research/recommendation only, based on public official pages; no provider contact, quote or activation.
- E1-S3 stage 1: builder implementation/figures only; no independent security verification or completion claim.

## Addendum — 2026-12-02: E1-S3 stage 1 independent verification, remaining work and avatar decision

- **Independent Codex verification of exact E1-S3 stage 1 checkpoint `a0b94aee3e55004793d7f0624df139296db7d2d0` — PASS:** targeted **37/37**, typecheck PASS; full server **1162/1162**, API **928/928**; **S1-01..S1-06 VERIFIED FIXED**; **no new HIGH/MEDIUM** findings. One initial overlapping-run failure is preserved; sequential reduced-concurrency reruns passed with **no assertion or timeout change**.
- **Scope remains backend-only / incomplete:** recovery endpoints and encrypted recovery identity; encrypted backups/no-resurrection/retention ledger; privacy/UI disclosures; epoch/CAS enforcement for late writes; runtime browser purge/restore/key-custody rehearsal remain incomplete. **Full E1-S3 is not certified; R18/R19 remain OPEN.**
- **TDD deviation disclosed:** the HTTP route scaffold was implemented before its route tests and is **not claimed as prospective RED**; lifecycle/purge/service tests were prospective. Do not claim all E1-S3 work is TDD-compliant.
- **C1:** independently PASS at exact `dddbadc` and closed for the authorized implementation (already recorded); not owner acceptance/merge/security/publication.
- **Provider/Nuance:** Nuance terms/AUP prohibit professional legal advice and sensitive/other-person data; **avatar/voice must not receive case/legal information**; no public pricing. Recommendation remains a text-only provider-independent adapter first (Claude Haiku 5.5 primary public list $0.10/M input/$0.50/M output; OpenAI GPT-5 mini $0.25/$2.00 fallback listed deprecated; GPT-6.1 Terra $1.00/$5.00); estimates documented; **no API subscription/credit coverage determined; no live activation, purchase or spend**. **Open owner/architecture decision:** generic non-case avatar only, or replace/seek written Nuance terms.
- **Preserved:** backend `4c60089`, UI `4843b34`, frozen `e6a4316`; Dec 3 owner rehearsal and Dec 4 classroom must not be jeopardized.
- **Remaining estimates (planning approximations, not commitments):** recovery **~20–32 h**; backups/no-resurrection **~30–50 h**; UI/privacy **~8–16 h**; epoch/CAS late-write enforcement **~8–16 h**; independent verification **~12–20 h**; Myra provider-backed text **~24–46 h** plus separate provider activation.
- **Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; no provider activation/spend; avatar decision open. No full E1-S3/Myra-provider readiness or security certification is claimed.

## Addendum 2 — 2026-12-03: E1-S3 stage 2 recovery backend PASS with limitations

- **Exact server `8ddc258b8813645a3d01818f0eda5388e4c92c49`** (parent `e8c28e0`; evidence docs commit `3e5c9a8`) independently verified **PASS with limitations**: targeted account/auth tests **44/44**, typecheck PASS; full maintained suite **1173/1173**, API **939/939** (sequentially with reduced concurrency after initial overlapping-run failures were preserved); **S2-01..S2-09 all RESOLVED**; **no new HIGH/MEDIUM in the verified scope**.
- **Recovery backend:** lifecycle recovery with revocation marker and exact generation/deletion-request/verifier CAS; `AccountStore.enable`; `auth.establishSession` fresh Passport session/CSRF; `POST /api/account/recovery/verify` with client-hash-only secret, deadline enforcement, generic failure, throttling, concurrent-winner preservation, rollback and post-login provenance.
- **Limitations:** duplicate-marker regression is independently probed but not yet a committed direct test; the immediate-deletion probe reaches the purge hook but not full encrypted-file erasure through production startup wiring; no recovery UI/code display, 30-day deadline sweep/auto-purge, encrypted recovery identity/control store, backups/no-resurrection/retention ledger, epoch/CAS enforcement or anti-enumeration timing. **Full E1-S3 is not certified; R18/R19 remain OPEN.**
- **Remaining sequence:** (1) encrypted backups/no-resurrection/retention ledger/key custody; (2) 30-day deadline sweep, encrypted recovery identity/control store, UI/privacy disclosures; (3) epoch/CAS late-write enforcement; (4) independent verification. Estimates remain planning approximations.
- **Provider/Nuance/C1:** already recorded; no provider activation/spend; avatar owner/architecture decision remains open. Preserved backend `4c60089`, UI `4843b34`, frozen `e6a4316`; Dec 3/Dec 4 must not be jeopardized.
- **Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication. No full E1-S3 or security certification is claimed.

## Addendum 3 — 2026-12-03: E1-S3 stage 2 recovery deadline sweep; EXP-05 open

- **Deadline-sweep checkpoint `8e1b4ef`** (prospective TDD): lifecycle `listPurgeWork`/`beginExpiredPurge` expiry CAS; recovery-expiry service claims expired recoveries, revokes sessions/Myra/pending extraction, purges, marks deleted, retries in-progress `deleting` accounts, leaves failures for the next sweep; startup sweep plus 60-second unref'd interval; reuses stage-1 purge/revocation primitives.
- **Independent Codex findings on `8e1b4ef`:** EXP-02 swallowed discovery errors, EXP-03 retry starvation, EXP-04 non-resumable partial purge, **EXP-05 HIGH** raw owner tombstones/no independently reviewed HMAC control-record/retention ledger, plus credential-cleanup gaps.
- **Corrections `c10115f` + `6c517fe`:** `discoveryFailed`, persisted `last_purge_attempt_at` rotation, resumable partial purge, verifier/marker clearing on completion, legacy deleted-tombstone scrub, record attempts before expiry claim (RV-01).
- **Codex re-review of `c10115f`:** EXP-02 and EXP-04 **RESOLVED**; EXP-03 only **partially resolved**; RV-01/RV-02 corrected afterward; **EXP-05 remains OPEN (HIGH)**; independent re-verification of RV fixes pending.
- **Builder after RV:** full server **1190/1190**, API **956/956**, targeted account **48/48**, typecheck/build/publication/audit/secrets PASS. Builder-only; no independent PASS claimed for pending re-verification.
- **Still incomplete:** recovery UI, encrypted recovery identity/control store, encrypted backups/no-resurrection/retention ledger/key custody, epoch/CAS late-write enforcement, anti-enumeration timing. **R18/R19 OPEN; full E1-S3 not certified.**
- **Provider records unchanged:** provider-independent orchestrator `90fd87d` (5/5 tests, mocked, not wired) and provider recommendation `90fd87d`/`4467ebf` are already registered; no provider activation/spend. Preserved `4c60089`/`4843b34`/`e6a4316`.
- **Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication. No completion or certification is claimed.

## Addendum 4 — 2026-12-03: provider-independent Myra conversation route; E1-S3 sweep status

- **Myra conversation route checkpoint `d67ebc6`** (parent `55711de`): `POST /api/myra/conversation` behind the existing Myra auth/loopback/Origin/CSRF/rate-limit/no-store boundary; consent-gated confirmed context; approved synthetic legal citations only; bounded history max 8 turns/1,000 chars; **deterministic mock provider only (no network/live provider)**; safe fallback on provider failure; malformed/unknown/no-provider paths covered. **Myra tests 24/24; full server 1194/1194, API 960/960; typecheck/build/publication/audit/secrets PASS.** **Not independently verified; no UI integration/streaming/session persistence; no provider activation or spend.**
- **E1-S3 recovery expiry sweep status (unchanged):** corrections `c10115f`/`6c517fe`; EXP-02/EXP-04 **RESOLVED**; EXP-03 partially resolved; RV-01/RV-02 corrected but **not independently re-verified**; **EXP-05 HIGH remains OPEN** — raw owner tombstones and no approved HMAC control-record/retention ledger/key custody. Builder after RV: full server **1190/1190**, API **956/956**, targeted account **48/48**, typecheck/build/publication/audit/secrets PASS. **R18/R19 OPEN; full E1-S3 not certified.**
- **C1/OD-27** remain accepted based on prior reported independent verification (not repeated). Provider recommendation and mocked orchestrator checkpoints (`90fd87d`/`4467ebf`) remain registered; no provider activation/spend. Preserved `4c60089`/`4843b34`/`e6a4316`.
- **Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication. No independent conversation-route verification, provider activation or security certification is claimed.

## Addendum 5 — 2026-12-03: deletion ledger/key custody; full-suite stability blocker

- **Checkpoint `412d7a9`** (parent `cac5d4b`): append-only HMAC-SHA-256 pseudonymous `deletion_ledger_events` (domain-separated token only; never email/name/plaintext owner id); separate 32-byte ledger key file in the private key directory with fail-closed loading; main disables account deletion/recovery and the expiry worker if the ledger is unavailable; deletion service records the initial event before revocation and `deleted` after purge; recovery records `active`; expiry records `deleting`/`deleted`. Tests cover token privacy/append-only/key creation/reload/fail-closed and service/recovery/expiry integration.
- **Verification:** targeted account/Myra **77/77**, typecheck/build/publication PASS. **The full-suite attempt was interrupted after an existing PDF upload-validation test hung for ~6.8 hours** (24,588,485 ms) despite the configured test timeout; **no assertion or timeout was changed**. Reported as an **environmental/stability blocker**, not a PASS; **full/API suites are not claimed**.
- **EXP-05 remains OPEN/HIGH:** `account_lifecycle` still retains the raw owner id in its tombstone row; restore-time ledger suppression/no-resurrection is not implemented; ledger backup exclusion, key rotation/loss procedure and independent security review remain pending. **Full E1-S3 not certified; R18/R19 OPEN.**
- Preserved `4c60089`/`4843b34`/`e6a4316`; no provider/spend/real data/push/merge; Dec 3 rehearsal and Dec 4 demo protected.
- **Open gates:** R13/R18/R19, publication-history `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication. No independent verification, full-suite PASS or security certification is claimed.

## Addendum 6 — 2026-12-03: Codex verification of Myra route and expiry corrections

- **Scope A — Myra conversation route `d67ebc6` independently verified:** targeted **72/72** (Myra 24, account 48), typecheck PASS; consent/context gating, bounds, citation filtering, safe fallback and no-network behavior verified. Findings: **MYRA-01 MEDIUM blocking** — malformed/null provider result read outside the try boundary could throw instead of safe fallback; **MYRA-02 LOW** — `usedConfirmedEntries` reported full context rather than the 20-fact provider cap; citation prose not semantically validated; no full/auth integration.
- **Scope B — expiry corrections ACCEPTED_CORRECTIONS_ONLY:** `c10115f`/`6c517fe` discoveryFailed, rotation, RV-01, resumable purge, RV-02/credential scrub verified as corrections only; **EXP-05 HIGH remains OPEN** (raw tombstones, no ledger at that snapshot); full expiry sweep not accepted.
- **Corrections `eea4769`:** orchestrator validates the provider result object before access; regression tests cover null/undefined/string/array; `usedConfirmedEntries`/facts capped at **20** with a 25-entry route test. **Myra 26/26, typecheck PASS. Independent re-verification pending.**
- **Claude UI workstream:** still running in the UI worktree with new untracked files and no commit; not included or modified by this record.
- Preserved `4c60089`/`4843b34`/`e6a4316`; R18/R19/EXP-05/publication/accessibility/security/owner gates remain OPEN; no provider activation/spend or heavyweight suites. No independent re-verification of `eea4769` is claimed.

## Addendum 7 — 2026-12-03: `eea4769` re-verification PASS; UI initial-integration findings

- **Codex independent re-verification of exact `eea4769` — MYRA-01 PASS and MYRA-02 PASS:** malformed `null`/`undefined`/string/array provider results safely fall back; timeout/rejection/empty fallback verified; 25 confirmed entries correctly produce **20 facts** and `usedConfirmedEntries = 20`. Targeted **79/79**, typecheck PASS; **no new findings**; bounded correction scope only. **Full suite/UploadValidation was not run** in this re-verification.
- **Claude UI initial integration `feb6a5d` has two independent MEDIUM findings:** (1) Shift+Enter hint conflicts with newline rejection; (2) permission-ON copy conflicts with conversation-preview “no details” copy. Claude resumed to fix; **no result/fix commit yet**.
- **EXP-05 remains HIGH/OPEN**, pending final owner authorization/design decision and implementation/independent verification.
- Preserved `4c60089`/`4843b34`/`e6a4316`; R18/R19/publication/accessibility/security/owner gates remain OPEN; no provider activation/spend, no heavyweight suites. No UI acceptance or full/API PASS is claimed.

## Addendum 8 — 2026-12-03: final owner checkpoint — UI scoped PASS; history blocked

- **Backend re-verification (already recorded):** Codex exact `eea4769` PASS — MYRA-01 malformed provider results safely fallback; MYRA-02 20-fact cap; targeted **79/79**, typecheck PASS; bounded correction scope only; **full/UploadValidation not run**.
- **Myra mocked UI — initial `feb6a5d`, fix `6b3afc0`:** simulated multi-turn conversation, **mock-only/no network**, consent/session guards, loading/error/safe fallback, accessibility/responsive/additive styles, no server changes; prior MEDIUM findings fixed (single-line/Shift+Enter consistency; permission-ON copy conflict). **Independent Codex exact `6b3afc0` PASS is scoped:** Myra **52/52**, typecheck/build PASS, full **1339/1339**, current publication checks **12/12**. **No browser/E2E/visual testing.**
- **Publication history remains BLOCKED:** existing **HIGH** history finding at `19c3e8a` (`.probe-a7/out.txt` session-cookie marker; validity not investigated) and **MEDIUM** absolute-user-path finding at `bda8d1a`; **no history rewrite authorized**. Current-file publication checks do not clear history.
- **Nuance:** owner contacted directly; response monitoring active; **no permission assumed**, **no additional vendor contact**, avatar preserved; no case/legal data.
- **EXP-05:** proposal `a6c00a7`; final design/implementation authorization pending owner review; **EXP-05 HIGH OPEN**.
- Preserved `4c60089`/`4843b34`/`e6a4316`; Dec 3/Dec 4/Dec 14 protected; R13/R18/R19/publication-history/accessibility/security/owner gates remain OPEN; no provider activation/spend, no heavyweight suites, no history closure. UI scoped PASS is not owner acceptance or merge.
