/**
 * CP-5 parent engine for the contained extraction child (contract revision 5).
 * This module never parses document bytes and never imports pdf-lib/PDF.js or the
 * child core. It performs pre-spawn checks, the bounded input frame, result
 * transport/schema validation, containment exit classification and exactly-once
 * settlement.
 */
import { createHash } from 'node:crypto';
import type { ChildProcess } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENGINE_LIMITS } from './extractionLimits.mjs';
import { spawnContained, LAUNCHER_EXIT, type SpawnContainedResult } from './extractionContainment';
import {
  ResultFrameReader,
  decodeFrameBody,
  type TransportViolation,
} from './extractionTransport';
import { validateChildOutcome } from './extractionSchema';

const here = dirname(fileURLToPath(import.meta.url));
const DEFAULT_CHILD = join(here, 'extractionChild.mjs');
const SHA256 = /^[0-9a-f]{64}$/;
const INPUT_MAGIC = Buffer.from('MYI1', 'ascii');
const controlByte = Buffer.from([0x54]);

export type EngineFailure = { status: 'failed'; kind: string; reason: string };
export type EngineDocument = {
  status: 'ready' | 'no-usable-text';
  pages: Array<Record<string, unknown>>;
  [key: string]: unknown;
};
export type EngineOutcome = EngineDocument | EngineFailure;
export type ExtractInput = {
  bytes: Buffer;
  documentSha256: string;
  signal?: AbortSignal;
};
export type SpawnFn = (opts: { nodePath: string; childScript: string }) => SpawnContainedResult;
export type TestEngineOptions = {
  spawn?: SpawnFn;
  childScript?: string;
  platform?: string;
  wallTimeoutMs?: number;
  terminationGraceMs?: number;
};
export type EngineState = { degraded: boolean; inFlight: boolean; settleCalls: number; lateEvents: number };
export type EngineInstance = {
  extractDocument(input: ExtractInput): Promise<EngineOutcome>;
  state(): EngineState;
};

const failed = (kind: string, reason: string): EngineFailure => ({ status: 'failed', kind, reason });
const digestOf = (bytes: Buffer): string => createHash('sha256').update(bytes).digest('hex');

function inputFrame(bytes: Buffer): Buffer {
  const header = Buffer.alloc(8);
  INPUT_MAGIC.copy(header, 0);
  header.writeUInt32BE(bytes.length, 4);
  return Buffer.concat([header, bytes]);
}

function violationFailure(violation: TransportViolation): EngineFailure {
  if (violation === 'too-large/result') return failed('too-large', 'result');
  return failed('unavailable', violation);
}

