# EXP-05 ↔ OD-61 seven-day deletion reconciliation proposal (2026-12-04)

**Status: design reconciliation only. No deletion, purge, restore, migration, key, backup or pruning implementation is authorized or performed by this document. EXP-05 remains OPEN/HIGH. OD-61 is owner-approved but not implemented or verified.**

## Authorities in tension

- **OD-61 (owner, 2026-12-04):** no recovery/undo period; immediately remove access after confirmed deletion; complete deletion within **seven calendar days** for applicable data under Project Second Chance's control, including documents, conversations, accounts and derived/extracted information; Myra must not access deleted information; no restoration; accessible confirmation including voice. Reconcile with EXP-05, backup/recovery, deletion records and cryptographic safeguards; do not bypass open findings or claim physical/third-party erasure or compliance.
- **EXP-05 Revision 3 (proposal, 2026-12-03; not approved for implementation):** designed a **30-day recovery** option, 30-day encrypted archives, a 90-day discretionary deletion-control record floor, restore-time suppression, authenticated ledger/tombstones, and pruning that remains NOT AUTHORIZED. Several security findings (including ledger authenticity/freshness, recovery control plane, backup/residue, restore suppression) remain open.

The two cannot both be implemented literally: OD-61 removes recovery and shortens content deletion to seven days, while Revision 3's recovery/archive path assumes up to 30 days and a longer non-content retention window.

## Conflict register

| # | Conflict | Consequence |
|---|---|---|
| C1 | OD-61 no recovery vs Revision 3 recovery mode and recovery verifier | Recovery routes/paths must be excluded from the OD-61 deletion path; no 30-day recovery claim or UI. |
| C2 | Seven-day content deletion vs 30-day encrypted archives/backups | If archives/backups contain the account, they must be suppressed from restore immediately and deleted/expired under the seven-day bound, or the system must truthfully disclose incomplete deletion and not claim compliance. |
| C3 | “Complete deletion within seven days” vs deletion ledger/tombstones needed to prevent resurrection | Non-content security records (opaque token, event hash/MAC, no email/content) may need to outlive seven days. The owner must decide whether these are outside “applicable data” and set a bounded retention. They cannot contain deleted content or identifying account data. |
| C4 | No restoration vs Revision 3 restore-time suppression design | Any existing backup/restore capability must fail closed for a deleted account. If restore cannot be made to fail closed, restore must be disabled for classroom scope. |
| C5 | App deletion vs Anam/provider-held session data | The app cannot delete Anam's data; it must state this and not claim third-party erasure. Recording/transcripts remain off as configured, but Anam may retain session information. |
| C6 | Immediate access removal vs durable purge queue | Access can be revoked synchronously; purge may be asynchronous, but the UI must show a truthful “deletion in progress, access removed” state and a deadline, not claim immediate physical erasure. |
| C7 | Deletion confirmation accessibility/voice | OD-61 asks for accessible confirmation including voice. The current live deletion UI/voice confirmation workflow is not implemented; any voice flow must retain visible controls and never substitute a spoken phrase for authorization. |

## Proposed OD-61-compatible direction (owner decision required)

1. **No recovery.** Remove/disable recovery-mode from the owner-facing deletion path. Confirmation text is explicit and irreversible.
2. **Synchronous access revocation.** On accepted request: disable account, destroy all sessions, revoke Myra consent/actions, invalidate pending operations, mark lifecycle `deleting`. Normal auth/API/Myra access fails immediately.
3. **Purge app-owned data** in dependency order: derived/extracted review rows, manual assertions, documents/blobs, cases, conversation/action records if any become persisted, then account identity; staging/orphan cleanup with a durable inventory. No deleted content is accessible to Myra.
4. **Seven-day deadline.** Target completion within seven calendar days; show truthful progress/status and an accessible confirmation. If incomplete, disclose incompleteness rather than claim compliance.
5. **Non-content resurrection guard.** Retain only opaque, non-identifying deletion-control records (no email, content, document names or recoverable identity) with a bounded retention the owner selects. Proposed: retain the minimum needed to prevent recreation/resurrection and audit the deletion; **owner must choose** whether that is 7, 30, 90 days or another period, and acknowledge it is outside the seven-day content-deletion promise.
6. **Backups.** For classroom scope, either disable backup creation for accounts under deletion, or ensure any archive containing the account is (a) immediately ineligible for restore, and (b) deleted/expired within seven days under app control. No restore of a deleted account. If this cannot be verified, the system must not claim seven-day deletion compliance and must surface the limitation.
7. **Provider data.** Keep Anam recording/transcripts disabled; disclose that Anam controls its own session data and the app cannot delete it. Direct the user to Anam's controls/policies; do not claim third-party erasure.
8. **Verification boundary.** Synthetic canary tests must cover access removal, content absence, no Myra access, no resurrection via restore, ledger/tombstone fail-closed behavior, truthful incomplete states, and accessible confirmation. No test may weaken an existing safety assertion.

## Required owner decisions before implementation

- **D1:** Are non-content deletion-control tombstones/ledger records permitted beyond seven days? If yes, what maximum retention and what fields are absolutely prohibited?
- **D2:** Are encrypted backups in scope for the seven-day bound? If yes, authorize the backup/archive deletion design; if no, require backup restore to be disabled and disclose that backup copies may outlive seven days.
- **D3:** Confirm the disclosure that Anam/provider-held session data is outside the app's deletion control, and that no physical/third-party erasure or regulatory compliance is claimed.
- **D4:** Confirm the irreversible no-recovery deletion UX and that the existing 30-day recovery design is not to be implemented.
- **D5:** Explicitly authorize implementation and independent security verification of any OD-61-compatible deletion path. Until then, EXP-05 remains OPEN/HIGH and deletion is not implemented or claimed.

## Safe interim behavior

- Do not advertise seven-day deletion as implemented.
- Keep existing deletion/recovery disclosures truthful and do not remove the recovery caveat until a replacement is approved.
- Do not create backups of synthetic demo accounts for the purpose of claiming deletion compliance.
- Do not touch EXP-05 keys, ledger, backups, restore or pruning.

No keys, real data, backups, restore, migration, purge or pruning were accessed or changed by this reconciliation.
