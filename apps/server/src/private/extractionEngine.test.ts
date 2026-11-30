import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ChildProcess } from 'node:child_process';
import { createExtractionEngine, createExtractionEngineForTest, type EngineOutcome, type SpawnFn, type TestEngineOptions } from './extractionEngine';
import { ENGINE_LIMITS } from './extractionLimits.mjs';
import { extractPdf } from './extractionCore.mjs';
import { spawnContained } from './extractionContainment';
import { helveticaDoc, pageCountDoc, paddedDoc } from './testFixtures/extractionFixtures';

const here = dirname(fileURLToPath(import.meta.url));
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const frame = (value: unknown) => {
  const body = Buffer.from(JSON.stringify(value), 'utf8');
  const h = Buffer.alloc(8);
  h.write('MYR1', 0, 'ascii');
  h.writeUInt32BE(body.length, 4);
  return Buffer.concat([h, body]);
};

class FakeProc extends EventEmitter {
  pid: number | undefined = 4242;
  readonly stdin = new PassThrough();
  readonly stdout = new PassThrough();
  readonly control = new PassThrough();
  readonly stdio: unknown[];
  readonly input: Buffer[] = [];
  readonly controlBytes: number[] = [];
  kills = 0;
  constructor() {
    super();
    this.stdio = [this.stdin, this.stdout, null, this.control];
    this.stdin.on('data', (c: Buffer) => this.input.push(c));
    this.control.on('data', (c: Buffer) => this.controlBytes.push(...c));
  }
  kill() { this.kills++; return true; }
  finish(code: number | null, out?: Buffer) {
    if (out) this.stdout.write(out);
    this.stdout.end();
    this.stdout.once('end', () => this.emit('exit', code, null));
    this.stdout.resume();
  }
}

type Behavior = (p: FakeProc) => void;
function fakeEngine(behavior: Behavior, opts: TestEngineOptions = {}) {
  const procs: FakeProc[] = [];
  let calls = 0;
  const spawn: SpawnFn = () => {
    calls++;
    const p = new FakeProc();
    procs.push(p);
    setImmediate(() => behavior(p));
    return { ok: true, proc: p as unknown as ChildProcess };
  };
  const engine = createExtractionEngineForTest({ platform: 'win32', wallTimeoutMs: 1_000, terminationGraceMs: 300, ...opts, spawn: opts.spawn ?? spawn });
  return { engine, procs, spawnCalls: () => calls };
}

let bytes: Buffer;
let digest: string;
let readyOutcome: unknown;
beforeAll(async () => {
  bytes = await helveticaDoc([['Synthetic page', 'Date: 2026-06-01']]);
  digest = sha(bytes);
  readyOutcome = await extractPdf(new Uint8Array(bytes));
});
const input = (extra: Partial<{ bytes: Buffer; documentSha256: string; signal: AbortSignal }> = {}) => ({ bytes, documentSha256: digest, ...extra });
const failed = (kind: string, reason: string) => ({ status: 'failed', kind, reason });
afterEach(() => { vi.useRealTimers(); });

