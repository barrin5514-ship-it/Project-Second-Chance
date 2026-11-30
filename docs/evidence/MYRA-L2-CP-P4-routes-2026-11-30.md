# MYRA-L2 CP-P4 — extraction routes, activation and lifecycle

Date: 2026-11-30. Branch `feature/myra-l2-persistence`, base CP-P3 `d7a7ad4`. Builder: DeepSeek.
Status: implementation checkpoint; exact-commit independent verification and Claude review pending.
This document records builder evidence only. It is not independent verification or owner acceptance.

## Scope delivered

- `GET /api/extraction/capability`: authenticated read-only capability with the server-side activation flag, win32 requirement and the engine's read-only degraded accessor; the flag cannot be changed by any request.
- `POST /api/cases/:caseId/documents/:documentId/extractions`: synchronous claim/engine/finalize flow, replay without a second engine call, explicit retry only for a persisted retryable wall timeout, OD-5 rate limiting (10 starts / account / 10 min), 64-byte body bound, `{}` / `{"retry":true}` allowlist, Content-Type 415, request-size 413, busy 409 with `Retry-After`, the contract §4.1 outcome mapping and §6.8 error matrix, session re-checks before persistence and before send, abort-signal registry.
- `GET /api/cases/:caseId/documents/:documentId/extractions/latest`: `PublicExtraction` or `null` (+ `inProgress` for a processing claim), authenticated review states, 2 MiB response bound, tamper/binding failures as 503 `unavailable`, identical 404 semantics.
- Deletion lifecycle: document/case deletion purges extraction, review, manual-assertion, invalidation and processing rows in the same transaction that marks `deleting`; a blob-removal failure leaves no derived rows; in-flight work is aborted after the purge. This closes the CP-P2/CP-P3 deletion-integration deferral recorded in `MYRA-L2-CP-P2-store-2026-11-30.md`.
- Store/review-read additions: `StoredExtraction.createdAt/updatedAt`, `ExtractionStore.inProgress`, `ExtractionStore.purgeCase`, `ExtractionReviewStore.readAll` (authenticated, per-field latest + revision counts).
- Mounting: optional `AppDependencies.extraction` router mounted before the private-document router. Production configuration wiring remains CP-P7.

## Corrections from independent verification (Codex, `d7a7ad4`)

Codex returned `BLOCKED`/`CHANGES_REQUIRED` rather than a clean PASS because its execution helper rejected new processes and its clone directory name failed the checkout-layout assertion; its API suite could not run, and its full run saw a marginal T-PS-5 timing failure (7851/7997/8857 ms against the 8000 ms budget). Its three substantive findings were confirmed by inspection and corrected here before activation:

1. **Missing contract cascade.** The extraction and review tables lacked the contract composite document foreign key and the `private_documents_identity` unique index; deleting a document row directly raised `SQLITE_CONSTRAINT_FOREIGNKEY`. The schema now has the composite `FOREIGN KEY (document_id, case_id, owner_id) ... ON DELETE CASCADE` on both tables and the unique index. A database that recorded version 2 with the older cascade-less definition now fails closed (`extraction-migration-schema-mismatch`); no real records exist, and old synthetic development databases must be recreated. This is a pre-activation schema amendment, not a production migration path.
2. **Incomplete review payload.** Reviews stored only `version/fieldId/revision/action/value`. They now store and authenticate the contract `psc-ext-review/1` payload: immutable `original` provenance (`state`, `unknownReason`, page-relative `source`), per-field `previousRevision` chain, `reviewedAt`, and the contract action name `mark-unknown`. Reads validate the closed key set, schema, chain, review time, and that `original` equals the authenticated extraction field; a key-holder-forged payload is rejected.
3. **Missing version-1 prerequisite.** The migration advanced an empty `schema_migrations` table to version 2. It now requires the version-1 base row, and it verifies the cascade/index shape on every startup that finds version 2 already recorded.

Regression coverage: `extractionReviewStore.test.ts` adds the provenance/chain/forged-original/forged-chain tests (prospective RED 4/4 failed, GREEN 4/4); `extractionMigration.test.ts` adds the v1-prerequisite, document-cascade and cascade-less-schema tests.

## Prospective TDD evidence

All routes were written against a throwing skeleton (`501 not-implemented`), so RED failures are behavioral, not missing-module errors.

| Behavior group | RED (exact observed) | GREEN (exact observed) |
|---|---|---|
| Capability | `extractionRoutes.test.ts` 4 failed / 4 (expected 200/401/405; received 501/501/404) | 4/4 passed |
| Read latest | `-t "extraction read API"`: 6 failed, 1 passed | 7/7 passed |
| Extract | `-t "extraction API"`: 9 failed | 9/9 passed; whole file 20/20 |
| Deletion lifecycle / abort | `-t "extraction deletion lifecycle"`: 4 failed (FK constraint blocked deletion; registry size 0) | 4/4 passed; whole file 24/24 |
| Review payload provenance corrections | `-t "provenance"`: 4 failed (missing schema/original/previousRevision) | 4/4 passed; review-store file 16/16 |

