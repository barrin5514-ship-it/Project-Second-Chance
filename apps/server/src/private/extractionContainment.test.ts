import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LAUNCHER_ENV_ALLOWLIST, LAUNCHER_PATH, LAUNCHER_SHA256, buildLauncherArgs, buildLauncherEnv, powershellPath,
  spawnContained, verifyLauncher, type LauncherTestFault,
} from './extractionContainment';

// The WIP T-C-2 at 8fd857f targeted the rejected compiled helper and was RED for an invalid reason
// (Smart App Control). These tests target the owner-selected PowerShell launcher (ADR-0005).

const here = dirname(fileURLToPath(import.meta.url));
const fixture = (name: string) => join(here, 'testFixtures', 'containment', name);
const windowsOnly = process.platform === 'win32' ? describe : describe.skip;

type Run = { code: number | null; stdout: Buffer; ms: number };

function run(child: string, input: Buffer, opts: { testFault?: LauncherTestFault; control?: (pipe: NodeJS.WritableStream) => void } = {}): Promise<Run> {
  return new Promise((resolveRun, reject) => {
    const started = Date.now();
    const res = spawnContained({ nodePath: process.execPath, childScript: child, testFault: opts.testFault });
    if (!res.ok) return reject(new Error(res.reason));
    const proc = res.proc;
    const out: Buffer[] = [];
    proc.stdout!.on('data', (c: Buffer) => out.push(c));
    proc.on('error', reject);
    proc.on('exit', (code) => resolveRun({ code, stdout: Buffer.concat(out), ms: Date.now() - started }));
    proc.stdin!.on('error', () => {});
    proc.stdin!.end(input);
    const control = proc.stdio[3] as NodeJS.WritableStream;
    (control as unknown as { on: (e: string, f: () => void) => void }).on('error', () => {});
    if (opts.control) opts.control(control);
  });
}