describe('T-L-9 pre-spawn checks in contract order (no spawn on failure)', () => {
  it('busy beats abort and bad input; abort beats bad input; input-type, input-bytes, checksum, platform in order', async () => {
    let release!: () => void;
    const { engine, spawnCalls } = fakeEngine((p) => { release = () => p.finish(0, frame(readyOutcome)); });
    const first = engine.extractDocument(input());
    const aborted = AbortSignal.abort();
    expect(await engine.extractDocument({ bytes: 'x' as unknown as Buffer, documentSha256: 'Z', signal: aborted })).toEqual(failed('busy', 'concurrency'));
    await new Promise((r) => setImmediate(r));
    release();
    expect((await first).status).toBe('ready');
    expect(spawnCalls()).toBe(1);

    const { engine: e2, spawnCalls: c2 } = fakeEngine(() => {});
    expect(await e2.extractDocument({ bytes: 'x' as unknown as Buffer, documentSha256: 'Z', signal: aborted })).toEqual(failed('cancelled', 'caller-abort'));
    expect(await e2.extractDocument({ bytes: 'x' as unknown as Buffer, documentSha256: digest })).toEqual(failed('invalid', 'input-type'));
    expect(await e2.extractDocument({ bytes, documentSha256: 7 as unknown as string })).toEqual(failed('invalid', 'input-type'));
    expect(await e2.extractDocument({ bytes: Buffer.alloc(0), documentSha256: digest })).toEqual(failed('invalid', 'input-type'));
    expect(await e2.extractDocument({ bytes: Buffer.alloc(5_242_881), documentSha256: 'bad' })).toEqual(failed('too-large', 'input-bytes'));
    expect(await e2.extractDocument({ bytes, documentSha256: digest.toUpperCase() })).toEqual(failed('invalid', 'checksum-mismatch'));
    expect(await e2.extractDocument({ bytes, documentSha256: sha(Buffer.from('other')) })).toEqual(failed('invalid', 'checksum-mismatch'));
    const linux = createExtractionEngineForTest({ platform: 'linux', spawn: () => { throw new Error('must not spawn'); } });
    expect(await linux.extractDocument(input())).toEqual(failed('unavailable', 'containment-unsupported-platform'));
    expect(c2()).toBe(0);
  });
});

