# MYRA-L2 CP-P2 — extraction store core

Date: 2026-11-30. Branch `feature/myra-l2-persistence`, base CP-P1 `97526de`. Builder: DeepSeek. Status: implementation checkpoint; independent verification pending.

## Scope

- Encrypted extraction payload persistence with extraction-key AAD.
- Attempt claim table (`private_extraction_processing`) with one active claim per owner/document; duplicate claim → busy; existing current result → replay.
- Finalization CAS: deletes the matching attempt claim and inserts the encrypted extraction row in one transaction.
- Closed stored outcome validation for child outcomes and the parent `timeout/wall` retryable failure.
- Read-time row/payload status/retryable/document-checksum/extractor-version/HMAC binding consistency checks; mismatch → generic integrity failure.
- Purge of extraction/review/manual/invalidation/processing derived rows for one document.
- Startup reconciliation removes processing claims.
- No plaintext page text in SQLite.

## TDD evidence

1. Tests added first with throwing stubs; RED **5/5 failed** (`extraction-store-not-implemented`).
2. Implemented store; GREEN **5/5** plus typecheck PASS.
3. Tests cover ready payload, no plaintext, busy/replay, parent timeout/retryability, tampered row status, purge/authorization, replay.

## Files

- `apps/server/src/private/extractionStore.ts`
- `apps/server/src/private/extractionStore.test.ts`

## Known limits / next

- Not wired into `privateStore` deletion/initialization or API; CP-P4/CP-P7.
- `purgeDocument` currently requires a ready owned document; deletion integration must call it before marking deleting (CP-P4).
- Reviews/manual assertions are schema-only; CP-P3/CP-P9.
- No production keys/records, no API/browser integration; independent exact-commit review pending.
