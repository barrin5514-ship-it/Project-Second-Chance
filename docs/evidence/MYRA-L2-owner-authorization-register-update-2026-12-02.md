# Myra phase-1 owner authorization — register/evidence update (2026-12-02)

Status: append-only documentation/register record for the owner-authorized Myra phase-1 local integration and the related provider/E1-S3 evidence. It records owner decisions, implementation/verification provenance and remaining gates. It is **not owner acceptance, merge, publication, security certification or live-provider authorization**. No product code changed by this record; no push, merge, deployment, real records, owner-runtime access, provider call or spending occurred. Frozen classroom fallback `e6a4316` and verified rehearsal candidate backend `4c60089`/UI `4843b34` are preserved.

## 1. Owner decisions recorded

- **OD-22 CONTROLLED-MYRA-TEXT — APPROVED (bounded):** functional conversational text with RAG/authoritative citations/uncertainty/safe fallback, explicit consent/privacy, synthetic-only initial testing. **No model/provider activation; local deterministic implementation only; any live provider/model use remains separate owner approval.**
- **OD-23 CONSENT-DOCUMENT-GUIDANCE — APPROVED:** only reviewed/confirmed information with explicit permission; plain-language explanations/legal information/next steps; revocable permission; no unsupported legal conclusions or outcome guarantees.
- **OD-24 AVATAR-VOICE — APPROVED for investigation/integration:** existing Nuance appearance/voice/personality, optional voice, reliable text fallback, verify provider capability/privacy/latency/reliability/cost. **No additional spend/live activation.**
- **OD-25 PROVIDER-FINANCIAL-LIMIT — APPROVED:** no additional spending/subscriptions/paid requests/live provider activation without separate owner approval; determine existing arrangements; local/mocks only; record estimated conversation costs/spending controls only if evidence exists.
- **OD-26 E1-S3-CONTINUE — APPROVED:** continue authorized E1-S3 account deletion/backup/recovery; account deletion/backup policy decisions below are still required. **E1-S3 is required work, not future backlog.**
- **TDD-MYRA-1 — ESCALATED, OWNER DISPOSITION REQUIRED, NOT APPROVED:** initial Myra server/UI scaffolds were implemented before behavioral tests; C6-8 requires immediate escalation; **no prospective RED claim for those scaffolds**. Subsequent findings V1–V6 used prospective RED. Owner must decide disposition; no self-certification.

## 2. Implemented local scope and verification provenance

### Local Myra text + consent document guidance (no provider activation)

- **Server `133b41e0449bc3968735e10bf6f2dcb812d56a99`** (parent chain includes the initial local implementation `7d8fd9a` and corrections): per-account revocable SQLite consent; context reader limited to confirmed/corrected extraction fields and confirmed manual assertions (labelled corrections/manual-not-independently-verified); claim-gated synthetic legal citations; deterministic local composer with no legal-advice/eligibility/deadline/outcome claims; safe no-consent/no-confirmed-details/no-supported-source/unavailable fallbacks; bounded query/output; session/consent generation fail-closed; CSRF/Origin/loopback/auth/rate controls; no provider/network dependency.
- **UI source `b1309ca21f36c95d9737318d5f5a300e9e7529de`** (parent `ef67061`), UI docs `29fe9bd`: `/myra` page with explicit allow/revoke, own-case selector, transcript with citation/uncertainty/used-detail counts, session-change/revoke generation protections, safe fallbacks, and a clearly separate optional `/mira` prototype link; no provider SDK loaded on `/myra`.
- **Builder counts:** server full maintained **1133/1133**, API **899/899** at `133b41e`; UI full **1304/1304**, dashboard Playwright **28/28** at `b1309ca`/`29fe9bd`; typecheck/build/audit/publication/secret checks builder-PASS.
- **Final Codex targeted verification:** exact UI `b1309ca` + exact server `133b41e`; Myra suite **17/17** UI and **15/15** server; typecheck PASS; integrated **Chromium 159.0.8154.6 and Firefox 159.0** probes PASS with consent/revoke flags and no page errors; **no confirmed high/medium safety findings in reviewed scope**. Per the same record: full 1304 suite, Playwright 28/28, build, publication/history and secrets were **not independently rerun by the final Codex job** (builder-reported); missing coverage: cross-tab revoke/in-flight responses, session changes during initial multi-request loading, overlapping/out-of-order session revalidation. **Claude review was not run and is not claimed.**
- **Result:** targeted PASS for this local correction/integration scope — **not owner acceptance, merge, security certification or publication approval**.

