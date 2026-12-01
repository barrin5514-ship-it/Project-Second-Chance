# Spawned-server fault tests and HTTP multi-generation/expiry coverage (2026-12-01)

Status: append-only builder coverage record for task-10 item 5 (spawned-server faults, HTTP race coverage, remaining retention acceptance). Builder tests only; no independent verification of these test additions yet, no owner acceptance.

## Spawned production-server faults

`apps/server/src/private/serverStartup.test.ts` launches the real `main.ts` in a child process with an isolated temp `PSC_RUNTIME_DIR`, synthetic runtime only, `PSC_E2E_NO_KEY=1`, extraction flag off, free loopback port. It asserts:

1. **Normal startup:** `/api/health` 200, `/api/ready` 200 (`privateStorage: ready`), and the runtime lock file exists at `<dataDir>/extraction.lock.sqlite`.
2. **Lock-held fault:** the test process holds the SQLite extraction lock with its live PID; a second server process starts and stays live (`/api/health` 200) but `/api/ready` is 503 (`privateStorage: unavailable`), and the lock owner row is not silently replaced. Child processes are terminated and their exit awaited before temp cleanup.

This covers the live-lock fail-closed startup path end-to-end. Not covered: migration-failure/reconcile-failure spawned startup (source-level/source-hygiene coverage remains), shutdown lock-release ordering under SIGTERM (Windows signal semantics), and a spawned extraction-enabled workflow.

## HTTP multi-generation/expiry coverage

Added route regressions:
- One HTTP acknowledgement removes **two** outdated generations (warning lists both sorted `oldExtractorVersions`; all outdated rows/notices gone).
- Acknowledgement after the 30-day deadline has passed returns uniform 404 and leaves zero outdated rows/notices (expiry sweep before ack).
- Existing route coverage already includes: pending-notice 409 before engine/reservation/deletion; `{"retry":true}` cannot bypass 409; 409-over-replay; concurrent ack single winner; inactive ack; storage-error ack with Retry-After; foreign ack 404; shared mutation budget; sweep-only degradation/recovery; manual assertion create/confirm/context/edit/revoke/cascade.

## Gates

- Full maintained: **1117/1117 passed**, 72 files, 365.25 s, exit 0.
- API: **883/883 passed**, 52 files, 263.59 s, exit 0.
- Typecheck PASS, build PASS, audits 0, publication safety/tests PASS, secret verification PASS.

## Remaining limits

- These are builder tests; independent Codex/Claude verification of this test-only commit is not claimed (the CP-P9 implementation checkpoint remains verified at `57e7427`; test additions do not change runtime behavior).
- No browser/UI integration; CP-P10/frontend API-client work remains. No owner acceptance; publication-history blocker preserved.
- No push, merge, deployment, real records, owner-runtime access or provider transmission.

## Dated amendment — additional spawned migration-failure coverage (2026-12-01)

Added a third spawned-server fault case: prepare a valid isolated runtime, advance/replace the extraction schema marker to an unsupported future version, then launch the real `main.ts`. Result: `/api/health` 200 and `/api/ready` 200 (private storage remains live), while the extraction capability route is mounted through the authenticated degraded router (unauthenticated request → 401 rather than 404). This verifies startup migration failure keeps private service live, fails extraction closed/disclosed, and does not crash the server. Builder gates after this addition: full **1118/1118**, API **884/884**, typecheck/build/audits/publication/secrets PASS.

Not covered: successful reconciliation retry after a spawned fault, shutdown lock-release ordering under Windows SIGTERM, or a real extraction-enabled spawned workflow; these remain recorded coverage limits. No independent verification of this test-only amendment is claimed; CP-P9 implementation verification remains at 57e7427.