describe('lifecycle with a fake launcher', () => {
  it('a valid frame and exit 0 → the validated ready outcome; the input frame is MYI1 + length + exact bytes', async () => {
    const { engine, procs } = fakeEngine((p) => p.finish(0, frame(readyOutcome)));
    expect(await engine.extractDocument(input())).toEqual(readyOutcome);
    const sent = Buffer.concat(procs[0]!.input);
    expect(sent.subarray(0, 4).toString('ascii')).toBe('MYI1');
    expect(sent.readUInt32BE(4)).toBe(bytes.length);
    expect(sent.subarray(8).equals(bytes)).toBe(true);
    expect(engine.state()).toMatchObject({ inFlight: false, degraded: false, settleCalls: 1 });
  });

  const byCode: Array<[string, Behavior, EngineOutcome]> = [
    ['code 10 → containment-setup', (p) => p.finish(10), failed('unavailable', 'containment-setup') as EngineOutcome],
    ['code 16 → containment-setup', (p) => p.finish(16), failed('unavailable', 'containment-setup') as EngineOutcome],
    ['code 11 → spawn-failed', (p) => p.finish(11), failed('unavailable', 'spawn-failed') as EngineOutcome],
    ['code 15 → descendant-process', (p) => p.finish(15, frame(readyOutcome)), failed('unavailable', 'descendant-process') as EngineOutcome],
    ['T-L-4 code 12 + malformed frame → too-large/memory', (p) => p.finish(12, Buffer.from('MYR1\0\0\0\u0002{x')), failed('too-large', 'memory') as EngineOutcome],
    ['T-L-5 oversized header + code 13 → too-large/result', (p) => { const h = Buffer.from('MYR1\0\0\0\0'); h.writeUInt32BE(4_194_305, 4); p.finish(13, h); }, failed('too-large', 'result') as EngineOutcome],
    ['T-T-11 valid frame + code 13 → child-crashed', (p) => p.finish(13, frame(readyOutcome)), failed('unavailable', 'child-crashed') as EngineOutcome],
    ['code 14 without a parent reason → child-crashed', (p) => p.finish(14), failed('unavailable', 'child-crashed') as EngineOutcome],
    ['T-T-10 exit 0 with no output → missing-result', (p) => p.finish(0), failed('unavailable', 'missing-result') as EngineOutcome],
    ['truncated body → transport-truncated', (p) => p.finish(0, frame(readyOutcome).subarray(0, 20)), failed('unavailable', 'transport-truncated') as EngineOutcome],
    ['T-T-6 second frame → transport-duplicate', (p) => p.finish(0, Buffer.concat([frame(readyOutcome), frame(readyOutcome)])), failed('unavailable', 'transport-duplicate') as EngineOutcome],
    ['T-T-7 trailing byte → transport-trailing', (p) => p.finish(0, Buffer.concat([frame(readyOutcome), Buffer.from('x')])), failed('unavailable', 'transport-trailing') as EngineOutcome],
    ['T-T-9 pretty-printed JSON → transport-malformed', (p) => { const body = Buffer.from(JSON.stringify(readyOutcome, null, 1)); const h = Buffer.from('MYR1\0\0\0\0'); h.writeUInt32BE(body.length, 4); p.finish(0, Buffer.concat([h, body])); }, failed('unavailable', 'transport-malformed') as EngineOutcome],
    ['forged schema → invalid-result', (p) => p.finish(0, frame({ ...(readyOutcome as object), extra: 1 })), failed('unavailable', 'invalid-result') as EngineOutcome],
    ['child-reported reserved reason → invalid-result', (p) => p.finish(0, frame(failed('invalid', 'checksum-mismatch'))), failed('unavailable', 'invalid-result') as EngineOutcome],
    ['child-reported failure in a valid frame → passed through', (p) => p.finish(0, frame(failed('unsupported', 'xfa'))), failed('unsupported', 'xfa') as EngineOutcome],
  ];
  for (const [label, behavior, want] of byCode) {
    it(label, async () => {
      const { engine } = fakeEngine(behavior);
      expect(await engine.extractDocument(input())).toEqual(want);
      expect(engine.state()).toMatchObject({ inFlight: false, degraded: false, settleCalls: 1 });
    });
  }

  it('F1/F2/F3/F4/F5 combined lifecycle precedence regressions', async () => {
    // Exit 20 means containment could not confirm termination; it outranks abort.
    {
      const ac = new AbortController();
      const { engine } = fakeEngine((p) => {
        p.control.on('data', () => p.finish(20, frame(readyOutcome)));
        ac.abort();
      });
      expect(await engine.extractDocument(input({ signal: ac.signal }))).toEqual(failed('unavailable', 'termination-unconfirmed'));
      expect(engine.state()).toMatchObject({ degraded: true, settleCalls: 1 });
    }
    // A recorded transport failure survives exit 14 child-crashed classification.
    for (const [out, want] of [
      [Buffer.from([0x58, 0x58, 0x58, 0x58, 0, 0, 0, 0x02, 0x78, 0x78]), failed('unavailable', 'transport-header')],
      [(() => { const h = Buffer.from('MYR1\0\0\0\0'); h.writeUInt32BE(4_194_305, 4); return h; })(), failed('too-large', 'result')],
    ] as const) {
      const { engine, procs } = fakeEngine((p) => p.finish(14, out));
      expect(await engine.extractDocument(input())).toEqual(want);
      expect(procs[0]!.controlBytes).toEqual([0x54]);
    }
    // Malformed frame outranks a mutated caller buffer.
    {
      const own = Buffer.from(bytes);
      const { engine } = fakeEngine((p) => {
        own[own.length - 1]! ^= 0xff;
        const body = Buffer.from(JSON.stringify(readyOutcome, null, 1));
        const h = Buffer.from('MYR1\0\0\0\0');
        h.writeUInt32BE(body.length, 4);
        p.finish(0, Buffer.concat([h, body]));
      });
      expect(await engine.extractDocument({ bytes: own, documentSha256: digest })).toEqual(failed('unavailable', 'transport-malformed'));
    }
    // A stdout error triggers termination and retains its transport violation.
    {
      const { engine, procs } = fakeEngine((p) => {
        p.stdout.destroy(new Error('synthetic stream error'));
        p.emit('exit', 14, null);
      });
      expect(await engine.extractDocument(input())).toEqual(failed('unavailable', 'transport-truncated'));
      expect(procs[0]!.controlBytes).toEqual([0x54]);
    }
    // EOF-detected truncation outranks child-crashed exit classification.
    for (const code of [13, 14] as const) {
      const h = Buffer.from('MYR1\0\0\0\0');
      h.writeUInt32BE(10, 4);
      const { engine, procs } = fakeEngine((p) => p.finish(code, h));
      expect(await engine.extractDocument(input())).toEqual(failed('unavailable', 'transport-truncated'));
      expect(procs[0]!.controlBytes).toEqual([]);
    }
    {
      const { engine } = fakeEngine((p) => p.finish(13, frame(readyOutcome).subarray(0, 20)));
      expect(await engine.extractDocument(input())).toEqual(failed('unavailable', 'transport-truncated'));
    }
    // Timeout followed by abort sends exactly one control byte; abort wins.
    {
      const ac = new AbortController();
      const { engine, procs } = fakeEngine((p) => {
        setTimeout(() => { ac.abort(); p.finish(14); }, 5);
      }, { wallTimeoutMs: 1, terminationGraceMs: 200 });
      expect(await engine.extractDocument(input({ signal: ac.signal }))).toEqual(failed('cancelled', 'caller-abort'));
      expect(procs[0]!.controlBytes).toEqual([0x54]);
    }
  });


  it('T-C-10 a launcher exit code outside the closed set → termination-unconfirmed, then degraded without spawning', async () => {
    const { engine, spawnCalls } = fakeEngine((p) => p.finish(3221226356, frame(readyOutcome)));
    expect(await engine.extractDocument(input())).toEqual(failed('unavailable', 'termination-unconfirmed'));
    expect(engine.state()).toMatchObject({ degraded: true, inFlight: true });
    expect(await engine.extractDocument(input())).toEqual(failed('unavailable', 'degraded'));
    expect(spawnCalls()).toBe(1);
  });

  it('T-B1-9b the approved wall budget allows a 5.5 s extraction', async () => {
    const { engine } = fakeEngine((p) => {
      setTimeout(() => p.finish(0, frame(readyOutcome)), 5_500);
    }, { wallTimeoutMs: ENGINE_LIMITS.wallTimeoutMs, terminationGraceMs: 300 });
    expect(await engine.extractDocument(input())).toMatchObject({ status: 'ready' });
  }, 20_000);

  it('T-L-9b a malformed signal is rejected before spawn', async () => {
    const { engine, spawnCalls } = fakeEngine((p) => p.finish(0, frame(readyOutcome)));
    expect(await engine.extractDocument({ ...input(), signal: {} as AbortSignal })).toEqual(failed('invalid', 'input-type'));
    expect(spawnCalls()).toBe(0);
  });

  it('the production factory is a process-wide singleton and the budget is pinned', () => {
    expect(createExtractionEngine()).toBe(createExtractionEngine());
    expect(ENGINE_LIMITS.wallTimeoutMs).toBe(8_000);
    expect(ENGINE_LIMITS.terminationGraceMs).toBe(2_000);
  });


  it('T-B1-11 a second call during the first → busy; a call after the first settles succeeds', async () => {
    let done!: () => void;
    let call = 0;
    const { engine } = fakeEngine((p) => {
      call++;
      if (call === 1) done = () => p.finish(0, frame(readyOutcome));
      else p.finish(0, frame(readyOutcome));
    });
    const first = engine.extractDocument(input());
    expect(await engine.extractDocument(input())).toEqual(failed('busy', 'concurrency'));
    await new Promise((r) => setImmediate(r));
    done();
    expect((await first).status).toBe('ready');
    expect((await engine.extractDocument(input())).status).toBe('ready');
  });

  it('T-L-2 abort mid-run → control byte sent, exit awaited, cancelled, slot released', async () => {
    const ac = new AbortController();
    const { engine, procs } = fakeEngine((p) => {
      p.control.on('data', () => p.finish(14));
      ac.abort();
    });
    expect(await engine.extractDocument(input({ signal: ac.signal }))).toEqual(failed('cancelled', 'caller-abort'));
    expect(procs[0]!.controlBytes).toEqual([0x54]);
    expect(engine.state()).toMatchObject({ inFlight: false, degraded: false });
  });

  it('wall timeout → control byte, exit awaited → timeout/wall; T-L-3 abort plus timeout → cancelled', async () => {
    const { engine, procs } = fakeEngine((p) => { p.control.on('data', () => p.finish(14)); }, { wallTimeoutMs: 50 });
    expect(await engine.extractDocument(input())).toEqual(failed('timeout', 'wall'));
    expect(procs[0]!.controlBytes).toEqual([0x54]);
    const ac = new AbortController();
    const { engine: e2 } = fakeEngine((p) => { p.control.on('data', () => setTimeout(() => p.finish(14), 80)); ac.abort(); }, { wallTimeoutMs: 40 });
    expect(await e2.extractDocument(input({ signal: ac.signal }))).toEqual(failed('cancelled', 'caller-abort'));
  });

  it('T-L-6/T-B1-12 a launcher that ignores termination → forced kill after grace → termination-unconfirmed; a late exit keeps the engine degraded', async () => {
    const { engine, procs } = fakeEngine(() => {}, { wallTimeoutMs: 30, terminationGraceMs: 50 });
    expect(await engine.extractDocument(input())).toEqual(failed('unavailable', 'termination-unconfirmed'));
    expect(procs[0]!.kills).toBe(1);
    procs[0]!.emit('exit', 0, null);
    expect(engine.state()).toMatchObject({ degraded: true, settleCalls: 1 });
    expect(engine.state().lateEvents).toBeGreaterThan(0);
    expect(await engine.extractDocument(input())).toEqual(failed('unavailable', 'degraded'));
  });

  it('T-B3-5 input mutated by the caller during extraction → input-mutated', async () => {
    const own = Buffer.from(bytes);
    const { engine } = fakeEngine((p) => { own[own.length - 1]! ^= 0xff; p.finish(0, frame(readyOutcome)); });
    expect(await engine.extractDocument({ bytes: own, documentSha256: digest })).toEqual(failed('unavailable', 'input-mutated'));
  });
});

