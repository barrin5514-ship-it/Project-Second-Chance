# ADR-0005 — Extraction launcher: Windows PowerShell Add-Type with Job Object containment

- Status: **proposed by the builder (Claude, assigned builder for MYRA-L2-EXTRACT-ENGINE-01)**. Written before CP-1 implementation, as contract §14.1 requires. It records an owner decision plus builder measurements. It is not an independent review and certifies nothing. Codex re-review and implementation verification are still required.
- Binding: engine contract revision 5 (`docs/architecture/MYRA-L2-extraction-engine-contract.md` §12.2, §12.3, §14.1); R13; AD-08/09.
- Date: 2026-11-29.

## Decision

1. **Owner decision (2026-11-29, contract §14.1).** The launcher is the signed in-box `%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe`, resolved by absolute path from the server's `SystemRoot` and never through `PATH`. It runs one committed script, `apps/server/src/private/extractionLauncher/launcher.ps1`. That script embeds the C# Job Object launcher source in a here-string and loads it with `Add-Type -TypeDefinition`.
2. **The compiled helper is rejected.** `JobLauncher.cs` and `buildLauncher.mjs` stay committed only as evidence of the blocked attempt (Smart App Control, Code Integrity events 3077/3118; see `docs/evidence/MYRA-L2-EXTRACT-ENGINE-01-partial-2026-11-29.md`). They are not wired into the engine or into any test.
3. **Invocation.** `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File <absolute launcher.ps1> -NodePath <absolute node.exe> -ChildScript <absolute child entry> -TestFault <closed enum>`. Spawned with `shell: false` and `windowsHide: true`. No `-Command` string exists, and no request data ever appears in the arguments. `-TestFault` takes only `none`, `create`, `set`, `readback`, `assign`, `resume` and `compile`. The production engine (CP-5) always passes `none`. The switch exists so that tests can show each setup step fails closed. Any other value → exit `16`.
4. **Pin verification.** The server computes the SHA-256 of `launcher.ps1` before every spawn and compares it with the committed constant `LAUNCHER_SHA256` in `extractionContainment.ts`. A mismatch or an unreadable file → `failed/unavailable/launcher-unavailable`, with no spawn. A table test keeps the constant equal to the committed file, so any edit to the script requires a deliberate constant change in the same commit.
5. **One script, one hash.** The C# source lives inside the script, so the single hash covers both the PowerShell and C# code.

## Launcher sequence (implemented in the embedded C#)

These steps follow contract §12.2 steps 1-8. Every failure before the child resumes terminates the suspended child (if one exists), waits for it, closes the job and exits `10`. A `CreateProcessW` failure exits `11`.

1. Read the control-pipe handle (Node `stdio[3]`) from the CRT `lpReserved2` block that `GetStartupInfoW` returns. If it is absent → `10`.
2. `CreateJobObjectW(NULL, NULL)`. A NULL security descriptor makes the handle non-inheritable.
3. `SetInformationJobObject(JobObjectExtendedLimitInformation)` sets `PROCESS_MEMORY | JOB_MEMORY | ACTIVE_PROCESS | KILL_ON_JOB_CLOSE | DIE_ON_UNHANDLED_EXCEPTION`, with both memory limits at 268,435,456 bytes and `ActiveProcessLimit = 1`. Neither breakaway flag is set.
4. Read back with `QueryInformationJobObject`. Flags and limits must match exactly.
5. Associate an I/O completion port to receive job messages.
6. Mark the launcher's stdin and stdout handles inheritable, and open `NUL` as an inheritable write handle for the child's stderr.
7. `CreateProcessW` with `CREATE_SUSPENDED | CREATE_NO_WINDOW | EXTENDED_STARTUPINFO_PRESENT | CREATE_UNICODE_ENVIRONMENT`, `bInheritHandles = TRUE` and `PROC_THREAD_ATTRIBUTE_HANDLE_LIST` = {stdin, stdout, NUL}. The environment block is explicit (see below). The command line is fixed: node path, `--no-addons --disallow-code-generation-from-strings --max-old-space-size=96 --max-semi-space-size=8`, then the child entry. It is quoted by the launcher, and no shell is involved.
8. `AssignProcessToJobObject`, then `IsProcessInJob(child) == TRUE` and `IsProcessInJob(self) == FALSE`.
9. `ResumeThread` must return 1.

**Deviation from §12.2 step 5, recorded for review.** The handle list has three entries, not two. The third is the `NUL` handle used for the child's stderr. The contract requires stderr to be the NUL device but lists only two handles. A NUL device handle carries no data channel.

**Monitoring and exit codes (closed set, §12.2).** A background thread reads the control pipe one byte at a time. Either `0x54` or EOF sets a terminate request. The main loop waits on the completion port and the child handle. The resulting exit code is chosen in this order:
1. active-process-limit message (a descendant was attempted) → `15`;
2. memory-limit message → `12`;
3. terminate request → `14`;
4. child exit `0` → `0`;
5. any other child exit → `13`.

*Dated correction (2026-11-29):* the original list placed memory before descendant. Contract §12.7 requires descendant precedence; the implementation and this correction put descendant first.

Before it exits, the launcher calls `TerminateJobObject` and must observe `ActiveProcesses == 0` (basic accounting) within 1,000 ms. Otherwise, or on any unexpected exception after the child exists, it exits `20`. Code `20` is outside the closed set, so the server treats it as *termination unconfirmed*. `KILL_ON_JOB_CLOSE` still applies when the launcher process ends.

