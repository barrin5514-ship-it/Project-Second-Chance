# E1-S3 account lifecycle, recovery and encrypted-backup security contract (proposal for independent review)

Status: **contract proposal — implementation is NOT authorized until this document receives independent review and all material findings are resolved.** Owner policy authorization: OD-27…OD-34 (register, 2026-12-02). This document does not replace the PRD, ADRs or the existing persistence/API contract. Synthetic-only demonstration; no real records, live provider, hosted access, push, merge or deployment.

## 1. Scope and invariants

In scope: authenticated account deletion request, recent re-authentication, 30-day recovery, immediate permanent deletion alternative, complete data/permission/session deletion, global revocation, stale-operation cancellation, deletion ledger/tombstones, encrypted backup creation/expiration/access, restore-time suppression of permanently deleted accounts, privacy disclosures, and verification.

Out of scope: real-user production launch, guaranteed physical erasure, off-site provider-managed backups, live email/SMS recovery delivery, multi-node coordination, account merging, provider activation, and any legal-advice capability.

Invariants (all are mandatory):

- I1 **No normal access after deletion request.** Immediately after a valid request (recovery or immediate), normal login/API/session access fails; only the recovery verifier flow may operate while recovery is pending.
- I2 **Global revocation.** Every session for the account is destroyed; Myra document permission is revoked; pending extraction/Myra/other mutations are canceled or safely invalidated before the response is returned.
- I3 **No resurrection.** A backup restore can never recreate a permanently deleted account or its data. The authoritative deletion ledger, not the backup, decides.
- I4 **Recovery data is inaccessible.** Recovery-pending data stays encrypted, is not served by any normal read/API, and is accessible only to the recovery verifier after secure identity proof.
- I5 **Stale writes cannot recreate state.** Every mutation for the account, and every late extraction/Myra completion, checks the account lifecycle state/epoch and is rejected after deletion request. No lock, retry or replay may recreate deleted rows.
- I6 **Authority separation.** Backups are accessible only through an authorized recovery operation using a separate backup key; ordinary users/APIs cannot enumerate, read or restore backups.
- I7 **Truthful termination.** Repeated storage failures leave data encrypted and inaccessible, with disclosure; the system never claims physical erasure, successful expiration or restoration prevention when the cleanup/ledger operation has not completed.
- I8 **Minimum security records.** Beyond the account's encrypted private data, retain only non-identifying recovery/security records strictly needed to prevent resurrection, enforce deletion deadlines and audit the operation.

## 2. Identity verification and request contract

### 2.1 Recent secure re-authentication

- The deletion request requires a **recent** verification no more than **5 minutes old**.
- Verification is the current password checked with the existing Argon2id password verifier plus the current session being authenticated by the existing server/session libraries. No hand-rolled authentication.
- A successful verification sets a server-side per-session `reauthenticatedAt` timestamp; it is not stored in browser storage and is invalidated by sign-out/session change.
- Failed verification is generic (`403 forbidden`), rate-limited, does not reveal whether the account/email exists, and does not disable the account.

### 2.2 Deletion request

`POST /api/account/deletion` (authenticated, loopback, exact Origin, CSRF, recent re-auth):

```
{
  "password": "<current password>",
  "confirmText": "DELETE",
  "mode": "recovery" | "immediate",
  "acknowledgeConsequences": true
}
```

- `confirmText` must be exactly `DELETE`; UI requires typed entry and displays consequences before submit.
- `mode=recovery` (default) starts the 30-day recovery period. `mode=immediate` permanently deletes without a recovery period, after extra confirmation in the UI.
- The response must be non-sensitive and must not include email, account id, document names or case content. It may include:
  - random `deletionReceipt` (not derived from account id);
  - `mode`, `requestedAt`, `recoverBy` (recovery only), `permanentDeletionAt`, `backupExpiresBy`;
  - a **one-time recovery code** only for recovery mode (high entropy, shown once, never logged or re-served); the server stores only a salted hash.
- No deletion receipt/recovery code may be usable as a normal session.

### 2.3 Recovery verification

`POST /api/account/recovery/verify` (unauthenticated but loopback/exact Origin/CSRF/rate-limited, generic errors):

```
{ "email": "...", "password": "...", "recoveryCode": "..." }
```

