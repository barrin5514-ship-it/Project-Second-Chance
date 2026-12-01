# MYRA-L2 CP-P5 — authenticated review PATCH route

Date: 2026-11-30. Branch `feature/myra-l2-persistence`, base CP-P4 correction `8e819b7`. Builder: DeepSeek.
Status: implementation checkpoint; independent verification and exact-commit Codex/Claude acceptance pending.

## Scope delivered

- `PATCH /api/cases/:caseId/documents/:documentId/extractions/:extractionId/fields/:fieldId` (contract §6.6, §8):
  - Closed body allowlists: `{expectedDataVersion, action:"confirm"|"mark-unknown"|"revert"}` and `{expectedDataVersion, action:"correct", value}`; `expectedDataVersion` is a safe integer ≥ 1; unknown keys, wrong types or a value on a non-correct action → 400 `invalid-request`.
  - Route-local bounded JSON parser (8,192 bytes, 5 s read timer) after Host/Auth/Origin/CSRF/activation; the global pre-auth parser bypass now includes the review path (case-insensitive, trailing-slash tolerant) per §18 F-06.
  - F-11 precedence: authenticated path syntax → Content-Type 415 → decoded size 413 → local parse 400/413 → allowlist 400 → resource lookup 404.
  - F-07 §18 PATCH limiter: 60 accepted mutation requests per account per fixed 60 s UTC window in SQLite; 429 `rate-limited` with `Retry-After`; counter/database failure 503 `extraction-unavailable` with `Retry-After`; reads are not throttled.
  - Resource semantics: uniform 404 for malformed ids, foreign case/document/extraction, unknown field ids, and a non-current extraction id; 409 `not-reviewable` for unsupported/error records; 409 `version-conflict` with the current `dataVersion`; 422 `review-not-allowed` (action not allowed, confirm of an unknown field, revert before any review), 422 `invalid-value`, 422 `review-limit`; 503 `unavailable` on integrity failure; 503 `extraction-inactive` when inactive; 405 with `Allow: PATCH`.
  - 200 returns `{accountId, caseId, documentId, extraction: PublicExtraction}` for the whole updated extraction (never partial state), with session provenance and the 2 MiB response bound.
- Extract/review id generation now uses the contract `base64url(16)` format (`ext_`/`attempt_` + 22 chars), matching the §6.1 path regexes; the previous hex ids did not.
- Review store status semantics refined for the route: `not-found` (unknown field/extraction), `review-not-allowed`, `not-reviewable`, `review-limit`, `invalid-value`, `version-conflict`, `unavailable` (integrity failure). Revert is rejected unless the field already has at least one review (§6.6).

## TDD and evidence honesty

- The store status refinements and their tests were developed together; existing CP-P3 tests were updated where the contract requires different statuses (unknown field → 404 not-found; confirm-unknown/revert-before-review → 422 review-not-allowed; failed record → 409 not-reviewable; tampered history → 503 unavailable).
- **The PATCH route implementation preceded its route tests in this session. No prospective RED is claimed for the PATCH route.** The tests are post-implementation regression coverage. This is a TDD process deviation for this checkpoint and is recorded rather than hidden; a reviewer may require the behavioral RED cycle before acceptance.
- Observed results on the working tree:
  - `npx vitest run apps/server/src/private/extractionRoutes.test.ts apps/server/src/private/extractionStore.test.ts apps/server/src/private/extractionReviewStore.test.ts apps/server/src/private/extractionMigration.test.ts --no-cache --testTimeout=30000` — **75/75 passed** (routes file includes 8 new PATCH tests; review store 16/16 after status alignment).
  - `npm run typecheck` — PASS.

## Files

- `apps/server/src/app.ts` (review-path parser bypass)
- `apps/server/src/private/extractionRoutes.ts`, `extractionRoutes.test.ts` (PATCH route + tests)
- `apps/server/src/private/extractionStore.ts` (id format, PATCH limiter, recordStatus), `extractionStore.test.ts`
- `apps/server/src/private/extractionReviewStore.ts`, `extractionReviewStore.test.ts` (status semantics, revert-requires-review)
- `docs/evidence/MYRA-L2-CP-P5-patch-review-2026-11-30.md` (this file)

## Gates

## Gates

Final-tree run on 2026-11-30:

- Full maintained: **1047/1047 passed**, 67 files, 411 s (`npm test -- --no-cache --maxWorkers=1 --no-file-parallelism --testTimeout=30000`). Count includes the new PATCH route tests.
- API: **813/813 passed**, 359 s.
- Typecheck PASS; build PASS; `npm audit` and `npm audit --omit=dev` 0 vulnerabilities; publication safety, publication tests and secret verification PASS. Publication history retains only the pre-existing unrelated `19c3e8a` blocker.
- Targeted extraction suites: 75/75 passed (`extractionRoutes` 39 incl. 8 PATCH tests, `extractionStore` 14, `extractionReviewStore` 16, `extractionMigration` 6).


## Limits / next

- Manual-assertion path: owner-approved (F-09) but preserved for **CP-P9**; not implemented here.
- Case-context route (CP-P6) and the extractor-upgrade invalidation notice (F-08) are not in this checkpoint.
- Production wiring, single-process lock, startup extraction reconcile, real-engine integration and the runtime default-off proof remain CP-P7.
- No UI/API integration exists yet; the dashboard is still UI-only synthetic.
- PATCH response bound tested with injected small limit only; chunked/gzip decoded bounds and the 408 read timer are implemented but not directly tested.
- No provider transmission, real records, owner-runtime access, push, merge, deployment or publication occurred.
- Independent verification of this exact commit has not yet occurred.
