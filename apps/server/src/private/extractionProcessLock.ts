// CP-P7 single-process extraction lock (contract §19.11 / ADR D9).
// SQLite's serialized write transactions make stale-owner recovery atomic across
// processes: exactly one acquirer can hold the row, and a stale row is replaced
// inside BEGIN IMMEDIATE. This is a local runtime lock, not a host security control.
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import Database from 'better-sqlite3';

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

function openLockDb(path: string): Database.Database {
  mkdirSync(dirname(path), { recursive: true });
  let db: Database.Database;
  try {
    db = new Database(path);
  } catch {
    throw new ExtractionLockError('malformed');
  }
  try {
    db.pragma('journal_mode = WAL');
    db.pragma('busy_timeout = 10000');
    db.exec(`CREATE TABLE IF NOT EXISTS extraction_process_lock (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      pid INTEGER NOT NULL,
      started_at INTEGER NOT NULL
    )`);
  } catch {
    db.close();
    throw new ExtractionLockError('unavailable');
  }
  return db;
}

export function acquireExtractionProcessLock(path: string): ExtractionLockHandle {
  const db = openLockDb(path);
  const acquire = db.transaction(() => {
    const holder = db.prepare('SELECT pid FROM extraction_process_lock WHERE id = 1').get() as
      | { pid: number }
      | undefined;
    if (holder !== undefined && processAlive(holder.pid)) {
      throw new ExtractionLockError('held');
    }
    if (holder !== undefined) db.prepare('DELETE FROM extraction_process_lock WHERE id = 1').run();
    db.prepare('INSERT INTO extraction_process_lock (id, pid, started_at) VALUES (1, ?, ?)').run(
      process.pid,
      Date.now(),
    );
  });
  try {
    // IMMEDIATE takes SQLite's write lock before reading the owner row, so two
    // contenders cannot both observe/replace a stale row.
    acquire.immediate();
  } catch (error) {
    db.close();
    if (error instanceof ExtractionLockError) throw error;
    const code = (error as { code?: string }).code;
    if (code === 'SQLITE_BUSY' || code === 'SQLITE_BUSY_SNAPSHOT') {
      throw new ExtractionLockError('held');
    }
    if (code === 'SQLITE_NOTADB' || code === 'SQLITE_CORRUPT') {
      throw new ExtractionLockError('malformed');
    }
    throw new ExtractionLockError('unavailable');
  }
  let released = false;
  return {
    release() {
      if (released) return;
      released = true;
      try {
        db.transaction(() => {
          db.prepare('DELETE FROM extraction_process_lock WHERE id = 1 AND pid = ?').run(process.pid);
        }).immediate();
      } catch {
        // Closing the database below still releases the OS-level lock.
      } finally {
        try {
          db.close();
        } catch {
          // Already closed.
        }
      }
    },
  };
}
