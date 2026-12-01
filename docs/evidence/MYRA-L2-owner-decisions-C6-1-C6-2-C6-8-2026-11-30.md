# Owner decisions C6-1 / C6-2 / C6-8 — approval record and required contract/verification criteria (2026-11-30)

Status: owner decision record and implementation/verification checklist produced by the DeepSeek Harness docs/registers lane under the owner's continuous-execution directive. The decisions are **approved**; the affected contract, ADR and acceptance-criteria updates and their independent contract review are **not yet completed at the time of this record**. No implementation, independent verification, gate closure, risk closure, merge or publication is claimed here.

## Owner decisions (approved 2026-11-30 21:35)

### C6-1 — Option A: Warn before destructive upgrade reprocessing

- Preserve original documents.
- Warn users before deleting outdated extraction data and corrections.
- Prevent outdated information from entering Myra's context.
- Require explicit acknowledgement for early destructive reprocessing, subject to the C6-2 controlled expiration policy.

### C6-2 — Option C: Controlled retention

- Retain outdated extraction data and corrections securely encrypted for a maximum of 30 days.
- Display a persistent warning and a clear deletion date.
- Allow explicit acknowledgement and authorization for earlier reprocessing.
- Automatically expire outdated data after the disclosed retention period, with advance notice.
- Preserve original documents.
- Honor authorized user-requested deletion without waiting for expiration.
- Do not charge users for system-required upgrade reprocessing.
- Do not claim physical erasure of encrypted database or backup remnants.

Before implementation, the acknowledgement API, authorization, retention enforcement, restart recovery, expiration behavior and warning semantics must be defined **and independently reviewed**.

### C6-8 — Option C: Conditional TDD exception

- Permanently document both CP-P5 and CP-P6 deviations.
- Require independent behavioral verification of affected functionality.
- Preserve existing implementation and evidence.
- Do not retroactively classify either checkpoint as TDD-compliant.
- Require prospective RED → GREEN → REFACTOR for all subsequent behavior changes.
- Prohibit self-certification.
- Immediately escalate any further TDD deviation.

## Owner execution directive

Update the relevant contracts, ADRs, permanent registers and acceptance criteria; obtain independent contract review and resolve findings **before** proceeding with affected implementation. Advance CP-P6 corrections, CP-P7 wiring, CP-P8 acknowledgement functionality, CP-P9 manual assertions and secure UI/API integration as dependencies permit. Keep all unblocked lanes productive. Preserve the frozen `e6a4316` classroom-demonstration checkpoint. Maintain all existing security, independent verification, publication and owner-acceptance gates. No push, merge, deployment, real document processing, unauthorized external transmission or security-control weakening is authorized.

## Contract/ADR/acceptance surfaces identified for update (builder lane; not yet updated in this record)

Read-only inspection at persistence tip `a74fa145d73424483856a9835494851917e76709` identified the affected surfaces:

- `docs/architecture/MYRA-L2-persistence-api-contract.md`: §5.5 (extractor-version changes), §5.7 (restart recovery), §9.4 (startup/reconciliation), §11 (acceptance and security test matrix), §15 (owner decisions open) and §16 (dated owner approval), plus the F-08/acknowledgement sections referenced by CP-P6. The current interpretation text says outdated generations are retained until warning + explicit re-extraction and that an acknowledgement store method exists with no HTTP acknowledgement route — this is now superseded by the approved Option A/C policy and requires contract amendment.
- `docs/adr/0006-extraction-persistence.md`: D4 lifecycle/cleanup and the CP-P6 addendum (retention, expiry, acknowledgement, restart and no-physical-erasure constraints).
- CP-P7 (production wiring/startup reconcile/lock/real-engine integration), CP-P8 (acknowledgement API + retention enforcement/expiry) and CP-P9 (manual assertion) acceptance criteria: prospective behavioral tests must be added before or with implementation, not after.
- Any UI/API integration warning copy/state acceptance criteria required by the persistent-warning and deletion-date requirements.

## Required independent contract-review checklist (before affected implementation)

The independent contract review (not builder self-review; failover allowed with explicit attribution) should confirm at minimum:

1. **Retention bound:** outdated extraction data and corrections are encrypted at rest, retained for at most 30 days from the contract-defined invalidation moment, then deleted; original documents are never deleted by upgrade reprocessing.
2. **Exposure prevention:** outdated data is never served on reads, never included in case context, and never enters Myra's context; only current-generation reviewed entries can enter context.
3. **Warning semantics:** persistent warning while retention applies, with a clear, user-visible deletion date; warning copy distinguishes system-required upgrade reprocessing from user-initiated deletion.
4. **Acknowledgement/authorization:** explicit user acknowledgement for earlier destructive reprocessing; authenticated, owner-scoped, CSRF/session-provenance-protected route; defined semantics for what acknowledgement authorizes and deletes; idempotent/retry-safe; foreign/unknown/malformed/non-ready cases reject uniformly; no acknowledgement route available while feature is inactive.
5. **Expiration/restart recovery:** startup reconcile and any periodic expiry both enforce retention; restart is idempotent and cannot resurrect expired/acknowledged data or revive stale notices; expiry deletion cascades to corrections/reviews; partial/interrupted deletion fails closed and never serves expired data; clock/retention boundary rules are explicit.
6. **User deletion:** authorized user-requested deletion is honored immediately without waiting for expiration; document/case deletion purges outstanding outdated data and notices.
7. **Charging/activation:** no automatic or charged provider work for system-required upgrade reprocessing; no automatic re-extraction.
8. **Claims/limits:** no physical-erasure claim for encrypted database/backup remnants; R18/R19 limits preserved; no weakening of Job Object/budget/containment controls.
9. **TDD/verification:** prospective RED evidence exists for each new/changed behavior; independent behavioral verification of affected functionality is required before acceptance (C6-8); no self-certification; any further TDD deviation is escalated immediately.
10. **Acceptance matrix:** negative-path coverage includes expired-before-ack, ack-then-restart, double-ack, expiry-after-restart, foreign/unknown IDs, inactive feature, integrity failure with no partial state, hostile content (T-X-4), and concurrency/retry races.

## Current gate state after the decisions (no closure)

- C6-1/C6-2/C6-8 are **owner-approved decisions**; their implementation, independent contract review and independent behavioral verification are **pending**.
- CP-P7/P8 affected implementation remains gated on independent contract review and resolution of findings. CP-P9 remains preserved/unimplemented. CP-P6 corrections continue as dependencies permit.
- Frozen classroom-demonstration checkpoint `e6a4316` is unchanged and remains the UI-only rehearsal checkpoint.
- Codex exact-commit verification, security, publication-history, integration and owner-acceptance gates remain OPEN. No push, merge, deployment, real data or external transmission occurred.
