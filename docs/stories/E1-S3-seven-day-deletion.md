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

## Refined delta after reading `accountDeletionService.ts`

Reading the service narrows the work further. `mode: 'immediate'` already does exactly what OD-61 asks for
at request time: it disables the account, destroys all sessions, revokes the Myra permission, cancels pending
operations, purges account data and marks the lifecycle `deleted`, recording ledger entries. It completes
synchronously, so it is well inside seven calendar days and has no undo.

That means the OD-61 delta is **not** a new deletion engine. It is:

1. **Refuse `mode: 'recovery'`.** The recovery branch (`accountDeletionService.ts:42,66,70`) exists solely to
   support the superseded 30-day undo. OD-61 has no undo, so this path must be rejected at the route boundary
   and the service contract narrowed to immediate-only.
2. **Surface the completion promise honestly.** Record and display deletion as requested and completed, and say
   seven days only as the maximum, never as verified compliance.
3. **Build the owner-facing request and confirmation UI.** None exists. It must be accessible and offer a
   spoken confirmation per OD-61.
4. **Update the tests that encode the old policy.** `accountRoutes.test.ts`, `accountLifecycleStore.test.ts`
   and `recoveryExpiryService.test.ts` assert recovery behaviour. They encode OD-33, which OD-61 supersedes,
   so they must change deliberately and visibly, not be deleted to make the suite green.

Do not edit `RECOVERY_WINDOW_MS` and stop. Leaving the recovery branch reachable while claiming no undo would
be worse than leaving the story unimplemented.

## Executable blueprint (read before editing)

Exact anchors and expected fallout for the immediate-only policy. Do this in one uninterrupted pass; do not
commit a state where recovery mode is refused in one layer but still reachable in another.

### 1. Service refusal — `accountDeletionService.ts`

Before `deps.beginDeletion` is called (currently line 38), return a new result for recovery:

```ts
if (request.mode === 'recovery') return { status: 'recovery-not-supported' };
```

Add `'recovery-not-supported'` to `DeletionResult` (line 28). Delete the now-unreachable recovery branches at
lines 42, 66 and 70 so no code path can create a recoverable account.

### 2. Route mapping — `accountRoutes.ts`

The `POST /api/account/deletion` handler validates a recovery secret hash and acknowledgement around lines
175–205. With recovery refused, that validation becomes dead code guarding nothing. Remove it, and map
`recovery-not-supported` to **400** with a generic error such as `{ error: 'recovery-not-supported' }`. Keep
`confirmText === 'DELETE'`, the rate limiter, reauthentication and origin/CSRF checks untouched.

### 3. Tests that MUST change in the same commit

| File | Anchor | Change |
| --- | --- | --- |
| `accountDeletionService.test.ts` | `:79` "keeps recovery mode encrypted/inaccessible…" | Rewrite to assert `recovery-not-supported` and that `beginDeletion`, `disableAccount`, `destroyAllSessions`, `revokeMyraPermission`, `cancelPendingOperations`, `purgeAccountData`, `markDeleted` are **all** uncalled |
| `accountRoutes.test.ts` | `:148` "requires saved acknowledgement and a valid client hash for recovery mode" | Rewrite to assert 400 `recovery-not-supported` and that `deletion.requestDeletion` is never called with `mode: 'recovery'` |
| `accountRoutes.test.ts` | `:170–175` | Remove the assertion that the service receives `mode: 'recovery'` with a verifier |
| `accountRoutes.test.ts` | `:263–272` lifecycle fixture | Keep only if another test still needs it; otherwise remove rather than leave dead fixture data |

### 4. Expected fallout to check, not assume

- Any route test that expects a successful recovery flow will now fail. Run `apps/server/src/account` after the
  edit; do not guess.
- `accountLifecycleStore` and `recoveryExpiryService` keep their recovery code and tests. They become
  unreachable from the API, which is acceptable and safer than deleting lifecycle safety logic — but the
  story must say so explicitly so no one later mistakes dead code for a live feature.
- Add one new test proving that after a refused recovery request the account is still `active` and accessible.

### 5. Definition of done for this slice

Account suite green, typecheck clean, publication clean, no test deleted merely to pass, and a Codex
verification naming the exact commit. The seven-day completion claim and the owner-facing UI are a **later**
slice; do not claim compliance after this one.

## Status amendment — 2026-12-05 (after independent verification of `305bb94`)

Codex VERIFIED the bounded correction at `305bb94`, and flagged three inaccuracies in this story. Corrected
here rather than rewritten.

