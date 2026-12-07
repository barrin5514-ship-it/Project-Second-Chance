import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import Database from 'better-sqlite3';

export const DEFAULT_ANAM_DAILY_SECONDS = 900;
export const DEFAULT_ANAM_MONTHLY_SECONDS = 2700;

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTH_MS = 31 * DAY_MS;

export interface AnamUsageLimits {
  readonly dailyLimitSeconds: number;
  readonly monthlyLimitSeconds: number;
  readonly sessionCapSeconds: number;
}

export interface AnamUsageSnapshot {
  readonly daily: { readonly usedSeconds: number; readonly limitSeconds: number };
  readonly monthly: { readonly usedSeconds: number; readonly limitSeconds: number };
  readonly sessionCapSeconds: number;
}

export type AnamReserveResult = { readonly ok: true } | { readonly ok: false; readonly reason: 'usage-limit' };

export interface AnamUsageStore {
  reserve(attemptId: string, at: number): AnamReserveResult;
  release(attemptId: string, at: number): void;
  stop(attemptId: string, at: number): void;
  read(at: number): AnamUsageSnapshot;
  close(): void;
}

export interface CreateAnamUsageStoreOptions extends AnamUsageLimits {
  readonly databasePath: string;
}

function limitSeconds(raw: string | undefined, fallback: number): number {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return fallback;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) ? value : fallback;
}

export function loadAnamUsageLimits(env: NodeJS.ProcessEnv = process.env): {
  dailyLimitSeconds: number;
  monthlyLimitSeconds: number;
} {
  return {
    dailyLimitSeconds: limitSeconds(env['PSC_ANAM_DAILY_SECONDS'], DEFAULT_ANAM_DAILY_SECONDS),
    monthlyLimitSeconds: limitSeconds(env['PSC_ANAM_MONTHLY_SECONDS'], DEFAULT_ANAM_MONTHLY_SECONDS),
  };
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

function assertLimits(options: CreateAnamUsageStoreOptions): void {
  if (!Number.isSafeInteger(options.dailyLimitSeconds) || options.dailyLimitSeconds < 0) {
    throw new Error('invalid-anam-usage-limits');
  }
  if (!Number.isSafeInteger(options.monthlyLimitSeconds) || options.monthlyLimitSeconds < 0) {
    throw new Error('invalid-anam-usage-limits');
  }
  if (!Number.isSafeInteger(options.sessionCapSeconds) || options.sessionCapSeconds <= 0) {
    throw new Error('invalid-anam-usage-limits');
  }
}

export function createAnamUsageStore(options: CreateAnamUsageStoreOptions): AnamUsageStore {
  assertLimits(options);
  if (options.databasePath !== ':memory:') mkdirSync(dirname(options.databasePath), { recursive: true });
  const db = new Database(options.databasePath);
  // Synchronous better-sqlite3 calls share the event loop. A short timeout
  // fails closed quickly instead of stalling health/auth during lock contention.
  db.pragma('busy_timeout = 1000');
  db.exec(SCHEMA);

  const insert = db.prepare(
    `INSERT INTO anam_usage_attempts (attempt_id, minted_at, cap_seconds, ended_at, charged_seconds)
     VALUES (?, ?, ?, NULL, ?)`,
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
  const findOpenAttempt = db.prepare(
    `SELECT minted_at, cap_seconds FROM anam_usage_attempts
     WHERE attempt_id = ? AND ended_at IS NULL`,
  );
  const finishStatement = db.prepare(
    `UPDATE anam_usage_attempts
     SET ended_at = ?, charged_seconds = ?
     WHERE attempt_id = ? AND ended_at IS NULL`,
  );

  const usedWindows = (at: number): { daily: number; monthly: number } => {
    const row = sumWindows.get(at - DAY_MS, at - MONTH_MS) as { daily: number; monthly: number };
    return row;
  };

  const stopTransaction = db.transaction((attemptId: string, at: number): void => {
    const row = findOpenAttempt.get(attemptId) as
      | { minted_at: number; cap_seconds: number }
      | undefined;
    if (row === undefined) return;
    const elapsedMs = at - row.minted_at;
    // A backward wall-clock correction must not turn a reservation into free
    // usage. Exact zero elapsed time is still a legitimate zero.
    const chargedSeconds =
      elapsedMs < 0 ? row.cap_seconds : Math.min(row.cap_seconds, Math.ceil(elapsedMs / 1000));
    finishStatement.run(at, chargedSeconds, attemptId);
  });

  const reserveTransaction = db.transaction((attemptId: string, at: number): AnamReserveResult => {
    const used = usedWindows(at);
    if (
      options.dailyLimitSeconds === 0 ||
      used.daily + options.sessionCapSeconds > options.dailyLimitSeconds ||
      options.monthlyLimitSeconds === 0 ||
      used.monthly + options.sessionCapSeconds > options.monthlyLimitSeconds
    ) {
      return { ok: false, reason: 'usage-limit' };
    }
    insert.run(attemptId, at, options.sessionCapSeconds, options.sessionCapSeconds);
    return { ok: true };
  });

  return {
    reserve(attemptId: string, at: number): AnamReserveResult {
      return reserveTransaction.immediate(attemptId, at);
    },
    release(attemptId: string, at: number): void {
      releaseStatement.run(at, attemptId);
    },
    stop(attemptId: string, at: number): void {
      stopTransaction.immediate(attemptId, at);
    },
    read(at: number): AnamUsageSnapshot {
      const used = usedWindows(at);
      return {
        daily: { usedSeconds: used.daily, limitSeconds: options.dailyLimitSeconds },
        monthly: { usedSeconds: used.monthly, limitSeconds: options.monthlyLimitSeconds },
        sessionCapSeconds: options.sessionCapSeconds,
      };
    },
    close(): void {
      db.close();
    },
  };
}
