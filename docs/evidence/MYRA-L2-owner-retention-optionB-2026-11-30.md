# Owner retention scheduling decision — C6-2 Option B, deadline-compliant retention (2026-11-30)

Status: **owner decision recorded; contract/ADR/acceptance corrections and a fresh independent (Codex) review are required before affected CP-P7/CP-P8 implementation.** No gate or risk is closed by this record. Frozen dashboard checkpoint `e6a4316` remains untouched.

## Owner decision (2026-11-30 ~22:30)

The owner approved **Option B — deadline-compliant retention**:

1. Preserve the approved **maximum 30-day retention** policy. **No additional planned 60-minute sweep allowance is authorized.**
2. Implement **deadline-compliant cleanup scheduling** and independently verify its behavior.
3. Explicitly disclose that **storage failures may prevent deletion indefinitely until recovery**. During such failures, affected information must remain **encrypted, inaccessible, and excluded from Myra's context**. **Complete overdue deletion upon recovery.**
4. Resolve F1, F2, **all remaining LOW findings (L1–L5)** and the missing prospective test requirements.
5. Synchronize the **contract, ADR, acceptance criteria, evidence and permanent registers**.
6. Assign **Codex** the fresh independent review of the exact amended contract commit.
7. Resume affected **CP-P7/CP-P8 implementation only after independent contract approval**.
8. Keep all unblocked development and independent verification lanes progressing.

Prospective TDD, single-writer ownership, isolated worktrees and one heavyweight test workload at a time remain mandatory. No push, merge, deployment, real-data processing, unauthorized external transmission or security-control weakening is authorized.

This decision supersedes the "pending owner disposition" treatment of the ≤60-minute sweep overshoot in the review chain (contracts `a1b0bb7`/`5f6caf7`/`b104278`): there is no approved planned overshoot to accept. Item 19 in the owner-decision register (C6-2 Option C, maximum 30 days) remains historical; the new decision fixes the scheduling interpretation.

## Required contract/ADR/acceptance corrections (builder lane; for the fresh review)

The amended contract must at minimum:

1. **Deadline-compliant scheduling (F1 replacement):** remove the ≤60-minute planned sweep allowance, the "owner-facing deviation", and the pending-owner-disposition language; define deadline-compliant cleanup scheduling (per-notice deadline/next-expiry timers plus startup reconciliation and read/opportunistic backstops that never relax the deadline), restart/clock behavior, and overdue-deletion completion. Acceptance tests use injected clock/timers and assert timely deletion at/after `expires_at` with no planned allowance or acceptance-time overshoot.
2. **30-day policy preserved:** maximum 30 days from notice creation remains binding; deletion scheduling is deadline-compliant; no bounded-deviation claim.
3. **Storage-failure disclosure (F2):** state explicitly that deletion may be prevented **indefinitely until recovery**; affected data stays encrypted, inaccessible/never served, excluded from Myra context; capability is degraded/disclosed; overdue deletion completes on recovery; **no maximum-retention compliance claim during an unresolved failure**; no physical-erasure claim.
4. **LOW L1–L5:** acceptance-document A20 empty-or-`{}` body and "after valid input" qualification; A10 exception cross-reference; §19.4 CP-P8-before-CP-P9 ordering (and dated correction of the evidence claim); ADR review-target clarification; CP-P10/§19.13 and CP-P7/startup-sweep cross-references; explicit §6.1 limiter-order exception for ack/PATCH/manual per F-07.
5. **Missing prospective tests:** T-U-1..T-U-8 updated for deadline-compliant scheduling and storage-failure recovery (timer restart, overdue deletion, no planned overshoot), plus ack ordering/concurrency/rollback, warning/409, no provider/engine/charge, C6-8 independent behavioral verification and CP-P10 UI warning.
6. Sync ADR-0006, security acceptance A10/A20–A22, evidence records and permanent registers; pin the amended contract commit.

## Codex assignment and current chain

- **Codex is operational** (retried at the previous checkpoint): `codex-cli 0.166.0`, "Logged in using ChatGPT", harmless non-interactive `exec` exit 0; it subsequently completed contract reviews with exit 0 and JSON verdicts. Codex is assigned the fresh independent review of the yet-to-be-committed Option B amendment; the reviewer must not be the author. The independent verifier (agent-1) will cross-check and record the Codex verdict.
- Current pinned chain before this decision: contract `b104278` (parent `5f6caf7`; Codex verification of `5f6caf7` recorded at persistence `52a9a47`, with R1–R3 acceptance/CP sync resolved in `b104278`); my independent reviews `b4a5a09`/`f796319`/`eeaf4ff` and their persistence cherry-picks. The Option B amendment will supersede `b104278` for retention scheduling and must itself be reviewed exactly.
- Required ordering: amend contract/ADR/acceptance/evidence → assign Codex fresh review of the exact amended commit → resolve findings → only then resume CP-P7/P8 (and re-derive affected CP-P6 retention/acknowledgement coverage). CP-P9 manual assertions remain preserved; CP-P10 remains the later UI slice.
- Independent verification and all security, publication and acceptance gates remain OPEN; no self-certification.

## Holds and boundaries

- Affected CP-P7/CP-P8 implementation and affected CP-P6 retention/acknowledgement re-derivation remain **held** pending independent contract approval.
- Unblocked development and independent verification lanes continue; at most one heavyweight test workload at a time.
- Frozen dashboard checkpoint `e6a4316` and full-suite remediation commits `acd3740`/`cb5f548` are untouched.
- No push, merge, deployment, real records, provider transmission, owner-runtime access or security-control weakening occurred.
