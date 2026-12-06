# Independent integrated-candidate verification — December 5, 2026

**Verdict: CHANGES_REQUIRED.** Codex independently tested exact detached commit `4bd74a4193d26ff236855fb7a8670cb1ad0b6322`. The full unit suite, typecheck, build and real-server deletion probes passed. Browser observations include a reproducible-in-this-run mobile disclosure acceptance failure in both projects, two browser-launch failures, and an interrupted teardown with no natural runner exit code. No retry or corrective application edit was made.

Raw output: [CODEX-VERIFY-INTEGRATION-4bd74a4-2026-12-05-checks.txt](CODEX-VERIFY-INTEGRATION-4bd74a4-2026-12-05-checks.txt).

## Snapshot, independence and dependencies

- Verification used only the assigned detached worktree. Initial tracked tree was clean; `.pw-browsers/` was the sole pre-existing untracked item. HEAD remained unchanged. No Git write, checkout, commit, push, merge, installation, migration command, deployment or provider contact was performed.
- Codex did not implement this candidate. This report is independent testing and bounded source inspection, not an actual Claude review or owner acceptance. Historical commit-message TDD claims quoted in raw output were not independently reconstructed or certified here.
- Implementation inventory: committed `apps/server/**`, `apps/web/**`, server containment fixtures, and `scripts/check-publication-safety.mjs`. Test inventory: committed `apps/**/*.test.ts`, `apps/**/*.test.tsx`, `tests/setup.ts`, `vitest.config.ts`, `tests/e2e/**`, and `playwright.config.ts`. Dependency inventory: committed `package.json`/`package-lock.json`, existing installed `node_modules`, and the explicitly supplied, untracked `.pw-browsers` artifacts. No uncommitted source overlay contributed. Browser artifacts were incomplete for the full Chromium channel.
- Versions: Node `v26.13.0`; npm `11.20.0`; TypeScript `5.7.2`; Vitest `4.1.12`; Vite `6.4.6`; Playwright `1.65.1`; tsx `4.23.15`; better-sqlite3 `13.2.0`; pdf-lib `1.17.1`.
- Only the two requested evidence files were intentionally added. Required commands also generated ignored build/browser output. Application, test, configuration, package and `.pw-browsers` files were not edited. The raw log was normalized from PowerShell encoding to UTF-8, and absolute worktree paths were replaced with `<worktree>` before the publication scan.

## Part 1 — sequential, one invocation each

Durations below are measured command wall time, including launcher overhead.

| Exact command | Exit | Result/count | Duration (seconds) |
| --- | ---: | --- | ---: |
| `npm.cmd run typecheck` | 0 | Typecheck passed; no test count | 20.4675646 |
| `npx.cmd vitest run --no-cache` | 0 | **123 files, 1,758 tests passed; 0 failed** | 745.9981358 |
| `npm.cmd run build` | 0 | Build passed; 135 modules transformed | 3.5791399 |
| `node scripts/check-publication-safety.mjs` | 1 | Exactly one finding, described below | 4.3705375 |

Vitest's own duration was `741.71s`. It emitted Node localStorage experimental warnings. Vite reported that a module imported both statically and dynamically would not move into another chunk; build still exited 0.

The scanner's **only** finding was `generic-secret-token` in `.pw-browsers/chromium_headless_shell-1255/chrome-headless-shell-win64/locales/nl.pak`. This is the pre-existing injected browser artifact identified in the assignment, not a substantiated application credential/code finding. The scan remains exit 1; its finding was neither deleted nor suppressed. The browser directory was not altered.

## Part 2 — browser regression: observed results, uncertified

Command: `npx.cmd playwright test --config playwright.config.ts`, with `PLAYWRIGHT_BROWSERS_PATH=<worktree>/.pw-browsers`. One worker, no retries, isolated config-created runtime, no provider key. It ran only after all Part 1 commands finished.

| Project | Printed passed | Printed failed | Printed skipped | Total |
| --- | ---: | ---: | ---: | ---: |
| chromium | 31 | 3 | 0 | 34 |
| chromium-narrow | 31 | 1 | 2 | 34 |
| **Combined** | **62** | **4** | **2** | **68** |

These counts were calculated from all 68 printed result lines, not inferred from successful process completion. **Natural Playwright exit code: missing.** No final summary was emitted. The run hung in teardown after the last result. A bound of 15 minutes total / 90 seconds after results was established; after more than 90 seconds with all result lines printed, external `taskkill /PID 4324 /T /F` was attempted against the identified runner tree and failed with exit 1, Access denied. Interrupting the original execution session then returned interruption status 1. That status is **not** a natural Playwright exit code. The wrapper did not finalize its duration; an exact completed browser-run duration is unavailable. Runner start was observed at 19:48:25 local time.

