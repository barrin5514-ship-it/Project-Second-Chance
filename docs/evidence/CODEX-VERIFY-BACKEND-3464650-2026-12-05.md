# Codex independent backend verification — part B — 2026-12-05

**Verdict: PASS for this bounded verification of `346465019b51a5d6a2827c26bfdfd5bfe4a43ddb`.** All four required commands ran once, in the requested order, to completion, with exit 0. This is independent Codex testing, not Claude review, owner acceptance, publication authorization, or production/security compliance acceptance.

## Snapshot, environment, and dependency inventory

The supplied detached verification worktree began at the exact target, with no tracked modifications or staged overlay. Its direct parent is `9e2ec453af4bd1e2ac80a67ce2539f2e5971f61a`; that endpoint-removal change is included in this assessment. Two pre-existing untracked Part A/B evidence files were preserved. No Git write command was used.

Environment: Windows PowerShell; Node `v26.13.0`; npm `11.20.0`; Vitest `4.1.12`; Vite `6.4.6`. The full suite used the default forks pool, without a pool override, with the committed configuration's `maxWorkers: 1` and `fileParallelism: false`. No dependency installation or application configuration change occurred.

Required implementation inventory: `apps/server/src/account/accountRoutes.ts`, `accountLifecycleStore.ts`, `accountDeletionService.ts`, `recoveryExpiryService.ts`, `accountPurge.ts`, `deletionLedger.ts`; production integration in `apps/server/src/main.ts` and `app.ts`. Source dependencies include `apps/server/src/auth/` (authentication, password verification, account/session stores), `apps/server/src/avatar/sessionGuard.ts`, `apps/server/src/security/localOrigins.ts`, and `apps/server/src/legal/rateLimiter.ts`. These are committed at the target; no uncommitted implementation/test dependency contributed.

Test dependencies: all seven committed account test files, the full server/web test inventory, `tests/setup.ts`, `vitest.config.ts`, `vite.config.ts`, `tsconfig.json`, `package.json`, `package-lock.json`, and the existing installed dependencies (including Express, Supertest, SQLite, Argon2, session/CSRF libraries, TypeScript and Vitest). Publication check source: `scripts/check-publication-safety.mjs`. Supplemental probes were supplied through stdin, with synthetic credentials and in-memory databases, and created no test/source file.

## Required commands — each executed exactly once

Durations below are wall-clock seconds around each command, including launcher overhead. Raw output is in the adjacent `CODEX-VERIFY-BACKEND-3464650-2026-12-05-checks.txt`.

| Order | Exact command | Exit | Observed counts/result | Wall seconds |
| --- | --- | --- | --- | --- |
| 1 | `npm.cmd run typecheck` | 0 | No diagnostics; no test count emitted | 19.326 |
| 2 | `npx.cmd vitest run --no-cache` | 0 | **89/89 files; 1,228/1,228 tests passed** | 518.711 |
| 3 | `npm.cmd run build` | 0 | 46 modules transformed; build succeeded | 8.598 |
| 4 | `node scripts/check-publication-safety.mjs` | 0 | No prohibited content findings | 2.239 |

Vitest reported its internal duration as 513.32 seconds. It emitted a Node experimental localStorage warning. Build reported an internal 3.50 seconds and a chunk-size warning above 500 kB. PowerShell formatted native stderr warnings as `NativeCommandError` records; the preserved native exit codes for both commands were 0. No required check was canceled, retried, skipped, or replaced.

## Independent claim assessment

**a. Endpoint removal — confirmed.** Read-only `git show 9e2ec45`, current-file inspection, and production-source searches confirm removal of the recovery POST block, parser/limiter, recovery options/verifiers/hash dependency, `main.ts` recovery dependency object, and `app.ts` parser path special-case. No production recovery URL, `markRecovered` caller, or account-enable caller remains. Router construction now registers reauthentication and deletion only; no environment/configuration branch registers recovery. The remaining low-level lifecycle recovery methods and recovery-secret helper cannot re-mount the endpoint. This conclusion concerns the committed application wiring, not arbitrary replacement of injected routers by new application code.

The supplemental integrated-app probe sent valid JSON to both the canonical recovery path and its uppercase/trailing-slash variant, with stale recovery options supplied: both returned 404. A throwing counter covered lookup, lifecycle lookup, enable/disable, recovery mutation, ledger recording and `auth.establishSession`; it remained zero. The deletion-service call count did not change.

**b. Removal-test effectiveness — confirmed, with precision about scope.** The two committed removal tests explicitly expect 404 with stale recovery dependencies passed through a cast. They assert no lifecycle lookup/enable/recover calls; the second also asserts no disable call, no Set-Cookie and no recovered/session-restored response. They ran in the passing full suite. They genuinely test route absence rather than merely rejecting credentials.

Their session assertion is response-level: `fakeAuth` does not supply an `establishSession` spy. Their legacy lifecycle mock is not a complete formerly eligible recovery fixture (it inherits null verifier/immediate mode). These are limitations of the test fixtures, not evidence that the route survives: 404 is required regardless of eligibility. The independent callback-counter probe directly covered session-establishment and all stale callbacks as described above.

**c. Deletion safeguards — confirmed.** The route still chains loopback Host, exact Origin, authentication and CSRF before rate limiting, JSON parsing and behavior. It enforces a strict 4 KiB JSON parser, password length/allowed-field validation, immediate mode, DELETE confirmation, consequences acknowledgement, UUID request ID, recent session reauthentication, enabled-account lookup and current-password verification. Reauthentication has its own strict 2 KiB parser and password verification. Production uses the maintained authentication/CSRF and password implementations; limiter keys are authenticated user IDs and return 429 with Retry-After and no-store.

