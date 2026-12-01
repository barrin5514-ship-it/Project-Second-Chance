# Independent re-review — C6 §19 review resolution (contract `0ee2156`, ADR/evidence `c2f5187`, 2026-11-30)

**Verdict: CHANGES_REQUIRED.** The resolution substantially addresses R1–R14, and the new normative §19.6–§19.14, T-U matrix, acceptance-document and ADR updates are materially better. Two remaining MEDIUM contradictions must be fixed before affected implementation can proceed under the owner's hold rule; several LOW/INFO cleanups and test gaps remain.

## Reviewer attribution and independence

- Reviewer: DeepSeek Harness subagent (`agent-1`), the same independent reviewer as the first C6 review. The reviewer did not author the contract, ADR, acceptance document or builder evidence.
- **Not Codex verification; not owner acceptance; not builder self-certification.** Owner-authorized independent failover review with explicit attribution. This review creates no gate or risk closure.
- Fresh-review target per owner/lead sequencing: contract `feature/myra-l2-persistence-contract` HEAD **`0ee2156818a15b54c168ef58c83bc8a4766e3563`** (parent `f9b6111`; files `docs/architecture/MYRA-L2-persistence-api-contract.md`, `docs/review/MYRA-L2-security-acceptance-2026-11-30.md`).
- Persistence counterpart: **`c2f5187ff4b52f83bde21922cda156d7c19a8da4`** (parent `a622d9e`; my first review record cherry-picked as `a622d9e`; files `docs/adr/0006-extraction-persistence.md`, `docs/evidence/MYRA-L2-C6-contract-review-resolution-2026-11-30.md`).

## Method, source confirmation and limitations

- Read-only review: contract worktree HEAD equals `0ee2156`, clean, `git diff --check` clean; contract diff is two files (+99/−14) — exactly the contract and the security-acceptance document; ADR/evidence commit is two files (+37/−5); no product code, schema or tests changed.
- Targets were unchanged throughout the review (hashes re-checked after reading). Previous pins verified: `0ee2156` parent is `f9b6111`; `c2f5187` parent is `a622d9e`; `a622d9e` is the cherry-pick of my first review record `b4a5a090`.
- Independent publication-content scan of all four changed files (repository `scanText` over `git show` content, no files written into the repository) returned **no prohibited-content findings**. This mitigates the builder-recorded limitation that the dependency-less contract worktree cannot run the publication scripts.
- No behavioral tests were run (document review; affected implementation is held). No heavyweight workload.
- Limitation: the builder states the contract review-target commit was amended locally before this review (EOF whitespace); only the final `0ee2156` object is reviewable, so no independent content comparison against the superseded draft hash is possible. The §19.14 provenance wording about this is itself a finding (C6).

## Resolution verification matrix (verify, not trust)

| Finding | Status | Evidence |
|---|---|---|
| R1 unconditional version deletion | **RESOLVED** | §5.3 finalize text + supersession paragraph (contract L193, L195); §5.5 L207; §5.7 L218–L219 defer ready-binding version deletion to §19 and add startup inspection/sweep; §19.6 pending-notice 409 gate L740–L742; supersession list L697 includes §5.3/§9.4. |
| R2 warning/deletion-date schema | **RESOLVED** (minor inline gap → C5) | §19.7 normative `upgrade` object L744–L760; latest includes `upgrade` L758; 409 body L759; §6.1 error-body allowance L233; acceptance A20 L25 and T-U-1/T-U-3. |
| R3 30-day enforcement | **MOSTLY RESOLVED** (failure-mode claim → C2) | §19.8 storage/sweeps/fail-closed/inactive/crash L762–L768; A21 acceptance L737; T-U-5/T-U-6 L466–L467. |
| R4 silent destructive re-extraction | **RESOLVED** (stale §19.1 sentence → C3) | §19.6 gate L742 (before claim/engine; retry cannot bypass; failed extraction deletes nothing); T-U-2 L463. |
| R5 ack API conflicts | **RESOLVED in new §19.9, but stale §19.3 → C1** | §19.9 normative L770–L778; A20 L25; T-U-3/T-U-4 L464–L465. |
| R6 global parser/CP-P8 inventory | **RESOLVED for ack**; pre-existing extract-POST contradiction remains (C8) | §6.1 ack bypass matcher L228; CP-P8 file inventory L502; T-U-4 L465. |
| R7 model/invariants/restart | **RESOLVED** | §19.8 storage columns L764; §19.10 invariants L780–L786; T-U-5/T-U-7 L466, L468. |
| R8 acceptance sync/gates | **RESOLVED** (minor sync → C7) | T-U-1..T-U-8 L462–L469; acceptance document A10 L18 and A20–A22 L25–L27; §14 L513–L514; §18 retained gates L693. |
| R9 CP ownership/inventory | **RESOLVED** | §19.11 L788–L793; CP-P7 L501, CP-P8 L502, CP-P9 L503, CP-P10 L504. |
| R10 cross-branch traceability | **RESOLVED** | ADR L3 pins `0ee2156` and states the contract branch is not merged; ADR L95 replaces the stale CP-P6 interpretation; §19.11 traceability L793. |
| R11–R14 low findings | **MOSTLY RESOLVED** | §19.14 L803–L807 (BOM/EOF provenance wording → C6); T-U-6/A21 no-charge/inactive; §19.13 L799–L801 + A22 L27 CP-P10 warning; T-U-8 L469 C6-8 verification. |

