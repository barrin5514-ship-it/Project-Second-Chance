# MYRA-L2 — third C6 contract review (a1b0bb7) resolution and owner-decision escalation (2026-11-30)

Status: builder correction + owner-decision escalation. **Affected CP-P7/P8 implementation remains held.** This is not an independent review, not Codex verification and not owner acceptance.

## Review chain

- Contract `f9b6111` → correction `0ee2156` (R1–R14 resolution) → reviewed by `f796319`/`43e13bb` (CHANGES_REQUIRED C1/C2/LOW) → correction `a1b0bb7` → reviewed by `eeaf4ff`/`8d8a25c` (CHANGES_REQUIRED F1/F2/LOW).
- Reviewer agent-1 confirmed Codex is operational (`codex-cli 0.166.0`, logged in, harmless read-only exec exit 0) and Codex independently returned the same two medium issues plus LOW findings.
- Builder correction: contract **`5f6caf75ecd03c52bdd937d89d6630c7bae9071f`** (parent `a1b0bb7`), files `MYRA-L2-persistence-api-contract.md` and `MYRA-L2-security-acceptance-2026-11-30.md`.

## Resolution mapping

- **F1 (≤60-minute sweep overshoot is a genuine owner decision):** §19.8, §19.14, A21 and T-U-6 now mark the overshoot as **PROPOSED — PENDING OWNER DISPOSITION**; CP-P8 acceptance is blocked until the owner approves the deviation or requires a deadline-compliant design. This is the only genuine owner decision currently required for CP-P8.
- **F2 (unbounded retention during storage failure):** §19.8 no longer claims fail-closed sweeping bounds retention; it states undestroyed outdated data may remain unbounded until recovery while encrypted/never served, capability degraded/disclosed, deletion on recovery, and no maximum-retention or bounded-recovery claim. The timer-overshoot claim is qualified to successful sweeps. §19.14/A21/T-U-6 mirror this.
- **LOW:** §6.1 now overrides the generic limiter position for PATCH/manual/ack per F-07/§19.9; CP-P9 depends on CP-P8 and CP-P7/P8 ownership cross-references are explicit; acceptance A20 now records empty-or-`{}` body and valid-input precedence; A10 cross-references the permanent C6-8 TDD exception; ADR pins the corrected contract commit and owner-disposition hold.

## Owner decision required (F1)

Choose one:

1. **Approve the proposed bounded deviation:** outdated extraction data/corrections may be destroyed up to the configured sweep interval (default and maximum 60 minutes) after the disclosed 30-day deadline when sweeps succeed; during persistent storage/counter failure undestroyed retention may remain unbounded until recovery while encrypted/never served and capability is degraded/disclosed. CP-P8 acceptance records this as an approved deviation and tests it.
2. **Require deadline-compliant behaviour:** the design must destroy outdated data by the disclosed deadline without shutdown/read dependence (e.g. tighter scheduler or deadline-driven storage design); CP-P8 acceptance blocks until a compliant design is specified and reviewed.

Until the owner chooses, CP-P7 startup wiring and CP-P8 acknowledgement/retention implementation stay held; CP-P6 coverage depending on retention semantics stays re-derived; unaffected lanes continue.

## Missing tests carried forward (prospective RED)

All T-U-1..T-U-8, including timer >60 rejection/clamp, ack ordering/concurrency/rollback, injected-clock expiry/restart/races, storage-failure retention limitation, warning/409, no engine/provider/charge side effects, C6-8 independent behavioural verification and CP-P10 UI warning.

## Holds/limits

- Fresh independent review of `5f6caf7` after the owner disposition (Codex now operational should be primary; agent-1/Claude as cross-check). No self-review.
- Contract worktree has no installed dependencies, so its publication scripts cannot run there; the reviewer's independent publication-content scans of changed files mitigate, and the limitation remains recorded.
- Frozen dashboard checkpoint `e6a4316` and remediation commits `acd3740`/`cb5f548` untouched; all gates remain OPEN.
- No product code/schema/tests changed; no push, merge, deployment, real records, owner runtime or provider transmission occurred.
