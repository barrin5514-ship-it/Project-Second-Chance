# Accelerated Development Workflow (project supplement)

Date: 2026-11-29. Status: adopted by owner direction; supplemental to AGENTS.md and the existing BMAD/BGLAD process. It does not weaken security, TDD, independent testing/review or owner acceptance.

## Principles

1. **Parallel workstreams** only when contracts/dependencies permit; one writer per worktree/component; designated DeepSeek integration coordinator.
2. **Contract-first**: API, types, persistence, authorization, errors, ownership, encryption and provenance contracts are reviewed by Codex before dependent implementation.
3. **Risk-based verification**:
   - Level 1: every change — prospective behavioral RED/GREEN, targeted tests, typecheck, contract/security checks.
   - Level 2: completed increment — affected-component regression, dependency impact, independent targeted testing/review.
   - Level 3: integration/acceptance — full maintained/API/browser/session/mutation/security/publication/ancestry/coordinator/integrity/cleanup gates.
4. **Vertical-slice delivery**: prioritize one complete synthetic employment-notice journey before expanding breadth.
5. **Reuse-before-build**: inspect existing storage/crypto/PDF/auth libraries and prefer maintained, licensed local dependencies; no unauthorized services.
6. **Compact assignments**: task_id, objective, base checkpoint, dependencies, owned files, prohibited changes, acceptance criteria, verification level, builder/tester/reviewer, handoff, time budget, blockers.
7. **Automated deterministic gates**: reuse existing typecheck/test/audit/secret/publication/checkpoint/coordinator scripts; AI reasoning is for architecture, implementation, security analysis and defects.

## Coordination rules

- Preserve single-writer ownership; no competing schema migrations or shared-component edits.
- The builder must not certify its own work; tester and reviewer remain independent.
- Contract changes require impact analysis and independent review.
- Do not push, merge, deploy, publish, rewrite history, access owner runtime/real records, or activate external providers without separate authorization.
- After two unsuccessful approaches without new evidence, stop; at 30 minutes escalate and continue unrelated work.
- Persist checkpoints/evidence in the existing evidence locations; append-only history.
- Current resource envelope: ~16 GB RAM (recently ~3 GB free), limited CPU; default to one implementation writer and one full-suite workload at a time.

## Reference points

- `AGENTS.md`
- `docs/process/BMAD_STABLE_TDD.md`
- `docs/process/EVIDENCE_INTEGRITY.md`
- Existing BGLAD coordinator/checkpoint integrity scripts
