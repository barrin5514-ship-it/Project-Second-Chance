# T-PS-6c root-cause investigation - 2026-11-30

Codex investigator; base `bcc92d8fa39ec61d82a857891b116ec30d1c0aa0`, branch `feature/myra-l2-tps6c-diagnosis`. This is a new record; the earlier flake report remains historical. No checkpoint PASS, independent certification of this correction, Claude review, owner acceptance, push or merge is asserted.

## Finding

The fixture inherits the guarded child's deliberately empty environment. Node v26.13.0 / libuv 1.52.1 constructs a new environment block for `spawn`. With no entries and no required variables available in the parent, `make_program_env` allocates `(1 + env_len) * sizeof(WCHAR)` with `env_len = 0` and writes one NUL. The Windows API requires an empty Unicode environment block terminated by **two** UTF-16 NULs. The second character is outside libuv's allocated buffer. Whether adjacent memory happens to be zero explains the nondeterminism. Actual heap bytes were not sampled with a debugger; this memory mechanism is established by the version-tagged source plus the controlled native and environment experiments below, rather than a memory dump of the installed binary.

If Windows rejects the malformed environment first, the spawn throws synchronous `EINVAL`, the fixture's catch exits 4, and the launcher correctly returns 13. No active-limit message was observed on this path. If environment validation permits the call to reach the active-process limit, the native error is 1816 (quota), libuv maps it to `UNKNOWN`, message 3 is observed, and the launcher returns 15. Node's synchronous error path is deliberate for errors outside its small asynchronous error allow-list. The 20-second timer cannot prevent `process.exit(4)` in the catch. More drain time cannot turn a pre-limit argument rejection into a quota violation.

This is a Node/libuv spawn-environment edge case in the fixture, with truthful launcher exit classification; the observations do not establish a descendant containment escape or completion-port ordering defect. Job notifications are also documented as non-guaranteed, so no claim of universal guaranteed notification delivery is made.

## Controlled evidence

All diagnostic variants use copies inside this workspace, synthetic input, the existing native launcher and bounded job cleanup. Every sample is retained; no retry-until-pass logic exists.

| Experiment | Observed results |
| --- | --- |
| Original mandatory test, initial 5-run sample | 5/5 passed; does not disprove flake |
| Original mandatory test, predeclared 20-run sample | 15 passed, 5 failed, failures all expected 15 / actual 13; runner exit 1 |
| Original complete native files, stable source | 37/37 passed, exit 0 |
| Trace with original empty environment, N=15 | 12 code 15 / synchronous UNKNOWN with message 3; 3 code 13 / synchronous EINVAL without message 3 |
| Accounting trace, N=12 | 11 code 15, 1 code 13; failing path still TotalProcesses=2 |
| Detached spawn, N=10 | 9 code 15, 1 code 13; later libuv job assignment is not necessary for failure |
| windowsHide spawn, N=20 | 14 code 15, 6 code 13; console flag alone does not fix it |
| One synthetic descendant variable, traced, N=30 | 30 code 15, with message 3; no EINVAL |
| Native deliberately malformed empty block, N=3 | 3 Win32 error 87, launcher 11 before guarded child exists |
| Native second creation into already occupied job, valid double NUL, N=5 | 5 Win32 error 1816, message 3, launcher 15 |
| Same native second creation, second WCHAR deliberately nonzero, N=5 | 5 Win32 error 87, no message 3, original hello returns 0 |
| Diagnostic active limit relaxed to 8, empty environment, N=10 | 10 successful spawns; no EINVAL reproduced in this sample |
| Same relaxed-limit diagnostic, synthetic variable, N=5 | 5 successful spawns |

Every completed traced production-limit run confirmed the job empty. The relaxed-limit probes deliberately permit the synthetic descendant only in copied launchers and confirm cleanup. They are explanatory controls, not tests of the production limit.

## Rejected candidate and investigator mistakes

A candidate classified lifetime `TotalProcesses > 1` as a descendant. A notification-loss regression failed 13 vs 15 before it and passed afterward, but full native testing rejected the candidate: **18 passed / 20 failed (38)**, exit 1. It falsely classified ordinary runs as 15. Image-name tracing found `conhost.exe` admitted alongside `node.exe`; even a normal hello reported total=2. Do not use total > 1, active > 1, or every NEW_PROCESS message as proof of a user descendant. The candidate and its regression were removed; its patch and raw results remain locally under `.setup/tps6c-runtime/`.

One subsequent attempted baseline run was contaminated by an investigator line-ending restoration during execution: **15 passed / 22 failed (37)**, exit 1, including launcher hash mismatches. It is invalid as behavioral baseline evidence. The launcher was then restored to its exact committed bytes and SHA-256 `7d5b148e3f58e63647fd378cc20de077bfc3e0b0d233642862adf7d0b2d382f2`; the stable baseline above ran to completion without source mutation. The invalid run is preserved, not replaced by the stable result.

## Bounded correction and dependency inventory