describe('T-L-10..T-L-16 confirmed-never-spawned path', () => {
  const enoent = (code = 'ENOENT') => Object.assign(new Error('spawn x'), { syscall: 'spawn powershell.exe', code });

  function neverSpawned(steps: (p: FakeProc) => void) {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    const procs: FakeProc[] = [];
    const engine = createExtractionEngineForTest({ platform: 'win32', spawn: () => {
      const p = new FakeProc();
      p.pid = undefined;
      procs.push(p);
      queueMicrotask(() => steps(p));
      return { ok: true, proc: p as unknown as ChildProcess };
    } });
    return { engine, procs };
  }

  for (const [label, steps] of [
    ['T-L-10 error ENOENT, pid undefined, no exit/close', (p: FakeProc) => p.emit('error', enoent())],
    ['T-L-11 error ENOENT followed by close, no exit', (p: FakeProc) => { p.emit('error', enoent()); p.emit('close', -4058, null); }],
    ['T-L-12 error EACCES, no exit', (p: FakeProc) => p.emit('error', enoent('EACCES'))],
  ] as const) {
    it(`${label} → launcher-unavailable once, slot released, not degraded, no timer left`, async () => {
      const { engine } = neverSpawned(steps);
      const out = await engine.extractDocument(input());
      expect(out).toEqual(failed('unavailable', 'launcher-unavailable'));
      expect(vi.getTimerCount()).toBe(0);
      await vi.advanceTimersByTimeAsync(10_000);
      expect(engine.state()).toEqual({ degraded: false, inFlight: false, settleCalls: 1, lateEvents: expect.any(Number) });
    });
  }

  it('T-L-13 spawn throws synchronously, and a pin failure → launcher-unavailable; T-L-14 retry then succeeds', async () => {
    let n = 0;
    const engine = createExtractionEngineForTest({ platform: 'win32', spawn: () => {
      n++;
      if (n === 1) throw new Error('sync');
      if (n === 2) return { ok: false, reason: 'launcher-unavailable' };
      const p = new FakeProc();
      setImmediate(() => p.finish(0, frame(readyOutcome)));
      return { ok: true, proc: p as unknown as ChildProcess };
    } });
    expect(await engine.extractDocument(input())).toEqual(failed('unavailable', 'launcher-unavailable'));
    expect(await engine.extractDocument(input())).toEqual(failed('unavailable', 'launcher-unavailable'));
    expect(engine.state()).toMatchObject({ degraded: false, inFlight: false });
    expect((await engine.extractDocument(input())).status).toBe('ready');
  });

  it('T-L-15 an abort pending while the never-spawned error arrives → launcher-unavailable, no unhandled stream error', async () => {
    const ac = new AbortController();
    const { engine } = neverSpawned((p) => { ac.abort(); p.control.destroy(new Error('EPIPE')); p.emit('error', enoent()); });
    expect(await engine.extractDocument(input({ signal: ac.signal }))).toEqual(failed('unavailable', 'launcher-unavailable'));
  });

  for (const [label, prep] of [
    ['ENOENT with pid defined', (p: FakeProc) => { p.pid = 77; p.emit('error', enoent()); }],
    ['error after a spawn event', (p: FakeProc) => { p.emit('spawn'); p.emit('error', enoent()); }],
    ['another error code with no exit', (p: FakeProc) => p.emit('error', enoent('EPERM'))],
  ] as const) {
    it(`T-L-16 ${label} → uncertain path: termination-unconfirmed and degraded after the grace period`, async () => {
      const { engine } = neverSpawned(prep);
      const pending = engine.extractDocument(input());
      await vi.advanceTimersByTimeAsync(10_000);
      expect(await pending).toEqual(failed('unavailable', 'termination-unconfirmed'));
      expect(engine.state()).toMatchObject({ degraded: true, settleCalls: 1 });
    });
  }
});