## Remaining findings

### C1 — MEDIUM (blocking) — stale §19.3 directly contradicts the new normative §19.9
`docs/architecture/MYRA-L2-persistence-api-contract.md`:
- §19.3 L721 still says the ack response is **`204 No Content`**, while §19.9 L776 and A20 (acceptance doc L25) / T-U-3 (L464) require **`200` JSON** `{accountId, caseId, documentId, acknowledged:true, deletionAt}`.
- §19.3 L718 says "Uniform 404 for foreign/malformed/non-ready resources", while §19.9 L774 places 401/403/upgrade-inactive-503/429/415/413/400 before a "uniform 404 after valid input" lookup.
- §19.3 L719 says "closed `{}` only", while §19.9 L774 accepts an **empty body or `{}`**.
- §19.3 L718 auth wording ("active extraction configuration") does not state the inactive 503 that §19.9 L774 defines.
Both paragraphs are inside the same binding §19, so implementers/tests have two normative answers. Required: rewrite §19.3 to be a pointer to §19.9 (or merge/delete the stale paragraph) so the ack response, body, and precedence have one source of truth; re-run the contract consistency check. No behavioral test can resolve a contract-level ambiguity.

### C2 — MEDIUM (blocking) — persistent sweep/DB failure can exceed the 30-day maximum without a stated limitation
§19.8 L766 defines fail-closed behavior (capability degraded, new starts refused, nothing outdated served) and says this "prevents silently unbounded retention", but it does not state that during a persistent storage/counter failure the **deletion deadline cannot be met**, so retained encrypted outdated data can remain beyond the owner's 30-day maximum. A21 L737 nevertheless claims "30-day maximum retention … is enforced"; T-U-6 L467 tests fail-closed but records no retention-bound limitation. Required: add an explicit limitation (in §19.8/§19.14 and A21) that while storage/counter recovery is unavailable the 30-day deletion deadline cannot be completed, the data remains encrypted and never served, capability is degraded and disclosed, deletion completes on recovery, and no maximum-retention claim is made for the failure window; add it to the T-U-6 acceptance record. This is an owner-decision (C6-2) honesty requirement, not a weakening: no new start is allowed and no data is served meanwhile.

### C3 — LOW — stale "re-extraction authorizes early destruction" sentence
§19.1 L704 says early destructive reprocessing "requires the explicit local action of re-extraction or the acknowledgement", but §19.6 L742 now rejects re-extraction (409) until acknowledgement/expiry. Only acknowledgement (or expiry) can authorize early destruction; re-extraction is the normal post-acknowledgement flow. Align §19.1 wording.

### C4 — LOW — `deletionAt` nullability contradiction
§6.1 L232 says the ack body's `deletionAt` is "the destroyed notice set's disclosed expiry instant **or null after acknowledgement**", while §19.9 L776, A20 acceptance L25 and T-U-3 L464 require `deletionAt` from destroyed notices (and an acknowledgement always requires ≥1 pending notice at lookup). Remove the null option or define the no-notice case (which returns 404, not 200).

### C5 — LOW — inline response/error tables not cross-referenced despite supersession
§6.5 L265 still defines latest 200 as `{accountId, caseId, documentId, extraction…}` without the optional §19.7 `upgrade`; §6.8 L298–L320 has no ack row, no `409 upgrade-acknowledgement-required`, and no degraded-sweep rows. §19 L697 supersedes these, but the inline normative tables should either be updated or explicitly point to §19.7/§19.9 so readers/implementers do not follow stale shapes.

### C6 — LOW — §19.14 provenance/history statement is imprecise
§19.14 L805 states "Git history is append-only in the reviewer/owner-visible sense: no force-push or history rewrite occurred", while the builder disclosed that the review-target commit `0ee2156` was amended locally before this review (EOF whitespace; the commit object/hash changed). No push or published-history rewrite occurred, but the wording should say precisely that an unpushed pre-review draft was amended before review, the reviewed hash is pinned, and no pushed/owner-visible history was rewritten; clarify the `f9b6111` vs `0ee2156` amendment sentence as well.