After interruption, all eight known runner/server process IDs were absent, and TCP probes found no listeners on 3001 or 5173. Unrelated pre-existing Node processes were preserved. The real-server probes began only after this cleanup check.

Cleanup limitation: automatic approval review rejected the attempted removal of the config-created `test-results/e2e-runtime-4324`, reporting **blocked by policy**. That deletion command did not execute; the ignored Playwright runtime remains, along with ignored failure artifacts. No alternate deletion method was attempted. This is separate from Parts 3–4, whose two temporary runtimes were successfully removed. A later Node-process inventory contained only the three pre-existing processes.

### Substantiated failure and execution gaps

1. **Candidate mobile disclosure acceptance failure:** `tests/e2e/foundation.spec.ts:97`, assertion at line 102, failed in both projects at 375 × 667. `getByText(/fictional classroom demonstration/i).first()` had viewport ratio **0** throughout the 5-second assertion timeout. The saved screenshot also shows the initial phone viewport without this disclosure. The horizontal-overflow assertion follows the failing assertion and therefore was not reached in this test. This establishes the candidate's failure of the existing initial-viewport disclosure expectation; it does not establish which historical commit introduced it or that the disclosure is absent from the document.
2. **Environment-blocked back/forward-cache behavior:** Chromium tests at `tests/e2e/legal.spec.ts:500` and `:521` failed before exercising their behavior. They explicitly launch `channel: 'chromium'`, whose `.pw-browsers/chromium-1255/chrome-win64/chrome.exe` executable was missing. The injected headless-shell browser supported the other tests. Neither restoration behavior is verified by this run. The same two tests were intentionally skipped by the existing config/test logic in chromium-narrow. No browser installation or artifact change was attempted.
3. **Teardown certification gap:** all printed browser results remain observed/uncertified because of the missing natural exit. No browser PASS is claimed.

No other application regression was substantiated. Printed successful cases include account sessions/CSRF/isolation, legal-result handling and session clearing, health/retry, and private document upload/download/deletion. These observations do not cancel the failures above.

## Part 3 — immediate account deletion, real server

An in-memory Node HTTP/SQLite driver launched `node --import tsx apps/server/src/main.ts` on loopback port 3191 with a newly created OS temporary `PSC_RUNTIME_DIR`, private data/key overrides inside that runtime, `PSC_E2E_NO_KEY=1`, and `PSC_EXTRACTION_ENABLED=0`. It used a cookie jar, fresh CSRF tokens, and Origin `http://127.0.0.1:5173`. No probe script or synthetic PDF was written into repository files. Passwords, cookies, account identifiers and runtime contents were not logged.

Confirmed sequence and outcomes:

- Fictional `@example.test` registration **201**, login **200**, case creation **201**; generated synthetic PDF upload **201**.
- Password reauthentication **204**.
- `POST /api/account/deletion`, with password, `confirmText: DELETE`, `mode: immediate`, `acknowledgeConsequences: true`, and `randomUUID()` v4 request ID: **200**.
- Response: `state: deleting`, `mode: immediate`, `recoverBy: null`, `backupExpiresBy: null`, `backupCleanup: unknown`. HTTP request-state wording is distinguished from the database's terminal state.
- Fresh-CSRF later login **401**; original session `GET /api/cases` **401**.
- Read-only inspection of the temporary `psc-auth.sqlite`: lifecycle state **deleted**, user row **gone**, created private-case row **gone**, latest deletion-ledger event state **deleted**.

Part 3 reached all checks and passed within the combined probe command, which exited **0**. It contributed **15 assertions including server cleanup**.

## Part 4 — legacy recovery expiry, real server restart

A second temporary runtime and server on loopback port 3192 created two fictional accounts and a case for each. The server was stopped before direct synthetic fixture setup in SQLite: both lifecycles were set to legacy `recovery_pending`, mode `recovery`, with disabled users. A's recovery deadline was in the past; B's was seven days in the future. Restarting the real entry point triggered the existing startup sweep.

Confirmed after restart:

| Account | Lifecycle | User | Case | Ledger |
| --- | --- | --- | --- | --- |
| A, expired | deleted | gone | purged | latest event deleted; A was the only purged account |
| B, future | recovery_pending | retained | retained | no accelerated purge asserted |

