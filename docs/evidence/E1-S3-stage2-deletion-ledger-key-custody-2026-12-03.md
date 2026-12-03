# E1-S3 stage 2 — deletion ledger, HMAC key custody and EXP-05 status (2026-12-03)

Status: implementation checkpoint, **builder-verified only; not independently verified; EXP-05 not closed.**

## Implemented

- `deletionLedger.ts`:
  - append-only `deletion_ledger_events` table (one immutable event per transition; latest event is authoritative);
  - storage keyed only by a domain-separated HMAC-SHA-256 pseudonymous token, never email/name/plaintext owner id;
  - states `recovery_pending`, `deleting`, `deleted`, `active` with generation/timestamps; bounded validation;
  - `loadOrCreateLedgerKey` stores a separate 32-byte ledger HMAC key in the private key directory (`deletion-ledger-key.json`), owner-only permissions on POSIX, created atomically; missing/malformed key fails closed.
- Main startup loads the ledger key and initializes the ledger. If unavailable, account deletion/recovery and the expiry worker are disabled (fail closed), with sanitized logging.
- Deletion service records the initial deletion event before revocation and the `deleted` event after purge; a ledger failure fails the request before revocation.
- Recovery route records the `active` event after lifecycle recovery.
- Expiry sweep records `deleting` on deadline claim and `deleted` after purge.
- Tests: ledger token privacy/append-only/latest/key creation/reload/fail-closed; deletion service ledger failure; recovery-route ledger event; expiry ledger events.

## Remaining EXP-05 scope (not claimed closed)

- `account_lifecycle` still retains the raw owner id in its tombstone row; the pseudonymous ledger does not yet replace/pseudonymize that tombstone.
- Restore-time ledger suppression/no-resurrection reconciliation is not implemented (no backup restore yet).
- Ledger backup exclusion, key rotation/loss procedure and independent security review remain.
- Full E1-S3 not certified; R18/R19 OPEN.

## Verification this checkpoint

Targeted account/Myra **77/77**, typecheck/build/publication PASS. The full-suite attempt was **interrupted after an existing PDF upload-validation test hung for ~6.8 hours** (24,588,485 ms) despite the configured test timeout; no assertion/timeout was changed. It is reported as an environmental/stability failure, not a PASS. API suite not run in this checkpoint. Preserve demo checkpoints `4c60089`/`4843b34`/`e6a4316`.

No provider, spend, real data, push, merge or publication.