### Provider capability/cost investigation (no live calls or spend)

- `docs/research/MYRA-provider-capability-cost-investigation-2026-12-02.md` at server **`02b3782`**. **No provider request, token mint, subscription change, paid request or spending occurred in this phase.**
- Existing arrangement evidence: V0-S1 read-only preflight 10 available credits, one owner rehearsal consumed one credit (10→9); **no price/credit conversion, plan, invoice, included allowance, renewal, terms or spend ceiling is established**; provider-side recording/analysis/retention terms not independently verified.
- Existing local controls: 60-second cap, one attempt/session identity, no auto-start/reconnect, camera off, server-minted token, no case data in avatar prompt. **No spend monitoring/alerting, hard ceiling or budget kill-switch.**
- Live activation requires separate owner approval of plan/pricing, budget cap, provider controls, terms/privacy decision and explicit bounded activation. A conversation-cost estimate without provider price/credit conversion would be fabricated and is not claimed.

### E1-S3 synthetic backup/restore rehearsal (R19 remains OPEN)

- `docs/evidence/E1-S3-backup-recovery-synthetic-rehearsal-2026-12-02.md` at **`66accb8`**: loopback-only synthetic account/case/PDF; runtime snapshot/restore; restored login, case and document **SHA-256 matched**; missing-key readiness returned **503 fail-closed** (no key regeneration); temp cleaned; exit 0.
- **Not established:** scheduled/off-host backups, backup encryption-at-rest, key custody/escrow, retention/versioning, restore authorization, audit, monitoring, disaster runbook, cross-version/partial-corruption rehearsal, account-deletion backup semantics. **R18/R19 remain OPEN; this is not a production backup claim.**

## 3. Account deletion — genuine owner policy decisions still required

Account deletion is required by FR-04/NFR-05 and deferred to E1-S3 (not future backlog). The following decisions are not approved and cannot be invented safely:

1. Re-authentication/confirmation and/or grace period before irreversible deletion.
2. Deletion scope (cases/documents/blobs/extractions/reviews/manual assertions/Myra consent/sessions/account row) and what deletion receipt/audit summary may be retained/for how long.
3. Backup interaction: whether backups expire, are deleted on request, or can restore/reintroduce an account; backup retention and key custody.
4. Immediate global session invalidation requirements and current-session logout UX.
5. Any grace/undo recovery window and who may restore/how identity is re-established.
6. Exact user disclosure of deletion/backup/retention and any special synthetic-account behavior.

## 4. Estimates vs December 14

- Local synthetic Myra demo: **ready** (targeted Codex PASS on the local integration; full-suite/Claude gates not independently closed).
- Provider-backed model/live avatar integration: **16–30 h+**, requires separate owner activation/budget (not authorizable now; cannot be a Dec-14 dependency without that decision).
- Account deletion: **12–20 h** after policy decisions; backup productization/key custody/restore authorization/monitoring: **16–30 h**.
- Cross-tab/initial-loading/out-of-order session race coverage: **4–8 h**.
- A truthful full-MVP account-deletion/backup claim is **at risk** absent owner policy decisions and independent verification.

## 5. Preserved state and open gates

- Frozen classroom fallback **`e6a4316`** untouched; verified Thursday rehearsal candidate backend **`4c60089`**/UI **`4843b34`** preserved.
- **OPEN:** R12/R14/R16/R18/R19, R13, publication-history blocker `19c3e8a`, owner acceptance/merge/security certification/publication; live provider/model/avatar activation; provider spend/terms; account deletion and backup policy decisions; full WCAG/screen-reader; WebKit; missing race coverage; TDD-MYRA-1 owner disposition.
- No push, merge, deployment, real records, owner-runtime access, provider call or spending occurred. No gate or risk is closed by this record.

## 6. Attribution

- Owner decisions OD-22..OD-26 and the TDD-MYRA-1 escalation are owner-authorized dispositions recorded from the owner directive.
- Implementation: builder (server `133b41e`, UI `b1309ca`); final targeted independent verification: **Codex** (exact commits above), with full-suite counts builder-run and Claude review explicitly not run/claimed.
- Provider investigation and E1-S3 rehearsal are builder/coordinator evidence; no independent verification of the backup rehearsal beyond the recorded synthetic run is claimed.
