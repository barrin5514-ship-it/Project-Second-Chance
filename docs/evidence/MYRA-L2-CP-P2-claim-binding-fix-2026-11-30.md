# CP-P2 correction — claim/document binding

Date: 2026-11-30. Branch `feature/myra-l2-persistence`, base CP-P2 `f58e416`.

## Finding

Codex independently reproduced PERSISTENCE-IV-01: finalize consumed a processing claim by `attempt_id` and `owner_id` only. A claim for document A could be used to finalize document B under the same owner; B was stored and A's claim disappeared.

## Correction

- Finalize now loads the claim and requires exact owner + document match before any storage work.
- Claim deletion includes document_id, so a mismatched context leaves the original claim intact and returns `not-claimed`.
- Regression test added: claim A, finalize C with A's attempt → not-claimed; A's claim remains; finalize A with the original attempt succeeds.

## Verification

- Targeted crypto/migration/store: **22/22** pass.
- Typecheck PASS.
- Exact-commit independent re-verification pending.