describe('T-L-7/T-L-8/T-L-17 exactly-once settlement under randomized event orderings', () => {
  it('1,000 randomized orderings settle exactly once and never reject', async () => {
    let seed = 12345;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2 ** 31; return seed / 2 ** 31; };
    const good = frame(readyOutcome);
    for (let run = 0; run < 1_000; run++) {
      const ac = new AbortController();
      const events: Array<(p: FakeProc) => void> = [
        (p) => p.stdout.write(good.subarray(0, Math.floor(rnd() * good.length))),
        (p) => p.stdout.write(rnd() < 0.5 ? good : Buffer.from('MYR9junk')),
        (p) => p.stdout.end(),
        (p) => p.emit('exit', [0, 10, 12, 13, 14, 15, 99, null][Math.floor(rnd() * 8)], null),
        (p) => p.emit('exit', 0, null),
        (p) => p.emit('error', Object.assign(new Error('e'), { syscall: 'spawn x', code: rnd() < 0.5 ? 'ENOENT' : 'EPERM' })),
        (p) => p.emit('close', 0, null),
        () => ac.abort(),
        (p) => { if (rnd() < 0.5) p.pid = undefined; },
      ];
      const order = events.map((e) => ({ e, k: rnd() })).sort((a, b) => a.k - b.k).filter(() => rnd() < 0.8).map((x) => x.e);
      const { engine } = fakeEngine((p) => { for (const e of order) { try { e(p); } catch { /* stream already ended */ } } }, { wallTimeoutMs: 5, terminationGraceMs: 5 });
      let settled = 0;
      const out = await engine.extractDocument(input({ signal: ac.signal })).then((o) => { settled++; return o; }, () => 'rejected');
      await new Promise((r) => setTimeout(r, 1));
      expect(out).not.toBe('rejected');
      expect(settled).toBe(1);
      expect(engine.state().settleCalls).toBe(1);
    }
  }, 120_000);
});

