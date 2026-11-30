// Independent regression authorship: Codex, 2026-11-30. No production changes.
import { describe, expect, it, vi } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, watch, writeFileSync } from 'node:fs';
import type { Writable } from 'node:stream';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLauncherArgs, buildLauncherEnv, LAUNCHER_PATH, powershellPath, spawnContained } from './extractionContainment';
import { createExtractionEngine, createExtractionEngineForTest, extractDocument } from './extractionEngine';

const here = dirname(fileURLToPath(import.meta.url));
const fixture = (name: string) => join(here, 'testFixtures', 'containment', name);
const native = process.platform === 'win32' ? describe : describe.skip;
const bytes = Buffer.from('%PDF-synthetic-independent');
const input = { bytes, documentSha256: createHash('sha256').update(bytes).digest('hex') };
function launch(child: string, fault?: 'assign' | 'resume') {
  const result = spawnContained({ nodePath: process.execPath, childScript: child, testFault: fault });
  if (!result.ok) throw new Error(result.reason);
  result.proc.stdin!.on('error', () => {});
  (result.proc.stdio[3] as Writable).on('error', () => {});
  return result.proc;
}
function completion(proc: ChildProcess): Promise<{ code: number | null; stdout: Buffer }> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let n = 0;
    proc.stdout!.on('data', (c: Buffer) => { n += c.length; if (n <= 8_388_608) chunks.push(c); });
    proc.once('error', reject);
    proc.once('close', code => resolve({ code, stdout: Buffer.concat(chunks) }));
  });
}
async function stop(proc: ChildProcess) {
  if (proc.exitCode !== null || proc.signalCode !== null) return;
  const done = completion(proc);
  (proc.stdio[3] as NodeJS.WritableStream).end();
  const timer = setTimeout(() => proc.kill(), 5000);
  try { await done; } finally { clearTimeout(timer); }
}
function pidReport(proc: ChildProcess): Promise<number> {
  return new Promise((resolve, reject) => {
    let text = '';
    const timer = setTimeout(() => reject(new Error('child handshake timeout')), 12000);
    proc.stdout!.on('data', (c: Buffer) => {
      text += c.toString();
      if (text.includes('\n')) { clearTimeout(timer); resolve(JSON.parse(text.split('\n')[0]!).pid); }
    });
    proc.once('error', e => { clearTimeout(timer); reject(e); });
  });
}
native('independent native containment', () => {
  it.each(['creation-return', 'after-resume'] as const)('launcher death %s leaves no orphan and never inherits the control/job handles', async phase => {
    const root = mkdtempSync(join(tmpdir(), 'psc-independent-race-'));
    const metadata = join(root, 'identity.json');
    const source = readFileSync(LAUNCHER_PATH, 'utf8');
    const anchor = phase === 'creation-return'
      ? '                env, cwd, ref si, out pi)) throw new SetupFailure(11);'
      : '            childResumed = true;';
    expect(source.split(anchor)).toHaveLength(2);
    // T-W-1: pause at the successful CreateProcessW return, before membership
    // verification or resume. This same anchor exists in the old racy launcher:
    // it must fail on native membership/death, not a missing source substring.
    // Copy-only scheduling seam. No rights, limits, handles or attribute logic changed.
    // C# literals use JSON escaping; metadata contains only test process identities.
    const seam = `\n            System.IO.File.WriteAllText(${JSON.stringify(metadata)}, "{\\\"pid\\\":" + pi.dwProcessId + ",\\\"control\\\":" + control.ToInt64() + "}");\n            Thread.Sleep(60000);\n`;
    const instrumented = source.replace(anchor, anchor + seam);
    const path = join(root, 'launcher.ps1'); writeFileSync(path, instrumented);
    const result = spawnContained({ nodePath: process.execPath, childScript: fixture('pid-hang.mjs'), launcherPath: path,
      expectedSha256: createHash('sha256').update(instrumented).digest('hex') });
    if (!result.ok) throw new Error(result.reason);
    const proc = result.proc;
    proc.stdin!.on('error', () => {}); (proc.stdio[3] as Writable).on('error', () => {});
    try {
      const deadline = Date.now() + 12000;
      while (!existsSync(metadata) && Date.now() < deadline) await new Promise(r => setTimeout(r, 20));
      expect(existsSync(metadata), 'native process creation handshake').toBe(true);
      const identity = JSON.parse(readFileSync(metadata, 'utf8'));
      const observer = spawn(powershellPath(), ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', fixture('native-observer.ps1'),
        '-LauncherId', String(proc.pid), '-ChildId', String(identity.pid), '-ControlValue', String(identity.control), '-KillLauncher'],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      const errors: Buffer[] = []; observer.stderr!.on('data', c => errors.push(c));
      const observed = await completion(observer);
      expect(observed.code, Buffer.concat(errors).toString()).toBe(0);
      const report = JSON.parse(observed.stdout.toString());
      console.info('independent native identity observation', phase, JSON.stringify(report));
      expect(report).toEqual({ launcherJobs: 1, childJobHandles: 0, childControlHandles: 0, member: true, launcherOutside: true, childExited: true });
      if (phase === 'creation-return') {
        // Supplemental source contract for the actual creation attribute path.
        // Run AFTER the behavioral assertion so the old launcher fails genuinely.
        const creation = source.indexOf('            if (!CreateProcessW(');
        const setup = source.slice(0, creation);
        expect(setup).toContain('PROC_THREAD_ATTRIBUTE_JOB_LIST = (IntPtr)0x0002000D');
        expect(setup).toContain('InitializeProcThreadAttributeList(attrs, 2, 0, ref attrSize)');
        expect(setup).toContain('Marshal.WriteIntPtr(jobListPtr, 0, job);');
        expect(setup).toContain('UpdateProcThreadAttribute(attrs, 0, PROC_THREAD_ATTRIBUTE_JOB_LIST, jobListPtr, (IntPtr)IntPtr.Size, IntPtr.Zero, IntPtr.Zero)');
        expect(setup).toContain('si.lpAttributeList = attrs;');
        expect(source.slice(creation, source.indexOf(anchor))).toContain('CREATE_SUSPENDED | CREATE_NO_WINDOW | EXTENDED_STARTUPINFO_PRESENT | CREATE_UNICODE_ENVIRONMENT');
        expect(source.indexOf('Require(IsProcessInJob(pi.hProcess, job, out childIn) && childIn')).toBeGreaterThan(source.indexOf(anchor));
      }
    } finally { await stop(proc); rmSync(root, { recursive: true, force: true }); }
  }, 35000);

  it('held native handles prove child job membership, no child Job handle, and death after real launcher kill', async () => {
    const proc = launch(fixture('pid-hang.mjs'));
    try {
      const pid = await pidReport(proc);
      const observer = spawn(powershellPath(), ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', fixture('native-observer.ps1'),
        '-LauncherId', String(proc.pid), '-ChildId', String(pid), '-KillLauncher'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      const errors: Buffer[] = [];
      observer.stderr!.on('data', c => errors.push(c));
      const result = await completion(observer);
      expect(result.code, Buffer.concat(errors).toString()).toBe(0);
      expect(JSON.parse(result.stdout.toString())).toEqual({ launcherJobs: 1, childJobHandles: 0, childControlHandles: 0, member: true, launcherOutside: true, childExited: true });
    } finally { await stop(proc); }
  }, 30000);

  it.each(['assign', 'resume'] as const)('setup %s does not run a child or leave an unclosed launcher', async fault => {
    const proc = launch(fixture('pid-hang.mjs'), fault);
    const done = completion(proc);
    proc.stdin!.end();
    try { expect(await done).toEqual({ code: 10, stdout: Buffer.alloc(0) }); }
    finally { await stop(proc); }
    // Child pre-resume orphan enumeration is a separate documented gap.
  }, 20000);

  it('continuous-stream child is stopped on malformed transport before the wall deadline', async () => {
    let proc: ChildProcess | undefined;
    const engine = createExtractionEngineForTest({ childScript: fixture('continuous.mjs'), wallTimeoutMs: 15000,
      spawn: opts => { const result = spawnContained(opts); if (result.ok) proc = result.proc; return result; } });
    const start = Date.now();
    try {
      expect(await engine.extractDocument(input)).toEqual({ status: 'failed', kind: 'unavailable', reason: 'transport-header' });
      expect(Date.now() - start).toBeLessThan(15000);
      expect(engine.state()).toMatchObject({ inFlight: false, degraded: false, settleCalls: 1 });
    } finally { if (proc) await stop(proc); }
  }, 25000);

  it('Add-Type artifacts are traced in an isolated TEMP, contain no input canary, and are cleaned', async () => {
    const root = mkdtempSync(join(tmpdir(), 'psc-independent-compile-'));
    const canary = 'FICTIONAL_ONLY_CANARY_30NOV_A';
    const events = new Set<string>();
    const leaked = new Set<string>();
    const watcher = watch(root, { recursive: true }, (_, name) => {
      if (!name) return;
      events.add(String(name));
      try { if (readFileSync(join(root, String(name))).includes(Buffer.from(canary))) leaked.add(String(name)); } catch { /* transient compiler deletion */ }
    });
    const proc = spawn(powershellPath(), buildLauncherArgs({ launcherPath: LAUNCHER_PATH, nodePath: process.execPath,
      childScript: fixture('echo.mjs'), testFault: 'none' }), { windowsHide: true, shell: false,
      env: { ...buildLauncherEnv(), TEMP: root, TMP: root }, stdio: ['pipe', 'pipe', 'ignore', 'pipe'] });
    const done = completion(proc);
    proc.stdin!.on('error', () => {});
    (proc.stdio[3] as Writable).on('error', () => {});
    proc.stdin!.end(canary);
    try {
      const result = await done;
      expect(result.code).toBe(0);
      await new Promise(r => setTimeout(r, 100));
      console.info('independent Add-Type trace', JSON.stringify({ events: [...events].sort(), remaining: readdirSync(root) }));
      expect(events.size, 'must observe artifacts, not a vacuous empty scan').toBeGreaterThan(0);
      expect(leaked.size).toBe(0);
      expect(readdirSync(root)).toEqual([]);
    } finally { await stop(proc); watcher.close(); rmSync(root, { recursive: true, force: true }); }
  }, 25000);

  const frame = (length: number, body = Buffer.alloc(0), magic = 'MYI1') => {
    const h = Buffer.alloc(8); h.write(magic); h.writeUInt32BE(length, 4); return Buffer.concat([h, body]);
  };
  const negatives: Array<[string, Buffer]> = [
    ['empty', Buffer.alloc(0)], ['short-header', Buffer.from('MYI1')],
    ['bad-magic', frame(1, Buffer.from('x'), 'NOPE')], ['zero-length', frame(0)],
    ['over-limit', frame(5_242_881)], ['truncated', frame(2, Buffer.from('x'))],
    ['trailing', frame(1, Buffer.from('xx'))], ['two-frames', Buffer.concat([frame(1, Buffer.from('x')), frame(1, Buffer.from('x'))])],
  ];
  it.each(negatives)('real child input negative %s exits through launcher 13 with no result', async (_, bad) => {
    const proc = launch(join(here, 'extractionChild.mjs'));
    const done = completion(proc); proc.stdin!.end(bad);
    try { expect(await done).toEqual({ code: 13, stdout: Buffer.alloc(0) }); }
    finally { await stop(proc); }
  }, 25000);

  it('launcher-to-parent child crash mapping uses the real malformed child input', async () => {
    const engine = createExtractionEngineForTest({ spawn: opts => {
      const result = spawnContained(opts);
      if (result.ok) {
        // Test-only pipe seam: preserve native launcher and child, corrupt just the input magic.
        const stream = result.proc.stdin!;
        const write = stream.write.bind(stream);
        stream.write = ((chunk: Buffer) => { const copy = Buffer.from(chunk); copy.write('NOPE'); return write(copy); }) as typeof stream.write;
      }
      return result;
    } });
    expect(await engine.extractDocument(input)).toEqual({ status: 'failed', kind: 'unavailable', reason: 'child-crashed' });
  }, 25000);

  it('separate production callers share one in-flight slot and release it after native completion', async () => {
    const a = createExtractionEngine(); const b = createExtractionEngine();
    expect(a).toBe(b);
    const first = a.extractDocument(input);
    const settled = await Promise.all([b.extractDocument(input), extractDocument(input)]);
    expect(settled).toEqual(Array(2).fill({ status: 'failed', kind: 'busy', reason: 'concurrency' }));
    expect(await first).toEqual({ status: 'failed', kind: 'invalid', reason: 'malformed' });
    expect(a.state()).toMatchObject({ inFlight: false, degraded: false });
    expect(await b.extractDocument(input)).toEqual({ status: 'failed', kind: 'invalid', reason: 'malformed' });
  }, 30000);
});

describe('independent PDF.js safe options', () => {
  it('observes actual getDocument arguments through a test-only module mock', async () => {
    const seen: Record<string, unknown>[] = [];
    vi.doMock('pdfjs-dist/legacy/build/pdf.mjs', () => ({
      getDocument(options: Record<string, unknown>) { seen.push(options); throw new Error('independent-options-stop'); },
    }));
    vi.resetModules();
    try {
      const { PDFDocument } = await import('pdf-lib');
      const pdf = await PDFDocument.create(); pdf.addPage();
      const { extractPdf } = await import('./extractionCore.mjs');
      await expect(extractPdf(await pdf.save({ useObjectStreams: false }))).rejects.toThrow('independent-options-stop');
      expect(seen).toHaveLength(1);
      expect(seen[0]).toMatchObject({ isEvalSupported: false, enableXfa: false, disableFontFace: true,
        useSystemFonts: false, stopAtErrors: true, disableAutoFetch: true, disableStream: true,
        disableRange: true, useWorkerFetch: false, isOffscreenCanvasSupported: false, verbosity: 0, fontExtraProperties: true });
      expect(Object.keys(seen[0]!).sort()).toEqual(['data', 'isEvalSupported', 'enableXfa', 'disableFontFace', 'useSystemFonts',
        'stopAtErrors', 'disableAutoFetch', 'disableStream', 'disableRange', 'useWorkerFetch', 'isOffscreenCanvasSupported', 'verbosity', 'fontExtraProperties'].sort());
    } finally { vi.doUnmock('pdfjs-dist/legacy/build/pdf.mjs'); vi.resetModules(); }
  });
});
