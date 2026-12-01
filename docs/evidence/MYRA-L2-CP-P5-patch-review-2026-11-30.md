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
- `apps/server/src/private/extractionStore.ts` (contract id format, PATCH limiter), `extractionStore.test.ts` (limiter boundary/restart/fail-closed coverage added in the correction pass)
- `apps/server/src/private/extractionReviewStore.ts`, `extractionReviewStore.test.ts` (status semantics, revert-requires-review)
- `docs/evidence/MYRA-L2-CP-P5-patch-review-2026-11-30.md` (this file)

## Correction pass after actual Claude independent review (2026-11-30)

Claude's independent review of `a8f18f2` returned CHANGES_REQUIRED. Two medium behavioral findings and several coverage/accuracy findings were addressed in a correction commit:

- **R5-01 (medium, fixed with prospective RED):** value validation ran before resource lookup, so a well-formed but absent field with an invalid correction value returned 422 instead of 404. Reordered the store: syntax → authenticated extraction/status → field existence → action eligibility → revert-requires-review → value rules. RED captured: the new test expected 404 and received 422 before the fix; it passes after.
- **R5-05 (low, fixed):** the route used the plaintext row status for 409 not-reviewable, so a tampered `ready` row with `failed` plaintext status returned 409 instead of generic 503. The route now authenticates through `readLatest` and only maps genuinely decoded non-ready records to 409, integrity failures to 503 unavailable. (The initial test variant used an invalid status value; corrected regression added. No separate pre-fix RED was captured for the status-tamper wording; the reviewer established the path by code reading.)
- **R5-06 (low, fixed with prospective RED):** unexpected handler exceptions returned 503 instead of the private-router boundary behavior; they now re-check authorization (401) or return 500 `internal`. The read timer now normalizes to closed-contract 400 `invalid-request` instead of the unlisted 408. RED captured: a forced unexpected exception expected 500 and received 503 before the fix.
- **R5-02/R5-03/R5-04 (coverage):** added the 50-revision per-field review-limit test (51st returns 422 `review-limit`), PATCH limiter boundary/reset/restart/fail-closed store tests, route counter-failure 503 + `Retry-After: 60`, CSRF/Origin 403, non-current extractor-generation id 404, route-level tampered-payload 503, and a PATCH response-bound 503 via injected limit. These paths were already correct; the tests are coverage, not RED-driven behavior changes. The 2,000-revision extraction cap is unreachable with the closed 8-key field schema (max 8 fields × 50 per field = 400); this is recorded as a limitation rather than tested artificially.
- **R5-07:** removed the duplicate revert check/branch.
- **R5-08:** ADR/evidence now record that extraction ids generated by earlier CP-P4 synthetic checkpoints were hex(32) and are no longer addressable by the contract path regex; synthetic development databases must be recreated (no real data exists).
- **R5-09:** this evidence file's file list, coverage claims and duplicated heading were corrected.
- **R5-10 (process, owner disposition requested):** the PATCH route tests were written after implementation, so no prospective RED exists for the original PATCH route. This is disclosed and not mislabeled. The correction-pass changes above follow RED-then-GREEN where the behavior changed. Explicit owner disposition of the TDD deviation is requested at the acceptance gate.

## Gates

## Gates

Correction-tree run on 2026-11-30 (after the R5 findings):

- Full maintained: **1054/1054 passed**, 67 files, 433 s (`npm test -- --no-cache --maxWorkers=1 --no-file-parallelism --testTimeout=30000`).
- API: **820/820 passed**, 333 s.
- Typecheck PASS; build PASS; `npm audit` and `npm audit --omit=dev` 0 vulnerabilities; publication safety, publication tests and secret verification PASS. Publication history retains only the pre-existing unrelated `19c3e8a` blocker.
- Route file after the final integrity mapping fix: **45/45 passed**. Store/review/migration suites passed within the full and API runs. The exact pre-correction commit `a8f18f2` had full 1047/1047 and API 813/813 before this correction pass.


## Encoding correction note (commit `a8f18f2`)

The original CP-P5 checkpoint `a8f18f2` committed `docs/adr/0006-extraction-persistence.md` and `docs/planning/CLASSROOM-PROTOTYPE-MILESTONE-2026-12-03.md` with invalid UTF-8 bytes (single-byte cp1252 dashes) introduced by the builder's PowerShell text rewriting. The correction commit restores valid UTF-8 for both files without semantic change (the ADR CP-P5 addendum and the milestone progress update are retained). Git history was not rewritten: the corrupted bytes remain in the historical commit `a8f18f2`, and any history rewrite or force-push would require separate owner authorization. No code or test content was affected.

## Limits / next

- Manual-assertion path: owner-approved (F-09) but preserved for **CP-P9**; not implemented here.
- Case-context route (CP-P6) and the extractor-upgrade invalidation notice (F-08) are not in this checkpoint.
- Production wiring, single-process lock, startup extraction reconcile, real-engine integration and the runtime default-off proof remain CP-P7.
- No UI/API integration exists yet; the dashboard is still UI-only synthetic.
- PATCH response bound is now covered by a route test with an injected small limit; chunked/gzip decoded bounds remain implemented but not directly tested. The read timer now returns 400 `invalid-request` (closed contract) rather than 408.
- The 2,000-revision per-extraction review cap is unreachable through the closed 8-field schema (max 400 revisions per extraction); the per-field 50 cap is tested at route level.
- Extraction ids created by earlier CP-P4 synthetic checkpoints used hex(32) and cannot be addressed by the contract PATCH path regex; synthetic development databases must be re-created. No real data exists.
- No provider transmission, real records, owner-runtime access, push, merge, deployment or publication occurred.
- Independent verification of the correction commit has not yet occurred; the original CP-P5 review was CHANGES_REQUIRED and its disposition is recorded above. Owner disposition of the PATCH TDD deviation (R5-10) is still required.