The corrected supplemental probe used real `createAuth` middleware, real password hashing/verification and `createApp` routing, with an in-memory account/session store and a synthetic deletion-service stub. It observed: non-loopback Host 403; non-exact Origin 403; invalid CSRF 403; anonymous deletion 401; non-JSON 415; oversized deletion JSON 413; missing reauthentication 403; wrong reauthentication password 403; correct reauthentication 204; five minutes plus 1 ms 403; exactly five minutes 200; wrong deletion password 403; valid immediate deletion 200; recovery mode/legacy fields 400; exhausted deletion quota 429 with positive Retry-After and no-store. Only the three accepted deletion requests reached the stub. This verifies route guards; it does not claim a real-data purge or production deployment.

**d. Assertions and coverage — no retained safety coverage lost.** Read-only `git diff 2b9be2e 3464650 -- apps/server/src/account/accountRoutes.test.ts` shows exactly six removed recovery-endpoint tests: recovery success/session creation; generic wrong-secret/expired/unknown failure (its fixture uses valid password); repeated recovery throttling; normalized-email throttling; concurrent recovery loser; rollback on recovery-transition exception. Those behaviors belong to the removed capability. Their assertions were deliberately removed with that endpoint, not weakened to accept its behavior.

All earlier deletion/reauthentication assertions remain. Two new tests re-express retained protection on deletion: two successes followed by 429 with error/Retry-After/no-store assertions, and anonymous 401 with no deletion-service call. Two additional tests assert endpoint removal. Declared route tests consequently change from 16 to 14. Email-normalized recovery quotas and recovery rollback/success no longer have HTTP coverage because that HTTP capability is gone; deletion quotas use authenticated IDs instead. No safety coverage for the retained HTTP capability was identified as lost. This is not a claim that the entire historical suite has exhaustive security coverage.

**e. Sweep retention — correct and deliberate.** `accountLifecycleStore.ts` defines `listPurgeWork` as `state = 'deleting' OR (state = 'recovery_pending' AND recover_until IS NOT NULL AND recover_until <= at)`. `beginExpiredPurge` independently checks the recorded deadline before claiming a pending row. `recoveryExpiryService.ts` claims expired pending rows, retries deleting rows, revokes access before purge, and leaves failed work available for retry. `main.ts` retains construction, startup sweep, 60-second interval and shutdown cleanup, conditional on the required stores being available.

Removing that sweep would remove the automatic purge retry mechanism and the only scheduled purge path found for legacy pending accounts. Retention correctly implements the owner direction: purge legacy pending accounts on their recorded schedule, prevent HTTP recovery/reactivation, and do not accelerate. The in-memory probe confirmed exclusion immediately before the deadline, inclusion of deleting work, a failed purge followed by successful retry, and legacy purge at its recorded deadline. The source retains low-level `markRecovered`, but no production caller was found; it is not an API recovery path.

**f. Backup expiry — correct bounded correction.** `git show 3464650` contains one behavioral assignment change: `backupExpiresBy = isRecovery ? requestedAt + RECOVERY_WINDOW_MS : null`. The target adds a null assertion to the existing immediate-deletion store test; no assertion is deleted or relaxed. The existing recovery-mode 30-day assertion remains unchanged. The probe verified both returned null and persisted SQL NULL for a new immediate deletion, and unchanged 30-day recovery expiry.

The route already emits `backupExpiresBy: null`, `backupCleanup: 'unknown'`, and reports a completed live-data deletion as still deleting while backup cleanup is unknown. New immediate-deletion lifecycle/ledger events no longer invent a 30-day backup deadline. Existing rows and idempotent replays are preserved rather than migrated; legacy recovery scheduling is unchanged. This does not establish backup cleanup, seven-day completion, or any retention guarantee. Builder RED claims in commit messages were inspected but were not independently replayed; no historical TDD evidence is fabricated here.

## Supplemental probe results and preserved failure

Exact launcher: `node --import tsx --input-type=module`, source supplied on stdin. First attempt: exit **1**, **2.270 seconds**, zero completed probe checks; registration expected 201 but received 403. The fixture injected a far-future time while Express generated cookie expiry using real time, so the session-store prune immediately expired the bootstrap session. This was a probe setup failure, not a failing required suite or evidence of a deletion regression.

The corrected independent fixture starts at `Date.now()` and advances the injected clock only for the boundary probes: exit **0**, **1.887 seconds**, **26/26 probe checks passed**. The initial failure and correction are both preserved in the checks file. No application/test/config/package changes or required-check reruns were made. These probes are independent verification, not newly authored TDD tests.

## Final state and limits

Final read-only verification confirms detached HEAD remains **`346465019b51a5d6a2827c26bfdfd5bfe4a43ddb`**, with no tracked or staged modification. Only the requested report and checks file were added; the two pre-existing untracked evidence files remain preserved. Build output is ignored. No checkout, switch, commit, push, merge, deployment, migration, live provider request, real record processing, or owner runtime modification occurred.

Raw output is retained with absolute worktree paths replaced by `[verification-worktree]`; mixed PowerShell output encoding was normalized to UTF-8 without changing command results. The single required publication scan occurred before this report and the supplemental output were finalized; a subsequent in-memory scan of these two final evidence texts is recorded separately in the checks file, without rerunning that required command.

**Required checks not run: none.** Browser/Playwright, publication-history scans, standalone publication-scanner tests, actual Claude review, production backup/recovery/key-custody acceptance and owner merge approval were not part of these executed checks. Existing publication-history and production-readiness gates remain open. No material code defect was identified within the requested scope.