Only `apps/server/src/private/testFixtures/containment/descendant.mjs` changes the tested behavior: the attempted descendant receives exactly `{ PSC_SYNTHETIC_CONTAINMENT_PROBE: '1' }`. The guarded child still receives zero variables. The native spawn attempt, assertion 15, limits, cleanup, 20-second fixture lifetime and 1-second drain remain intact. No production launcher or pin change is retained. The existing mandatory assertion supplied genuine RED evidence before this correction; no new application behavior was added and no unrelated TDD history is backfilled.

Required changed file: the descendant fixture. Source dependencies: `extractionContainment.ts`, `extractionLauncher/launcher.ps1`. Test dependencies: `extractionContainment.test.ts`, `extractionNativeIndependent.test.ts`, their existing fixtures, extraction engine/child modules, `vitest.config.ts`, `tests/setup.ts`, `package.json`, `package-lock.json`, installed locked dependencies, Windows native APIs and system PowerShell. Reproduction tools: `scripts/diagnostics/tps6c.mjs` and `scripts/diagnostics/tps6c-repeat.mjs`. Risks/requirements: R10 runtime behavior, R13 containment, R09/AD-09 evidence; T-PS-6c/T-C-5 and unchanged T-C-8. No risk is closed by this report.

## Commands and environment

Windows 10.0.26300; Windows PowerShell 5.1.26100.10068; Node v26.13.0; libuv 1.52.1; npm 11.20.0; Vitest 4.1.12. TEMP/TMP for test runners and diagnostics point inside `.setup/tps6c-runtime`; there is no outside source/worktree copy and no real `.env` read. Add-Type uses native PowerShell, not BMAD or uv. The diagnostic script reports Win32 errors before other API calls can overwrite them.

Commands are relative to this workspace:

```text
node scripts/diagnostics/tps6c.mjs trace 15
node scripts/diagnostics/tps6c.mjs accounting 12
node scripts/diagnostics/tps6c.mjs detached 10
node scripts/diagnostics/tps6c.mjs hello 2 bcc92d8
node scripts/diagnostics/tps6c.mjs hide 20 bcc92d8
node scripts/diagnostics/tps6c.mjs env 30 bcc92d8
node scripts/diagnostics/tps6c.mjs poison 3 bcc92d8
node scripts/diagnostics/tps6c.mjs native-good 5 bcc92d8
node scripts/diagnostics/tps6c.mjs native-poison 5 bcc92d8
node scripts/diagnostics/tps6c.mjs relaxed-empty 10 bcc92d8
node scripts/diagnostics/tps6c.mjs relaxed-env 5 bcc92d8
node scripts/diagnostics/tps6c-repeat.mjs baseline-focused 5
node scripts/diagnostics/tps6c-repeat.mjs baseline-focused-20 20
node scripts/diagnostics/tps6c-repeat.mjs corrected-focused-30 30
node scripts/diagnostics/tps6c-repeat.mjs corrected-native-2 2 full
```

First three diagnostic commands ran before the final correction, using the original launcher. Specify `bcc92d8` as the fourth argument to reproduce that source explicitly. The repeat tool executes `node node_modules/vitest/vitest.mjs run`, selects the containment test and `-t T-PS-6c` for focused sampling, or both native files for `full`, always with `--no-cache --maxWorkers=1 --reporter=json`. It saves each exit status/report and returns 1 if any sample fails. The standalone native baseline used the same Vitest arguments and both file paths.

Setup failures are not behavior RED: an initial Vitest command failed because dependencies were absent; `npm` was blocked by PowerShell script policy, so `npm.cmd` was used; ordinary `npm.cmd ci` failed certificate validation. Process-local `NODE_OPTIONS=--use-system-ca` resolved certificate trust. Installation with lifecycle scripts then failed rebuilding better-sqlite3 because Python was unavailable. `npm.cmd ci --cache .setup/npm-cache --no-audit --no-fund --ignore-scripts --fetch-retries=0` succeeded, 362 packages, with system CA enabled. Native modules requiring those install scripts remain a broader-suite limitation. No TLS verification or machine policy was disabled.

## Final verification and Git disposition

Final fixed-count and publication results are recorded in the dated completion amendment below after execution. These are working-tree investigator checks, not clean committed-checkpoint verification.

The checkout's `.git` is a worktree pointer whose index lives outside the permitted workspace. `git restore` failed creating its external index lock (permission denied). The investigator restored only their own experimental edits using read-only `git show` plus writes inside this workspace, then verified the launcher hash. A commit cannot be made within current filesystem permissions. No external Git metadata, global trust setting, alternate index, push or merge is used to evade that boundary. HEAD stays `bcc92d8`; the final scoped work is preserved locally. A separate independent agent must verify any future committed correction; the author cannot certify it.

## Primary references

