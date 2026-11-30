# MYRA-L2-EXTRACT-ENGINE-01-CONTINUE: CP-1 containment checkpoint (2026-11-29)

Builder: Claude, the assigned builder for this task. **This is builder evidence only. It is not self-certification and not independent verification.** No risk is closed, and no finding is closed. Base: `d7519a82eb6be90fd9c3cc3c0ed9b294af868aaf` (contract revision 5). Commits `426fd7b`, `26053f5` and `8fd857f`, along with every WIP file (`JobLauncher.cs`, `buildLauncher.mjs`, `hello/alloc/descendant/hang.mjs`), are preserved unchanged. The one exception is `extractionContainment.test.ts`: its WIP T-C-2, which was invalid RED because Smart App Control blocked the compiled helper, is replaced by the tests below. The original stays in history at `8fd857f`.

## Status

| CP | State |
|---|---|
| CP-0 dependency | Done earlier (`426fd7b`) |
| CP-1 containment (PowerShell launcher) | **Builder GREEN, 16/16 targeted tests.** ADR-0005 written before implementation. Awaiting independent verification. |
| CP-2 transport | Done earlier (`26053f5`), not changed |
| CP-3 child, pre-scan, page states, oracle | **Not started.** Out of time budget. |
| CP-4 canonical text, matcher, schema | **Not started** |
| CP-5 parent lifecycle and integration | **Not started** |

The engine (`extractDocument`) **does not exist yet**. No PDF.js extraction, page states, font oracle, matcher, closed-schema validation, lifecycle precedence or confirmed-never-spawned path is implemented. The acceptance criteria for CP-3/4/5 are **not met**.

## Files in this checkpoint

- `docs/adr/0005-extraction-launcher-powershell-job-object.md`: the ADR, required before CP-1.
- `apps/server/src/private/extractionLauncher/launcher.ps1`: the launcher, with the Job Object C# embedded for `Add-Type`. SHA-256 `0c8aac739ab79b9ebdc8b253fd44594f31c69c9ad1509f8b25e737f043b3f895`. Its equality with the committed file is enforced by T-PS-1.
- `apps/server/src/private/extractionContainment.ts`: pin verification, the PowerShell path, arguments, the environment allow-list and `spawnContained`.
- `apps/server/src/private/extractionContainment.test.ts`: the CP-1 tests.
- `apps/server/src/private/testFixtures/containment/echo.mjs` and `crash.mjs`: new synthetic fixtures.

Dependency inventory: no new package. Source dependencies are Node built-ins (`child_process`, `crypto`, `fs`, `path`, `url`), the system `powershell.exe` 5.1.26100.10068 with CLR 4.0.30319.42000, and `kernel32`. The test dependency is the existing `vitest` 4.1.12.

## TDD record (actual commands)

Every run used `npx vitest run apps/server/src/private/extractionContainment.test.ts`.

1. **RED.** The stub `launcher.ps1` contained only `exit 16`, and the stub `extractionContainment.ts` had an empty hash and allow-list, the bare `powershell.exe` path and pass-through env. Result: **15 failed, 1 passed (16)**. Every failure was a behavioral assertion: `expected 16 to be 0/10/12/13/14/15`, `expected '' to be '<sha>'`, `expected false to be true` (path not absolute) and `expected [] to deeply equal [...]`. Each stub process actually ran, so these are not import errors or Smart App Control failures. **T-PS-5 (timing) passed against the stub,** so it is not prospective RED evidence.
2. **First implementation: 12 failed, 4 passed.** The launcher exited `3221226356` (`0xC0000374`, heap corruption) after 12-30 s. The cause was `string` members in the `STARTUPINFO` struct used with `GetStartupInfoW(out …)`. They were changed to `IntPtr`, and no test was changed.
3. **GREEN: 16 passed (16)**, vitest exit 0, duration 19.70 s.
4. `npm run typecheck` (tsc 5.7.2) exited 0.
5. Afterwards, `Get-CimInstance Win32_Process` found no `launcher.ps1` or fixture processes left over. The only match was the query's own command line.

**Refactor:** none beyond the fix in step 2. **Full regression was not run** (out of scope for this assignment).

## What the tests show (builder, this host)

