# Backup retention and deletion limits — 2026-12-05

Status: **disclosure record, OD-61 item 4.** It states what the demonstration actually does and does not
guarantee after an account deletion, so no reviewer, presenter or evidence file can turn an unverified
backup assumption into a compliance claim. It authorises no retention policy change and closes no risk.

## What a deletion request actually does

`mode: 'immediate'` is the only accepted mode. On request the service, synchronously and with no undo:

1. Marks the account lifecycle `deleting`, then disables the account and destroys all sessions.
2. Revokes the Myra consent permission.
3. Cancels pending extraction work for the owner's cases.
4. Purges owner data: manual assertions, then every owned case (documents, encrypted blobs and derived rows),
   account-keyed operational rows, and finally the account row.
5. Marks the lifecycle `deleted` and writes a completion ledger event.

The ledger records a requested event and a completed event keyed by an HMAC of the owner id; the completed
event's `updated_at` is the per-owner completion timestamp. Completion is synchronous, so live-data deletion
is well inside the seven calendar day maximum. That is not the same as seven-day compliance for backups.

## What is not implemented or verified

- **No backup subsystem.** There is no scheduled, automatic, off-host, versioned or encrypted backup. No
  backup integrity monitor, retention policy, restore audit or restore authorisation exists.
- **No backup deletion.** Deleting an account does not delete any copy made outside the managed runtime. A
  filesystem snapshot, operating-system backup, virtual-machine image or manual export taken earlier is
  outside the application's control and survives account deletion.
- **A restore can resurrect data.** The 2026-12-02 synthetic rehearsal demonstrated that restoring a runtime
  snapshot restores login, metadata and encrypted-document bytes. A post-deletion restore of an older snapshot
  would therefore reintroduce the account. Nothing in the application prevents that; only operator procedure
  can.
- **No secure-erasure claim.** Removing rows and unlinking blobs is not proof of physical erasure from the
  storage medium.
- **Legacy `recovery_pending` accounts** are purged by the retained expiry sweep at their recorded
  `recover_until` deadline; deletion is not accelerated. No seven-day claim covers accounts created under the
  superseded 30-day model.

## Evidence

- `docs/evidence/E1-S3-backup-recovery-synthetic-rehearsal-2026-12-02.md` — synthetic-only diagnostic run:
  snapshot/restore restored login, case metadata and matching document SHA-256; a restore with the key
  directory removed failed private readiness closed (HTTP 503) instead of regenerating keys.
- **Re-executed 2026-12-05 against `3464650`**, synthetic-only, exit 0:
  `{"ok":true,"restoredLogin":200,"restoredCase":"case_bjnk4YKeAOMO_YNlJXJ1YA","restoredDocumentSha256":"1d28e7c3fe0a454e2b65a6b9e31f9bfbb2b2363215c1e766acb9554b2261c1a0","missingKeyReadiness":503}`.
  This confirms restore and the missing-key fail-closed path still behave on the current backend commit. It
  remains a diagnostic snapshot/restore of one synthetic runtime: it is not an automatic backup, a retention
  policy or a backup-deletion capability.
- `docs/evidence/CODEX-VERIFY-BACKEND-3464650-2026-12-05.md` — independent probe verified that an immediate
  deletion now persists SQL `NULL` for `backup_expires_by` (previously a 30-day value inherited from the old
  recovery model), that recovery-mode rows are unchanged, and that legacy pending rows remain scheduled for
  purge at their recorded deadline.

## Permitted and forbidden language

Permitted:

- "Access ends immediately when the request is accepted; complete deletion of live data is promised within
  seven calendar days at most."
- "Backup retention has not been verified. Copies made outside the application's managed runtime are not
  deleted by the application."
- "Deletion is permanent: there is no recovery, undo or cancellation."

Forbidden until independently verified and recorded:

- "Erased", "securely erased", "compliant", "seven-day compliance verified".
- "Backups are deleted", "no copies remain", or any statement that a backup expires on a particular day.
- Any retention period, RPO/RTO or disaster-recovery claim.

## Open owner decision

Either implement and verify backup retention/deletion (retention period, key custody, restore authorisation,
no-resurrection procedure), or keep acceptance explicitly scoped to disposable synthetic demonstrations where
no external backup of the runtime exists. Until one is chosen, the disclosure above is the strongest claim the
project may make.
