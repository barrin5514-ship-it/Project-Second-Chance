# MYRA-L2 — contract/ADR/acceptance update for owner decisions C6-1/C6-2/C6-8 (2026-11-30)

Status: builder-lane contract/ADR/acceptance update. **Implementation is paused pending independent contract review**, per owner sequencing. This record is not an independent review, not Codex verification and not owner acceptance.

## Owner decisions recorded (2026-11-30 21:35)

- **C6-1 — Option A:** warn before destructive upgrade reprocessing; preserve original documents; keep outdated extraction data/corrections out of Myra context; require explicit acknowledgement for earlier destructive reprocessing subject to the C6-2 retention policy.
- **C6-2 — Option C:** retain outdated extraction data/corrections securely encrypted for a maximum of 30 days; persistent warning with a clear deletion date; explicit acknowledgement/authorization for earlier reprocessing; automatic expiry after the disclosed period with advance notice; preserve original documents; honour authorized user-requested deletion immediately; no charge for system-required upgrade reprocessing; no physical-erasure claim for encrypted DB/backup remnants. Define and independently review the acknowledgement API, authorization, retention enforcement, restart recovery, expiry behaviour and warning semantics before implementation.
- **C6-8 — Option C:** permanent conditional TDD exception; CP-P5/CP-P6 post-implementation test deviations documented permanently and not retroactively TDD-compliant; independent behavioural verification of affected functionality; prospective RED→GREEN→REFACTOR for all subsequent behaviour changes; no self-certification; immediately escalate any further deviation.

## Artifacts updated

### Contract (`feature/myra-l2-persistence-contract`)

Commit **`f9b61117f4e8c64dffd867dffaf9b5a35216716e`** (parent `12450ae`; amended locally to remove an EOF whitespace error before review):

- New binding §19 supersedes §17 F-08 and conflicting §5.5/§5.7/A10 wording.
- Defines warning-before-destruction, 30-day encrypted retention, expiry with advance notice, startup/opportunistic expiry sweep and restart recovery, user-requested deletion and erasure-limitation honesty.
- Defines `POST /api/cases/:caseId/documents/:documentId/extractions/invalidation/ack`: owner-scoped, loopback/auth/Origin/CSRF/activation/session-reference, closed `{}` body ≤64 bytes, destroys all pending outdated extraction data/corrections for the document exactly once and removes notices, returns 204 with `no-store`/`nosniff`/session-reference, uniform 404 when no pending notice, fail-closed 503 on deletion failure, counted under the PATCH/manual 60/minute budget; acknowledgement is a destructive authorization, not a dismissible notice.
- Amends acceptance A10 and adds A20 (acknowledgement API), A21 (retention enforcement) and A22 (warning UI contract).
- Adds CP-P8 (retention/acknowledgement), keeps CP-P9 manual assertions and moves the later UI slice to CP-P10.
- The contract worktree has no installed dependencies, so `check:publication`/`test:publication` could not be run there; the changed file was manually checked for owner paths/credentials and `git diff --check` is clean. This is recorded as a limitation for the independent review.

### ADR (`feature/myra-l2-persistence`)

`docs/adr/0006-extraction-persistence.md` — dated addendum records the C6 decisions, the §19 contract semantics, CP-P7/CP-P8/CP-P9 sequencing and the permanent C6-8 TDD exception. CP-P7 startup reconcile remains held until the §19 review resolves.

## Sequencing and holds

1. Independent contract review of `f9b6111` and the ADR update (reviewer must not be the author; agent-1 offered, or Claude failover).
2. Resolve review findings before any affected implementation.
3. Then re-derive CP-P6 retention/acknowledgement coverage against the reviewed semantics, advance CP-P7 wiring/startup reconcile, CP-P8 acknowledgement/retention/expiry, CP-P9 manual assertions and UI/API integration.
4. Existing CP-P6 corrections written against the superseded "retain indefinitely" interpretation are held and will be re-derived; they are not treated as final acceptance evidence.
5. Frozen `e6a4316` dashboard checkpoint and its full-suite remediation commits remain unchanged; all existing gates remain OPEN.

## Limits

- No product code, schema or tests changed by this update.
- Contract repository publication checks unavailable (no installed dependencies); recorded honestly.
- No real records, owner runtime, providers, push, merge, deployment or publication occurred.