describe('T-PC-1 / source hygiene', () => {
  it('the parent engine never imports pdf-lib, PDF.js or the child core', () => {
    const src = readFileSync(join(here, 'extractionEngine.ts'), 'utf8');
    expect(src).not.toMatch(/from ['"](pdf-lib|pdfjs-dist[^'"]*|\.\/extractionCore\.mjs|\.\/extractionPreScan[^'"]*)['"]/);
    expect(src).not.toMatch(/import\(\s*['"](pdf-lib|pdfjs-dist)/);
  });

  it('no production module imports createExtractionEngineForTest', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) { if (e.name !== 'testFixtures' && e.name !== 'node_modules') walk(p); continue; }
        if (!/\.(ts|mjs)$/.test(e.name) || /\.test\.ts$/.test(e.name) || /\.d\.mts$/.test(e.name) || e.name === 'extractionEngine.ts') continue;
        if (readFileSync(p, 'utf8').includes('createExtractionEngineForTest')) offenders.push(p);
      }
    };
    walk(join(here, '..'));
    expect(offenders).toEqual([]);
  });
});

const windowsOnly = process.platform === 'win32' ? describe : describe.skip;
windowsOnly('end-to-end through the PowerShell Job Object launcher and the real child (Windows)', () => {
  const real = () => createExtractionEngineForTest();

  it('standard Helvetica completes with exact page text and spans and stays within the 8,000 ms budget', async () => {
    const started = Date.now();
    const out = await real().extractDocument(input());
    const ms = Date.now() - started;
    console.info(`[CP-5 e2e] helvetica ms=${ms}`);
    expect(ms).toBeLessThan(8_000);
    expect(out).toEqual(readyOutcome);
    expect(out.status === 'ready' && out.pages[0]!.text).toBe('Synthetic page\nDate: 2026-06-01');
  }, 30_000);

  it('image-only → no-usable-text; malformed → failed/invalid/malformed (child-reported, inside the job)', async () => {
    const { PDFDocument } = await import('pdf-lib');
    const doc = await PDFDocument.create();
    doc.addPage().drawRectangle({ x: 1, y: 1, width: 5, height: 5 });
    const img = Buffer.from(await doc.save());
    const a = await real().extractDocument({ bytes: img, documentSha256: sha(img) });
    expect(a).toMatchObject({ status: 'no-usable-text', pageCount: 1, fields: [] });
    const bad = Buffer.from('this is not a valid PDF');
    expect(await real().extractDocument({ bytes: bad, documentSha256: sha(bad) })).toEqual(failed('invalid', 'malformed'));
  }, 60_000);

  it('T-B4-2 exactly 5 MiB → ready; 5 MiB + 1 byte → too-large/input-bytes without spawning', async () => {
    const exact = await paddedDoc(5_242_880);
    expect(exact.length).toBe(5_242_880);
    expect((await real().extractDocument({ bytes: exact, documentSha256: sha(exact) })).status).toBe('ready');
    const over = Buffer.concat([exact, Buffer.from(' ')]);
    const e = createExtractionEngineForTest({ spawn: () => { throw new Error('must not spawn'); } });
    expect(await e.extractDocument({ bytes: over, documentSha256: sha(over) })).toEqual(failed('too-large', 'input-bytes'));
  }, 60_000);

  it('T-B4-1 50 pages → ready; 51 pages → child-reported too-large/pages', async () => {
    const fifty = await pageCountDoc(50);
    const r50 = await real().extractDocument({ bytes: fifty, documentSha256: sha(fifty) });
    expect(r50).toMatchObject({ status: 'ready', pageCount: 50 });
    const fiftyOne = await pageCountDoc(51);
    expect(await real().extractDocument({ bytes: fiftyOne, documentSha256: sha(fiftyOne) })).toEqual(failed('too-large', 'pages'));
  }, 60_000);

  it('T-C-1 a 400 MiB child allocation under the job limit → too-large/memory', async () => {
    const e = createExtractionEngineForTest({ childScript: join(here, 'testFixtures', 'containment', 'alloc.mjs') });
    expect(await e.extractDocument(input())).toEqual(failed('too-large', 'memory'));
    expect(e.state()).toMatchObject({ degraded: false, inFlight: false });
  }, 30_000);

  it('T-C-9 a missing launcher → launcher-unavailable, not degraded; the next call with the valid launcher succeeds', async () => {
    let n = 0;
    const e = createExtractionEngineForTest({ spawn: (o) => (++n === 1
      ? spawnContained({ ...o, launcherPath: join(here, 'extractionLauncher', 'missing.ps1') })
      : spawnContained(o)) });
    expect(await e.extractDocument(input())).toEqual(failed('unavailable', 'launcher-unavailable'));
    expect(e.state()).toMatchObject({ degraded: false, inFlight: false });
    expect(await e.extractDocument(input())).toEqual(readyOutcome);
  }, 30_000);
});
