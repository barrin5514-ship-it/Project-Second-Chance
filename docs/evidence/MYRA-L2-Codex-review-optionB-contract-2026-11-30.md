# Fresh independent Codex review — owner Option B deadline-compliant contract `3f8ba51` (2026-11-30)

**Verdict: CHANGES_REQUIRED.** The contract commit itself adopts the owner's Option B deadline-compliant retention correctly (deadline scheduling, indefinite storage-failure limitation, no planned 60-minute allowance, T-U/A10/A20/A21/CP-P8 updates). Approval is blocked by **documentation synchronization defects** in the persistence counterpart and two contract wording remnants; no new HIGH contract defect was found. CP-P7/CP-P8 and affected CP-P6 remain HELD.

## Reviewer attribution and independence

- **Primary independent reviewer: Codex** (owner-assigned; owner item 6), executed as a fresh read-only `codex exec --skip-git-repo-check --ephemeral --json -s read-only` review of the exact committed objects. Codex was verified operational earlier at this checkpoint (`codex-cli 0.166.0`, "Logged in using ChatGPT", harmless exec exit 0). Codex exit 0, elapsed 3m20s; JSON verdict captured below. **This is Codex verification of the contract correction, not owner acceptance, not merge/security/publication approval.**
- Cross-check: DeepSeek Harness independent verifier (`agent-1`) independently inspected the same exact commits and confirms each Codex finding against the committed text. The cross-checker did not author the contract, ADR, acceptance document or evidence.
- Codex acted read-only: no files modified/created/staged/deleted; no checkout/commit/push/merge/deploy; no `.env`/owner runtime access. Its raw JSON/evidence is preserved outside the repository on the verifier host. Codex recorded an initial git ownership rejection and used command-scoped `safe.directory` for subsequent reads without changing global/repository config.
- No self-review; author did not certify. No gate or risk is closed.

## Exact reviewed targets

| Artifact | Commit | Parent | Files |
|---|---|---|---|
| Contract | **`3f8ba51ce3d15b25394ebf5d82a3369568fa895d`** | `b104278773ea76d972b412021ff97779832fab15` | `docs/architecture/MYRA-L2-persistence-api-contract.md` (805 lines), `docs/review/MYRA-L2-security-acceptance-2026-11-30.md` |
| Persistence counterpart | **`10b52d53a484b12434ca353f46431273638f5ad2`** | `972c20241a910ce19731253300af0e9962ef2977` (cherry-pick of owner docs commit `6c1cfda`) | `docs/adr/0006-extraction-persistence.md`, `docs/evidence/MYRA-L2-C6-contract-optionB-2026-11-30.md` |

- Contract worktree HEAD equals `3f8ba51`, clean, `git diff --check` clean; diff scope is exactly the two contract/acceptance files (no product code/schema/tests).
- Targets stayed stable throughout review. Independent publication-content scan of all four changed files (repository `scanText` over `git show` content) found no prohibited content; the contract worktree's inability to run publication scripts remains a recorded limitation.

## Verified contract content (Option B core is correct)

Codex and the cross-check verified:
- §19.8 `L762`: **deadline-compliant scheduling** — per-notice next-expiry timer/deterministic earliest-deadline scheduler; startup reconciliation completes overdue deletion before routes mount (even inactive); latest/context is a backstop only and never relaxes/extends the deadline; expired rows filtered/unserved immediately even while physical deletion is in flight; only minimal measured platform precision may be documented in CP-P8 evidence, **not a 60-minute allowance**; timers reschedule on restart/later upgrades without moving `expires_at`; shutdown-safe with overdue deletion on recovery.
- §19.8 `L763`: **storage-failure limitation** — deletion may be prevented indefinitely until recovery; no maximum-retention compliance claim during unresolved failure; data encrypted/inaccessible/never served/excluded from Myra context; capability degraded/disclosed with sanitized counts; overdue deletion completes on recovery; no bounded-availability/retention claim; no physical-erasure claim.
- T-U-5 `L468` and T-U-6 `L469` are rewritten for deadline compliance and the indefinite-failure/recovery limitation; A10/A20/A21 in `docs/review/MYRA-L2-security-acceptance-2026-11-30.md` (`L18`, `L25`, `L26`) reflect Option B, empty-or-`{}` ack bodies, valid-input precedence, and failure exceptions; C6-8 exceptions remain explicit.
- CP-P9 now follows CP-P8 (contract `L505`); §19.4 `L727` states CP-P9 follows **CP-P8**; CP-P7 and CP-P10 cross-references are present (`L503`, `L506`); §19.11 `L788` requires the owner Option B model and this fresh Codex review; no planned allowance.
- No unrelated application/behavior change in the amendment; all changes are documentation/acceptance/contract text.