- Only while state is `recovery_pending` and before `recoverBy`; after the deadline the account is permanently purged and verification returns generic failure.
- Requires password + one-time recovery code; failures are generic and rate-limited. No account existence disclosure.
- A successful verification creates a fresh authenticated session; all prior sessions remain dead. The account is returned to `active` with the same encrypted data, but **Myra document permission stays revoked** and must be granted again. A new recovery code is not issued for the same deletion request.
- Recovery is not available for `mode=immediate` or after permanent deletion. Permanently deleted users must register a new account; no in-place resurrection.

## 3. Account lifecycle state machine

States and transitions:

| From | Event | To | Required effects |
|---|---|---|---|
| `active` | verified recovery deletion request | `recovery_pending` | Disable normal access; destroy all sessions; revoke Myra consent; cancel/invalidate pending operations; encrypt/retain private data; set `recover_until = now+30d`, `backup_expires_by = now+30d`; append deletion ledger entry; issue receipt/recovery code. |
| `active` | verified immediate deletion request | `deleting` → `deleted` | Same immediate revocation; then complete purge synchronously (or safe durable purge queue with truthful pending state). No recovery. |
| `recovery_pending` | successful recovery verification before deadline | `active` | Fresh session only; access restored; Myra consent remains revoked; ledger entry updated `recovered` (retain only minimum security record). |
| `recovery_pending` | deadline reached | `deleting` → `deleted` | Automatic permanent purge; delete recovery code hash; no normal access. |
| `deleting` | purge completes | `deleted` | Data deleted; sessions/permissions absent; retain only ledger record/receipt minimal security info. |
| `deleting` | storage failure | `deleting` (failure disclosed) | Data remains encrypted/inaccessible; retries; no false completion claim; backup expiration/deletion still attempted truthfully. |
| `deleted` | any normal request / re-registration | new account only | No restoration of old identity/data; email may be reused only for a new account with a new id. |

`account_lifecycle` (server-side, encrypted where sensitive) must include state, requestedAt, recoverUntil, permanentDeletionAt, backupExpiresBy, recovery code hash, deletion receipt hash, lifecycle epoch, last error class/time. State transitions are compare-and-set and idempotent.

## 4. Complete deletion scope

On permanent deletion, delete or cryptographically invalidate:

- account/user row and credentials; all sessions for the account;
- Myra document-guidance consent/permissions; any persisted Myra conversation/messages (currently none are server-persisted; verify at implementation and delete if added);
- cases, documents, encrypted blobs, extraction results, reviews/corrections, manual assertions, upgrade/retention/acknowledgement rows, extraction processing/attempt rows;
- action plans/checklists and any associated persisted private data (the current generic action plan is a client demo aid with no saved ticks; verify no persistence and document);
- pending in-flight operations/attempts, rate-limit/abort registry entries, deletion queue entries, and any private data copies in the managed runtime;
- email and identifiers needed only for normal account access; the old account id must not remain linkable to a new account.

Retained only: an append-only **deletion ledger** record and, if needed, a non-sensitive deletion receipt/confirmation. The ledger must not contain email, name, plaintext account id, document content, IP address or user-agent. It may contain a keyed/HMAC pseudonymous account token, state, timestamps and failure class, with the HMAC key stored outside backups under separate custody. Security logs must not become a hidden copy of deleted content.

## 5. Global revocation and stale-operation handling

- Session store must destroy **all** sessions for the account, not only the current session. Account auth checks state on every request; `recovery_pending/deleting/deleted` accounts fail normal auth.
- Every mutation captures the account lifecycle `epoch` at request start and rechecks it in the same transaction/precondition before committing. A stale request (old epoch/state) returns generic 401/409 and writes nothing.
- Pending extraction work is aborted; finalization compares account epoch/state and must not insert rows for a deleted/deleting account. Late Myra guidance responses are discarded client-side by session/consent generation and server-side by session/account checks.
- Deletion must be serialized with other account mutations (single-process lock/DB transaction) and idempotent: concurrent delete requests cannot produce conflicting states or resurrect data.
- Stale reads after deletion return generic not-found/unauthorized; no deleted case/document ids/content are echoed.

## 6. Encrypted backup contract

### 6.1 Backup format and keys

