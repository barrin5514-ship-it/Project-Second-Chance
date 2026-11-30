// Synthetic, branch-local diagnostic. Does not load .env or change production code.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
import { resolve, join } from 'node:path';
const root = resolve('.setup/tps6c-runtime');
mkdirSync(root, { recursive: true });
const sourceAt = process.argv[4];
const readProject = path => sourceAt
  ? execFileSync('git', ['show', `${sourceAt}:${path}`], {encoding:'utf8'})
  : readFileSync(path, 'utf8');
const source = readProject('apps/server/src/private/extractionLauncher/launcher.ps1');
const ps = join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe');
const mode = process.argv[2] ?? 'trace';
const count = Number(process.argv[3] ?? 10);
const launcher = join(root, `launcher-${mode}.ps1`);
// Trace on the launcher's stderr; preserve guarded child stderr=NUL and limits.
let instrumented = source;
if (mode.startsWith('relaxed-')) instrumented = instrumented.replace('lim.Basic.ActiveProcessLimit = 1;', 'lim.Basic.ActiveProcessLimit = 8;').replace('back.Basic.ActiveProcessLimit == 1', 'back.Basic.ActiveProcessLimit == 8');
if (mode === 'poison') instrumented = instrumented.replace('Marshal.WriteInt32(env, 0);', 'Marshal.WriteInt32(env, 0); Marshal.WriteInt16(env, 2, 65);');
if (mode === 'poison') instrumented = instrumented.replace('env, cwd, ref si, out pi)) throw new SetupFailure(11);', 'env, cwd, ref si, out pi)) { Console.Error.WriteLine("TRACE CreateProcessW error=" + Marshal.GetLastWin32Error()); throw new SetupFailure(11); }');
if (mode.startsWith('native-')) instrumented = instrumented.replace('            bool childIn, selfIn;', `
            IntPtr probeEnv = Marshal.AllocHGlobal(4);
            try {
                Marshal.WriteInt32(probeEnv, 0);
                ${mode === 'native-poison' ? 'Marshal.WriteInt16(probeEnv, 2, 65);' : ''}
                PROCESS_INFORMATION attempted;
                bool ok = CreateProcessW(nodePath, new StringBuilder(cmd.ToString()), IntPtr.Zero, IntPtr.Zero, true,
                    CREATE_SUSPENDED | CREATE_NO_WINDOW | EXTENDED_STARTUPINFO_PRESENT | CREATE_UNICODE_ENVIRONMENT,
                    probeEnv, cwd, ref si, out attempted);
                int error = ok ? 0 : Marshal.GetLastWin32Error();
                Console.Error.WriteLine("TRACE second-CreateProcessW success=" + ok + " error=" + error);
                if (ok) {
                    bool stopped = TerminateProcess(attempted.hProcess, 1) && WaitForSingleObject(attempted.hProcess, 1000) == 0;
                    CloseHandle(attempted.hThread); CloseHandle(attempted.hProcess);
                    if(!stopped) throw new Exception("probe cleanup unconfirmed");
                }
            } finally { Marshal.FreeHGlobal(probeEnv); }
            bool childIn, selfIn;`);
