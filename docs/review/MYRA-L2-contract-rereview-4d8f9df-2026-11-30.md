# MYRA-L2 contract re-review — 2026-11-30

Reviewer: Codex, independent of the contract author.
Reviewed commit: `4d8f9df7b93bc6f39401a05e9d612c9b63b189cc`.
Contract blob: `3b4cedf91b71f5d4a93b9758a3e69f8fe3b8553e`.
Verdict: **APPROVE — contract-level technical review for CP-P0 only**.

This approves starting CP-P0's ADR work against this exact contract. It is not implementation verification, engine certification, owner acceptance, merge approval, publication permission or activation authority. No new blocking contract defect was established. Findings closed below are closed in the normative contract, not demonstrated runtime controls.

## Finding dispositions

| Finding | Disposition and evidence |
|---|---|
| F-09 | **Closed in contract; owner decision supplied.** Section 18, lines 645–660, and owner-register decision 15 approve the separate manual-assertion path. Unsupported/no-usable-text/failure documents can receive bounded, encrypted, owner-authorized assertions without changing extraction rows, manufacturing spans or calling the engine. Confirmation gates context; manual/unverified provenance, revocation and transactional deletion are required. Implementation remains CP-P9 after CP-P7; A11/A17 remain prospective. |
| F-07 | **Closed in contract.** Lines 662–668 select per-account SQLite-backed epoch-aligned fixed windows, 10 actual starts/600 seconds and a shared 60 PATCH/manual mutations/60 seconds. Replays, duplicates, malformed/foreign requests and busy refusals do not consume starts. No-start refunds are exactly once; actual timeout/disconnect work counts. Counters survive restart; startup reconciles reservations; capacity/database failure refuses operation. The 429 response uses seconds to the next window, minimum one. A09/A18 must verify these requirements. |
| F-11 | **Closed in contract.** Lines 670–674 explicitly supersede earlier conflicting ordering: Host/Auth/Origin/CSRF and activation precede resource-independent syntax/content-type/bounded parsing/body validation, then resource authorization, then state. A syntactically valid foreign-resource request with non-JSON input gets 415 before lookup. JSON/no-store/nosniff precede rejecting middleware; resource checks still precede field decryption. A07/A08/A13/A14 remain prospective. |

Section 18 expressly supersedes section 17 where they conflict. Historical F-09-blocked and authorization-before-parser wording therefore does not override the new decision/order. Section 17's other F-01–F-06/F-08/F-10 corrections, cryptographic constraints and synthetic-only boundary remain binding. The prior re-review and its CHANGES_REQUIRED verdict are preserved unchanged; this is a new dated disposition.

## Residual work and gate boundaries

- CP-P0 must record the approved subkeys/AAD/binding and mandatory pre-initialization process lock in the ADRs. Approval here does not waive exact committed dependency inventories, independent tests/review or later checkpoint gates.
- Limiter implementation must make durable reservation ownership and crash reconciliation demonstrable. An ambiguous crash is not proof that no engine ran and cannot justify a refund. Pin subsecond Retry-After rounding, failure-response delay, clock-change behavior and bounded counter retention in implementation/test design; do not report those controls as tested here.
- Before CP-P9, specify closed action/response schemas, revision/conflict/replay behavior, confirmation of the current value after edits, and revocation/deletion at the revision cap. Extend the bounded case-context representation with manual provenance and no fabricated extraction identity. A17/A18 are requirements described in section 18, not executed tests or already-expanded rows in the historical A01–A16 matrix.
- The bounded request-read duration retained from F-06 still needs a concrete value before A08 implementation. These implementation-detail obligations do not prevent CP-P0's ADR work.

Publication remains a separate gate. R13 remains synthetic-only and blocks real-user/public release; the upload validator's memory exposure is not solved. Engine acceptance remains conditional at `7fc6c64` with evidence reference `2572a5b`, not an independently reverified engine tip. Preserve process-census/descendant and cleanup limitations, non-reproduced historical failures, minimum-Node and hostile-content coverage gaps, launcher/Add-Type artifact uncertainty and unsupported-platform limitations. No cleanup, containment or absence-of-survivors result was established in this review. Key recovery/rotation, consistent backup/restore, deletion-after-restore, snapshot/tail rollback and physical-erasure limitations remain open at their existing gates.

## Method, commands and limitations

Contract/review/approval/acceptance dependencies were read from the nominated commit through `git show`, not from a working-tree overlay. Reviewed dependencies: persistence, parent and engine contracts; fresh security review and prior re-review; A01–A16 scenarios; owner decision register; applicable Spine/PRD, risk-delivery/register and evidence-integrity policy. Runtime implementation/test inventory changed: none. This is a document review, not a clean-isolated-runtime checkpoint PASS.

- Worktree HEAD stayed `8c7338d46618f2801b413030f0060c78238333ff`; existing untracked review/test artifacts were preserved. Only this new report was written. No contract, engine, production source or Git metadata was changed.
- Exact change: three documentation files, 100 additions, no deletions. `git diff --check 4d8f9df^ 4d8f9df`: exit 0.
- Node `v26.13.0`; npm.cmd `11.20.0`. Pre-report `npm.cmd run check:publication`: exit 0, current worktree only, not exact-target-tree or history assurance.
- Delegated review-lens launch failed to load thread context. This reviewer performed the correction, edge-case and verification-gap passes directly; no second reviewer is claimed. BMAD shipped workflow/defaults were read; its mutation/interactive steps were constrained by the explicit read-only review assignment.
- No behavior tests, characterization probes, API/browser/build/audit suites or live extraction were run. Publication scanner test suites were not run because they create fixtures and the assignment permits read-only checks. No installs, secrets/runtime reads, keys, process cleanup, staging, commits, pushes, merges or publication were attempted.
- The engine final-evidence path named by the earlier report is absent from this contract tree (`git show` lookup exited 128); its evidence reference was not independently revalidated. This review relies only on the explicitly supplied conditional disposition and does not release the engine dependency gate.

Post-report current-file and reachable-history scan results are recorded in a dated addendum below. No historical result is replaced.

### Scan/check addendum — 2026-11-30

- Post-report `npm.cmd run check:publication`: exit 0. Current worktree scan only; this report remains uncommitted and unpublished.
- `npm.cmd run check:publication:history`: **exit 1; PUBLICATION BLOCKED**. Finding: `19c3e8ab5ca2:.probe-a7/out.txt`, category `session-cookie`. Reachable history count observed: 154. No matched value was opened or reproduced; no remediation or history mutation was attempted. This does not change the CP-P0 contract verdict.
- `git diff --no-index --check -- NUL docs/review/MYRA-L2-contract-rereview-4d8f9df-2026-11-30.md`: exit 1 for the new-file comparison; only an LF/CRLF conversion warning, no whitespace-error diagnostic. Not reported as exit 0.
- `git diff --quiet` and `git diff --cached --quiet`: both exit 0, empty. HEAD unchanged; pre-existing untracked files remain preserved.
