# MYRA-L2 CP-P4 — extraction routes, activation and lifecycle

Date: 2026-11-30. Branch `feature/myra-l2-persistence`, base CP-P3 `d7a7ad4`. Builder: DeepSeek.
Status: implementation checkpoint; exact-commit independent verification and Claude review pending.
This document records builder evidence only. It is not independent verification or owner acceptance.

## Scope delivered

- `GET /api/extraction/capability`: authenticated read-only capability with the server-side activation flag, win32 requirement and the engine's read-only degraded accessor; the flag cannot be changed by any request.
- `POST /api/cases/:caseId/documents/:documentId/extractions`: synchronous claim/engine/finalize flow, replay without a second engine call, explicit retry only for a persisted retryable wall timeout, F-07 engine-start reservation (10 starts / account / 10 min, fixed SQLite windows, refund when no engine starts), 64-byte body bound, `{}` / `{"retry":true}` allowlist, Content-Type 415, request-size 413, busy 409 with `Retry-After`, the contract §4.1 outcome mapping and §6.8 error matrix, session re-checks before persistence and before send, abort-signal registry.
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

Independent-finding regressions in `extractionMigration.test.ts` were added after the correction. Their failure modes were independently reproduced before the fix (Codex on `d7a7ad4`: direct document delete raised a foreign-key constraint; empty migration table advanced to 2). No prospective-RED claim is made for those migration tests; they are post-correction regression coverage.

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

## Correction addendum after actual Claude independent review (2026-11-30)

Claude Code independently reviewed commit `62ae758` and returned **CHANGES_REQUIRED** (verdict and file:line findings preserved in the session review; the review is not owner acceptance). Two high-severity defects and several contract deviations were reproduced with diagnostic probes. They are corrected in the correction commit that contains this addendum, and the earlier claims in this document that they were already satisfied were overstated:

1. **Deletion retry for `error` documents (high).** `purgeDocument` required a `ready` document, so once the purge hook was wired a document already in `error` could never be deleted (503 forever). Probe: first delete failed on unlink, second delete with unlink working still returned 503. Correction: purge is scoped by owner/case/document without a readiness precondition, while authorization still comes from the privateStore deletion transaction. Regression: route test "can retry deletion of a document left in the error state".
2. **Older extractor-version rows were served (high, T-I-7).** Reads had no `extractor_version` filter, finalize did not delete other generations, and reconcile only removed processing claims. Probe: a stored `old-engine/r1` row was returned by GET latest; after a current extract both rows remained. Correction: reads and the retry pre-check are bound to the current generation; finalize deletes other-generation rows and reviews in its transaction; reconcile removes stale/non-ready generations. Regressions: store test plus route test "never serves an older extractor generation and deletes it on re-extraction".
3. **F-07 start reservation (medium, binding §18).** The earlier in-memory limiter counted every authenticated POST (replays, 404 probes, malformed bodies) and would reset on restart. Probe: two 404 probes consumed a budget of two. Correction: starts are reserved atomically at claim in `private_extraction_rate_windows`, marked started immediately before the engine call, refunded exactly once when no engine run starts, retained across restart, and counter/database failure fails closed with 503 `extraction-unavailable` and `Retry-After`. Regressions: store tests for reservation/refund/restart/reconcile plus route tests for start-only counting and refund.
4. **F-06/F-11 parser ordering (medium, binding §18).** POST extract previously used the global pre-auth parser; malformed JSON by an unauthenticated caller returned 400 instead of 401, 413 was checked before 415, and chunked bodies could bypass the 64-byte bound. Correction: `app.ts` bypasses the global parser for the extraction mutation path (case-insensitive, trailing-slash tolerant); the route parses locally after auth/Origin/CSRF/activation with a 64-byte decoded bound and a 5 s read timer; 415 precedes 413 and parser failures normalize to `invalid-request`. Regressions: route test covers 415-before-413, authenticated malformed 400, unauthenticated malformed 401 and a noncanonical path still 401.
5. **F-02 outer cleanup and header scoping (low).** The handler now tracks the claimed attempt and discards it on every unexpected exit; a cleanup failure marks the router degraded so capability fails closed until restart. Response headers are attached per extraction route instead of to every request passing through the mounted router.
6. **Test key hygiene (low).** Store/review tests now use per-test `mkdtemp` key directories instead of writing `test-keys/` into the repository root.

These correction tests were written with the correction; the failure conditions were reproduced first by the independent reviewer's probes, not by a prospective RED in this session. The review-payload provenance corrections earlier in this document did have prospective RED (4/4 failed).

### Second correction pass after Claude re-review of `37064b6` (F1–F4)

