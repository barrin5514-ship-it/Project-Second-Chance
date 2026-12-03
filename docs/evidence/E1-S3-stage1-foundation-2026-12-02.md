# E1-S3 stage 1 foundation checkpoint — account lifecycle and deletion service (2026-12-02)

Owner OD-41 authorizes staged implementation under the independently approved contract (`41b81f7`) from checkpoint (`1226e74`). This is a **foundation checkpoint only**; it is not wired to HTTP routes, does not purge real account data yet, and is not independently security-verified. No route, UI, backup or recovery endpoint is claimed.

## Added with prospective RED→GREEN

- `accountLifecycleStore.ts` + tests:
  - active generation-0 default;
  - recovery-mode deletion: `recovery_pending`, generation+1, exact 30-day recovery/permanent/backup bounds, client-secret verifier, idempotent same request, conflicting request returns null;
  - immediate-mode deletion: `deleting`, no recovery/secret, generation+1, conflicting request rejected;
  - deletion completion transitions to `deleted` and never returns to active through lifecycle calls.
- `accountDeletionService.ts` + tests:
  - immediate mode orders: begin lifecycle intent → destroy all sessions → revoke Myra permission → cancel pending operations → purge account data → mark deleted;
  - recovery mode revokes access but does not purge/complete;
  - revocation failure returns `revocation-failed` and never purges/completes;
  - purge failure returns `purge-failed` and never claims deletion;
  - conflicting request returns `conflict` without re-revoking/purging.
- Both tests were observed failing against stubs before implementation. Tests: **12/12** account tests; typecheck PASS.

## Deliberately not done in this checkpoint

- No HTTP re-auth/deletion/status/recovery routes; no UI/privacy disclosures.
- No integration with account store, private store case/blob purge, extraction/manual cleanup, Myra browser state or account-wide auth gate.
- No durable security ledger, recovery identity encryption, backup encryption/no-resurrection, or deadline sweep.
- No independent verification, full server regression or security certification. R18/R19 remain OPEN.
- No provider/spend/real data/push/merge/publication.

This foundation must be wired and independently verified before it can be called account deletion. E1-S3 remains an outstanding MVP requirement.

## Added purge primitive checkpoint (same date)

- `accountPurge.ts` + tests: remove manual assertions **before** cases/documents (their non-cascading FK would otherwise block document deletion), delete every owned case/blob through the private-store deletion lifecycle, then delete the account row last. Any failed case, manual purge or account-row deletion throws `account-purge-failed`; the account row is never deleted on a partial failure. Manual purge is added to `ManualAssertionStore`; `AccountStore.deleteById` added.
- Tests: account/session/purge focused **17/17**, typecheck PASS.
- Still **not wired to HTTP/UI**, no real runtime purge test, no recovery identity encryption, no lifecycle auth gate, no independent verification. R18/R19 OPEN. This is internal foundation only.