export function createExtractionEngineForTest(options: TestEngineOptions = {}): EngineInstance {
  const platform = options.platform ?? process.platform;
  const childScript = options.childScript ?? DEFAULT_CHILD;
  const wallTimeoutMs = options.wallTimeoutMs ?? ENGINE_LIMITS.wallTimeoutMs;
  const terminationGraceMs = options.terminationGraceMs ?? ENGINE_LIMITS.terminationGraceMs;
  const spawn = options.spawn ?? spawnContained;

  let inFlight = false;
  let degraded = false;
  let settleCalls = 0;
  let lateEvents = 0;

  function settle(
    resolve: (outcome: EngineOutcome) => void,
    outcome: EngineOutcome,
    next?: { degraded?: boolean; keepInFlight?: boolean },
  ): void {
    settleCalls += 1;
    inFlight = next?.keepInFlight === true;
    degraded = next?.degraded ?? degraded;
    resolve(outcome);
  }

  function run(proc: ChildProcess, snapshot: Buffer, expectedDigest: string, input: ExtractInput): Promise<EngineOutcome> {
    return new Promise<EngineOutcome>((resolve) => {
      const reader = new ResultFrameReader();
      const stdout = proc.stdout;
      const stdin = proc.stdin;
      const control = (proc as ChildProcess & { control?: NodeJS.WritableStream }).control;
      let settled = false;
      let exitCode: number | null = null;
      let stdoutEnded = false;
      let parentReason: 'abort' | 'timeout' | null = null;
      let transportViolation: TransportViolation | null = null;
      let alreadyKilled = false;
      let wallTimer: NodeJS.Timeout | null = null;
      let graceTimer: NodeJS.Timeout | null = null;

      const clearTimers = () => {
        if (wallTimer !== null) clearTimeout(wallTimer);
        if (graceTimer !== null) clearTimeout(graceTimer);
        wallTimer = null;
        graceTimer = null;
      };
      const finish = (outcome: EngineOutcome, next?: { degraded?: boolean; keepInFlight?: boolean }) => {
        if (settled) return;
        settled = true;
        clearTimers();
        input.signal?.removeEventListener('abort', onAbort);
        settle(resolve, outcome, next);
      };
      const isNeverSpawned = (error: Error & { syscall?: string; code?: string }, hadSpawn = false): boolean =>
        !hadSpawn &&
        proc.pid === undefined &&
        typeof error.syscall === 'string' &&
        error.syscall.startsWith('spawn') &&
        (error.code === 'ENOENT' || error.code === 'EACCES');

      let sawSpawn = false;
      proc.on('spawn', () => {
        if (settled) { lateEvents += 1; return; }
        sawSpawn = true;
      });
      proc.on('error', (error: Error & { syscall?: string; code?: string }) => {
        if (settled) { lateEvents += 1; return; }
        if (isNeverSpawned(error, sawSpawn)) {
          // Node does not guarantee exit/close after a spawn failure; this is
          // a separate terminal path with no timer or degraded state.
          finish(failed('unavailable', 'launcher-unavailable'));
          return;
        }
        if (graceTimer !== null) return;
        graceTimer = setTimeout(() => {
          if (settled) return;
          finish(failed('unavailable', 'termination-unconfirmed'), { degraded: true, keepInFlight: true });
        }, terminationGraceMs);
      });
      proc.on('exit', (code: number | null) => {
        if (settled) { lateEvents += 1; return; }
        exitCode = code;
        maybeClassify();
      });
      stdout?.on('data', (chunk: Buffer) => {
        if (settled) { lateEvents += 1; return; }
        if (transportViolation !== null) return;
        const violation = reader.push(chunk);
        if (violation !== null) transportViolation = violation;
      });
      stdout?.on('end', () => {
        if (settled) { lateEvents += 1; return; }
        stdoutEnded = true;
        maybeClassify();
      });
      stdout?.on('error', () => {
        if (!settled) transportViolation = transportViolation ?? 'transport-truncated';
      });
      stdin?.on('error', () => {
        if (!settled) finish(failed('unavailable', 'launcher-unavailable'));
      });

      function onAbort(): void {
        if (settled || parentReason !== null) return;
        parentReason = 'abort';
        try { control?.write(controlByte); } catch { /* classified below */ }
        startGrace();
      }

      function startGrace(): void {
        if (graceTimer !== null) return;
        graceTimer = setTimeout(() => {
          if (settled) return;
          if (!alreadyKilled) {
            alreadyKilled = true;
            try { proc.kill(); } catch { /* observed below */ }
          }
          // Do not wait forever for a process that refuses termination.
          graceTimer = setTimeout(() => {
            if (!settled) finish(failed('unavailable', 'termination-unconfirmed'), { degraded: true, keepInFlight: true });
          }, terminationGraceMs);
        }, terminationGraceMs);
      }

      function maybeClassify(): void {
        if (settled) return;
        // A frame is provisional until both stdout EOF and exit are observed.
        if (exitCode === null || !stdoutEnded) return;
        const code = exitCode;
        const parent = parentReason;

        if (code === LAUNCHER_EXIT.memoryLimit) {
          finish(failed('too-large', 'memory'));
          return;
        }
        if (code === LAUNCHER_EXIT.containmentSetup || code === LAUNCHER_EXIT.invalidArguments) {
          finish(failed('unavailable', 'containment-setup'));
          return;
        }
        if (code === LAUNCHER_EXIT.spawnFailed) {
          finish(failed('unavailable', 'spawn-failed'));
          return;
        }
        if (code === LAUNCHER_EXIT.descendant) {
          finish(failed('unavailable', 'descendant-process'));
          return;
        }
        if (code === LAUNCHER_EXIT.terminated) {
          if (parent === 'abort') finish(failed('cancelled', 'caller-abort'));
          else if (parent === 'timeout') finish(failed('timeout', 'wall'));
          else finish(failed('unavailable', 'child-crashed'));
          return;
        }
        if (code === LAUNCHER_EXIT.childNonZero) {
          if (transportViolation !== null) finish(violationFailure(transportViolation));
          else finish(failed('unavailable', 'child-crashed'));
          return;
        }
        if (code !== LAUNCHER_EXIT.ok) {
          finish(failed('unavailable', 'termination-unconfirmed'), { degraded: true, keepInFlight: true });
          return;
        }
        if (parent !== null) {
          finish(parent === 'abort' ? failed('cancelled', 'caller-abort') : failed('timeout', 'wall'));
          return;
        }
        if (digestOf(input.bytes) !== expectedDigest) {
          finish(failed('unavailable', 'input-mutated'));
          return;
        }
        if (transportViolation !== null) {
          finish(violationFailure(transportViolation));
          return;
        }
        const end = reader.end();
        if (end.kind === 'violation') {
          finish(violationFailure(end.violation));
          return;
        }
        const decoded = decodeFrameBody(end.body);
        if (!decoded.ok) {
          finish(failed('unavailable', 'transport-malformed'));
          return;
        }
        const validated = validateChildOutcome(decoded.value, { documentSha256: expectedDigest });
        if (!validated.ok) {
          finish(failed('unavailable', 'invalid-result'));
          return;
        }
        finish(validated.outcome as unknown as EngineOutcome);
      }

      // Attach the control/wall budget before writing, then send exactly one frame.
      input.signal?.addEventListener('abort', onAbort, { once: true });
      if (input.signal?.aborted === true) onAbort();
      wallTimer = setTimeout(() => {
        if (settled || parentReason !== null) return;
        parentReason = 'timeout';
        try { control?.write(controlByte); } catch { /* classified after grace */ }
        startGrace();
      }, wallTimeoutMs);
      try {
        stdin?.write(inputFrame(snapshot));
        stdin?.end();
      } catch {
        finish(failed('unavailable', 'launcher-unavailable'));
      }
    });
  }

  return {
    async extractDocument(input: ExtractInput): Promise<EngineOutcome> {
      if (degraded) return failed('unavailable', 'degraded');
      if (inFlight) return failed('busy', 'concurrency');
      if (input?.signal?.aborted === true) return failed('cancelled', 'caller-abort');
      if (typeof input !== 'object' || input === null) return failed('invalid', 'input-type');
      if (!Buffer.isBuffer(input.bytes) || input.bytes.length === 0) return failed('invalid', 'input-type');
      if (typeof input.documentSha256 !== 'string') return failed('invalid', 'input-type');
      if (input.bytes.length > ENGINE_LIMITS.maxInputBytes) return failed('too-large', 'input-bytes');
      const snapshot = Buffer.from(input.bytes);
      const expectedDigest = digestOf(snapshot);
      if (!SHA256.test(input.documentSha256) || input.documentSha256 !== expectedDigest) {
        return failed('invalid', 'checksum-mismatch');
      }
      if (platform !== 'win32') return failed('unavailable', 'containment-unsupported-platform');

      let spawned: SpawnContainedResult;
      try {
        spawned = spawn({ nodePath: process.execPath, childScript });
      } catch {
        return failed('unavailable', 'launcher-unavailable');
      }
      if (!spawned.ok) return failed('unavailable', spawned.reason);
      inFlight = true;
      return run(spawned.proc, snapshot, expectedDigest, input);
    },
    state: () => ({ degraded, inFlight, settleCalls, lateEvents }),
  };
}
