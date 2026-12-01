# MYRA-L2 CP-P6 re-derivation — Option B retention/acknowledgement (2026-11-30/12-01)

Status: builder checkpoint evidence for CP-P6 re-derivation against the independently Codex-approved Option B contract (`dc09128`, approval record `0b12d6a`, persistence `1cfc46b`). This is builder evidence, not independent verification, not Codex acceptance and not owner acceptance. CP-P7/P8 remain to be implemented.

## Prospective RED evidence

Written before implementation:

- `apps/server/src/private/extractionInvalidation.test.ts` (new, 6 tests): first run **6/6 failed** against the then-current store (e.g. `expected null to deeply equal { acknowledged: true, deletionAt: … }`, `expected null not to be null`, expiry row count 1 instead of 0, finalize destroyed the outdated row). The failures were behavioral, not compile errors.
- `apps/server/src/private/extractionRoutes.test.ts` (new CP-P6 §19 tests): first run **3/3 failed** — latest warning lacked `oldExtractorVersions`/`deletionAt`/`deletionAtIso`; acknowledgement returned 404 for an invalid body instead of 400; overdue expiry did not delete outdated rows.
- Migration `expires_at` coverage was added as regression coverage with the store schema change; no independent prospective RED is claimed for that single column assertion.

Captured RED commands: `npx vitest run apps/server/src/private/extractionInvalidation.test.ts --no-cache --testTimeout=30000` and the targeted route test command. Historical failures above are preserved; they were not edited out.

## Implementation

- **Migration:** `private_extraction_invalidation.expires_at INTEGER NOT NULL`; schema verification fails closed when a recorded v2 schema lacks the deadline column (synthetic databases must be recreated).
- **Store (`extractionStore.ts`):** `pendingInvalidation` returns the normative warning data (`oldExtractorVersions`, `newExtractorVersion`, computed `reviewLoss`, earliest `deletionAt`); `acknowledgeInvalidation` transactionally destroys all outdated rows/reviews/notices once and returns `deletionAt`; `sweepExpired` destroys overdue data/notices and stale notices-without-rows; `reconcile` sweeps first, repairs rows-without-notices, preserves original `created_at`/`expires_at` across restarts and later upgrades, and removes non-ready bindings; `finalize` never deletes outdated corrections while an unacknowledged notice exists (store-level race guard).
- **Routes (`extractionRoutes.ts`):** latest/context complete overdue deletion before serving and surface the §19.7 warning (latest also includes `deletionAtIso`); extract returns **409 `upgrade-acknowledgement-required`** with the warning before any claim/reservation/engine call/deletion; new acknowledgement route `POST /api/cases/:caseId/documents/:documentId/extractions/invalidation/ack` with F-11 precedence, closed/empty ≤64-byte body, PATCH/manual limiter after parsing, owner-scoped 200 JSON body, uniform 404, fail-closed 503; F-06 global-parser bypass extended in `app.ts`.
- **Tests:** invalidation store 7/7; extraction routes 54/54 including §19 warning/409/ack/negative/expiry/bypass coverage; migration 7/7; context bounds and existing CP-P4/P5/P6 regression suites unchanged.

## GREEN gates on this tree

- Full maintained: **1071/1071 passed**, 68 files, 319.57 s, exit 0 (`npm test -- --no-cache --maxWorkers=1 --no-file-parallelism --testTimeout=30000`).
- API: **837/837 passed**, 241.63 s, exit 0.
- Targeted extraction suites earlier in this session: **99/99 passed**.
- Typecheck PASS, build PASS, audits 0 vulnerabilities (full/prod), publication safety/tests PASS, secret verification PASS.

## Limits / next

- CP-P7 production wiring, single-process guard, startup extraction reconciliation in `main.ts`, real-engine integration and readiness/capability degraded wiring are **not yet implemented**.
- CP-P8 deadline scheduler (per-notice/earliest-deadline timer), inactive-mode startup overdue deletion, indefinite-storage-failure degraded disclosure and the warning/acknowledgement acceptance matrix `T-U-1..T-U-8` are **not yet implemented/verified**; the current sweep is startup/read-triggered only.
- No independent behavioural verification or Codex exact-commit verification of this checkpoint yet; no owner acceptance; all existing security/publication/integration/acceptance gates remain OPEN.
- No push, merge, deployment, real records, owner-runtime access or provider transmission occurred. Frozen dashboard checkpoint `e6a4316` untouched.
