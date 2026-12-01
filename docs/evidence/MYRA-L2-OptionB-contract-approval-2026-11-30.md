# Option B contract approval — fresh Codex exact-pair re-review PASS (2026-11-30)

Status: the owner Option B deadline-compliant retention **contract/ADR/acceptance synchronization is independently approved by a fresh Codex exact-pair re-review**. Per the owner's sequencing, the implementation hold on affected CP-P6 retention/acknowledgement re-derivation and CP-P7/CP-P8 may be released. This is **contract-review approval only**: it is not owner acceptance, implementation verification, merge approval, security certification or publication approval. All application, security, publication and owner-acceptance gates remain OPEN.

## Reviewer attribution and independence

- **Primary independent reviewer: Codex** (owner-assigned), fresh read-only `codex exec --skip-git-repo-check --ephemeral --json -s read-only` on the exact committed objects: exit 0, **2m13s**, JSON verdict **PASS**, findings `[]`. Codex remains operational (codex-cli 0.166.0, logged-in). Evidence preserved outside the repository (log SHA-256 `b047d2deac9095e7b4b726be0ffcf23e196bf0c845ed2a192d82d79c7492beb2`, 398,384 bytes).
- **Not owner acceptance, not merge/security/publication approval; no self-review.** The author did not certify.
- Cross-check: independent verifier (`agent-1`) inspected the same exact commits and confirms F1/F2 closure, the contract-unchanged state, and the absence of product-code changes.

## Exact approved pair

| Artifact | Commit | Parent | Scope |
|---|---|---|---|
| Contract | **`dc09128b568ca8d56084a330bd32720183b11926`** (unchanged) | `3f8ba51ce3d15b25394ebf5d82a3369568fa895d` | Option B deadline-compliant contract + acceptance; branch exactly matches the reviewed target (`git diff --exit-code dc09128 feature/myra-l2-persistence-contract` exit 0) |
| Persistence docs | **`1cfc46b1cb0c5e73d68dd49e40d6bbdc1aba2009`** | `281272f07d67d5965042c9b872016c42722c2692` | ADR-0006 L96 historical correction + Option B evidence dated append-only amendment; +12/−1, two docs files; no product code |

Independent publication-content scan of the four changed/current files (repository `scanText`) found no prohibited content.

## Findings closed (Codex PASS)

- **F1 CLOSED — ADR-0006 historical accuracy.** ADR `L96` now accurately distinguishes: `a1b0bb7` attempted C1/C2/LOW corrections; the preserved independent review of `a1b0bb7` (record `eeaf4ff`, cherry-picked `8d8a25c`) found C2 only partially resolved with the bounded-retention contradiction open plus F1/F2; `5f6caf7` marked the overshoot as pending owner disposition; the owner Option B decision superseded that model; the deadline-compliant/indefinite-failure correction was ultimately `3f8ba51` corrected by `dc09128`. Current status/targets at `L3`/`L95`/`L97` remain correct; stale pending-overshoot claims are no longer presented as current.
- **F2 CLOSED — evidence provenance/append-only treatment.** The Option B evidence (`L37–L46`) preserves the original pre-correction blanket L1–L5 claim as explicit historical text, names the pre-correction snapshot `10b52d5` (parent `972c202`) and the actual ADR correction commit `281272f`, distinguishes L1/L2/L4/L5's earlier resolution from L3's later correction, records the prior `a318c51` finding, and corrects the earlier "subsequent dated ADR amendment" provenance without silently rewriting history.
- **F3 already closed** in the prior re-review: contract CP-P8 row and inactive-feature clause use per-notice deadline scheduling/inactive-mode startup overdue deletion; periodic reconciliation only a backstop that cannot defer/relax/replace the deadline; no planned allowance remains.
- **Option B contract semantics unchanged/consistent:** deadline-compliant per-notice scheduling, no planned 60-minute allowance, expired rows filtered/unserved immediately even while physical deletion is in flight, restart/reschedule/shutdown, indefinite storage-failure disclosure with encrypted/inaccessible/never-served/Myra-context-excluded data, capability degraded/disclosed, overdue deletion on recovery, no maximum-retention/bounded-recovery claim, no physical-erasure claim; T-U-5/T-U-6, A10/A20/A21, CP-P8-before-CP-P9 and the CP-P8 fresh-Codex-review gate are preserved. No new material contradiction and no behavior change.

## Disposition and scope of approval

- **Released:** the hold on affected CP-P6 retention/acknowledgement re-derivation and CP-P7/CP-P8 implementation may be lifted under lead sequencing.
- **Not released/closed:** implementation-level Codex exact-commit verification, security controls, publication, integration, owner acceptance and merge remain OPEN. No push/merge/deployment/real data/provider transmission is authorized.
- **Implementation discipline:** prospective RED→GREEN→REFACTOR for every behavior change (owner C6-8 Option C; no retroactive TDD claims), independent behavioral verification of affected functionality, one heavyweight test workload at a time, isolated worktrees/single-writer ownership, and no weakening of the approved deadline/storage-failure/acknowledgement controls. The prospective T-U-1..T-U-8, CP-P6 independent behavioral verification and CP-P10 UI warning remain implementation gates.
- The separate lead-owned Codex verification of dashboard `acd3740` returned CHANGES_REQUIRED (first full suite 1147/1148 under host contention; provenance/T-PS-6c/typecheck/build/publication/secrets PASS); that dashboard stability gate remains OPEN and is not conflated with this contract approval. Frozen `e6a4316` remains untouched.

## Next checkpoints

1. CP-P6 retention/acknowledgement re-derivation with prospective RED against the reviewed contract.
2. CP-P7 production wiring/startup reconcile/overdue deletion/lock/real-engine integration.
3. CP-P8 deadline scheduler + acknowledgement + warning/extract 409 with injected-clock/timer and storage-failure tests.
4. CP-P9 manual assertions (preserved); CP-P10 later UI warning.
5. Independent exact-commit Codex verification per checkpoint; owner gates remain separate.