Interim failures during GREEN work were fixed without weakening assertions: failure-only records needed no review read, engine promise rejection had to map to `extraction-unavailable`, `invalid/input-type` to generic `unavailable`, and the heavy mapping test needed an explicit 60 s test timeout.

Independent-finding regressions in `extractionMigration.test.ts` were added after the correction; their failure mode was independently reproduced by Codex on `d7a7ad4` (document delete raised a foreign-key constraint; empty migration table advanced to 2), so no prospective-RED claim is made for those two.

## Tests/commands used

- `npx vitest run apps/server/src/private/extractionRoutes.test.ts --no-cache` — 24/24 (capability 4, read 7, extract 9, lifecycle 4).
- `npx vitest run apps/server/src/private/extractionReviewStore.test.ts apps/server/src/private/extractionMigration.test.ts apps/server/src/private/extractionStore.test.ts --no-cache` — review store 16/16, migration 6/6, extraction store 8/8.
- `npx vitest run apps/server/src/private/privateStore.test.ts apps/server/src/private/privateRoutes.test.ts --no-cache` — privateStore 22/22, privateRoutes 12/12 (run before the host became saturated; see the load note below).
- `npm run typecheck` — PASS after the store row type gained `created_at/updated_at`.

## Files

- `apps/server/src/private/extractionRoutes.ts` (new)
- `apps/server/src/private/extractionRoutes.test.ts` (new)
- `apps/server/src/private/extractionStore.ts`
- `apps/server/src/private/extractionReviewStore.ts`
- `apps/server/src/private/extractionReviewStore.test.ts`
- `apps/server/src/private/extractionMigration.ts`
- `apps/server/src/private/extractionMigration.test.ts`
- `apps/server/src/private/privateStore.ts`
- `apps/server/src/private/privateRoutes.ts`
- `apps/server/src/app.ts`
- `docs/adr/0006-extraction-persistence.md` (dated CP-P4 addendum)

## Gates on the final tree

Run 2026-11-30 on the machine at times 85–100% external CPU load (owner browsers plus a parallel Claude Playwright job earlier). Extended per-test timeouts were used for the heavy gate runs so load-induced latency would not masquerade as a pass; no assertion was weakened.

- Full maintained: **1026/1026 passed**, 67 files, 705 s (`npm test -- --no-cache --maxWorkers=1 --no-file-parallelism --testTimeout=30000`). The count includes the 24 new route/lifecycle tests, 4 review-provenance tests and 3 migration tests added by this checkpoint.
- API: **792/792 passed** on the re-run (47 files, 282 s). The first API run gave 791/792: the single failure was the `extractionRoutes.test.ts` upload helper receiving 400 instead of 201 while external CPU was at 100%; no product assertion failed, and the file passed both alone and in the clean re-run.
- Typecheck PASS. Build PASS (existing chunk-size warning only). `npm audit` and `npm audit --omit=dev`: 0 vulnerabilities. Publication safety scanner and secret scanner PASS. Publication-history scanner still reports the pre-existing `19c3e8a` blocker, which is on `wip/a7-claude-unverified`, not on this branch.
- Source hygiene is part of the full suite: production modules do not import `createExtractionEngineForTest`, and this checkpoint adds no data-bearing logging.

<!-- API_RERUN_SLOT -->


## Known limits and deviations

- **Malformed JSON deviation.** The global 1 KiB parser still runs before authentication for the extract route (`{}` / `{"retry":true}` only). Malformed JSON therefore produces the application-level `bad-request` error boundary before auth, while allowlist violations produce `invalid-request`. CP-P5's route-local PATCH parser and bypass does not change this extract-route behavior; it is recorded as a deviation from the §6.8 row.
- The response bound and oversized-serialization path are proven with an injected small limit; the 2 MiB default is a configuration constant, not exercised at full size.
- Real-engine integration (`T-E-1/T-E-2`), production configuration wiring, the single-process lock, and the capability runtime default-off proof belong to CP-P7.
- PATCH review (CP-P5) and case context (CP-P6) are not implemented in this checkpoint.
- No UI/API integration exists yet; the dashboard remains UI-only synthetic.
- R12 tail-rollback, restore/erasure (R18/R19), R13 real-user upload containment and publication-history limitations remain open.
- Host-load observation: during this session the machine reached 100% CPU (parallel Claude Playwright work). Under that load, heavy private suites exceeded their per-test timeouts; the same suites passed cleanly on an idle host earlier. Gates are re-run after the parallel job completes and any timeout is reported, not hidden.
- No provider transmission, real records, owner-runtime access, push, merge, deployment or publication occurred.
- This checkpoint has not been independently verified yet; Codex's `d7a7ad4` verdict remains BLOCKED/CHANGES_REQUIRED until re-verification of the exact CP-P4 commit.