- A backup is a single archive encrypted with AES-256-GCM using a dedicated **backup key**; random salt/nonce per archive; authenticated metadata (version, createdAt, expiry, manifest digest).
- The backup key is not included in the archive or the restored runtime. It is held under separate custody (for synthetic MVP: owner-authorized local key file with restrictive permissions; production requires a documented custodian/key-management decision). Missing/wrong key fails closed with no partial restore.
- The archive may contain only encrypted managed runtime data needed for recovery; it excludes the deletion ledger, live sessions and any plaintext private content. Data keys needed to decrypt restored data are themselves encrypted/held under the existing key-custody rules; no key material is placed in ordinary data directories or backups.
- Backups are created only by an authorized recovery operation; no user/API route can create, list, download or restore them.

### 6.2 Retention and expiration

- Every encrypted backup has an absolute `expiresAt`, no more than **30 days** after creation under normal operation.
- An automatic routine deletes expired backups and verifies deletion where possible. Failure to delete is recorded; the backup remains encrypted and inaccessible except to authorized recovery; the UI/owner disclosure says cleanup is incomplete. No claim of successful expiration or physical erasure during unresolved failures.
- Backup retention (`backup_expires_by`) is separately disclosed from the 30-day account recovery window; an account can be permanently deleted before its backups expire.

### 6.3 Restore and no-resurrection

- Restore is a privileged, logged recovery operation requiring the backup key and a valid, current deletion ledger. It runs on an isolated synthetic/demo runtime for verification; production restore authorization is out of scope.
- Before serving a restored account, the restore procedure applies every ledger tombstone:
  - `deleted`: remove/suppress the account and all its data; do not recreate credentials, sessions or permissions; record a non-sensitive reconciliation result.
  - `recovery_pending`: restore only into disabled/inaccessible state with the original deadline; no normal login.
  - `active`/`recovered`: restore normally, with all sessions invalidated (sessions are not restored).
- If the ledger is missing, unreadable or mismatched, restore **fails closed** or enters quarantine with no account served; it must not guess.
- A restored active account must not resurrect an old session/Myra permission; users re-authenticate and re-grant Myra access.
- Backups from before a deletion request may still exist until expiry; they are encrypted/access-restricted and restore suppresses the deleted account via ledger.

## 7. Privacy disclosures and UI

Before confirmation, plain-language text must explain:

- exactly what will be deleted (account, cases/documents, extracted information and corrections, conversations/Myra permission, action plans and private data);
- sessions/devices will be signed out; pending operations cancelled; no stale request can recreate deleted data;
- recovery: immediate disable, 30-day recovery deadline, secure verification, automatic permanent deletion at the deadline, immediate-deletion alternative;
- backup retention: encrypted backups may remain up to 30 days and are access-restricted; restoration will not resurrect a permanently deleted account; cleanup failures may delay expiration and will be disclosed;
- what minimal non-identifying security records remain;
- no false physical-erasure claim;
- Myra permission is revoked and must be granted again after recovery.

Display: scheduled permanent-deletion date, recovery deadline, separate backup-expiration date, current state, failure/degraded cleanup disclosure, and a non-sensitive receipt. UI must not show email/account ids after deletion; use the random receipt only.

## 8. API and error contract (summary)

| Route | Auth | Success | Failure |
|---|---|---|---|
| `POST /api/auth/reauthenticate` | session+CSRF+Origin | 204 recent-verification marker | generic 403/429 |
| `POST /api/account/deletion` | recent re-auth+CSRF+Origin | 200 non-sensitive receipt/state/dates (+one-time recovery code for recovery mode) | generic 400/403/429/503 |
| `POST /api/account/recovery/verify` | loopback+CSRF+Origin, generic | 200 fresh session or 204 | generic 403/410/429 (never reveal account existence/state) |
| `GET /api/account/deletion/status` | active session or recovery flow only | state/dates for current account | generic 401/404 |
| internal backup create/restore/expire | privileged operation only | auditable result | fail closed, no user-visible data |

No route returns deleted content, email, account id or recovery code after initial display. All responses `Cache-Control: no-store` and existing security headers. Deletion/recovery endpoints are rate-limited and bounded.

## 9. Verification and acceptance criteria (must become TDD tests)

Mandatory invariants/negative paths:

