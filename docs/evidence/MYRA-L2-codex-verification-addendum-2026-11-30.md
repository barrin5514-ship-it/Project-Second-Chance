# MYRA-L2 independent verification addendum — Codex on `d7a7ad4` (2026-11-30)

This addendum preserves the independent Codex verification result for the CP-P2/CP-P3 checkpoint `d7a7ad4c3d5e4fa7bad576f855013408da783e40` and the corrections it triggered. It does not overwrite earlier builder evidence.

## Verifier and environment

- Codex (independent CLI verifier), detached local clone without hardlinks, exact HEAD confirmed, clean initial tree, no source changes authored, no install (existing dependency junction).
- Windows x64, Node 26.13.0, npm 11.20.0, Vitest 4.1.12, TypeScript 5.7.2.
- Verdict returned: **BLOCKED / CHANGES_REQUIRED**, not PASS. The verifier's execution helper rejected new processes after the maintained run (`orchestrator_helper_exit_nonzero`), so the API suite, final cleanup and final Git-status checks could not run. Its clone directory name did not end in `ProjectSecondChance`, which fails the existing checkout-layout assertion in `config.test.ts`; that failure is environmental, not an application defect.

## Results preserved

| Check | Result | Notes |
|---|---|---|
| Crypto/migration/store/review targeted | 36/36 pass (expected 35) | `--configLoader runner` used because the junction blocked Vite temp config |
| T-PS-6c focused stress | 10/10 invocations pass | |
| Native containment/engine focused | 78/82; 4 failures | Image-only/malformed PDF, T-B4-2 exactly 5 MiB, T-B4-1 50 pages, T-C-9 valid-launcher recovery returned `failed`/`timeout-walk`; did not recur in its full run; host-timing contribution unproven |
| Typecheck | PASS | |
| Full maintained | 993/995 in 645 s | Failures: checkout-layout assertion (clone name) and T-PS-5 at 8857 ms (measurements 7851 / 7997 / 8857 ms vs 8000 ms budget) |
| API | BLOCKED before start | execution helper |
| Build/browser/publication/recovery | not claimed | |

The T-PS-5 marginal timing failure and the four focused engine failures remain unresolved independent evidence. They are host-load-sensitive; the same focused engine area passed in this session's separate runs. They are not closed by this addendum.

## Substantive findings and corrections

1. **Missing contract document-cascade.** Direct deletion of a document row raised `SQLITE_CONSTRAINT_FOREIGNKEY`; `foreign_key_list` reported `NO ACTION`. The contract requires `private_documents_identity` plus the composite document foreign key with `ON DELETE CASCADE` (§3.1, T-M-2). Corrected in CP-P4: both extraction and review tables now carry the composite cascade; the unique index is created first; a database that recorded version 2 with the old cascade-less definition now fails closed instead of being silently accepted.
2. **Incomplete encrypted review payload.** Reviews omitted the contract `original` provenance, `previousRevision` and `reviewedAt` (§8.2). Corrected in CP-P4: the payload is now the closed `psc-ext-review/1` shape with immutable original provenance, per-field revision chain, review time and the contract `mark-unknown` action name; reads, appends and replay continuity authenticate it; a key-holder-forged original or chain is rejected by regression tests.
3. **Missing version-1 migration prerequisite.** An empty `schema_migrations` table advanced to version 2. Corrected in CP-P4: the migration requires the version-1 base row and verifies the expected cascade/index shape when version 2 is already recorded.

## Effect on checkpoint status

- CP-P2/CP-P3 implementation checkpoint `d7a7ad4` is **not independently accepted**. Its earlier builder-local PASS claims remain historical and cannot be promoted.
- The corrections are carried in the CP-P4 checkpoint containing this file. They require a fresh exact-commit independent verification; this addendum is not that verification.
- No push, merge, deployment, publication, owner-runtime access, real records or provider transmission occurred.
