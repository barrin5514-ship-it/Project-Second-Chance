/**
 * CP-5 parent engine for the contained extraction child (contract revision 5).
 * This module never parses document bytes and never imports pdf-lib/PDF.js or the
 * child core. It performs pre-spawn checks, the bounded input frame, result
 * transport/schema validation, containment exit classification and exactly-once
 * settlement.
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import type { ChildProcess } from 'node:child_process';
import type { Writable, Readable } from 'node:stream';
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

function buildEngine(options: TestEngineOptions = {}): EngineInstance {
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

  function run(proc: ChildProcess, snapshot: Buffer, expectedDigest: string, input: ExtractInput, deadline: number): Promise<EngineOutcome> {
    return new Promise<EngineOutcome>((resolve) => {
      const reader = new ResultFrameReader();
      const stdout = proc.stdout as Readable | null;
      const stdin = proc.stdin as Writable | null;
      const stdioControl = (proc.stdio?.[3] ?? undefined) as Writable | undefined;
      const control = (stdioControl ?? (proc as ChildProcess & { control?: Writable }).control) as Writable | undefined;
      let settled = false;
      let exitCode: number | null = null;
      let stdoutEnded = false;
      let abortRequested = false;
      let timeoutRequested = false;
      let forcedKill = false;
      let transportViolation: TransportViolation | null = null;
      let alreadyKilled = false;
      let controlSent = false;
      let wallTimer: NodeJS.Timeout | null = null;
      let graceTimer: NodeJS.Timeout | null = null;

      const clearTimers = () => {
        if (wallTimer !== null) clearTimeout(wallTimer);
        if (graceTimer !== null) clearTimeout(graceTimer);
        wallTimer = null;
        graceTimer = null;
      };
      const cleanStreams = () => {
        for (const stream of [stdin, stdout, control]) {
          try { stream?.destroy(); } catch { /* already closed */ }
        }
      };
      const finish = (outcome: EngineOutcome, next?: { degraded?: boolean; keepInFlight?: boolean }) => {
        if (settled) return;
        settled = true;
        clearTimers();
        input.signal?.removeEventListener('abort', onAbort);
        cleanStreams();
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
          // A confirmed spawn failure is a terminal path: no exit event is guaranteed.
          finish(failed('unavailable', 'launcher-unavailable'));
          return;
        }
        startGrace();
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
        if (violation !== null) {
          transportViolation = violation;
          // Stop consuming child resources immediately; the wall timer is not
          // the response to an already-detected transport violation.
          requestTermination();
        }
      });
      stdout?.on('end', () => {
        if (settled) { lateEvents += 1; return; }
        stdoutEnded = true;
        maybeClassify();
      });
      stdout?.on('error', () => {
        if (settled) return;
        transportViolation = transportViolation ?? 'transport-truncated';
        stdoutEnded = true;
        requestTermination();
        maybeClassify();
      });
      control?.on('error', () => { /* late control-pipe errors are contained */ });
      stdin?.on('error', () => {
        if (settled) return;
        if (proc.pid === undefined) finish(failed('unavailable', 'launcher-unavailable'));
        else requestTermination();
      });

      function onAbort(): void {
        if (settled) return;
        abortRequested = true;
        requestTermination();
      }

      function requestTermination(): void {
        if (settled) return;
        if (!controlSent) {
          controlSent = true;
          try { control?.write(controlByte); } catch { /* grace/kill path below */ }
        }
        startGrace();
      }

      function startGrace(): void {
        if (settled || graceTimer !== null) return;
        graceTimer = setTimeout(() => {
          graceTimer = null;
          if (settled) return;
          if (!forcedKill) {
            forcedKill = true;
            try { proc.kill(); } catch { /* termination may still be observed */ }
          }
          // A forced kill is never reported as a cancelled/timed-out success.
          graceTimer = setTimeout(() => {
            graceTimer = null;
            if (!settled) finish(failed('unavailable', 'termination-unconfirmed'), { degraded: true, keepInFlight: true });
          }, terminationGraceMs);
        }, terminationGraceMs);
      }

      function maybeClassify(): void {
        if (settled) return;
        if (exitCode === null || !stdoutEnded) return;
        const code = exitCode;

        // A process we had to kill is never treated as a normal completion.
        if (forcedKill) {
          finish(failed('unavailable', 'termination-unconfirmed'), { degraded: true, keepInFlight: true });
          return;
        }
        // Any exit outside the closed set means containment termination was not
        // confirmed; this outranks cancellation and timeout classification.
        const closedCodes: readonly number[] = [
          LAUNCHER_EXIT.ok, LAUNCHER_EXIT.containmentSetup, LAUNCHER_EXIT.spawnFailed,
          LAUNCHER_EXIT.memoryLimit, LAUNCHER_EXIT.childNonZero, LAUNCHER_EXIT.terminated,
          LAUNCHER_EXIT.descendant, LAUNCHER_EXIT.invalidArguments,
        ];
        if (!closedCodes.includes(code)) {
          finish(failed('unavailable', 'termination-unconfirmed'), { degraded: true, keepInFlight: true });
          return;
        }
        // A resource/containment exit is a definite classification even when a
        // malformed frame is also present (T-L-4/T-L-5).
        if (code === LAUNCHER_EXIT.memoryLimit) { finish(failed('too-large', 'memory')); return; }
        if (code === LAUNCHER_EXIT.containmentSetup || code === LAUNCHER_EXIT.invalidArguments) {
          finish(failed('unavailable', 'containment-setup'));
          return;
        }
        if (code === LAUNCHER_EXIT.spawnFailed) { finish(failed('unavailable', 'spawn-failed')); return; }
        if (code === LAUNCHER_EXIT.descendant) { finish(failed('unavailable', 'descendant-process')); return; }

        // Cancellation outranks timeout and child exit classifications.
        if (abortRequested) { finish(failed('cancelled', 'caller-abort')); return; }
        if (timeoutRequested) { finish(failed('timeout', 'wall')); return; }

        if (code === LAUNCHER_EXIT.terminated) {
          const eof = reader.end();
          if (eof.kind === 'violation' && eof.violation !== 'missing-result') {
            finish(violationFailure(eof.violation));
          } else if (transportViolation !== null) {
            finish(violationFailure(transportViolation));
          } else {
            finish(failed('unavailable', 'child-crashed'));
          }
          return;
        }
        if (code === LAUNCHER_EXIT.childNonZero) {
          const eof = reader.end();
          if (eof.kind === 'violation' && eof.violation !== 'missing-result') {
            finish(violationFailure(eof.violation));
          } else if (transportViolation !== null) {
            finish(violationFailure(transportViolation));
          } else {
            finish(failed('unavailable', 'child-crashed'));
          }
          return;
        }
        // Transport malformation is definitive and outranks input mutation.
        if (transportViolation !== null) { finish(violationFailure(transportViolation)); return; }
        const end = reader.end();
        if (end.kind === 'violation') { finish(violationFailure(end.violation)); return; }
        const decoded = decodeFrameBody(end.body);
        if (!decoded.ok) { finish(failed('unavailable', 'transport-malformed')); return; }
        if (digestOf(input.bytes) !== expectedDigest) {
          finish(failed('unavailable', 'input-mutated'));
          return;
        }
        const validated = validateChildOutcome(decoded.value, { documentSha256: expectedDigest });
        if (!validated.ok) { finish(failed('unavailable', 'invalid-result')); return; }
        finish(validated.outcome as unknown as EngineOutcome);
      }

      input.signal?.addEventListener('abort', onAbort, { once: true });
      if (input.signal?.aborted === true) onAbort();
      wallTimer = setTimeout(() => {
        if (settled) return;
        timeoutRequested = true;
        requestTermination();
      }, Math.max(0, deadline - Date.now()));
      try {
        stdin?.write(inputFrame(snapshot));
        stdin?.end();
      } catch {
        if (proc.pid === undefined) finish(failed('unavailable', 'launcher-unavailable'));
        else requestTermination();
      }
    });
  }

  return {
    async extractDocument(input: ExtractInput): Promise<EngineOutcome> {
      if (degraded) return failed('unavailable', 'degraded');
      if (inFlight) return failed('busy', 'concurrency');
      if (typeof input !== 'object' || input === null) return failed('invalid', 'input-type');
      if (input.signal !== undefined && (typeof input.signal !== 'object' || input.signal === null ||
        typeof input.signal.addEventListener !== 'function' || typeof input.signal.removeEventListener !== 'function')) {
        return failed('invalid', 'input-type');
      }
      if (input.signal?.aborted === true) return failed('cancelled', 'caller-abort');
      if (!Buffer.isBuffer(input.bytes) || input.bytes.length === 0) return failed('invalid', 'input-type');
      if (typeof input.documentSha256 !== 'string') return failed('invalid', 'input-type');
      if (input.bytes.length > ENGINE_LIMITS.maxInputBytes) return failed('too-large', 'input-bytes');
      const snapshot = Buffer.from(input.bytes);
      const expectedDigest = digestOf(snapshot);
      const supplied = SHA256.test(input.documentSha256) ? Buffer.from(input.documentSha256, 'hex') : null;
      const expected = Buffer.from(expectedDigest, 'hex');
      if (supplied === null || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
        return failed('invalid', 'checksum-mismatch');
      }
      if (platform !== 'win32') return failed('unavailable', 'containment-unsupported-platform');

      const deadline = Date.now() + wallTimeoutMs;
      inFlight = true;
      let spawned: SpawnContainedResult;
      try {
        spawned = spawn({ nodePath: process.execPath, childScript });
      } catch {
        inFlight = false;
        return failed('unavailable', 'launcher-unavailable');
      }
      if (!spawned.ok) {
        inFlight = false;
        return failed('unavailable', spawned.reason);
      }
      return run(spawned.proc, snapshot, expectedDigest, input, deadline);
    },
    state: () => ({ degraded, inFlight, settleCalls, lateEvents }),
  };
}

/** Test-only named factory; production must use createExtractionEngine/extractDocument. */
export function createExtractionEngineForTest(options: TestEngineOptions = {}): EngineInstance {
  return buildEngine(options);
}

/** Production export: one process-wide engine, no caller overrides. */
let productionEngine: EngineInstance | null = null;
export function createExtractionEngine(): EngineInstance {
  if (productionEngine === null) productionEngine = buildEngine();
  return productionEngine;
}

const defaultEngine = createExtractionEngine();
export const extractDocument = (input: ExtractInput): Promise<EngineOutcome> => defaultEngine.extractDocument(input);
