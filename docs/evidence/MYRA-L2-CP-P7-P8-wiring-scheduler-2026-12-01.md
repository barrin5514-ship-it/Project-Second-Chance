# MYRA-L2 CP-P7/P8 — production wiring, single-process lock, deadline scheduler, acknowledgement (2026-12-01)

Status: builder checkpoint evidence for CP-P7 (wiring/lock/startup reconcile/real-engine) and CP-P8 (deadline-compliant scheduling, acknowledgement, warning) against the Codex-approved Option B contract `dc09128`. Builder evidence only — no independent verification, Codex acceptance or owner acceptance yet. All application/security/publication/integration/acceptance gates remain OPEN.

## Prospective RED evidence

- `extractionScheduler.test.ts` (new, 5 tests): first run **4/5 failed** against a stub (no startup sweep, no arming, no reschedule, no degraded/retry); the fifth confirmed no-timer behavior was already trivially true.
- `extractionProcessLock.test.ts` (new, 3 tests): first run **2/3 failed** (stub threw `extraction-lock-unavailable`; malformed-file fail-closed passed trivially).
- `privateConfig.test.ts` extraction settings: first run **1 failed** (`PSC_EXTRACTION_ENABLED=1` returned disabled).
- CP-P8 acknowledgement route/warning RED was captured in the CP-P6 checkpoint (`extractionRoutes.test.ts` 3/3 failed before implementation); the additional concurrent-ack, inactive-ack and storage-error tests are acceptance regression coverage added after implementation and are not claimed as RED.

## Implementation

- **Deadline scheduler (`extractionScheduler.ts`):** startup sweep of overdue data; one timer armed to the earliest persisted notice deadline (no periodic interval, no 60-minute allowance); long waits split below Node's 2^31-1 ms timer clamp, with each wakeup re-checking the persisted deadline; `reschedule()` re-arms without moving deadlines; `stop()` clears the timer; storage failure marks the scheduler degraded, calls `onFailure`, refuses new starts through capability and retries operationally after 60 s (retry is not a retention allowance).
- **Single-process lock (`extractionProcessLock.ts`):** exclusive runtime lock file with PID, stale-dead-process recovery, malformed lock fails closed, release only when the lock is ours.
- **Configuration (`privateConfig.ts`):** `loadExtractionSettings` defaults disabled and enables only `PSC_EXTRACTION_ENABLED=1`; `loadExtractionLockPath` uses the runtime directory.
- **Production wiring (`main.ts`):** migrate/wire extraction after private storage; acquire single-process lock; startup `extractionStore.reconcile()` (overdue deletion/repair) and scheduler start even when extraction is inactive; mount capability/extract/read/PATCH/context/ack router with the flag; engine is the production factory; capability is degraded when the scheduler reports storage failure; acknowledgement notifies the scheduler to reschedule; shutdown stops the scheduler and releases the lock.
- **Real-engine integration (`extractionIntegration.test.ts`):** production engine extracts a synthetic PDF on win32; ready fields/spans asserted; no provider/network.
- **Source hygiene:** production modules do not import the test-only engine factory; `main.ts` uses the production engine/scheduler/lock.
- **Acknowledgement:** `/api/cases/:caseId/documents/:documentId/extractions/invalidation/ack` with F-11 precedence, closed/empty ≤64-byte body, limiter after parsing, 200 JSON, uniform 404, fail-closed 503; extract returns 409 `upgrade-acknowledgement-required` before claim/engine; latest/context complete overdue deletion before serving; warning schema includes `oldExtractorVersions`, `newExtractorVersion`, `reviewLoss`, `deletionAt`, `deletionAtIso`.

## GREEN gates on this tree

- Full maintained: **1087/1087 passed**, 319.57 s, exit 0 (`npm test -- --no-cache --maxWorkers=1 --no-file-parallelism --testTimeout=30000`).
- API: **853/853 passed**, 362.33 s, exit 0.
- Targeted CP-P7/P8: scheduler 5/5, lock 3/3, config 6/6, source hygiene 2/2, real-engine integration 1/1; invalidation store 9/9; extraction routes 56/56 including §19 warning/409/ack/concurrency/inactive/storage-error.
- Typecheck PASS, build PASS, audits 0 vulnerabilities (full/prod), publication safety/tests PASS, secret verification PASS.

## Limits / open items

- **Storage-failure route semantics are incomplete:** scheduler degradation currently makes the capability disabled and therefore the existing `requireActive` middleware returns `503 extraction-inactive` for reads/context, whereas contract §19.8 expects reads/context to continue serving current-generation rows during storage failure while new starts are refused (503 `extraction-unavailable`). T-U-6 is therefore only partially covered; recorded for correction.
- Main.ts wiring is exercised by targeted unit tests for its components, not by an end-to-end spawned-server test; CP-P7's full wiring acceptance still needs independent verification.
- Acknowledgement rate-limit boundary and some T-U-1..T-U-8 matrix items (ack 429, multi-notice ack/expiry race, notice-without-data and data-without-notice repair at route level, storage-failure degraded disclosure) are partial; the corresponding store/scheduler units pass.
- No independent behavioural verification or Codex exact-commit verification of this checkpoint yet; no owner acceptance; CP-P9 manual path preserved/unimplemented; CP-P10 later UI.
- No push, merge, deployment, real records, owner-runtime access or provider transmission. Frozen dashboard checkpoint `e6a4316` untouched.
