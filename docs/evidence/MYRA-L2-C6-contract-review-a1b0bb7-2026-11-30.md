# Independent contract review — corrected C6 §19 contract `a1b0bb7` (2026-11-30)

**Verdict: CHANGES_REQUIRED.** C1 (duplicate acknowledgement norms) is resolved. C2 is only partially resolved: the storage-failure limitation text now exists, but it still mis-characterizes fail-closed retention as bounded, and the ≤60-minute sweep overshoot is incorporated into normative acceptance **without the owner disposition that the owner explicitly requires before acceptance**. Several LOW synchronization items also remain.

## Reviewer attribution and independence

- Reviewer: DeepSeek Harness subagent (`agent-1`), the same independent contract reviewer; the reviewer did not author the contract, ADR, acceptance or resolution record. Owner-authorized independent review; **not Codex verification, not owner acceptance, not builder self-certification.** No gate or risk closure.
- **Codex availability retried at this checkpoint (owner directive item 5):** `codex --version` = `codex-cli 0.166.0`; `codex login status` = "Logged in using ChatGPT"; a harmless non-interactive `codex exec --skip-git-repo-check --ephemeral --json -s read-only` returned the requested JSON with exit 0. Codex is **operational**; the earlier unavailability assumption must not be treated as credit exhaustion. Codex was assigned an independent review of this exact contract correction (below) and is available for further outstanding exact-commit verification.
- Review targets:
  - Contract **`a1b0bb7d203ce69c3da41ad5c35f94770de77740`** (parent `0ee2156`; contract branch `feature/myra-l2-persistence-contract`; files `docs/architecture/MYRA-L2-persistence-api-contract.md` (805 lines), `docs/review/MYRA-L2-security-acceptance-2026-11-30.md`).
  - Persistence ADR/evidence **`11910b9d04aef705b1c23daee2c7dd0ccf662ac1`** (parent `43e13bb`; files `docs/adr/0006-extraction-persistence.md`, `docs/evidence/MYRA-L2-C6-contract-rereview-resolution-2026-11-30.md`; `+33/−3`). My previous re-review is cherry-picked as `43e13bb`.

## Method, integrity and limitations

- Read-only review; contract worktree HEAD `a1b0bb7`, clean, `git diff --check` clean; targets stable throughout; diff scope is exactly the contract, acceptance doc, ADR and resolution record (no product code/schema/tests).
- Independent publication-content scan of all four changed files (repository `scanText` over `git show` content) returned no prohibited-content findings; the contract worktree still cannot run the publication scripts (dependency-less), recorded as a limitation.
- No behavioral tests were run (document review; affected implementation is held). No heavyweight workload.
- Limited by the builder's disclosed pre-review local amendment provenance and by the contract branch not being present in the persistence worktree; review pinned to `a1b0bb7`/`11910b9`.
- **Codex independent review (assigned, owner item 5):** operational Codex reviewed the same two commits read-only (exit 0, 3 min 10 s) and returned **CHANGES_REQUIRED**, with two MEDIUM findings (a) the ≤60-minute overshoot lacks an explicit owner-disposition gate and (b) the fail-closed paragraph still implies bounded retention during storage unavailability, plus LOW acceptance-sync/CP-P9-ordering/ADR-stale-target findings. Its evidence is preserved outside the repository; this reviewer independently reached the same two MEDIUM issues.

## Verification of the builder's claimed resolutions