1. **"Recovery becomes unreachable from the API" is false, and was never true after `df951f3`.** The
   `POST /api/account/recovery/verify` endpoint is still mounted (`accountRoutes.ts:246`, wired in
   `main.ts:373`, mounted at `app.ts:140`) and its passing test at `accountRoutes.test.ts:315` exercises it.
   It can reactivate an **eligible legacy `recovery_pending`** account; it rejects `deleting` and `deleted`
   states. What `305bb94` actually guarantees is narrower: **no new `recovery_pending` account can be created**
   through the deletion service or the HTTP deletion endpoint. Lower-level lifecycle-store callers can still
   request recovery.
2. **The service-branch line references are stale.** The recovery branches were removed from
   `accountDeletionService.ts` by `305bb94`, so the earlier anchors no longer point at live code.
3. **The seven-day claim is still unsubstantiated.** Synchronous immediate completion does not establish
   seven-day compliance. Failure paths, legacy pending accounts, backup retention and any post-deletion
   resurrection path remain unreconciled, so no compliance claim is permitted at this point.

### What OD-61 still needs

- Disable `POST /api/account/recovery/verify` and remove its dependencies and test deliberately, keeping its
  authorization and rate-limit behaviour visible in the diff rather than silently unmounted.
- Decide and document the fate of any legacy `recovery_pending` accounts.
- Remove the remaining `recovery_pending` result and ledger branch in `accountDeletionService.ts:29,53` so no
  advertised contract implies a reachable state.
- Bound backup retention against the seven-day promise, or disclose the limit honestly.
- Build the accessible visual and voice confirmation.
- Independent verification of seven-day completion before any compliance statement.

`305bb94` is a verified partial step. It is not OD-61 acceptance.

## Correction — `e856842` (2026-12-05, after independent verification)

Codex returned CHANGES_REQUIRED for `e856842` even though every command passed (typecheck, account suite
53/53, full suite 1,229/1,229, publication clean, tree clean). The verdict is about accuracy, not tests.

1. **The commit message says "No behaviour changes". That is false.** On a replay of an already-completed
   deletion request, the ledger previously recorded `deleting` and now records `deleted`, because the ledger
   line records `lifecycle.state` directly (`accountDeletionService.ts:53`). Codex confirmed this with an
   in-memory probe returning `{"replayResult":"deleted","ledgerStates":["deleted","deleted"]}`. The existing
   service tests do not cover completed-request replay, so the suite could not catch it.
2. **Parent is `81bef6e`, not `305bb94`.** The verification prompt stated the wrong parent.
3. **This story was stale**: it still listed the contract removal as outstanding after it had landed.

The corrected statement of scope: `e856842` narrows the result union and makes the ledger record the real
lifecycle state. It is a behaviour change on replay, not a pure refactor, and it is not verified.

### Pre-existing limitation this did not fix

A failed final ledger write can leave the ledger at `deleting` even though deletion completed. That risk
predates this change and remains open; it must be covered before any seven-day compliance claim.

### OD-61 outstanding (updated)

1. Disable `POST /api/account/recovery/verify` and remove its dependencies and test deliberately.
2. Decide the fate of legacy `recovery_pending` accounts.
3. ~~Remove the unreachable `recovery_pending` contract~~ — landed in `e856842`, with the correction above.
4. Bound backup retention against seven-day deletion, or disclose the limit.
5. Accessible visual and voice confirmation.
6. Independent verification of seven-day completion, including the replay and ledger-failure cases.

## Removal inventory — `POST /api/account/recovery/verify` (OD-61 item 1)

Measured, not estimated. This is the largest remaining bounded slice and it touches security-relevant wiring,
so it must be one uninterrupted pass with the tests updated in the same commit.

### Server code to remove

| Location | What |
| --- | --- |
| `accountRoutes.ts:221–348` | The whole `if (options.recovery !== undefined) { … }` block, including the limiter, parser and the `router.post('/api/account/recovery/verify', …)` handler |
| `accountRoutes.ts` imports | `validateTransmittedRecoverySecretHash` becomes unused |
| `accountRoutes.ts` options | `recovery?: { … }`, `verifyRecoverySecret?`, `recoveryRateLimit?` become unused |
| `accountRoutes.ts` locals | `verifyRecovery`, `hashRecovery`, `recoveryParser`, `recoveryLimiter` |
| `main.ts:373–383` | The `recovery: { … }` dependency object passed to `createAccountRouter` |
| `main.ts:395–461` | `createRecoveryExpiryService` construction, the sweep timer, its 60 s interval and the shutdown cleanup |
| `main.ts:43` | The `createRecoveryExpiryService` import |
| `app.ts:98` | The `/api/account/recovery/verify` entry in the path normalization rule |

`accountLifecycleStore` recovery transitions (`markRecovered`, `enableAccount`, the SQL at `:133`) and
`recoveryExpiryService` itself should be **decided, not silently deleted**: with no pending accounts they are
unreachable, but removing them is a data-migration question, not a routing one. That decision is item 2 and it
is the owner's.

### Tests to change in the same commit

