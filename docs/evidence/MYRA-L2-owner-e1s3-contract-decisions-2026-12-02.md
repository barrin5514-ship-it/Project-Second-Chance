# Owner E1-S3 contract-review decisions — register/evidence summary (2026-12-02)

Status: append-only documentation/register record. It records the owner's resolutions (OD-35..OD-38) of the four E1-S3 contract-review questions, the contract revision state, and the Myra race-hardening status. It is **not contract approval, owner acceptance, merge approval, security certification or publication approval**, and it does **not** claim any E1-S3 implementation or verification. No product code changed by this record; no push, merge, deployment, real records, owner-runtime access, provider call or spending occurred. Frozen classroom fallback `e6a4316` and verified rehearsal candidate backend `4c60089`/UI `4843b34` are preserved.

## 1. Contract state

- **Contract revision `9a561fa7a92099b6065484f170286d43fd8238aa`** (parent `35e47e1`; docs-only, +127/−1 to `docs/architecture/E1-S3-account-lifecycle-contract.md`) resolves the independent Codex review findings **F01–F12** technically and isolates the four owner decisions O-1..O-4.
- **HEAD `42781f4a632af4fa507a5eae1b8ed46736bf552f`** (parent `9a561fa`; docs-only, +12/−1 to the same contract file) adds contract **§14 “Owner decisions on O-1…O-4”**, recording the owner selections below. The contract remains a **proposal**: it states implementation is not authorized until independent re-review completes with material findings closed.
- **No contract approval is claimed by this register record.** Review evidence is retained outside the contract, per its own terms.

## 2. Owner decisions recorded (all APPROVED)

| # | ID | Decision |
|---|---|---|
| 35 | OD-35 TOMBSTONE-RETENTION | Retain minimal authenticated pseudonymous tombstones while any affected backup may exist or cleanup is unverified; after verified retirement and owner-approved review, delete/minimize; disclose possible retention beyond 30 days; **no unconditional calendar deletion enabling resurrection.** |
| 36 | OD-36 KEY-CUSTODY | Separate backup, ledger authentication/token/anchor, and existing shared data keys; synthetic recovery tool only under the owner-designated local principal with effective-ACL verification; key loss makes the corresponding backups/recovery unrecoverable; account deletion must not destroy the shared data key; production custody deferred. |
| 37 | OD-37 RECOVERY-SECRET | Client-generated high-entropy recovery secret displayed and saved before submission; only its hash sent; a lost deletion response does not lose recovery ability; sensitive/memory-only handling (no logs/cache/URL/analytics). |
| 38 | OD-38 BACKUP-SCOPE | Owner-authorized manual backups only for the synthetic demo; no automatic scheduled backups; manual assertions remain excluded under the existing F-09 rule with backup-recovery loss disclosed; later inclusion/scheduling requires owner/contract approval. |

These correspond to contract §14 / former open questions O-1..O-4: conditional tombstone retention, dedicated local key custody/owner principal, client-generated recovery secret, and owner-authorized manual backup scope with manual assertions excluded.

## 3. Implementation gate (BLOCKED; no implementation exists)

- **Independent contract re-review is the next gate BEFORE any E1-S3 code.** Material findings must be closed.
- After review: prospective RED→GREEN→REFACTOR implementation, then exact-commit independent verification. No E1-S3 deletion, recovery, backup, ledger, UI or migration code has been implemented or verified; no tests exist.
- **R18/R19 remain OPEN.** Prior synthetic rehearsal `66accb8` established only a one-case synthetic snapshot/restore (login/case/PDF SHA matched; missing-key readiness 503 fail-closed); it did not implement retention/no-resurrection/access control/key custody/restore authorization/monitoring.
- E1-S3 deletion/recovery/backup remain **required critical-path work, not future backlog**; no estimate change from the prior register update.

## 4. Myra race hardening — builder only (OD-27 not satisfied)

- Commit **`0a47f33`** (parent `29fe9bd`; UI branch, not an ancestor of the persistence docs tip) closes three race gaps with prospective RED tests: cross-tab consent revocation/in-flight guidance (BroadcastChannel consent signal), initial-load session/account changes (revalidate after fetches), and out-of-order session revalidation (monotonic validation sequence).
- **Builder evidence only:** Myra page 17/17, client 3/3, full maintained UI **1307/1307**, Playwright **28/28**, typecheck/build/publication 12/12/secrets, integrated Chromium and Firefox 159.0 probes PASS; no provider/network path or spend.
- **OD-27 still requires full independent Codex regression and independent Claude review.** Not covered by this increment: overlapping recovery of a pending grant/revalidation in exotic timing; cross-tab consent grant (not only revocation); real multi-tab BroadcastChannel behavior independent of the abstraction.

## 5. Preserved state and open gates

- Preserved: frozen `e6a4316`; verified rehearsal candidate backend `4c60089`/UI `4843b34`; prior contract revisions and register rows.
- **OPEN:** R12/R14/R16/R18/R19, R13, publication-history blocker `19c3e8a`, accessibility/WebKit, security certification, owner acceptance/merge/publication; E1-S3 contract re-review and implementation; OD-27 independent verification; provider activation/spend (not authorized).
- No push, merge, deployment, real records, owner-runtime access, provider call or spending occurred. No gate or risk is closed by this record.

## 6. Attribution

- Owner decisions OD-35..OD-38 and the contract resolution selections are owner-authorized, recorded from the owner directive and contract §14.
- Contract revision `9a561fa`/`42781f4` are docs-only builder/coordinator commits; the contract remains a proposal pending independent re-review.
- Myra race-hardening `0a47f33` is builder evidence only; Codex regression and Claude review are explicitly not run/claimed for it.