**PowerShell failures mapped before any child exists.** An `Add-Type` failure, including the `compile` fault, is caught in the script → `10`. Invalid parameters → `16`. A script parse error, a host-load failure or any other PowerShell-level failure exits with a PowerShell code (for example `1`), which falls outside the closed set and therefore means *termination unconfirmed*.

## Measurements (builder, this host; not independently reproduced)

- Host: Windows 10.0.26300 (Windows 11 Home), with Smart App Control active (from the partial evidence). PowerShell `5.1.26100.10068`, CLR `4.0.30319.42000`. Node: `process.execPath` is the installed `node.exe`, v26.13.0.
- **Add-Type and Smart App Control.** A probe compiled a P/Invoke type with `Add-Type -TypeDefinition` and called `CreateJobObjectW`, which succeeded. Smart App Control did not block the generated assembly. `[Type].Assembly.Location` was empty, meaning it was loaded from a byte image, and no new `*.dll` appeared at the top level of `%TEMP%`. **Not measured:** whether CodeDom writes and deletes transient files in a `%TEMP%` subdirectory while compiling. The compiled source is the committed launcher code only. It contains no document data, because document bytes travel only on the child's stdin pipe and never pass through the compiler. This remains an open item for verification.
- **Launcher environment.** Node/libuv on Windows **always injects** `HOMEDRIVE, HOMEPATH, LOGONSERVER, PATH, SYSTEMDRIVE, SYSTEMROOT, TEMP, USERDOMAIN, USERNAME, USERPROFILE, WINDIR` from the server process into a spawned child's environment, even when `env: {}` is passed. This was measured by listing names only, with no values. PowerShell itself adds `PathEXT`, `PSExecutionPolicyPreference` and `PSMODULEPATH`. A greedy elimination over 21 candidate variables found that the probe script ran with `env: {}`. So the measured minimal *requested* allow-list is empty, and the effective launcher environment is the libuv-injected set above. The committed allow-list (`LAUNCHER_ENV_ALLOWLIST`) is therefore exactly those 11 names, copied by name from the server process. Making it explicit means a test can assert the observed environment exactly. None of the names is `.env`-derived or secret-bearing. The earlier partial-evidence failure with `{SystemRoot}` alone used a different invocation and was not re-investigated.
- **Child environment.** The launcher passes an explicit empty Unicode block, so libuv is not involved. The `echo.mjs` child observed **zero** environment variables (T-C-8), and Node ran correctly with it. A `PSC_SENTINEL_SECRET` set in the server was absent.
- **Startup.** The probe script (`Add-Type` plus one P/Invoke call) took 920-1,012 ms over 5 runs with the minimal environment (median 933 ms). The full launcher plus a hello child, measured from spawn to exit by T-PS-5, took 1,086 / 1,149 / 1,316 ms (N=3, median 1,149 ms, worst 1,316 ms). The 5,000 ms budget is unchanged and no budget change is proposed. The sample is small, and timing under load was not measured.
- **Stdin.** `powershell.exe -File` did not consume the redirected stdin. The child received exactly 70,000 input bytes, and the SHA-256 it echoed matched (T-PS-10). So the launcher's stdin is shared with the child, and no separate pipe is needed. Because this rests on observed behavior rather than a documented guarantee, T-PS-10 must stay in the suite.
- **Marshalling defect found during GREEN.** The first implementation declared `STARTUPINFO` with `string` members. `GetStartupInfoW(out …)` then made the marshaller free OS-owned memory, and the launcher crashed with `0xC0000374` (heap corruption), an exit code outside the closed set. The fix declares those members as `IntPtr`. This is recorded because a crash outside the closed set is exactly the *termination unconfirmed* case. The server must treat such codes that way (CP-5).

## Consequences and residual limitations

- About 1 s of the 5,000 ms wall budget goes to PowerShell startup and compilation on every request.
- A Job Object is a fault-containment boundary, not a security sandbox. It does not bound CPU beyond the wall timeout, disk access or handle use by a compromised child.
- The upload validator (`pdfValidation.ts`) still parses with pdf-lib in the server process, outside any job. This stays an OPEN R13 item (§12.2, §13.2).
- Containment exists only on Windows. Other platforms fail closed with `containment-unsupported-platform` (CP-5).
- `-ExecutionPolicy Bypass` applies only to this process. No machine or user policy is changed.

**Dated owner decision (2026-11-29): wall budget 8,000 ms.** The extraction wall budget is raised from 5,000 ms to 8,000 ms because launcher startup counts inside it and measured cold/loaded startup reached ~2.7 s; real extraction cases reached ~5.0-5.1 s under load. The 256 MiB Job Object limits, page/input/output/field/work bounds, concurrency guard, fail-closed outcomes and cleanup requirements are unchanged. This ADR's earlier 5,000 ms measurements remain historical and are not rewritten.

**Dated amendment - job-list creation (2026-11-30).** CreateProcessW now uses PROC_THREAD_ATTRIBUTE_JOB_LIST (0x0002000D) with a pointer to the job handle, and the post-create AssignProcessToJobObject call is removed. This closes the launcher-death window between creation and assignment. IsProcessInJob remains a fail-closed verification before resume. Claude's independent probes reproduced the orphan without job-list and observed termination with job-list; native T-W tests and Codex/Claude verification of the exact final engine checkpoint are still required.
