# MYRA-L2 CP-P1 — extraction crypto and schema migration

Date: 2026-11-30. Branch `feature/myra-l2-persistence`, base `49efbde` (CP-P0). Builder: DeepSeek. Status: implementation checkpoint; independent verification pending.

## Scope

- Extended `PrivateKeys` with purpose-separated `extractionKey` (`extraction-key-v1`) and `extractionIndexKey` (`extraction-index-key-v1`).
- Added canonical JSON-array extraction AAD binding kind, owner, case, document, extraction, record, revision, payload version, document checksum and extractor version.
- Added HMAC-SHA256 document binding over document id, authenticated checksum and extractor version.
- Added `migrateExtractionSchema` version 2: extraction payloads, append-only reviews, manual assertions, processing claims, rate windows, invalidation notices; additive, idempotent, foreign-keyed.
- Envelope kind `extraction` uses only the extraction key and never falls through to document keys.

## TDD evidence

1. Added behavior tests before implementation; deliberate wrong stubs produced **6 failures / 10 passes**:
   - keys not distinct;
   - delimiter AAD not canonical JSON array;
   - empty HMAC;
   - migration no-op/missing tables.
2. One test bug (`Buffer` identity vs deep equality) was corrected without weakening an assertion.
3. GREEN: `npx vitest run apps/server/src/private/crypto.test.ts apps/server/src/private/extractionMigration.test.ts` → **16/16 pass**; typecheck exit 0.

## Files

- `apps/server/src/private/crypto.ts`
- `apps/server/src/private/crypto.test.ts`
- `apps/server/src/private/extractionMigration.ts`
- `apps/server/src/private/extractionMigration.test.ts`

## Limits

- CP-P2 store/lifecycle not implemented yet.
- Migration not yet wired into `privateStore` initialization; CP-P2/`privateConfig` will call it after process lock acquisition.
- No API/browser/persistence integration; no keys generated outside test temp dirs; no real records.
- Full regression and independent exact-commit verification pending.
