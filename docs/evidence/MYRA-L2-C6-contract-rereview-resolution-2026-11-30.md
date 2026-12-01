# MYRA-L2 — resolution of C6 §19 fresh re-review C1/C2 and LOW findings (2026-11-30)

Status: builder-lane contract correction. **Affected CP-P7/P8 implementation remains held** pending a further fresh independent review of the corrected contract commit. This record is not an independent review, not Codex verification and not owner acceptance.

## Review chain

- Original independent contract review: `b4a5a09` (cherry-picked `a622d9e`), CHANGES_REQUIRED R1–R14 against contract `f9b6111`.
- Builder resolution amendment: contract `0ee2156818a15b54c168ef58c83bc8a4766e3563`.
- Fresh independent re-review: `f796319233c8c8e0614517b75ca049f941adf860` (cherry-picked to persistence as `43e13bb`), verdict CHANGES_REQUIRED with two medium contradictions (C1 duplicate acknowledgement norms; C2 unstated retention-maximum limitation during persistent storage failure) and LOW/INFO cleanups C3–C10.
- Builder correction: contract **`a1b0bb7d203ce69c3da41ad5c35f94770de77740`** (parent `0ee2156`), two files.
- Persistence ADR/evidence commit containing this record pins the chain; contract files remain only on the contract branch (no merge).

## Resolution mapping

- **C1 (contradictory acknowledgement norms):** §19.3 is now a pointer to the single normative §19.9; the contradictory 204/closed-body/foreign-malformed-404 wording was removed. §19.9/§6.1/A20/T-U-3 consistently require 200 JSON `{accountId, caseId, documentId, acknowledged: true, deletionAt}`, empty-or-`{}` body, F-11 precedence with uniform resource 404 only after valid input, rate limiting after parsing/allowlist, 429/503 fail-closed, and single-winner concurrency.
- **C2 (retention maximum during storage failure):** §19.8, §19.14, A21 and T-U-6 now state explicitly that persistent storage/counter unavailability prevents meeting the 30-day deadline while fail-closed; data remains encrypted and never served, capability is degraded/disclosed, deletion completes on recovery, and no maximum-retention claim is made for that window. The ≤60-minute bounded sweep overshoot is recorded as an owner-facing deviation.
- **LOW/INFO:** §19.1 now requires prior acknowledgement before re-extraction (409 gate); §6.1 `deletionAt` is never null for a successful ack; §6.5/§6.8 cross-reference the §19 warning/409/ack set; all extraction mutation routes (POST extract/PATCH/ack) bypass the global parser and parse locally (F-06 alignment); ack limiter position/counting overrides the generic §6.1 position for PATCH/manual/ack; timer interval >60 is rejected/clamped with a test; advance notice is through the authenticated UI/API while a notice exists (no external notification claim); pre-review local-amend provenance is recorded. CP-P10/CP-P7 ownership cross-references remain in §19.11/§19.13; CP-P9 follows CP-P8 in §19.4/§19.11/§18.
- Pre-existing F-06 extract-POST parser contradiction is resolved by the §6.1 amendment requiring local parsing for all extraction mutations.

## Missing tests carried into CP-P6/CP-P8 (prospective RED required)

All T-U-1..T-U-8 scenarios, including: timer interval >60 rejection/clamp; ack limiter counted after parsing/allowlist and unchanged by status changes; ack 401/403/415/413/400/404/429/503 ordering, concurrent/sequential double ack and DB-failure rollback; injected-clock expiry boundary/restart/no-extension, multi-notice expiry, ack/expiry race, notice-without-data and data-without-notice repair, deletion purge; persistent storage-failure retention limitation; warning schema fields/real reviewLoss/exact deletionAt; pending-notice extract 409 with no engine/reservation/deletion; no engine/provider/paid call for upgrade/sweep/expiry/ack; C6-8 independent behavioural verification; CP-P10 UI warning.

## Holds

- Any affected CP-P7/P8 behaviour change must use prospective RED→GREEN→REFACTOR per owner C6-8 Option C; no retroactive TDD claim.
- Existing CP-P6 corrections `a74fa14` are not final acceptance evidence for F-08 retention/acknowledgement and will be re-derived against the reviewed contract.
- Frozen dashboard checkpoint `e6a4316` and remediation commits `acd3740`/`cb5f548` are untouched.
- No product code, schema or tests changed by this correction; no push, merge, deployment, real records, owner runtime or provider transmission occurred.
- Contract worktree has no installed dependencies; its publication scripts cannot run there. The reviewer's independent publication-content scan of the changed files mitigates this; the limitation remains for the next review.