The focused re-review returned CHANGES_REQUIRED again with one medium defect and three low findings. They are corrected in the third commit of this checkpoint:

- **F1 (medium): engine-side pre-spawn refusals consumed an F-07 start.** `markStarted` ran before the engine call, and the engine can refuse without spawning (busy/concurrency, degraded, launcher unavailable/spawn failed, containment setup/platform, invalid input/checksum, too-large input bytes). A second account could therefore exhaust its budget while another account's run was in flight. Correction: the route classifies pre-spawn refusal outcomes and calls a new `refundStart`, which refunds and removes the reservation exactly once (a second call is a no-op). Regression: with a budget of one, a busy refusal and a degraded refusal are each refunded and the next real start succeeds.
- **F2 (low): a throwing `markStarted` leaked the abort-registry entry.** The call is now wrapped; a failure unregisters the controller, abandons the attempt, and degrades capability (fail closed). Regression: a forced `markStarted` failure returns 503, persists nothing, reports capability `enabled:false, reason:"degraded"` and blocks reads with `extraction-inactive`.
- **F3 (low): missing fail-closed tests.** Added: counter-store failure returns 503 `extraction-unavailable` with `Retry-After: 60` and no engine call; refund is exactly once (second `refundStart` is false and never double-decrements); the 429 `Retry-After` equals whole seconds to the next fixed UTC window and the window resets at its boundary; extraction response headers do not leak onto unrelated routes. Still untested and recorded as limitations: chunked/gzip body over 64 decoded bytes and the 408 read timer.
- **F4 (low): ADR overclaim.** The ADR now says pre-spawn refusals are refunded and counter failure is tested, and records that `extractionStore.reconcile()` is not yet invoked by startup (CP-P7), so restart refunds are proven at store level only.

### Corrected-tree gate rerun (final CP-P4 correction snapshot)

After the actual-review corrections above were implemented:

- Full maintained: **1033/1033 passed**, 302 s (new tests: F-07 start-only budget, reservation refund, T-I-7 version binding, error-document deletion retry, parser ordering).
- API: **799/799 passed**, 228 s.
- Typecheck PASS; build PASS; `npm audit` and `npm audit --omit=dev` 0 vulnerabilities; publication safety, publication tests, secret verification and secret tests PASS. Publication history still reports only the pre-existing unrelated `19c3e8a` blocker on `wip/a7-claude-unverified`.

### Third gate rerun (after F1–F4 corrections)

- Full maintained: **1039/1039 passed**, 337 s (adds pre-spawn refund, start-marker failure, counter failure, window-boundary, refund-once and header-scoping tests).
- API: **805/805 passed**, 243 s.
- Typecheck PASS; build PASS; audits 0; publication safety, publication tests and secret verification PASS. Publication history retains only the pre-existing unrelated `19c3e8a` blocker.


## Known limits and deviations

- **Parser scope.** F-06/F-11 are implemented for the extract mutation route in this checkpoint. The PATCH review route's route-local parser and global-parser bypass remain CP-P5 scope.
- The response bound and oversized-serialization path are proven with an injected small limit; the 2 MiB default is a configuration constant, not exercised at full size.
- Real-engine integration (`T-E-1/T-E-2`), production configuration wiring, the single-process lock, and the capability runtime default-off proof belong to CP-P7.
- **Startup reconciliation not wired yet.** Production startup calls `privateStore.reconcile()` only; `extractionStore.reconcile()` (stale-row deletion and unstarted-reservation refunds) is proven at store level and belongs to CP-P7 wiring.
- **Untested fail-closed paths.** The F-06 decoded bound for chunked/gzip bodies without Content-Length and the 408 read timer are implemented but not directly tested; the 2 MiB response bound is proven with an injected limit only.
- PATCH review (CP-P5) and case context (CP-P6) are not implemented in this checkpoint, including the PATCH 60/minute limiter and its parser bypass.
- No UI/API integration exists yet; the dashboard remains UI-only synthetic.
- R12 tail-rollback, restore/erasure (R18/R19), R13 real-user upload containment and publication-history limitations remain open.
- Host-load observation: during this session the machine reached 100% CPU (parallel Claude Playwright work). Under that load, heavy private suites exceeded their per-test timeouts; the same suites passed cleanly on an idle host and on the corrected-tree rerun. No timeout was hidden.
- No provider transmission, real records, owner-runtime access, push, merge, deployment or publication occurred.
- This checkpoint has not yet been independently verified at its correction commit. Claude's actual review of `62ae758` returned CHANGES_REQUIRED; the correction commit containing this addendum must be verified by Codex and re-reviewed before CP-P2/P3/P4 can be called accepted.
