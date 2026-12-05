# E1-S3 — Seven-day deletion alignment with OD-61

Status: **proposed, not implemented.** Scope is a policy change to an existing, tested subsystem, so it needs
independent verification before merge.

## Why

Owner decision OD-58 Option B / OD-61 approves seven-day deletion: immediate access removal on request, no
recovery or undo, and complete deletion within **seven calendar days**. The running code implements a
**30-day recovery** model instead. This is the largest gap between the approved MVP and the code.

## What already exists (do not rebuild)

`apps/server/src/account/` already contains a complete deletion subsystem:

| File | Role |
| --- | --- |
| `accountDeletionService.ts` | Deletion orchestration |
| `accountLifecycleStore.ts` | Lifecycle states `active` / `recovery_pending` / `deleting` / `deleted`; `RECOVERY_WINDOW_MS = 30 * 24 * 60 * 60 * 1000` at line 44 |
| `accountPurge.ts` | Purge execution |
| `deletionLedger.ts` | Deletion records |
| `recoveryExpiryService.ts` | Expiry sweep |
| `recoverySecret.ts` | Transmitted recovery-secret hashing |
| `accountRoutes.ts` | `POST /api/account/deletion` with `mode: 'recovery' \| 'immediate'`, `confirmText === 'DELETE'`, rate limiting |

Existing tests cover the lifecycle store, purge, ledger, recovery expiry and routes.

**There is no deletion UI in `apps/web/src`.** Owner-facing request and confirmation are missing entirely.

## The actual gap

1. `RECOVERY_WINDOW_MS` is 30 days; OD-61 requires completion within **seven calendar days**.
2. `mode: 'recovery'` offers an undo path; OD-61 requires **no recovery and no undo**.
3. No accessible owner-facing view, confirmation, or completion notice. OD-61 requires an accessible
   confirmation, including by voice.
4. Deletion evidence must distinguish "requested" from "completed within seven days"; the repository cannot
   currently claim compliance, only intent.

## Acceptance criteria

- A deletion request removes access **immediately**, with no sign-in possible afterwards.
- No recovery path exists in the new mode: no undo, no secret-based restore, no reinstatement endpoint.
- Completion is scheduled within seven calendar days and the completion timestamp is recorded per owner.
- Destruction covers documents, extracted derived data, conversations and the account record.
- The confirmation shown to the owner is accessible, WCAG 2.2 AA, and available both visually and by voice.
- No claim of physical erasure, third-party deletion or verified seven-day compliance may be made until a
  completion run is observed and recorded.
- Existing immediate-mode behaviour and all denial-of-service, rate-limit and authorization controls are
  preserved.

## Risks and required negative-path tests

- **Deletion/recovery (EXP-05 open):** a request that fails mid-purge must not leave readable data while
  reporting success.
- **Authorization:** another owner cannot request, observe or cancel a deletion.
- **Idempotency:** a repeated request is safe and does not duplicate purge work.
- **Clock and expiry:** an account past the window is purged even if the sweep was interrupted; a future-dated
  or malformed timestamp fails closed.
- **Backups:** backup retention interacts with the seven-day promise; whichever claim is made must match what
  is actually verified, and unverified backup behaviour must stay disclosed.
- **No silent weakening:** the 30-day constant must not be changed in a way that leaves the old recovery path
  reachable.

## Order of work

1. Story review and risk recheck.
2. Failing behavioural test for immediate access removal with no recovery path.
3. Minimum change to lifecycle policy; keep the 30-day code unreachable rather than deleting safety logic.
4. Tests for idempotency, expiry, cross-owner authorization and mid-purge failure.
5. Accessible UI for request and confirmation.
6. Independent Codex verification, then owner acceptance.

## Non-goals

No production deployment, no real records, no claim of compliance until verified, and no change to the saved
Anam persona or provider billing.
