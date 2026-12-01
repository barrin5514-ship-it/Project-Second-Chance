# MYRA-L2 — owner Option B deadline-compliant retention contract amendment (2026-11-30)

Status: builder contract amendment for the owner's recorded Option B decision. **Affected CP-P7/P8 implementation remains held** pending a fresh independent Codex review of the exact contract commit. This is not an independent review, not Codex verification and not owner acceptance.

## Owner decision

Recorded by the owner at ~22:30 on 2026-11-30 and in the permanent registers/evidence commit `6c1cfda35c5ca0dd27b852098b01f1671a3614b7` (cherry-picked onto persistence as `972c202`): **Option B — deadline-compliant retention**.

- Preserve the approved maximum 30-day retention. **No additional planned 60-minute sweep allowance is authorized.**
- Implement deadline-compliant cleanup scheduling and have it independently verified.
- Storage failures may prevent deletion indefinitely until recovery; affected information must remain encrypted, inaccessible and excluded from Myra context; complete overdue deletion upon recovery; no maximum-retention compliance claim during an unresolved failure.
- Resolve F1/F2/L1–L5 and missing prospective tests; synchronize contract, ADR, acceptance, evidence and registers.
- Codex performs the fresh independent review of the exact amended contract commit; CP-P7/P8 resume only after approval.

## Contract amendment

Contract branch `feature/myra-l2-persistence-contract`: **`3f8ba51ce3d15b25394ebf5d82a3369568fa895d`** (parent `b104278773ea76d972b412021ff97779832fab15`; contract and security-acceptance files).

- §19.8 now specifies deadline-compliant scheduling: per-notice next-expiry timers or a deterministic earliest-deadline scheduler; startup reconciliation completes overdue deletion before routes mount (even when extraction is inactive); latest/context completion is a backstop only and never relaxes/extends the deadline; expired rows are filtered/unserved immediately even while physical deletion is in flight; only minimal operational platform timer precision may be documented (measured in CP-P8 evidence), never a 60-minute allowance; timers reschedule on restart/later upgrades without moving existing `expires_at`; shutdown firing is safe and recovery completes overdue deletion.
- Storage-failure limitation: deletion may be prevented indefinitely until recovery; data remains encrypted/inaccessible/never served/excluded from Myra context; capability degraded/disclosed with sanitized counts; overdue deletion completes on recovery; no maximum-retention or bounded-recovery claim during the failure; no physical-erasure claim.
- §19.11 CP-P8 acceptance now requires the owner Option B model and a fresh independent Codex review; files include the deadline scheduler (not a periodic sweep interval). §19.14, A21, T-U-5 and T-U-6 rewritten for deadline compliance and the indefinite-storage-failure limitation; all pending-owner/overshoot wording removed. Acceptance A10/A21 updated to match (passing the plan to CP-P8).
- L1, L2, L4 and L5 from the third review are resolved in this amendment: A20 empty-or-`{}` body and valid-input precedence; A10 exceptions/cross-reference; CP-P8 before CP-P9 in §19.4; CP-P7/P10 row cross-references; §6.1 limiter-order exception for PATCH/manual/ack. **L3 (stale ADR review target) was still unresolved at this evidence commit**: the ADR status text still described the superseded pending-overshoot model and older review targets. It is corrected in a subsequent dated ADR amendment (new traceable commit) that pins the Option B contract (`3f8ba51`, corrected by `dc09128`) and states the hold until the fresh Codex re-review. Historical text above is not rewritten.

## Required next actions

1. Fresh independent **Codex** read-only review of contract `3f8ba51` (agent-1 is assigned; author must not self-review). Any findings are corrected in a further contract commit and re-reviewed.
2. After approval: re-derive CP-P6 retention/acknowledgement coverage against the reviewed semantics with prospective RED; implement CP-P7 wiring/startup overdue deletion/lock; then CP-P8 deadline scheduler + acknowledgement + warning/extract 409 with injected-clock/timer tests; CP-P9 manual; CP-P10 UI warning.
3. Codex exact-commit verification queue (task-7) continues for already-committed dashboard/engine/CP-P6 checkpoints; one heavyweight workload at a time.
4. Permanent registers/evidence need a follow-up consistency update from agent-1 (docs lane) after the review verdict.

## Limits

- Docs-only contract/ADR; no product code, schema or tests changed. CP-P7/P8 held.
- Contract worktree has no installed dependencies, so its publication scripts cannot run there; Codex/reviewer independent scans and the contract branch's own checks will be used, and the limitation remains recorded.
- Frozen dashboard checkpoint `e6a4316` and remediation commits `acd3740`/`cb5f548` untouched; all gates remain OPEN; no push, merge, deployment, real records, owner runtime or provider transmission occurred.

## Dated amendment — evidence-integrity correction (2026-11-30)

The pre-correction snapshot of this evidence file (commit `10b52d5`) contained the blanket claim: "L1–L5 from the third review remain resolved in this amendment: A20 empty-or-`{}` body and valid-input precedence; A10 exceptions/cross-reference; CP-P8 before CP-P9 in §19.4; CP-P7/P10 row cross-references; §6.1 limiter-order exception for PATCH/manual/ack." That claim is preserved here as historical text and was not accurate for L3 at that snapshot.

Correct record, per evidence-integrity rules:

- At the pre-correction snapshot (`10b52d5`, parent `972c202`): L1, L2, L4 and L5 were resolved by the Option B amendment (`3f8ba51`); **L3 (stale ADR review target) was still unresolved**.
- The ADR correction for L3 and the edit to this evidence file were committed together in persistence `281272f07d67d5965042c9b872016c42722c2692` (parent `0db57d5`), not in a subsequent commit. The earlier text here that described a "subsequent dated ADR amendment" misidentified the snapshot pair; this amendment corrects that provenance without rewriting the historical claim above.
- A later independent Codex review of `281272f` (record `a318c518f7a66f5248ebcf3fe6b28219fc4aa941`) found this history handling imprecise; the ADR historical overstatement of `a1b0bb7` is corrected in the same dated correction commit as this amendment.
- Contract semantics from `3f8ba51`/`dc09128` are unchanged: owner Option B deadline-compliant per-notice scheduling, no planned allowance, indefinite storage-failure disclosure with overdue deletion on recovery.