`accountRoutes.test.ts` has nine references to `/api/account/recovery/verify` at lines **307, 317, 340, 349,
351, 358, 364, 369, 378**, covering the happy path, wrong secret, wrong password, and the 429 rate limit.
These must be deleted deliberately, and the rate-limit and authorization coverage they provided must be
re-expressed against the deletion endpoint rather than simply lost.

`recoveryExpiryService.test.ts` must be decided with it: keep as a unit test of unreachable code, or remove.

### Order of work

1. Remove the route block and the `app.ts` path rule.
2. Remove the `main.ts` dependency wiring and timer, then the imports.
3. Delete the nine endpoint tests and add equivalent rate-limit/authorization coverage on the deletion route.
4. Run the account suite, then the full suite, then publication.
5. Independent Codex verification of the exact commit.

Do not claim OD-61 no-undo until this lands **and** the legacy `recovery_pending` question is answered.

### Confirmed registration fact

`main.ts:373` passes the `recovery` dependency object to `createAccountRouter` **unconditionally**, inside the
router construction. There is therefore no configuration, environment or feature flag under which the
recovery-verify endpoint is not registered while the router is built. It is live in every production start;
removal is the only way to disable it, which is why this slice cannot be replaced by a configuration change.

## Removal landed — 2026-12-05 (OD-61 item 1)

`POST /api/account/recovery/verify` is removed. This section records what changed and the one correction to the
removal inventory above.

### What was removed

- The whole route block in `accountRoutes.ts`, including its limiter, parser and handler.
- Router options `recovery`, `verifyRecoverySecret`, `recoveryRateLimit` and `hashRecoverySecret`, plus the
  `verifyRecovery`, `hashRecovery` and `recoveryParser` locals and the now-unused
  `validateTransmittedRecoverySecretHash` import.
- The `recovery: { … }` dependency object passed from `main.ts`.
- The `/api/account/recovery/verify` entry in the `app.ts` account-mutation path rule.

The deletion endpoint now accepts only `mode: 'immediate'`. `mode: 'recovery'` is rejected as an invalid
request, and the legacy fields `acknowledgeSecretSaved` / `recoverySecretHash` are rejected as unknown fields,
both with 400 and with no call into the deletion service.

### Correction: the expiry sweeper is deliberately retained

The removal inventory above lists `main.ts:395–461` (the `createRecoveryExpiryService` construction, sweep timer,
interval and shutdown cleanup) for removal. **That part of the inventory is superseded and was not executed.**

`accountLifecycleStore.listPurgeWork` selects `state = 'deleting'` **as well as** expired
`recovery_pending`, so the sweep is the only retry path for a deletion that failed mid-purge and the only
mechanism that purges legacy `recovery_pending` accounts. The owner directed that legacy `recovery_pending`
accounts be purged on their existing deletion schedule, that recovery/reactivation be prevented, and that
deletion not be accelerated. Removing the sweep would strand those accounts permanently disabled but never
deleted, and would remove purge retry. It therefore stays.

`recoverySecret.ts` and the lifecycle store's `markRecovered` / `enableAccount` transitions also remain as
unreachable code. They are no longer reachable from the API; deleting them is a data-migration decision about
existing rows and remains owner-facing.

### Tests changed in the same slice

- The six endpoint tests are removed with the endpoint. The authorization and rate-limit coverage they provided
  is re-expressed on the deletion route: repeated requests hit 429 with `Retry-After`, and an unauthenticated
  request is refused with 401 before the deletion service is called.
- Two removal tests assert the legacy path answers 404 even when stale recovery dependencies are still supplied
  to the router, and that no enable/recover/session-restore side effect occurs.
- The account suite is green; no assertion was weakened.

### TDD evidence

RED: the two removal tests failed first with `expected 400 to be 404` because the endpoint was still mounted.
GREEN: after removal the route file passes 14/14 and the account suite 52/52, typecheck clean.

### Still not claimed

No seven-day compliance is claimed. Legacy `recovery_pending` accounts keep their recorded schedule, and
completion observation, backup-retention disclosure and the owner-facing UI remain outstanding (items 4–6).

### Independent verification of the backend slice

Codex verified `3464650` — which contains the endpoint removal `9e2ec45` — as **PASS**: 1,228/1,228 tests across
89 files, typecheck/build/publication exit 0, and 26/26 independent probe checks covering the 404 removal, the
deletion route's Host/Origin/CSRF/authentication/content-type/size/reauthentication/password/rate-limit guards,
the retained sweep and the NULL immediate backup expiry. Evidence:
`docs/evidence/CODEX-VERIFY-BACKEND-3464650-2026-12-05.md`.

The owner-facing UI is a separate verified commit (`2f30553`) on `feature/myra-l2-voice-attribution`, which does
not contain these backend routes. The two branches are not an integrated acceptance candidate: integration needs
separate owner merge approval, and no end-to-end deletion run has been performed.