- [Node v26.13.0 libuv Windows process code](https://raw.githubusercontent.com/nodejs/node/v26.13.0/deps/uv/src/win/process.c): `make_program_env`, especially lines 622-731; `uv_spawn`, lines 882-885 and 1002-1014.
- [Node v26.13.0 child_process implementation](https://raw.githubusercontent.com/nodejs/node/v26.13.0/lib/internal/child_process.js): synchronous throw for errors outside the asynchronous allow-list, lines 421-457.
- [Node v26.13.0 libuv Windows error mapping](https://raw.githubusercontent.com/nodejs/node/v26.13.0/deps/uv/src/win/error.c): ERROR_INVALID_PARAMETER maps to UV_EINVAL; unlisted quota error maps to UV_UNKNOWN.
- [Microsoft CreateProcessW](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-createprocessw): Unicode environment termination requires four zero bytes.
- [Microsoft job completion-port contract](https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-jobobject_associate_completion_port): ordinary job messages have no delivery guarantee.
- [Microsoft job accounting fields](https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-jobobject_basic_accounting_information): lifetime counters include terminated/failed associations; this alone cannot distinguish a console host.

## Completion amendment - 2026-11-30

- Corrected mandatory focused assertion: **30/30**, each runner exit 0; each invocation selects 1 test and skips the other 18 tests. This is 30 executions, not 570 passes.
- Corrected complete native files: **37/37 twice**, each runner exit 0; durations 116,914 ms and 108,757 ms. These runs also exercise original hello/empty-environment, memory, crash, control, setup, handle isolation, launcher-death, Add-Type and malformed-input assertions. The focused batch and the first native batch overlapped in independent process runtimes; no tested source was mutated during these final runs.
- Portable raw metadata and per-run results: [JSON evidence](MYRA-L2-T-PS-6c-root-cause-2026-11-30.json). Ignored local raw runner reports and rejected-candidate patch remain under `.setup/tps6c-runtime/`. The JSON contains file SHA-256 values for the tested dependency inventory.
- `node --check` passed for both diagnostic scripts and the changed fixture; `git diff --check` passed. No refactor of application behavior was needed.
- Current-file publication scan: exit 0. Publication safety tests: 12/12, exit 0. The initial publication batch also ran history-check tests: 8/8. Its history checker reported an existing session-cookie finding at commit `19c3e8ab5ca2`, `.probe-a7/out.txt`; the checker was not clean. The initial batch's final process exit 0 came from the last test command and does **not** represent a clean history scan. A standalone status-capturing history check was started separately.
- Boundary correction: the first publication-helper test invocation inherited the OS temporary directory and its tests created/removed synthetic test repositories there. This was an investigator isolation mistake, not a copy of application source or another project. All containment runs used workspace-local TEMP/TMP; the subsequent publication safety test invocation explicitly used workspace-local TEMP/TMP. No claim is made that the first helper invocation obeyed the workspace-only runtime boundary.
- Broader maintained-suite results and the standalone history-check exit status will be appended when those commands finish. No passing committed checkpoint or acceptance gate is claimed.

Further completion entry: the standalone `npm.cmd run check:publication:history` exited **1**, reporting the same historical session-cookie finding. Workspace-local `npm.cmd run test:publication:history` passed **8/8**, exit 0. The earlier helper-isolation exception remains visible above.

Attribution precision: Win32 87 and 1816 were captured immediately in the controlled native calls, not by intercepting the installed Node executable's internal call. Actual Node observations are EINVAL/UNKNOWN and the accompanying job messages. The source-level empty-buffer explanation and pre-limit ordering are supported by those controls; the specific adjacent heap bytes in a failing Node process were not directly inspected. Broader process census is not certified (a read-only CIM query was denied); existing held-handle native tests and empty-job observations are the cleanup evidence for this scope.

The owner's direct-fixture observation (20-second lifetime) is consistent with this finding: an ordinary direct shell run inherits nonempty variables, whereas the guarded child has an empty environment. Direct duration alone does not reproduce the failing spawn-environment precondition. The owner-provided direct-run measurement was not reclassified as a newly executed investigator test.

Final maintained-suite entry: `node node_modules/vitest/vitest.mjs run --no-cache --maxWorkers=1 --reporter=json --outputFile=.setup/tps6c-runtime/maintained-suite.json` completed with **981/981 passed, 65 files, 0 skipped, exit 0**. TEMP/TMP were workspace-local. A Node experimental localStorage warning occurred; no test failed. This observed result supersedes the earlier prospective broader-suite limitation from the failed native-package installation, without turning that failed install attempt into a success claim.

The suite created an untracked `test-keys` directory absent from initial inventory/status. Metadata inspection found one generated synthetic key file; no contents were read into assistant context. Automatic approval review rejected both recursive directory cleanup and a narrower, location-checked single-file cleanup, with the stated reason **blocked by policy**. The generated file therefore remains untracked and must not be staged or published. No further deletion mechanism was attempted. This is an outstanding local cleanup limitation, not application source or evidence for a passing cleanup gate.

These are investigator working-tree results on the documented base plus the scoped fixture correction. HEAD remains `bcc92d8fa39ec61d82a857891b116ec30d1c0aa0`. Commit creation remains blocked by the external index write restriction; no alternate Git metadata or outside application checkout was created. Independent verification of a future committed snapshot and actual separate review remain OPEN, as do owner acceptance and publication gates. The correction removes the malformed environment input precondition; finite samples do not guarantee delivery of every future Job Object notification on every host.
