# Owner phase-2 authorization — Myra conditional TDD acceptance and E1-S3 policy (2026-12-02)

Status: append-only documentation/register record. It records owner policy decisions OD-27..OD-34, the conditional acceptance of the initial Myra TDD deviation, and the contract-before-implementation gate for E1-S3. It is **not owner acceptance, merge approval, security certification, publication approval or evidence that implementation/verification has occurred**. No product code changed by this record; no push, merge, deployment, real records, owner-runtime access, provider call or spending occurred. Frozen classroom fallback `e6a4316` and verified rehearsal candidate backend `4c60089`/UI `4843b34` are preserved.

## 1. Owner decisions recorded (all APPROVED; policy only)

| # | ID | Decision |
|---|---|---|
| 27 | OD-27 TDD-MYRA-1-CONDITIONAL | **Conditional acceptance** of the initial Myra TDD deviation: permanently document it; require independent **Claude** review and full independent **Codex** regression; resolve cross-tab consent revocation, in-flight responses, initial-load session changes and out-of-order revalidation; **prospective RED→GREEN→REFACTOR from this point onward; no retroactive TDD-compliance claim.** |
| 28 | OD-28 PROVIDER-INVESTIGATION-CONTINUE | Approved local development/provider mocks plus investigation of AI model pricing, Nuance plan coverage, privacy terms and spending limits/safeguards; findings presented for separate owner approval. **No live activation, paid requests, subscriptions or spending authorized.** |
| 29 | OD-29 ACCOUNT-DELETION-AUTH | Recent secure identity verification; explain consequences; typed `DELETE` confirmation. |
| 30 | OD-30 DELETION-SCOPE | Delete account information, documents, cases, extractions, corrections, conversations, action plans and associated private data; revoke permissions and sessions; non-sensitive deletion confirmation; retain only strictly necessary non-identifying security records. |
| 31 | OD-31 BACKUP-RETENTION | Encrypted backups expire within 30 days under normal operation; prevent permanently deleted accounts/information resurrection during restoration; restrict backup access to authorized recovery; automatic expiration, failure detection and truthful disclosure; **no guaranteed physical erasure or successful expiration during unresolved storage failures.** |
| 32 | OD-32 GLOBAL-REVOCATION | Invalidate all sessions/devices; revoke Myra permissions; cancel or safely invalidate pending operations; prevent stale requests recreating deleted information. |
| 33 | OD-33 ACCOUNT-RECOVERY | **30-day recovery** (not seven days); immediately disable normal access/revoke sessions; retained information encrypted/inaccessible; secure identity verification; automatically complete permanent deletion at deadline; immediate permanent deletion option; new account required after permanent deletion; recovery period distinct from separate 30-day backup retention. |
| 34 | OD-34 PRIVACY-TRANSPARENCY | Plain-language deletion/retention disclosures; scheduled permanent deletion dates; recovery/immediate-deletion options; backup retention/cleanup limitations; Myra permissions/revocation; **never falsely claim physical erasure.** |

## 2. TDD-MYRA-1 — conditional acceptance, not retroactive compliance

- The initial Myra server/UI scaffolds were implemented before behavioral tests. The earlier register entry recording this as **ESCALATED** remains visible and is superseded for current status only by **OD-27 conditional acceptance**.
- **Conditional acceptance requires:** permanent documentation; independent **Claude** review; full independent **Codex** regression; resolution of cross-tab consent revocation, in-flight responses, initial-load session changes and out-of-order revalidation; prospective RED→GREEN→REFACTOR for all further changes.
- **No retroactive TDD-compliance claim is made.** The conditional acceptance does not close the Myra race coverage, and passing functional/security checks do not establish prospective RED evidence.
- Myra phase-1 targeted **Codex PASS remains UI `b1309ca` + server `133b41e`** (Myra 17/17 UI, 15/15 server, typecheck, Chromium+Firefox integrated probes, no high/medium scope findings). Full suites/build/publication/secrets remain builder-run from that scope; Claude review was not run there and is required under OD-27.

## 3. E1-S3 — approved policy, implementation NOT started

- OD-29..OD-34 fully approve the account deletion/recovery/backup **policy** at owner level. **Implementation has NOT started. No contract exists yet. No implementation or verification is claimed.**
- **Blocking requirement:** a precise security contract covering deletion authentication/scope/audit retention, 30-day recovery state machine, encrypted backup retention and no-resurrection during restore, backup access control/key custody, global session revocation and in-flight cancellation, and truthful disclosure language — followed by independent review — before prospective TDD implementation and independent verification.
- **R18/R19 remain OPEN.** The synthetic backup/restore rehearsal `66accb8` established only that one synthetic runtime snapshot restored login/case/PDF SHA-256 and that missing-key readiness failed closed (503); it did not implement or verify production backup, key custody, restore authorization, automatic expiration, no-resurrection, monitoring or deletion residue.
- Account deletion/recovery/backup are **required work, not future backlog**; this does not make them implemented or verified.

## 4. Provider boundary

- Provider investigation continues **synthetic/mock only** (OD-28). No live provider/model/avatar activation, paid request, subscription, spend or plan/privacy/price validation occurred or is authorized.
- Nuance avatar/voice remains the separate bounded V0-S1 prototype; `e6a4316` remains the frozen UI fallback and `4c60089`/`4843b34` the verified Thursday rehearsal candidate — preserved, not modified by this record.

## 5. Dependencies and estimates

- Initial security contract + independent review: **4–8 h**.
- Myra race hardening (cross-tab revoke, in-flight, initial-load session changes, out-of-order revalidation): **4–8 h**.
- Account deletion + global revocation: **12–20 h**.
- 30-day recovery state machine: **8–16 h**.
- Backup retention/no-resurrection/access controls: **16–30 h**.
- Privacy UI/completion evidence: **8–16 h**.
- **Dec-14 readiness is at risk** absent contract, implementation, independent verification and owner acceptance; provider-backed live model/avatar is **not authorized** and is not a Dec-14 dependency unless separately approved.

## 6. Preserved state, attribution and open gates

- Preserved: frozen `e6a4316`; verified rehearsal candidate backend `4c60089`/UI `4843b34`; Myra phase-1 Codex-targeted PASS scope at UI `b1309ca`/server `133b41e`; prior register rows and effects.
- Attribution: owner-authorized decisions recorded from the owner directive; no implementation, independent review or verification is claimed by this record. Existing builder/Codex evidence is cited only for prior phase-1 scope.
- **OPEN:** R12/R14/R16/R18/R19, R13, publication-history blocker `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; Myra race coverage; TDD-MYRA-1 conditions; E1-S3 contract and implementation; provider activation/spend.
- No push, merge, deployment, real records, owner-runtime access, provider call or spending occurred. No gate or risk is closed by this record.
