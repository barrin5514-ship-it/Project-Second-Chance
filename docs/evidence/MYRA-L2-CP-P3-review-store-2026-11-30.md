# MYRA-L2 CP-P3 — append-only encrypted review store

Date: 2026-11-30. Branch `feature/myra-l2-persistence`, base CP-P2 fix `f46016b`. Builder: DeepSeek. Status: implementation checkpoint; independent verification pending; CP-P2 containment acceptance remains blocked.

## Scope

- Append-only encrypted review revisions for extraction fields.
- Optimistic `expectedDataVersion` check; extraction data_version increments exactly once per review in the same transaction.
- Revision numbers contiguous from 2; encrypted review payload with extraction AAD including fieldId/revision.
- Confirm/correct/unknown/revert actions; correction values require 1..1,000 well-formed characters, no Unicode-whitespace-only, bidi, C0/C1, PUA, U+FFFD.
- Closed field-id allowlist and key enum; per-field 50 / per-extraction 2,000 limits.
- Owner/case/document/extraction authorization; foreign access returns not-found/null.
- No plaintext correction values in SQLite.

## TDD evidence

1. Review-store tests added before implementation against throwing stubs; RED **5/5 failed**.
2. Implemented store; GREEN **5/5**; typecheck PASS.
3. Tests cover encryption, version conflict/no-write, malformed values/field IDs, foreign authorization and confirm/unknown/revert states.

## Files

- `apps/server/src/private/extractionReviewStore.ts`
- `apps/server/src/private/extractionReviewStore.test.ts`

## Limits

- Not wired to API/router; CP-P4/CP-P5.
- CP-P2 full acceptance remains blocked by T-PS-6c; this checkpoint cannot be independently accepted until that is resolved.
- Native containment diagnostics remain preserved in `MYRA-L2-T-PS-6c-flake-2026-11-30.md` and the T-PS6C worktree.
- No real records/production keys; synthetic only.