### C7 — LOW — remaining acceptance/test sync gaps
- §19.8 L765: timer "configurable, no more than 60 minutes" lacks an enforcement/clamp/validation test (a higher configured value would silently widen the bounded overshoot).
- §19.9 L774 places the ack rate limiter before path/body parsing; F-07 L682 says the PATCH/manual limiter "counts accepted mutation requests after auth and route-local parsing". Define whether invalid ack requests consume the shared budget and test it.
- Acceptance document A20 L25 says "foreign/malformed/non-ready/no-notice → identical 404" without contract T-U-4's "after valid input" qualifier (L465); sync the wording.
- CP-P10 table row L504 still references "§10.4 and §7.2" but not §19.13/A22; CP-P7 row L501 does not mention the startup retention sweep/inactive-mode behavior that §19.11 L790 assigns to CP-P7; §14 L513 ("CP-P8 and CP-P9 follow CP-P7") vs §18 L693 ("CP-P7, CP-P8 and CP-P9 follow in that order") differ on whether P9 must follow P8 sequentially.

### C8 — INFO (pre-existing, not introduced by §19) — F-06 vs §6.1 extract-POST parser contradiction
F-06 L603–L605 requires bypassing the global body parser "for every extraction mutation route, including POST", while §6.1 L228 says "Other extraction routes keep the global 1 KiB parser". The resolution correctly adds the CP-P8 ack bypass but does not resolve this pre-existing extract-POST contradiction, which A07/A08 depend on. Not blocking this §19 amendment; recommend a separately tracked contract correction before relying on A07/A08 ordering claims.

### C9 — INFO — bounded overshoot is an owner-facing operational deviation
The documented ≤ configured sweep interval overshoot (default 60 minutes, §19.8 L765; A21 L737) is a reasonable operational bound but technically extends the owner's "maximum 30 days". It is documented in the contract; keep it visible in the owner-facing acceptance/register summary rather than presenting the bound as exact.

### C10 — INFO — "advance notice" delivery semantics
The contract defines advance notice as a persistent warning/deletion date while a notice exists (A10/A21/T-U-1/T-U-5). It does not promise notification if the user never visits before expiry; state that limitation explicitly (or define the required delivery behavior) so the acceptance claim is testable and honest.

## Missing tests remaining

- **Persistent sweep/storage failure (C2):** record the actual retention behavior while deletion is impossible (encrypted/never served/degraded/disclosed), recovery completes deletion, and no maximum-retention claim is made for the failure window.
- **Timer configuration (C7):** configured interval >60 minutes is rejected or clamped, and the bounded overshoot is verified against the effective interval.
- **Ack limiter counting/order (C7):** invalid/malformed ack requests are counted (or explicitly not counted) consistently with F-07/PATCH semantics; 429 boundary test covers the shared PATCH/manual budget.
- **Acceptance-document sync (C7):** A20's 404 wording includes "after valid input"; T-U/T-A route counts include the ack route; CP-P10/§19.13 cross-reference exists.
- **Optional (C8):** if the pre-existing F-06 extract-POST parser contradiction is corrected, add the corresponding unauthenticated-malformed-body ordering test for POST extract.
- No new behavioral test is required for C1 (contract-text contradiction); C3–C6 are documentation corrections.

## Verdict and disposition

**CHANGES_REQUIRED** because of MEDIUM findings C1 and C2. R1–R14 are otherwise substantially resolved; no new HIGH issue was found, and the new normative §19.6–§19.14, T-U-1..T-U-8, acceptance A10/A20–A22 and ADR pinning are accepted as direction-correct but not yet final. Under the owner/lead hold rule, affected CP-P7/CP-P8 implementation remains **held**. After the minimal contract amendment (C1 stale-§19.3 reconciliation, C2 failure-mode limitation + acceptance note, plus the LOW cleanups), a fresh independent review of the exact new contract commit is required; the reviewer remains available and the author must not self-review. No gate or risk is closed; no push, merge, deployment, real data or provider transmission occurred.

## Limitations

- Contract and ADR/acceptance live on different branches; this review is pinned to `0ee2156` (contract) and `c2f5187` (persistence docs) and does not review implementation.
- The builder's pre-review local amendment of the reviewed commit cannot be independently compared to its superseded draft.
- Contract-worktree publication scripts are unavailable; changed-file content was independently scanned (clean), but path-set checks were not run in the contract branch.
- Only documentation was inspected; no behavioral execution or implementation inspection was in scope. Codex exact-commit verification remains OPEN; this is owner-authorized failover independent review only.
