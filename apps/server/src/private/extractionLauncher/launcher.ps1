# MYRA-L2 extraction launcher (ADR-0005; engine contract §12.2, §14.1).
# Runs outside the job; starts the extraction child suspended inside a Job Object.
# Closed exit codes: 0 ok, 10 containment-setup, 11 spawn-failed, 12 memory-limit,
# 13 child non-zero, 14 terminated on control request, 15 descendant attempted,
# 16 invalid arguments. Anything else (including 20) means termination unconfirmed.
param(
  [string]$NodePath = '',
  [string]$ChildScript = '',
  [string]$TestFault = ''
)
$ErrorActionPreference = 'Stop'

$faults = @('none', 'create', 'set', 'readback', 'assign', 'resume', 'compile')
if ($faults -notcontains $TestFault) { exit 16 }
if (-not [System.IO.Path]::IsPathRooted($NodePath) -or -not [System.IO.File]::Exists($NodePath)) { exit 16 }
if (-not [System.IO.Path]::IsPathRooted($ChildScript) -or -not [System.IO.File]::Exists($ChildScript)) { exit 16 }

$source = @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class PscJobLauncher
{
    const uint CREATE_SUSPENDED = 0x00000004;
    const uint CREATE_UNICODE_ENVIRONMENT = 0x00000400;
    const uint CREATE_NO_WINDOW = 0x08000000;
    const uint EXTENDED_STARTUPINFO_PRESENT = 0x00080000;
    const uint STARTF_USESTDHANDLES = 0x00000100;
    const uint HANDLE_FLAG_INHERIT = 0x00000001;
    const int STD_INPUT_HANDLE = -10;
    const int STD_OUTPUT_HANDLE = -11;
    static readonly IntPtr PROC_THREAD_ATTRIBUTE_HANDLE_LIST = (IntPtr)0x00020002;
    static readonly IntPtr PROC_THREAD_ATTRIBUTE_JOB_LIST = (IntPtr)0x0002000D;
    static readonly IntPtr INVALID_HANDLE_VALUE = new IntPtr(-1);

    const uint LIMIT_ACTIVE_PROCESS = 0x00000008;
    const uint LIMIT_PROCESS_MEMORY = 0x00000100;
    const uint LIMIT_JOB_MEMORY = 0x00000200;
    const uint LIMIT_DIE_ON_UNHANDLED_EXCEPTION = 0x00000400;
    const uint LIMIT_KILL_ON_JOB_CLOSE = 0x00002000;
    const uint REQUIRED_FLAGS = LIMIT_ACTIVE_PROCESS | LIMIT_PROCESS_MEMORY | LIMIT_JOB_MEMORY | LIMIT_DIE_ON_UNHANDLED_EXCEPTION | LIMIT_KILL_ON_JOB_CLOSE;
    const ulong MEMORY_LIMIT = 268435456UL;

    const uint MSG_ACTIVE_PROCESS_LIMIT = 3;
    const uint MSG_PROCESS_MEMORY_LIMIT = 9;
    const uint MSG_JOB_MEMORY_LIMIT = 10;

    const int JobObjectBasicAccountingInformation = 1;
    const int JobObjectAssociateCompletionPortInformation = 7;
    const int JobObjectExtendedLimitInformation = 9;

    [StructLayout(LayoutKind.Sequential)]
    struct BASIC_LIMIT { public long PerProcessUserTimeLimit; public long PerJobUserTimeLimit; public uint LimitFlags; public UIntPtr MinimumWorkingSetSize; public UIntPtr MaximumWorkingSetSize; public uint ActiveProcessLimit; public UIntPtr Affinity; public uint PriorityClass; public uint SchedulingClass; }
    [StructLayout(LayoutKind.Sequential)]
    struct IO_COUNTERS { public ulong a, b, c, d, e, f; }
    [StructLayout(LayoutKind.Sequential)]
    struct EXTENDED_LIMIT { public BASIC_LIMIT Basic; public IO_COUNTERS Io; public UIntPtr ProcessMemoryLimit; public UIntPtr JobMemoryLimit; public UIntPtr PeakProcessMemoryUsed; public UIntPtr PeakJobMemoryUsed; }
    [StructLayout(LayoutKind.Sequential)]
    struct BASIC_ACCOUNTING { public long TotalUserTime; public long TotalKernelTime; public long ThisPeriodTotalUserTime; public long ThisPeriodTotalKernelTime; public uint TotalPageFaultCount; public uint TotalProcesses; public uint ActiveProcesses; public uint TotalTerminatedProcesses; }
    [StructLayout(LayoutKind.Sequential)]
    struct COMPLETION_PORT { public IntPtr CompletionKey; public IntPtr CompletionPort; }
    // String members are IntPtr: the marshaller must never free memory owned by the OS (GetStartupInfoW).
    [StructLayout(LayoutKind.Sequential)]
    struct STARTUPINFO { public int cb; public IntPtr lpReserved; public IntPtr lpDesktop; public IntPtr lpTitle; public uint dwX, dwY, dwXSize, dwYSize, dwXCountChars, dwYCountChars, dwFillAttribute, dwFlags; public ushort wShowWindow; public ushort cbReserved2; public IntPtr lpReserved2; public IntPtr hStdInput, hStdOutput, hStdError; }
    [StructLayout(LayoutKind.Sequential)]
    struct STARTUPINFOEX { public STARTUPINFO StartupInfo; public IntPtr lpAttributeList; }
    [StructLayout(LayoutKind.Sequential)]
    struct PROCESS_INFORMATION { public IntPtr hProcess, hThread; public uint dwProcessId, dwThreadId; }
    [StructLayout(LayoutKind.Sequential)]
    struct SECURITY_ATTRIBUTES { public int nLength; public IntPtr lpSecurityDescriptor; public bool bInheritHandle; }

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObjectW(IntPtr sa, string name);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr job, int cls, IntPtr info, uint len);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool QueryInformationJobObject(IntPtr job, int cls, IntPtr info, uint len, IntPtr retLen);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr proc);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool IsProcessInJob(IntPtr proc, IntPtr job, out bool result);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool TerminateJobObject(IntPtr job, uint code);
    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr CreateIoCompletionPort(IntPtr file, IntPtr existing, UIntPtr key, uint threads);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetQueuedCompletionStatus(IntPtr port, out uint bytes, out UIntPtr key, out IntPtr overlapped, uint ms);
    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr GetStdHandle(int n);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetHandleInformation(IntPtr h, uint mask, uint flags);
    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr CreateFileW(string name, uint access, uint share, ref SECURITY_ATTRIBUTES sa, uint disp, uint flags, IntPtr tmpl);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool InitializeProcThreadAttributeList(IntPtr list, int count, int flags, ref IntPtr size);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool UpdateProcThreadAttribute(IntPtr list, uint flags, IntPtr attr, IntPtr value, IntPtr size, IntPtr prev, IntPtr retSize);
    [DllImport("kernel32.dll")] static extern void DeleteProcThreadAttributeList(IntPtr list);
    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool CreateProcessW(string app, StringBuilder cmd, IntPtr pa, IntPtr ta, bool inherit, uint flags, IntPtr env, string cwd, ref STARTUPINFOEX si, out PROCESS_INFORMATION pi);
    [DllImport("kernel32.dll", SetLastError = true)] static extern uint ResumeThread(IntPtr thread);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool TerminateProcess(IntPtr proc, uint code);
    [DllImport("kernel32.dll", SetLastError = true)] static extern uint WaitForSingleObject(IntPtr h, uint ms);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetExitCodeProcess(IntPtr proc, out uint code);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool ReadFile(IntPtr h, byte[] buf, uint n, out uint read, IntPtr ov);
    [DllImport("kernel32.dll")] static extern void GetStartupInfoW(out STARTUPINFO si);
    [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();

    static volatile bool terminateRequested;

    sealed class SetupFailure : Exception { public readonly int Code; public SetupFailure(int code) { Code = code; } }
    static void Require(bool ok, string fault, string step) { if (!ok || fault == step) throw new SetupFailure(10); }

    // Node passes stdio[3] through the CRT lpReserved2 block: int count, count flag bytes, count HANDLEs.
    static IntPtr ControlHandle()
    {
        STARTUPINFO si; GetStartupInfoW(out si);
        if (si.lpReserved2 == IntPtr.Zero || si.cbReserved2 < 4) return IntPtr.Zero;
        int count = Marshal.ReadInt32(si.lpReserved2);
        if (count < 4 || si.cbReserved2 < 4 + count + count * IntPtr.Size) return IntPtr.Zero;
        IntPtr h = Marshal.ReadIntPtr(si.lpReserved2, 4 + count + 3 * IntPtr.Size);
        if (h == IntPtr.Zero || h == INVALID_HANDLE_VALUE) return IntPtr.Zero;
        return h;
    }

    static string Quote(string s) { return "\"" + s.Replace("\"", "\\\"") + "\""; }

    static uint ActiveProcesses(IntPtr job)
    {
        int size = Marshal.SizeOf(typeof(BASIC_ACCOUNTING));
        IntPtr p = Marshal.AllocHGlobal(size);
        try
        {
            if (!QueryInformationJobObject(job, JobObjectBasicAccountingInformation, p, (uint)size, IntPtr.Zero)) return uint.MaxValue;
            return ((BASIC_ACCOUNTING)Marshal.PtrToStructure(p, typeof(BASIC_ACCOUNTING))).ActiveProcesses;
        }
        finally { Marshal.FreeHGlobal(p); }
    }

    static bool TerminateAndConfirmEmpty(IntPtr job)
    {
        TerminateJobObject(job, 1);
        DateTime deadline = DateTime.UtcNow.AddMilliseconds(1000);
        while (DateTime.UtcNow < deadline)
        {
            if (ActiveProcesses(job) == 0) return true;
            Thread.Sleep(10);
        }
        return ActiveProcesses(job) == 0;
    }

    public static int Run(string nodePath, string childScript, string fault)
    {
        IntPtr job = IntPtr.Zero, port = IntPtr.Zero, attrs = IntPtr.Zero, nul = IntPtr.Zero, env = IntPtr.Zero, handles = IntPtr.Zero, jobListPtr = IntPtr.Zero;
        PROCESS_INFORMATION pi = new PROCESS_INFORMATION();
        bool childResumed = false;
        try
        {
            IntPtr control = ControlHandle();
            Require(control != IntPtr.Zero, fault, "-");

            job = CreateJobObjectW(IntPtr.Zero, null);
            Require(job != IntPtr.Zero, fault, "create");

            EXTENDED_LIMIT lim = new EXTENDED_LIMIT();
            lim.Basic.LimitFlags = REQUIRED_FLAGS;
            lim.Basic.ActiveProcessLimit = 1;
            lim.ProcessMemoryLimit = new UIntPtr(MEMORY_LIMIT);
            lim.JobMemoryLimit = new UIntPtr(fault == "readback" ? MEMORY_LIMIT * 2 : MEMORY_LIMIT);
            int limSize = Marshal.SizeOf(typeof(EXTENDED_LIMIT));
            IntPtr limPtr = Marshal.AllocHGlobal(limSize);
            try
            {
                Marshal.StructureToPtr(lim, limPtr, false);
                Require(SetInformationJobObject(job, JobObjectExtendedLimitInformation, limPtr, (uint)limSize), fault, "set");
                EXTENDED_LIMIT zero = new EXTENDED_LIMIT();
                Marshal.StructureToPtr(zero, limPtr, false);
                Require(QueryInformationJobObject(job, JobObjectExtendedLimitInformation, limPtr, (uint)limSize, IntPtr.Zero), fault, "-");
                EXTENDED_LIMIT back = (EXTENDED_LIMIT)Marshal.PtrToStructure(limPtr, typeof(EXTENDED_LIMIT));
                Require(back.Basic.LimitFlags == REQUIRED_FLAGS && back.Basic.ActiveProcessLimit == 1
                    && back.ProcessMemoryLimit.ToUInt64() == MEMORY_LIMIT && back.JobMemoryLimit.ToUInt64() == MEMORY_LIMIT, fault, "-");
            }
            finally { Marshal.FreeHGlobal(limPtr); }

            port = CreateIoCompletionPort(INVALID_HANDLE_VALUE, IntPtr.Zero, UIntPtr.Zero, 1);
            Require(port != IntPtr.Zero, fault, "-");
            COMPLETION_PORT cp = new COMPLETION_PORT(); cp.CompletionKey = IntPtr.Zero; cp.CompletionPort = port;
            int cpSize = Marshal.SizeOf(typeof(COMPLETION_PORT));
            IntPtr cpPtr = Marshal.AllocHGlobal(cpSize);
            try
            {
                Marshal.StructureToPtr(cp, cpPtr, false);
                Require(SetInformationJobObject(job, JobObjectAssociateCompletionPortInformation, cpPtr, (uint)cpSize), fault, "-");
            }
            finally { Marshal.FreeHGlobal(cpPtr); }

            IntPtr hIn = GetStdHandle(STD_INPUT_HANDLE), hOut = GetStdHandle(STD_OUTPUT_HANDLE);
            Require(hIn != IntPtr.Zero && hIn != INVALID_HANDLE_VALUE && hOut != IntPtr.Zero && hOut != INVALID_HANDLE_VALUE, fault, "-");
            Require(SetHandleInformation(hIn, HANDLE_FLAG_INHERIT, HANDLE_FLAG_INHERIT) && SetHandleInformation(hOut, HANDLE_FLAG_INHERIT, HANDLE_FLAG_INHERIT), fault, "-");
            SECURITY_ATTRIBUTES sa = new SECURITY_ATTRIBUTES(); sa.nLength = Marshal.SizeOf(typeof(SECURITY_ATTRIBUTES)); sa.bInheritHandle = true;
            nul = CreateFileW("NUL", 0x40000000, 3, ref sa, 3, 0, IntPtr.Zero);
            Require(nul != INVALID_HANDLE_VALUE, fault, "-");

            handles = Marshal.AllocHGlobal(3 * IntPtr.Size);
            Marshal.WriteIntPtr(handles, 0, hIn);
            Marshal.WriteIntPtr(handles, IntPtr.Size, hOut);
            Marshal.WriteIntPtr(handles, 2 * IntPtr.Size, nul);
            IntPtr attrSize = IntPtr.Zero;
            InitializeProcThreadAttributeList(IntPtr.Zero, 2, 0, ref attrSize);
            attrs = Marshal.AllocHGlobal(attrSize);
            Require(InitializeProcThreadAttributeList(attrs, 2, 0, ref attrSize), fault, "-");
            Require(UpdateProcThreadAttribute(attrs, 0, PROC_THREAD_ATTRIBUTE_HANDLE_LIST, handles, (IntPtr)(3 * IntPtr.Size), IntPtr.Zero, IntPtr.Zero), fault, "-");
            // Assign the child to the job at creation, closing the otherwise
            // unavoidable window between CreateProcessW and AssignProcessToJobObject.
            // UpdateProcThreadAttribute expects a pointer to the job handle, not the
            // handle value itself; keep the pointer alive through CreateProcessW.
            jobListPtr = Marshal.AllocHGlobal(IntPtr.Size);
            Marshal.WriteIntPtr(jobListPtr, 0, job);
            Require(UpdateProcThreadAttribute(attrs, 0, PROC_THREAD_ATTRIBUTE_JOB_LIST, jobListPtr, (IntPtr)IntPtr.Size, IntPtr.Zero, IntPtr.Zero), fault, "assign");

            // Explicit, empty Unicode environment block: no inherited variables.
            env = Marshal.AllocHGlobal(4);
            Marshal.WriteInt32(env, 0);

            STARTUPINFOEX si = new STARTUPINFOEX();
            si.StartupInfo.cb = Marshal.SizeOf(typeof(STARTUPINFOEX));
            si.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
            si.StartupInfo.hStdInput = hIn; si.StartupInfo.hStdOutput = hOut; si.StartupInfo.hStdError = nul;
            si.lpAttributeList = attrs;
            StringBuilder cmd = new StringBuilder(Quote(nodePath)
                + " --no-addons --disallow-code-generation-from-strings --max-old-space-size=96 --max-semi-space-size=8 "
                + Quote(childScript));
            string cwd = System.IO.Path.GetDirectoryName(childScript);
            if (!CreateProcessW(nodePath, cmd, IntPtr.Zero, IntPtr.Zero, true,
                CREATE_SUSPENDED | CREATE_NO_WINDOW | EXTENDED_STARTUPINFO_PRESENT | CREATE_UNICODE_ENVIRONMENT,
                env, cwd, ref si, out pi)) throw new SetupFailure(11);

            bool childIn, selfIn;
            Require(IsProcessInJob(pi.hProcess, job, out childIn) && childIn, fault, "-");
            Require(IsProcessInJob(GetCurrentProcess(), job, out selfIn) && !selfIn, fault, "-");
            uint prev = fault == "resume" ? 0 : ResumeThread(pi.hThread);
            Require(prev == 1, fault, "resume");
            childResumed = true;

            // The launcher no longer needs its own copies of the child's stdio.
            CloseHandle(hIn); CloseHandle(nul); nul = IntPtr.Zero;

            Thread reader = new Thread(delegate ()
            {
                byte[] b = new byte[1]; uint n;
                while (true)
                {
                    if (!ReadFile(control, b, 1, out n, IntPtr.Zero) || n == 0) { terminateRequested = true; return; }
                    if (b[0] == 0x54) { terminateRequested = true; return; }
                }
            });
            reader.IsBackground = true;
            reader.Start();

            bool memory = false, descendant = false, childExited = false;
            while (true)
            {
                uint msg; UIntPtr key; IntPtr ov;
                while (GetQueuedCompletionStatus(port, out msg, out key, out ov, 0))
                {
                    if (msg == MSG_PROCESS_MEMORY_LIMIT || msg == MSG_JOB_MEMORY_LIMIT) memory = true;
                    if (msg == MSG_ACTIVE_PROCESS_LIMIT) descendant = true;
                }
                if (memory || descendant || terminateRequested) break;
                if (WaitForSingleObject(pi.hProcess, 25) == 0) { childExited = true; break; }
            }
            if (childExited)
            {
                // Drain any message posted before the exit.
                uint msg; UIntPtr key; IntPtr ov;
                while (GetQueuedCompletionStatus(port, out msg, out key, out ov, 1000))
                {
                    if (msg == MSG_PROCESS_MEMORY_LIMIT || msg == MSG_JOB_MEMORY_LIMIT) memory = true;
                    if (msg == MSG_ACTIVE_PROCESS_LIMIT) descendant = true;
                }
            }
            bool empty = TerminateAndConfirmEmpty(job);
            if (!empty) return 20;
            if (descendant) return 15;
            if (memory) return 12;
            if (!childExited) return 14;
            uint code; if (!GetExitCodeProcess(pi.hProcess, out code)) return 20;
            return code == 0 ? 0 : 13;
        }
        catch (SetupFailure f)
        {
            if (pi.hProcess != IntPtr.Zero)
            {
                if (!TerminateProcess(pi.hProcess, 1)) return 20;
                if (WaitForSingleObject(pi.hProcess, 1000) != 0) return 20;
            }
            return childResumed ? 20 : f.Code;
        }
        catch (Exception)
        {
            if (pi.hProcess != IntPtr.Zero)
            {
                // A setup failure may have left the child outside the job.
                // Do not report a confirmed setup code unless termination is observed.
                if (!TerminateProcess(pi.hProcess, 1)) return 20;
                if (WaitForSingleObject(pi.hProcess, 1000) != 0) return 20;
            }
            return childResumed ? 20 : 10;
        }
        finally
        {
            if (attrs != IntPtr.Zero) { DeleteProcThreadAttributeList(attrs); Marshal.FreeHGlobal(attrs); }
            if (handles != IntPtr.Zero) Marshal.FreeHGlobal(handles);
            if (jobListPtr != IntPtr.Zero) Marshal.FreeHGlobal(jobListPtr);
            if (env != IntPtr.Zero) Marshal.FreeHGlobal(env);
            if (nul != IntPtr.Zero && nul != INVALID_HANDLE_VALUE) CloseHandle(nul);
            if (pi.hThread != IntPtr.Zero) CloseHandle(pi.hThread);
            if (pi.hProcess != IntPtr.Zero) CloseHandle(pi.hProcess);
            if (port != IntPtr.Zero) CloseHandle(port);
            if (job != IntPtr.Zero) CloseHandle(job);
        }
    }
}
'@

if ($TestFault -eq 'compile') { $source = $source + ' this is not valid C# ' }
try {
  Add-Type -TypeDefinition $source -Language CSharp
} catch {
  exit 10
}
exit ([PscJobLauncher]::Run($NodePath, $ChildScript, $TestFault))