## Codex findings (confirmed by independent cross-check)

### F1 — MEDIUM — ADR-0006 materially misdescribes contract `3f8ba51`
`docs/adr/0006-extraction-persistence.md` at `10b52d5`:
- `L3` says the last amendment (pinning `3f8ba51`) "marks the ≤60-minute sweep-overshoot deviation as PENDING OWNER DISPOSITION and fixes the retention-limitation wording" and that "owner disposition and fresh review pending". **This is false for `3f8ba51`**: it adopts owner Option B deadline-compliant retention and rejects any planned allowance; the owner disposition is complete.
- `L95` still says implementation is held pending a fresh independent review of contract `0ee2156`; `L96` says a fresh review of `5f6caf7` is required plus an owner disposition of the proposed overshoot; `L97` says held until a fresh review of `0ee2156` resolves. These are stale review targets and hold descriptions after the owner decision and the newer amendments.
- **Required:** correct the current status text for `3f8ba51` and add a dated clarification preserving history: Option B approved, no planned allowance, unresolved storage failure can prevent deletion indefinitely, overdue deletion on recovery, and affected CP-P7/P8 implementation awaits the fresh independent approval of the corrected exact commits.

### F2 — LOW — Option B evidence overstates L1–L5 resolution
`docs/evidence/MYRA-L2-C6-contract-optionB-2026-11-30.md` at `10b52d5` `L22` claims "L1–L5 from the third review remain resolved in this amendment". That is not accurate for **L3**: the ADR review-target staleness remains (F1), and ADR `L3` newly introduces an incorrect description of the pinned commit. Most other L1/L2/L4/L5 acceptance/CP/limiter corrections are present in the contract/acceptance text. **Required:** record L3 as unresolved until the ADR correction exists, then append an accurate resolution referencing the corrective commit; preserve prior evidence.

### F3 — LOW — CP-P8 inventory and inactive-feature clause retain periodic-sweep wording
Contract `3f8ba51`:
- `L504` (CP-P8 table row) still lists `privateConfig.ts`/`main.ts` as "(periodic + inactive-mode startup sweep)" and describes "expiry sweep/recovery", inconsistent with the deadline scheduler at `L762` and §19.11 `L788`.
- `L764` (§19.8 inactive feature) still says "startup and periodic sweeps still run", while the deadline model requires per-notice deadline scheduling even when inactive.
- These remnants do not authorize an allowance, but the implementation inventory/acceptance text is inconsistent. **Required:** update the CP-P8 row and inactive-feature clause to deadline scheduling while extraction is inactive; if periodic reconciliation remains as a supplementary mechanism, explicitly label it a backstop that cannot defer expiry or replace deadline scheduling.

## Cross-check conclusion

All three Codex findings are confirmed against the exact committed text (file:line above). The contract's Option B deadline model, storage-failure limitation, acceptance/T-U rewrite, CP-P9/CP-P10 ordering and CP-P8 review gate are otherwise correct. The approval-blocking issue is persistence ADR/evidence **documentation desynchronization** (owner item 5) plus the two contract periodic-sweep remnants (LOW). No new HIGH contract defect found.

## Missing tests / follow-ups

- Codex reported no additional missing contract-level tests beyond the prospective obligations; the required prospective tests are already carried in T-U-1..T-U-8 (deadline scheduling with injected clock/timers, no planned allowance, expired rows unserved immediately even during physical deletion, restart/reschedule/shutdown, indefinite storage failure/recovery, ack ordering/concurrency/rollback, warning/409, no engine/provider/charge, C6-8 independent behavioral verification) and CP-P10 UI warning. They remain **implementation and independent-verification obligations, not executed tests**.
- Documentation follow-ups: F1 ADR correction + dated clarification; F2 evidence L3 status; F3 CP-P8 row/inactive-feature wording. After correction, a **fresh independent Codex review of the exact corrected contract commit and updated ADR/evidence** is required (author must not self-review).

## Disposition

**CHANGES_REQUIRED.** Affected CP-P7/CP-P8 implementation and affected CP-P6 retention/acknowledgement re-derivation remain **HELD**. Corrections are documentation/acceptance synchronization only; no product code is authorized. Codex is operational and remains the primary reviewer for the re-review; the independent cross-checker (agent-1) will verify the corrected exact commits and record the disposition. No push, merge, deployment, real-data processing, provider transmission or security-control weakening occurred; frozen `e6a4316` untouched; all gates remain OPEN.