- T-PS-1: the pin equals the committed file. A tampered or missing launcher fails verification, and `spawnContained` returns `launcher-unavailable` without spawning.
- T-PS-2: the launcher is invoked as the absolute `%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe` with `-NoProfile -NonInteractive -ExecutionPolicy Bypass -File`. The arguments are paths plus the fault enum, and there is no `-Command`.
- T-PS-3: the launcher environment is exactly the 11 libuv-required names. Sentinel and `.env`-style names (`NUANCE_API_KEY`, `SESSION_SECRET`, `PSC_SENTINEL_SECRET`) are dropped. *This is a unit test of `buildLauncherEnv`. The launcher process's own observed environment is not asserted from inside the launcher.*
- T-PS-6a/T-PS-10/T-C-8/T-C-11: the child exits 0 and receives exactly 70,000 bytes (the SHA-256 matches). Its environment has 0 variables, and a server-side sentinel is absent. `eval` and `new Function` are blocked, and `process.dlopen` fails with `ERR_DLOPEN_DISABLED`. `execArgv` is exactly the four fixed flags.
- T-PS-6b/T-C-1: a 400 MiB `Buffer` allocation exits `12`, and the fixture's `allocated` marker never appears.
- T-PS-6c/T-C-5: a descendant spawn attempt exits `15`.
- T-PS-6d: a hanging child plus the control byte `0x54` exits `14`. T-PS-11/T-C-7: control-pipe EOF also exits `14`.
- A child exiting with code 5 → `13`.
- T-PS-7/T-PS-9/T-C-3: the faults `create`, `set`, `readback`, `assign`, `resume` and `compile` each exit `10` with zero stdout bytes, so the child produced no output. Each launcher-side step is forced through `-TestFault`. This shows fail-closed handling at those points; it does not show every Windows error path.
- T-PS-5: spawn to exit for the launcher plus a hello child took 1,086 / 1,149 / 1,316 ms (N=3).

## Limitations and items not done (honest)

- **T-C-4 (`IsProcessInJob`)** is checked inside the launcher, fail closed. No test observes it from outside.
- **T-PS-8** (the child holds neither the job handle nor the control pipe) has no test. It rests on `PROC_THREAD_ATTRIBUTE_HANDLE_LIST` plus a NULL-security job handle. The handle list has three entries (stdin, stdout, NUL stderr), which differs from the contract's two. The ADR records this deviation.
- **T-PS-4** (removing each launcher allow-list variable fails closed) is not done. The measurement showed PowerShell runs with `env: {}` because libuv re-injects the 11 names. So removing a name from the request cannot remove it from the launcher, and this test as written in the contract cannot be meaningful on this Node version. This needs reviewer input.
- The "child never ran" assertion for the fault tests is "no stdout bytes". No filesystem sentinel is used.
- **T-C-6** (killing the launcher triggers `KILL_ON_JOB_CLOSE`, then degraded), **T-C-9** (missing launcher) and **T-C-10** (codes outside the closed set) are server-lifecycle behaviors that belong to CP-5, which is not done.
- `Add-Type` may write transient CodeDom files under `%TEMP%`. This was not fully measured: no top-level `%TEMP%\*.dll` appeared, and subdirectories were not watched.
- The memory-limit result is the launcher code `12` only. Mapping it to `failed/too-large/memory` is CP-5.
- Timing came from N=3 on an idle dev host.
- The upload validator remains outside any job (R13 stays OPEN). A Job Object is not a security sandbox.

## Remaining work (CP-3/4/5) and the reason it is not done

The 60-minute budget was used on the CP-1 ADR, the measurements (Smart App Control and `Add-Type`, the environment, stdin and timing) and TDD, including diagnosing the heap-corruption defect. CP-3 (pre-scan, raw/decoded feature scan, structural font walk, committed Annex D/AGL tables, `originalCharCode` oracle, page states), CP-4 (canonical text, matcher, closed schemas) and CP-5 (`extractDocument` lifecycle, precedence, exactly-once settlement, confirmed-never-spawned, degraded state, 5 s wall budget) are still to be built with prospective TDD. Nothing is blocked technically. The work exceeds this session's budget.

No push, merge, owner runtime access, real records or external AI was used.
