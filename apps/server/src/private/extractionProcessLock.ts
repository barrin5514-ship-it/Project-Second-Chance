// CP-P7 single-process extraction lock (contract §19.11 / ADR D9).
// This is a local runtime-file lock; it makes no host security change.
import {
  closeSync,
  existsSync,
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

function readPid(path: string): number {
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

function writeLockFile(path: string): number {
  mkdirSync(dirname(path), { recursive: true });
  const fd = openSync(path, 'wx');
  try {
    writeSync(fd, JSON.stringify({ pid: process.pid, startedAt: Date.now() }));
  } finally {
    closeSync(fd);
  }
  return fd;
}

function create(path: string): ExtractionLockHandle {
  try {
    writeLockFile(path);
  } catch (error) {
    if ((error as { code?: string }).code === 'EEXIST') throw new ExtractionLockError('held');
    throw new ExtractionLockError('unavailable');
  }
  let released = false;
  return {
    release() {
      if (released) return;
      released = true;
      try {
        if (readPid(path) === process.pid) unlinkSync(path);
      } catch {
        // A missing/malformed lock is already not ours to own.
      }
    },
  };
}

/** Serializes stale-lock recovery through an exclusive recovery marker. */
function acquireRecoveryMarker(path: string): (() => void) | null {
  const marker = `${path}.recover`;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      writeLockFile(marker);
      let released = false;
      return () => {
        if (released) return;
        released = true;
        try {
          if (readPid(marker) === process.pid) unlinkSync(marker);
        } catch {
          // Already gone.
        }
      };
    } catch (error) {
      if ((error as { code?: string }).code !== 'EEXIST') {
        throw new ExtractionLockError('unavailable');
      }
      const holder = readPid(marker);
      if (processAlive(holder)) return null;
      try {
        unlinkSync(marker);
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function acquireExtractionProcessLock(path: string): ExtractionLockHandle {
  try {
    return create(path);
  } catch (error) {
    if (!(error instanceof ExtractionLockError) || error.reason !== 'held') throw error;
    const holder = readPid(path);
    if (processAlive(holder)) throw new ExtractionLockError('held');
    const releaseMarker = acquireRecoveryMarker(path);
    // Another contender is already recovering: do not unlink a lock we do not own.
    if (releaseMarker === null) throw new ExtractionLockError('held');
    try {
      if (!existsSync(path)) return create(path);
      const current = readPid(path);
      if (processAlive(current)) throw new ExtractionLockError('held');
      try {
        unlinkSync(path);
      } catch {
        throw new ExtractionLockError('unavailable');
      }
      return create(path);
    } finally {
      releaseMarker();
    }
  }
}
