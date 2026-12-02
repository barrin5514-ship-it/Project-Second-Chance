# E1-S3 synthetic backup/restore rehearsal (2026-12-02)

Status: **synthetic verification only, R19 remains OPEN.** This is not a production backup system, restore authorization, account deletion implementation or owner acceptance. No real records, owner runtime, provider, push, merge or deployment were used.

## What was rehearsed

A diagnostic script (`scripts/backup-recovery-rehearsal.mts`) starts a temporary loopback server with a private managed runtime, then:

1. Registers a synthetic fictional account and logs in.
2. Creates a synthetic case and uploads a generated synthetic PDF; records the PDF SHA-256.
3. Stops the server, snapshots the complete runtime (SQLite metadata, keys, encrypted blobs) to a temporary backup directory, removes the original runtime and restores the snapshot.
4. Restarts the server, logs in again, verifies `/api/auth/me`, the restored case, and a document download whose SHA-256 matches the pre-backup bytes.
5. Stops again, deletes the restored key directory, restarts, and verifies private readiness fails closed (HTTP 503, `privateStorage: unavailable`) rather than silently regenerating keys.
6. Deletes all temporary runtime/snapshot data and stops the server.

## Observed result

```json
{"ok":true,"restoredLogin":200,"restoredCase":"case_5mYkYkAwUDubjDObNY5R0Q","restoredDocumentSha256":"9e6bf797d9c685dc3daf6141b44c4fbc21e886673d60ac07becd1868a738ab4c","missingKeyReadiness":503}
```

Exit code 0. The synthetic restored case and document bytes matched; the missing-key restore failed closed. Temporary paths and ports were cleaned.

## What this does and does not establish

Confirmed synthetically:
- Copying the managed runtime including keys and encrypted blobs restored login, metadata and encrypted-document bytes for one small synthetic document.
- Removing the key directory made private readiness fail closed instead of regenerating keys.
- Diagnostic is loopback-only, no external network/provider, and cleans up.

Not established / still OPEN:
- No scheduled/automatic backup, off-host backup, encryption-at-rest of backups, key custody/escrow, retention/versioning, restore authorization, restore audit, backup integrity monitor or disaster-recovery runbook was implemented/verified.
- No account deletion API/UI yet, no deletion of backups after account deletion, no recovery-request/approval flow, no restore-into-existing-account semantics, no cross-version restore or partial-corruption rehearsal.
- R18/R19 and owner acceptance remain OPEN. A successful synthetic restore does not close R19.
- This does not prove production reliability, security certification or legal/compliance sufficiency. It does not modify the frozen fallback `e6a4316` or the verified Thursday rehearsal candidate backend `4c60089`/UI `4843b34`.

## E1-S3 account deletion — genuine owner decisions still required

Account deletion is required by FR-04/NFR-05 and was explicitly deferred to E1-S3, not reclassified as future backlog. Implementation can be planned now, but the following security/product semantics have not been approved and cannot be invented safely:

1. **Re-authentication/confirmation**: require current password, typed confirmation, and/or a grace period before irreversible deletion?
2. **Scope of deletion**: cases/documents, encrypted blobs, extraction/review/manual assertions, Myra consent, sessions, account row; what deletion receipt/audit summary may retain (and for how long)?
3. **Backup interaction**: whether backups must expire, be deleted on request, or restore may reintroduce an account; backup retention period and key custody.
4. **Sessions/devices**: immediate global invalidation requirements and current-session logout UX.
5. **Recovery/undo**: any grace/recovery window, and if so, who can restore and how identity is re-established.
6. **User disclosure**: exact deletion/backup/retention language and whether synthetic demonstration accounts have special behavior.

Proposed E1-S3 implementation estimate once the above are approved: account deletion cascade + session invalidation + UI confirmation + tests **12–20 h**; backup productization/key custody/restore authorization/monitoring **16–30 h**. Against December 14, the synthetic backup rehearsal is complete, but a truthful full-MVP account-deletion/backup claim is **not closeable** without owner policy decisions and independent verification.