Part 4 passed within the combined command, contributing **17 assertions including server cleanup**. Combined Parts 3–4: **32 assertions**, **exit 0**, driver duration **5.663 seconds**. These are ad hoc probe assertions, not additional Vitest tests. All three owned server launches exited after cleanup, both SQLite handles were closed, and both disposable runtime directories were removed after verifying their absolute targets were under the expected OS temporary directory and task-specific prefix.

## Part 5 — bounded integration inspection

- `dd44dbc` has backend `0e074c4` and UI `2f30553` as parents. The containment fixture is **not literally byte-identical to both parents**: backend blob `ea2b47e7b42703c588ef254bf5fa2476a0da655b` lacks its final newline; UI and merge blob `ff474b0d26e1c858478174c881fbfef3fa3d9de6` include it. This is the entire difference. The resolution preserves behavior; the merge-message byte-identity statement is inaccurate by one final newline.
- `tests/e2e/foundation.spec.ts` matches the UI rewrite exactly: both merge and UI blob `bda009b5f366e0e4fb3ec274cdd5c756f5d082e9`. Its mobile assertion nevertheless failed as recorded above.
- `vitest.config.ts` retains server `testTimeout: 20_000`, sequential workers, and the `server-native` extraction group containing containment, engine and native-independent tests. The full successful Vitest run included this configuration.
- `package.json` and `package-lock.json` match `2f30553` exactly. Respective blobs are `65721b9748747b942c7783f6e1889c98122a61b5` and `60b41ae9a882f894b39653d3910a8542c666678c`. The UI dependency set includes `@anam-ai/js-sdk` `4.30.1`.
- `git diff 0e074c4 HEAD -- apps/server` shows only the final-newline fixture difference. No backend application functionality was dropped by that comparison. The merged router includes `/api/auth/reauthenticate` and immediate `/api/account/deletion`, and does **not** register `/api/account/recovery/verify`. The two real-server probes also exercised the relevant deletion/sweep paths.
- `b61f5c8` only changes the purge-target label/comment in `AccountDeletionSection.tsx` and adds 26 lines to `AccountDeletion.test.tsx`. No test lines or assertions were removed. Its new test is part of the 1,758-test successful suite. This independently verifies current behavior, not historical RED execution.
- `4bd74a4` changes only `docs/presentation/DEMO-DAY-RUNBOOK-2026-12-04.md` and `docs/presentation/PRESENTATION-REFRESH-2026-12-05.md`.

### Myra requirement coverage

All listed files were included in the successful full Vitest run; there were no failed/skipped unit tests reported.

| Requirement | Test files | Current result |
| --- | --- | --- |
| Page-aware guidance and explicit boundaries | `apps/web/src/myra/PageGuidance.test.tsx`, `apps/web/src/myra/MyraPage.test.tsx` | Passed in integrated unit suite |
| Sitewide dock, open/close/focus and simulated disclosure | `apps/web/src/myra/MyraSitewideDock.test.tsx` | Passed in integrated unit suite |
| Voice commands refuse deletion | `apps/web/src/voice/voiceCommands.test.ts`, `apps/web/src/voice/VoiceControl.test.tsx` | Passed in integrated unit suite |
| Labeled local browser read-aloud and Myra speech coordination | `apps/web/src/voice/VoiceControl.test.tsx`, `apps/web/src/voice/browserSpeech.test.tsx`, `apps/web/src/myra/AnamMyraPanel.test.tsx` | Passed in integrated unit suite |

## Limits and remaining gates

Every requested command/probe was attempted once. No required Part 1 command or HTTP/SQLite probe was omitted. Browser restoration behavior was blocked in two Chromium tests, intentionally skipped in two narrow-project cases, and the complete browser run remains uncertified. The separate `tests/e2e-ui` suite was not requested or run by this config. Publication-history scans/tests and the standalone publication test suite were not run; no evidence was staged or published and no history/publication clearance is claimed. The required current-file scanner ran once before the final report was created; it was not rerun against this finished report.

Relevant existing requirement/risk links: session and account isolation FR-01/02/05 and R05/R11; deletion FR-04, NFR-05 and R18; responsive/readable behavior NFR-13/15/16/17 and R20; independent evidence R23. These results do not close recovery, backup/no-resurrection, key-custody, production, legal/provider, publication-history, actual independent-review or owner-approval gates. No assertion was weakened and no failed check was treated as a waiver.

Required disposition: resolve the mobile-disclosure acceptance failure, provide the missing full Chromium dependency through an authorized environment step, and obtain a fresh certified browser run. The known injected `.pak` publication finding and the merge-message newline discrepancy remain explicitly separate from application regressions. No fixes, artifact changes or further runs were performed in this verification.
