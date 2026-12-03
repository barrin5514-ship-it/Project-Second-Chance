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