| Item | Result | Evidence |
|---|---|---|
| C1 — duplicate acknowledgement norms | **RESOLVED** | §19.3 is now only an owner-intent pointer to §19.9 (contract L717–L719). §19.9 is the single normative route (L767–L775: 200 JSON, empty-or-`{}` body, F-11 precedence, limiter after parsing, 429/503, single-winner concurrency). §6.1 `deletionAt` never null and 200 JSON (L232); contract A20 (L733) and T-U-3 (L466) agree; §19.1 re-extraction wording corrected (L706); §6.5/§6.8 cross-reference the warning/409/ack set. |
| C2 — storage-failure limitation | **PARTIALLY RESOLVED (2 MEDIUM remain: F1/F2)** | Limitation language added: §19.8 L763, §19.14 L803(b), A21 L734, T-U-6 L469 (data encrypted/never served, degraded/disclosed, deletion on recovery, no maximum claim in the window); timer >60 rejection/clamp added (L762). But F1 (owner disposition) and F2 (bounded-retention contradiction) remain. |
| C3 — re-extraction/acknowledgement wording | **RESOLVED** | §19.1 L706 requires prior acknowledgement (409 gate) before re-extraction. |
| C4 — `deletionAt` nullability | **RESOLVED** | §6.1 L232 states never null; no-notice is uniform 404. |
| C5 — §6.5/§6.8 cross-refs | **RESOLVED** | §6.5 adds the §19.7 `upgrade` reference; §6.8 adds the §19.9/§19.7 override note. |
| C6 — provenance/history wording | **RESOLVED** | §19.14 L802 accurately distinguishes the earlier local pre-review amendment, the reviewed `0ee2156` and no remote force-push/rewrite/merge/rebase. |
| C7 — timer clamp, limiter order, acceptance sync, CP cross-refs | **MOSTLY RESOLVED (LOW remnants L1/L4/L5)** | Timer >60 rejected/clamped with test (L762/A21 L26/T-U-6 L469); ack limiter counted after parsing (L771); evidence limitations recorded. Remaining: acceptance-doc A20/A10 sync (L1), CP-P10/CP-P7 row cross-refs (L4), §6.1 generic limiter-order note (L5). |
| C8 — F-06 extract-POST parser contradiction | **RESOLVED** | §6.1 L228 now requires all extraction mutation routes (POST extract/PATCH/ack) to bypass the global parser and parse locally after Host/Auth/Origin/CSRF/activation, consistent with F-06. |
| C9 — ≤60-minute overshoot | **NOT ACCEPTABLE UNTIL OWNER DISPOSITION (F1)** | Recorded as "owner-facing deviation" (§19.8 L762, §19.14 L803(a), A21 L734, T-U-6 L469), but it is incorporated as normative acceptance without explicit owner approval; the owner decision C6-2 states a 30-day maximum, and the owner expressly required escalation of this deviation before acceptance. |
| C10 — advance-notice delivery limitation | **RESOLVED** | §19.14 L803(c) limits advance notice to the authenticated UI/API while a notice exists; no external notification channel claimed. |

## Findings

### F1 — MEDIUM (blocking until owner decision) — ≤60-minute sweep overshoot is normatively accepted without owner disposition
Contract §19.8 L762 and §19.14 L803(a) call the overshoot an "owner-facing deviation", and A21 L734 / T-U-6 L469 incorporate it into acceptance, but nothing marks it as **proposed and pending owner approval**, and no owner approval exists. Owner decision C6-2 requires "maximum 30 days" retention; the owner's correction directive requires escalation of this deviation before accepting it. Required: (a) mark the ≤60-minute overshoot explicitly as **proposed, not approved**, and hold retention/implementation acceptance until the owner either approves the deviation or selects deadline-compliant behavior; (b) synchronize contract §19.8/§19.14/A21/T-U-6, the acceptance document, ADR and resolution evidence; (c) do not describe the contract as satisfying the owner's 30-day maximum until that decision exists.

### F2 — MEDIUM (blocking) — fail-closed retention is still described as bounded during an unbounded storage failure
Contract §19.8 L763 says fail-closed "prevents silently unbounded retention while storage is unavailable" and calls the result "a bounded availability limitation", while also stating the 30-day maximum is not claimed in that window. An indefinitely unavailable store has **no bounded deletion recovery time**; undestroyed retention can remain unbounded until recovery. This contradicts the same paragraph, A21 L734 and §19.14 L803(b), and is a retention-claim honesty defect under owner C6-2 and the owner's item-2 instruction. Required: state plainly that fail-closed prevents serving outdated data and discloses degradation, while undestroyed retention may remain **unbounded until recovery**; remove/replace the "bounded availability limitation" characterization; qualify the timer-overshoot statement as applying only when sweeps succeed; keep deletion-on-recovery and no-physical-erasure claims intact.

### L1 — LOW — acceptance-document sync remains incomplete
`docs/review/MYRA-L2-security-acceptance-2026-11-30.md:25` (A20) still says "closed `{}` body" although §19.9 L774 accepts **empty or `{}`**, and still lists foreign/malformed/non-ready/no-notice 404 without the "after valid input" qualification. `:18` (A10) states "retained encrypted at most 30 days" without cross-referencing A21's storage-failure exception or the pending owner disposition. Sync the acceptance document with contract §19.9/§19.8/A21.