describe('launcher pin, arguments and environment (parent side)', () => {
  it('T-PS-1 LAUNCHER_SHA256 equals the committed launcher, and a tampered copy fails verification without spawning', () => {
    const actual = createHash('sha256').update(readFileSync(LAUNCHER_PATH)).digest('hex');
    expect(LAUNCHER_SHA256).toBe(actual);
    expect(verifyLauncher(LAUNCHER_PATH, LAUNCHER_SHA256)).toBe(true);
    const dir = mkdtempSync(join(tmpdir(), 'psc-l2-launcher-'));
    try {
      const tampered = join(dir, 'launcher.ps1');
      copyFileSync(LAUNCHER_PATH, tampered);
      writeFileSync(tampered, readFileSync(tampered, 'utf8') + '\n# tampered\n');
      expect(verifyLauncher(tampered, LAUNCHER_SHA256)).toBe(false);
      expect(verifyLauncher(join(dir, 'missing.ps1'), LAUNCHER_SHA256)).toBe(false);
      const res = spawnContained({ nodePath: process.execPath, childScript: fixture('echo.mjs'), launcherPath: tampered });
      expect(res).toEqual({ ok: false, reason: 'launcher-unavailable' });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('T-PS-2 invokes the absolute system powershell.exe with -NoProfile -NonInteractive -File and only paths plus the fault enum', () => {
    const ps = powershellPath();
    expect(isAbsolute(ps)).toBe(true);
    expect(ps.toLowerCase()).toBe(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe').toLowerCase());
    const args = buildLauncherArgs({ launcherPath: LAUNCHER_PATH, nodePath: process.execPath, childScript: fixture('echo.mjs'), testFault: 'none' });
    expect(args).toEqual(['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', LAUNCHER_PATH,
      '-NodePath', process.execPath, '-ChildScript', fixture('echo.mjs'), '-TestFault', 'none']);
    expect(args).not.toContain('-Command');
  });

  it('T-PS-3 the launcher environment is exactly the committed allow-list; sentinel and .env-style names are excluded', () => {
    expect([...LAUNCHER_ENV_ALLOWLIST].sort()).toEqual(['HOMEDRIVE', 'HOMEPATH', 'LOGONSERVER', 'PATH', 'SYSTEMDRIVE', 'SYSTEMROOT', 'TEMP', 'USERDOMAIN', 'USERNAME', 'USERPROFILE', 'WINDIR']);
    for (const name of LAUNCHER_ENV_ALLOWLIST) expect(name).not.toMatch(/KEY|SECRET|TOKEN|PASSWORD|SESSION|NUANCE|DATABASE/i);
    const env = buildLauncherEnv({ SystemRoot: 'S', Path: 'P', TEMP: 'T', PSC_SENTINEL_SECRET: 'x', NUANCE_API_KEY: 'y', SESSION_SECRET: 'z' });
    expect(env).toEqual({ SYSTEMROOT: 'S', PATH: 'P', TEMP: 'T' });
  });
});

windowsOnly('PowerShell Job Object launcher (T-C / T-PS)', () => {
  it('T-PS-6a/T-PS-10/T-C-8/T-C-11 hello child exits 0, receives the exact input, has an empty environment, no addons and no eval', async () => {
    const prior = process.env.PSC_SENTINEL_SECRET;
    process.env.PSC_SENTINEL_SECRET = 'synthetic-sentinel';
    try {
      const input = Buffer.alloc(70_000);
      for (let i = 0; i < input.length; i++) input[i] = (i * 31) & 0xff;
      const r = await run(fixture('echo.mjs'), input);
      expect(r.code).toBe(0);
      const rep = JSON.parse(r.stdout.toString('utf8'));
      expect(rep.inputBytes).toBe(input.length);
      expect(rep.inputSha256).toBe(createHash('sha256').update(input).digest('hex'));
      expect(rep.envKeys).toEqual([]);
      expect(rep.eval).toBe('blocked');
      expect(rep.fn).toBe('blocked');
      expect(rep.addons).toBe('disabled');
      expect(rep.argvFlags).toEqual(['--disallow-code-generation-from-strings', '--max-old-space-size=96', '--max-semi-space-size=8', '--no-addons']);
    } finally {
      if (prior === undefined) delete process.env.PSC_SENTINEL_SECRET; else process.env.PSC_SENTINEL_SECRET = prior;
    }
  }, 30_000);

  it('T-PS-6b/T-C-1 a 400 MiB external allocation under the 256 MiB job limit → launcher code 12', async () => {
    const r = await run(fixture('alloc.mjs'), Buffer.from('x'));
    expect(r.code).toBe(12);
    expect(r.stdout.toString('utf8')).not.toContain('allocated');
  }, 30_000);

  it('T-PS-6c/T-C-5 a descendant spawn attempt → launcher code 15', async () => {
    const r = await run(fixture('descendant.mjs'), Buffer.from('x'));
    expect(r.code).toBe(15);
  }, 30_000);

  it('T-PS-6d a hanging child terminated by the control byte → launcher code 14', async () => {
    const r = await run(fixture('hang.mjs'), Buffer.from('x'), { control: (p) => setTimeout(() => p.write(Buffer.from([0x54])), 2_500) });
    expect(r.code).toBe(14);
  }, 30_000);

  it('T-PS-11/T-C-7 control-pipe EOF terminates the job → launcher code 14', async () => {
    const r = await run(fixture('hang.mjs'), Buffer.from('x'), { control: (p) => setTimeout(() => p.end(), 2_500) });
    expect(r.code).toBe(14);
  }, 30_000);

  it('child exiting non-zero → launcher code 13', async () => {
    const r = await run(fixture('crash.mjs'), Buffer.from('x'));
    expect(r.code).toBe(13);
  }, 30_000);

  for (const fault of ['create', 'set', 'readback', 'assign', 'resume', 'compile'] as const) {
    it(`T-PS-7/T-PS-9/T-C-3 fault "${fault}" → launcher code 10 and the child never ran`, async () => {
      const r = await run(fixture('echo.mjs'), Buffer.from('x'), { testFault: fault });
      expect(r.code).toBe(10);
      expect(r.stdout.length).toBe(0);
    }, 30_000);
  }

  it('T-PS-8 the child cannot see fd 3 as a CRT stdio handle (not a full native-handle proof)', async () => {
    const r = await run(fixture('handle-isolation.mjs'), Buffer.from('x'));
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout.toString('utf8'))).toEqual({ controlVisible: false });
  }, 30_000);

  it('T-PS-7b setup faults never execute the child (sentinel side effect)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'psc-l2-sentinel-'));
    const sentinel = join(dir, 'ran.txt');
    const child = join(dir, 'sentinel.mjs');
    writeFileSync(child, `import { writeFileSync } from 'node:fs';\nwriteFileSync(${JSON.stringify(sentinel)}, 'ran');\n`);
    try {
      for (const fault of ['create', 'set', 'readback', 'assign', 'resume', 'compile'] as const) {
        const r = await run(child, Buffer.from('x'), { testFault: fault });
        expect(r.code).toBe(10);
        expect(() => readFileSync(sentinel)).toThrow();
      }
      const normal = await run(child, Buffer.from('x'));
      expect(normal.code).toBe(0);
      expect(readFileSync(sentinel, 'utf8')).toBe('ran');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);


  it('T-PS-3b the launcher itself receives only allow-listed environment names', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'psc-l2-env-'));
    const script = join(dir, 'env.ps1');
    writeFileSync(script, [
      'param($NodePath, $ChildScript, $TestFault)',
      '$names = [Environment]::GetEnvironmentVariables().Keys | Sort-Object',
      '[Console]::Out.Write(($names -join ","))',
      'exit 0',
    ].join('\n'));
    const expectedSha = createHash('sha256').update(readFileSync(script)).digest('hex');
    const sentinel = process.env.PSC_SENTINEL_SECRET;
    process.env.PSC_SENTINEL_SECRET = 'synthetic-sentinel';
    try {
      const res = spawnContained({ nodePath: process.execPath, childScript: fixture('echo.mjs'), launcherPath: script, expectedSha256: expectedSha });
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      const proc = res.proc;
      const out: Buffer[] = [];
      proc.stdout!.on('data', (c: Buffer) => out.push(c));
      const exited = new Promise<number | null>((resolve, reject) => {
        proc.on('error', reject);
        proc.on('exit', resolve);
      });
      proc.stdin!.end();
      const code = await exited;
      expect(code).toBe(0);
      const names = Buffer.concat(out).toString('utf8').split(',').filter(Boolean).sort();
      // PowerShell 5.1 adds these three non-secret runtime variables itself;
      // they are documented in ADR-0005, not supplied by the parent.
      const powershellAdded = ['PSExecutionPolicyPreference', 'PSMODULEPATH', 'PathEXT'];
      expect(names).toEqual([...LAUNCHER_ENV_ALLOWLIST, ...powershellAdded].sort());
      expect(names).not.toContain('PSC_SENTINEL_SECRET');
    } finally {
      if (sentinel === undefined) delete process.env.PSC_SENTINEL_SECRET; else process.env.PSC_SENTINEL_SECRET = sentinel;
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);

  it('T-PS-5 startup plus a hello run stays well within the 5,000 ms wall budget on this host (measurement, not sufficiency)', async () => {
    const times: number[] = [];
    for (let i = 0; i < 3; i++) times.push((await run(fixture('echo.mjs'), Buffer.from('x'))).ms);
    times.sort((a, b) => a - b);
    console.info(`[T-PS-5] launcher+hello ms sorted=${JSON.stringify(times)}`);
    expect(times[times.length - 1]).toBeLessThan(5_000);
  }, 60_000);
});
