import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import Database from 'better-sqlite3';

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTH_MS = 31 * DAY_MS;

/** One recorded live-Anam attempt. No account, identity, token or prompt is stored. */
export interface AnamUsageAttempt {
  readonly attemptId: string;
  readonly startedAt: number;
  readonly endedAt: number | null;
  /** Recorded length once an end was reported; null while the attempt is open. */
  readonly seconds: number | null;
}

export interface AnamUsageSnapshot {
  readonly daily: { readonly usedSeconds: number };
  readonly monthly: { readonly usedSeconds: number };
  readonly attempts: readonly AnamUsageAttempt[];
}

/**
 * The usage ledger is a record only. It is never consulted to allow or refuse a
 * start: Anam's own provider limits decide session availability and duration.
 */
export interface AnamUsageStore {
  recordStart(attemptId: string, at: number): void;
  /** No token reached the browser: record the end with a zero length. */
  recordRelease(attemptId: string, at: number): void;
  /** A browser-reported stop: record the end and the elapsed length. */
  recordStop(attemptId: string, at: number): void;
  read(at: number): AnamUsageSnapshot;
  close(): void;
}

export interface CreateAnamUsageStoreOptions {
  readonly databasePath: string;
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS anam_usage_attempts (
    attempt_id TEXT PRIMARY KEY,
    minted_at INTEGER NOT NULL,
    cap_seconds INTEGER NOT NULL,
    ended_at INTEGER,
    charged_seconds INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS anam_usage_attempts_minted_at
    ON anam_usage_attempts (minted_at);
`;

export function createAnamUsageStore(options: CreateAnamUsageStoreOptions): AnamUsageStore {
  if (options.databasePath !== ':memory:') mkdirSync(dirname(options.databasePath), { recursive: true });
  const db = new Database(options.databasePath);
  // Synchronous better-sqlite3 calls share the event loop. A short timeout
  // fails quickly instead of stalling health/auth during lock contention.
  db.pragma('busy_timeout = 1000');
  db.exec(SCHEMA);

  const insert = db.prepare(
    `INSERT INTO anam_usage_attempts (attempt_id, minted_at, cap_seconds, ended_at, charged_seconds)
     VALUES (?, ?, 0, NULL, 0)`,
  );
  // One statement keeps daily and monthly totals in the same snapshot.
  const sumWindows = db.prepare(
    `SELECT
       COALESCE(SUM(CASE WHEN minted_at > ? THEN charged_seconds ELSE 0 END), 0) AS daily,
       COALESCE(SUM(CASE WHEN minted_at > ? THEN charged_seconds ELSE 0 END), 0) AS monthly
     FROM anam_usage_attempts`,
  );
  const releaseStatement = db.prepare(
    `UPDATE anam_usage_attempts
     SET ended_at = ?, charged_seconds = 0
     WHERE attempt_id = ? AND ended_at IS NULL`,
  );
  const finishStatement = db.prepare(
    `UPDATE anam_usage_attempts
     SET ended_at = ?, charged_seconds = ?
     WHERE attempt_id = ? AND ended_at IS NULL`,
  );
  const startTimeStatement = db.prepare(
    `SELECT minted_at AS mintedAt FROM anam_usage_attempts WHERE attempt_id = ?`,
  );
  const listAttempts = db.prepare(
    `SELECT
       attempt_id AS attemptId,
       minted_at AS startedAt,
       ended_at AS endedAt,
       CASE WHEN ended_at IS NULL THEN NULL ELSE charged_seconds END AS seconds
     FROM anam_usage_attempts ORDER BY minted_at, attempt_id`,
  );

  const usedWindows = (at: number): { daily: number; monthly: number } => {
    const row = sumWindows.get(at - DAY_MS, at - MONTH_MS) as { daily: number; monthly: number };
    return row;
  };

  const recordStopTransaction = db.transaction((attemptId: string, at: number): void => {
    const row = startTimeStatement.get(attemptId) as { mintedAt: number } | undefined;
    if (row === undefined) return;
    const elapsed = Math.max(0, Math.ceil((at - row.mintedAt) / 1000));
    finishStatement.run(at, elapsed, attemptId);
  });

  return {
    recordStart(attemptId: string, at: number): void {
      insert.run(attemptId, at);
    },
    recordRelease(attemptId: string, at: number): void {
      releaseStatement.run(at, attemptId);
    },
    recordStop(attemptId: string, at: number): void {
      recordStopTransaction.immediate(attemptId, at);
    },
    read(at: number): AnamUsageSnapshot {
      const used = usedWindows(at);
      return {
        daily: { usedSeconds: used.daily },
        monthly: { usedSeconds: used.monthly },
        attempts: listAttempts.all() as AnamUsageAttempt[],
      };
    },
    close(): void {
      db.close();
    },
  };
}
