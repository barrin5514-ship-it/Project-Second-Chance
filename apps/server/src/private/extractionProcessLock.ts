// CP-P7 single-process extraction lock (contract §19.11 / ADR D9).
// This is a local runtime-file lock; it makes no host security change.
import {
  closeSync,
  mkdirSync,
  openSync,
  readFileSync,
  unlinkSync,
  writeSync,
} from 'node:fs';
import { dirname } from 'node:path';

export type ExtractionLockReason = 'held' | 'malformed' | 'unavailable';

export class ExtractionLockError extends Error {
  constructor(public readonly reason: ExtractionLockReason) {
    super(`extraction-lock-${reason}`);
    this.name = 'ExtractionLockError';
  }
}

export interface ExtractionLockHandle {
  release(): void;
}

function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as { code?: string }).code === 'EPERM';
  }
}

function existingPid(path: string): number {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    throw new ExtractionLockError('malformed');
  }
  const pid = (parsed as { pid?: unknown } | null)?.pid;
  if (typeof pid !== 'number' || !Number.isSafeInteger(pid) || pid <= 0) {
    throw new ExtractionLockError('malformed');
  }
  return pid;
}

function create(path: string): ExtractionLockHandle {
  mkdirSync(dirname(path), { recursive: true });
  let fd: number;
  try {
    fd = openSync(path, 'wx');
  } catch (error) {
    if ((error as { code?: string }).code === 'EEXIST') throw new ExtractionLockError('held');
    throw new ExtractionLockError('unavailable');
  }
  try {
    writeSync(fd, JSON.stringify({ pid: process.pid, startedAt: Date.now() }));
  } finally {
    closeSync(fd);
  }
  let released = false;
  return {
    release() {
      if (released) return;
      released = true;
      try {
        const holder = existingPid(path);
        if (holder === process.pid) unlinkSync(path);
      } catch {
        // A missing/malformed lock is already not ours to own.
      }
    },
  };
}

export function acquireExtractionProcessLock(path: string): ExtractionLockHandle {
  try {
    return create(path);
  } catch (error) {
    if (!(error instanceof ExtractionLockError) || error.reason !== 'held') throw error;
    const holder = existingPid(path);
    if (processAlive(holder)) throw new ExtractionLockError('held');
    // Stale local lock from a dead process: remove and retry exactly once.
    try {
      unlinkSync(path);
    } catch {
      throw new ExtractionLockError('unavailable');
    }
    return create(path);
  }
}