- A1 Reauth older than 5 minutes or missing → deletion rejected; valid password + confirmation + recent reauth → accepted.
- A2 Wrong password/wrong `confirmText` → generic rejection, no state change, no account enumeration.
- A3 Request in recovery mode → all sessions dead, Myra consent absent/off, normal login/API 401, cases/docs unavailable, recovery code only shown once.
- A4 Recovery with password+code before deadline → fresh session, data intact/decryptable, all old sessions still dead, Myra consent off, must re-grant.
- A5 Recovery after deadline/for immediate deletion → generic failure; no data restored.
- A6 Immediate deletion → data/sessions/permissions gone without recovery window; new account required; re-registration yields a new id and no old data.
- A7 Permanent purge removes account, cases/docs/blobs, extractions/reviews/manual/action-plan data, consent, sessions, pending attempts; raw DB/file scans show no plaintext canaries; no false physical-erasure assertion.
- A8 Global revocation from multiple synthetic sessions/devices; a request already in flight before deletion cannot persist extraction/review/manual/Myra state after deletion (epoch/CAS tests).
- A9 Stale extraction finalization/Myra response after deletion cannot recreate rows or be rendered; abort registry/session generation checks hold.
- A10 Concurrent delete requests/years of retries are idempotent; no resurrection; state remains truthful under injected storage failures.
- A11 Recovery deadline auto-purge runs with clock control; deadline displays correctly; failure leaves encrypted/inaccessible data and truthful degraded disclosure.
- A12 Backup archive is encrypted; missing/wrong key fails closed; no plaintext canaries in archive; access only via privileged recovery path.
- A13 Backup expiration ≤30 days; injected deletion failure leaves encrypted/restricted backup and truthful disclosure; no successful-expiration claim during unresolved failure.
- A14 Restore of a backup containing a permanently deleted account suppresses it; restore of recovery-pending account yields disabled/inaccessible state with original deadline; missing ledger/key fails closed/quarantine; sessions/permissions are never restored.
- A15 Privacy text/dates/options are present, accurate and not overstated; no “physical erasure guaranteed” language; Myra permission/revocation explanation present.
- A16 Cross-tab/in-flight/initial-session/out-of-order races in Myra are closed by session/consent generations and server revalidation.

## 10. Threat model / risks

- Account takeover/loss of recovery code → secure recent password+code verification, generic errors, rate limits; no email provider.
- Backup theft → encrypted archive + separate key/access controls; no key in archive.
- Deleted-account resurrection via old backup or stale retry → deletion ledger + restore reconciliation + epoch/CAS + fail closed.
- In-flight extraction/Myra writes after delete → abort + epoch precondition + transaction.
- Storage/cleanup failure → encrypted/inaccessible retention, failure detection, truthful disclosure, retry; no physical-erasure claim.
- Ledger loss/corruption → restore fails closed/quarantine; owner/authorized recovery review required.
- Session fixation/revocation bypass → server session store destruction, account state checks, no client-only delete.
- Residual metadata → minimal non-identifying ledger only; logs must not contain deleted content.
- R12/R14 integrity/tail rollback, R16 grounding/prompt injection, R18 deletion residue, R19 recovery remain OPEN until independent implementation verification; R13 remains real-upload blocker.

## 11. Open questions requiring owner/contract review (do not invent)

1. Ledger HMAC key custody and backup-key custody for the synthetic local demo: owner-selected local file vs owner-supplied key? Contract proposes separate restrictive local files for synthetic only; production custody is out of scope.
2. Recovery-code delivery: owner has not authorized email/SMS/provider; contract proposes one-time display only. Is that acceptable for the synthetic demo?
3. Backup creation trigger: automatic per-deletion recovery operation vs manual authorized operation? Contract proposes privileged operation; scheduling decision needed.
4. “Strictly necessary non-identifying security records” exact retention duration for the deletion ledger/receipt (contract proposes ledger retained only until backup expiry + 30 days, then minimized/deleted; owner confirmation needed).
5. Whether the 30-day recovery window starts immediately at request (proposed) and whether recovery code can be reissued (proposed no).
6. Exact UI placement/wording and accessibility review of deletion/recovery disclosures (design/UX pending).

Implementation may not begin until this contract receives independent review and the open questions are resolved or explicitly deferred without weakening an invariant.