if (mode !== 'baseline') {
  instrumented = instrumented.replace('static volatile bool terminateRequested;', `[DllImport("kernel32.dll", SetLastError=true)] static extern IntPtr OpenProcess(uint a, bool i, uint p);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)] static extern bool QueryFullProcessImageNameW(IntPtr p, uint f, StringBuilder s, ref uint n);
    static string Image(IntPtr pid) {
        IntPtr p = OpenProcess(0x1000, false, (uint)pid.ToInt64());
        if(p == IntPtr.Zero) return "unavailable";
        try { uint n=1024; StringBuilder b=new StringBuilder(1024); return QueryFullProcessImageNameW(p,0,b,ref n) ? System.IO.Path.GetFileName(b.ToString()) : "query-failed"; }
        finally { CloseHandle(p); }
    }
    static volatile bool terminateRequested;`);
  instrumented = instrumented.replace('return (BASIC_ACCOUNTING)Marshal.PtrToStructure(p, typeof(BASIC_ACCOUNTING));', 'BASIC_ACCOUNTING accounting = (BASIC_ACCOUNTING)Marshal.PtrToStructure(p, typeof(BASIC_ACCOUNTING));\n            Console.Error.WriteLine("TRACE accounting total=" + accounting.TotalProcesses + " active=" + accounting.ActiveProcesses + " terminated=" + accounting.TotalTerminatedProcesses);\n            return accounting;');
  instrumented = instrumented.replace('return ((BASIC_ACCOUNTING)Marshal.PtrToStructure(p, typeof(BASIC_ACCOUNTING))).ActiveProcesses;', 'BASIC_ACCOUNTING accounting = (BASIC_ACCOUNTING)Marshal.PtrToStructure(p, typeof(BASIC_ACCOUNTING));\n            Console.Error.WriteLine("TRACE accounting total=" + accounting.TotalProcesses + " active=" + accounting.ActiveProcesses + " terminated=" + accounting.TotalTerminatedProcesses);\n            return accounting.ActiveProcesses;');
  instrumented = instrumented.replaceAll('if (msg == MSG_PROCESS_MEMORY_LIMIT', 'Console.Error.WriteLine("TRACE msg=" + msg + " pid=" + ov.ToInt64() + " image=" + Image(ov));\n                    if (msg == MSG_PROCESS_MEMORY_LIMIT');
  instrumented = instrumented.replace('bool empty = TerminateAndConfirmEmpty(job);', 'uint observedCode; GetExitCodeProcess(pi.hProcess, out observedCode);\n            Console.Error.WriteLine("TRACE exit=" + observedCode + " childExited=" + childExited + " descendant=" + descendant + " active=" + ActiveProcesses(job));\n            bool empty = TerminateAndConfirmEmpty(job);\n            Console.Error.WriteLine("TRACE empty=" + empty);');
}
writeFileSync(launcher, instrumented);
const child = join(root, `descendant-${mode}.mjs`);
if (mode === 'baseline' || mode === 'hello' || mode === 'poison' || mode.startsWith('native-')) {
  writeFileSync(child, readProject('apps/server/src/private/testFixtures/containment/' + (mode !== 'baseline' ? 'echo.mjs' : 'descendant.mjs')));
} else {
  writeFileSync(child, `import { spawn } from 'node:child_process';
const emit = x => process.stdout.write(JSON.stringify(x) + '\\n');
emit({phase:'start', pid:process.pid, uv:process.versions.uv});
setTimeout(() => process.exit(3), 20000);
try {
 const c = spawn(process.execPath, ['-e','setTimeout(()=>{},10000)'], {stdio:'ignore', detached:${mode === 'detached'}, windowsHide:${mode === 'hide'}${mode === 'env' || mode === 'relaxed-env' ? ", env:{PSC_SYNTHETIC_CONTAINMENT_PROBE:'1'}" : ''}});
 c.on('error', e => emit({phase:'async-error',code:e.code,errno:e.errno,syscall:e.syscall}));
 c.on('spawn', () => { emit({phase:'spawn',pid:c.pid}); ${mode.startsWith('relaxed-') ? 'process.exit(0);' : ''} });
 emit({phase:'returned',pid:c.pid});
} catch(e) {
 emit({phase:'sync-error',code:e.code,errno:e.errno,syscall:e.syscall});
 ${mode === 'linger' ? '' : 'process.exit(4);'}
}
`);
}
const env = {};
for (const [key, value] of Object.entries(process.env)) {
  if (['HOMEDRIVE','HOMEPATH','LOGONSERVER','PATH','SYSTEMDRIVE','SYSTEMROOT','TEMP','USERDOMAIN','USERNAME','USERPROFILE','WINDIR'].includes(key.toUpperCase())) env[key.toUpperCase()] = value;
}
env.TEMP = root; env.TMP = root;
const results = [];
for (let i=0; i<count; i++) {
 const start = Date.now();
 const result = await new Promise((done, reject) => {
  const p = spawn(ps, ['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',launcher,'-NodePath',process.execPath,'-ChildScript',child,'-TestFault','none'], {env, windowsHide:true, stdio:['pipe','pipe','pipe','pipe']});
  let stdout='', stderr='';
  p.stdin.on('error',()=>{}); p.stdio[3].on('error',()=>{});
  p.stdout.on('data',x=>stdout+=x); p.stderr.on('data',x=>stderr+=x);
  const timer = setTimeout(()=>p.stdio[3].end(),25000);
  p.on('error',reject);
  p.on('close',(code,signal)=>{clearTimeout(timer); done({run:i+1,code,signal,ms:Date.now()-start,stdout,stderr});});
  p.stdin.end('x');
 });
 results.push(result); console.log(JSON.stringify(result));
}
writeFileSync(join(root, `results-${mode}.json`), JSON.stringify(results,null,2)+'\n');
console.log(JSON.stringify({mode,count,sourceAt:sourceAt??'working-tree',codes:results.reduce((a,r)=>(a[r.code]=(a[r.code]??0)+1,a),{})}));