### L2 — LOW — CP-P9 ordering not established as claimed
§19.4 L727 only says CP-P9 "follows CP-P7"; §19.11 L785–L790 does not order P9 after P8, while §18 L695 states P7→P8→P9. The resolution evidence (`MYRA-L2-C6-contract-rereview-resolution-2026-11-30.md:17`) claims §19.4/§19.11 establish P9 after P8 — that overstates the text. Make §19.4 explicitly require CP-P8 before CP-P9 and correct the evidence via a dated amendment.

### L3 — LOW — ADR review-target staleness
`docs/adr/0006-extraction-persistence.md:97` still says implementation is held until a fresh review of contract `0ee2156` resolves findings, while `:96` correctly requires the fresh review of `a1b0bb7` (and `0ee2156`'s review already returned CHANGES_REQUIRED). Add a dated clarification identifying `a1b0bb7` or its corrective successor as the current review target; preserve history.

### L4 — LOW — cross-references not fully applied
CP-P10 row (`contract L506`) still references "§10.4 and §7.2" but not §19.13/A22; CP-P7 row (`L503`) does not mention the startup retention sweep/inactive-mode obligations assigned to CP-P7 at §19.11 L787. Add the cross-references.

### L5 — LOW — §6.1 generic limiter order remains in tension with F-07/§19.9
§6.1 L227 still lists the rate limiter before content-type/length/parse for all mutation routes; §19.9 L771 states the ack order overrides §6.1's generic position "for PATCH/manual/ack per F-07", while §18 F-07 says the PATCH/manual limiter counts accepted requests after auth and route-local parsing. Make the §6.1 exception/cross-reference explicit (or scope the §19.9 override statement) so PATCH/POST extract implementers have one limiter-order rule.

## Remaining missing tests / follow-ups

- Contract/acceptance/ADR text: owner disposition of the ≤60-minute overshoot (F1) and storage-failure unbounded-retention wording (F2); acceptance-document sync (L1); CP-P9 order (L2); ADR review target (L3); CP-P10/CP-P7 cross-refs (L4); §6.1 limiter-order note (L5).
- Prospective behavioral tests already carried into CP-P6/CP-P8 remain unimplemented and must be written RED-first: T-U-1..T-U-8, including timer >60 rejection/clamp, ack limiter counting, ack 401/403/415/413/400/404/429/503 ordering and concurrency, DB-failure rollback, injected-clock expiry/restart/no-extension, multi-notice and ack/expiry races, invariant repair, persistent storage-failure retention behavior, warning/409 behavior, no engine/provider/paid side effects, C6-8 independent verification and CP-P10 UI warning.
- **Owner decision required (escalation):** approve a documented bounded sweep overshoot (≤60 minutes) as a deviation from the maximum-30-day policy, or require deadline-compliant behavior (e.g., sweep scheduling that does not add an acceptance-time overshoot). Until that decision, the contract cannot be approved as satisfying C6-2.

## Verdict and disposition

**CHANGES_REQUIRED** because of MEDIUM findings F1 (owner-disposition gate for the ≤60-minute overshoot) and F2 (unbounded storage-failure retention described as bounded). C1 and the C3–C10 items are otherwise resolved, and the corrected contract is materially sound. Under the owner/lead hold rule, affected CP-P7/P8 implementation remains **held**. Next: builder corrects F1/F2 and LOW items; owner decides the overshoot; then a fresh independent review of the exact new contract commit is required (author must not self-review). Codex is now operational and available for independent exact-commit verification; it independently returned CHANGES_REQUIRED on this same target. No gate or risk was closed; no push, merge, deployment, real data, provider transmission or security-control weakening occurred. Frozen `e6a4316` untouched.

## Limitations

- Documentation-only review; application behavior and security controls were not executed or verified here.
- Codex's independent review did not run the publication scripts (same dependency-less contract-worktree limitation); this reviewer's independent content scan of the changed files was clean, but path-set checks were not run in the contract branch.
- The builder's pre-review local amendment provenance is recorded but not independently reconstructable.
- Exact-commit Codex verification of the application checkpoints remains OPEN; this review is not Codex verification or owner acceptance.
