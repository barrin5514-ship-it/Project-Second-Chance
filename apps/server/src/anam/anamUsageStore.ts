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

/** One ledger record, without its identifier. */
export interface AnamUsageAttempt {
  readonly mintedAt: number;
  readonly endedAt: number | null;
  readonly chargedSeconds: number;
}

export interface AnamUsageStore {
  reserve(attemptId: string, at: number): AnamReserveResult;
  release(attemptId: string, at: number): void;
  stop(attemptId: string, at: number): void;
  read(at: number): AnamUsageSnapshot;
  close(): void;
}

/** The ledger as the temporary owner allowance needs it. */
export interface GuardedAnamUsageStore extends AnamUsageStore {
  /**
   * Reserves only if `allows` agrees, judged on the records inside the same
   * transaction. The standard daily and 31-day limits apply unless the caller
   * replaces them.
   */
  reserveGuarded(
    attemptId: string,
    at: number,
    guard: { applyStandardLimits: boolean; allows: (attempts: readonly AnamUsageAttempt[]) => boolean },
  ): AnamReserveResult;
  /** Records minted at or after `since`, oldest first. */
  attempts(since: number): AnamUsageAttempt[];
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

export function createAnamUsageStore(options: CreateAnamUsageStoreOptions): GuardedAnamUsageStore {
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
  const finishStatement = db.prepare(
    `UPDATE anam_usage_attempts
     SET ended_at = ?
     WHERE attempt_id = ? AND ended_at IS NULL`,
  );

  const listAttempts = db.prepare(
    `SELECT minted_at AS mintedAt, ended_at AS endedAt, charged_seconds AS chargedSeconds
     FROM anam_usage_attempts WHERE minted_at >= ? ORDER BY minted_at`,
  );
  const attemptsSince = (since: number): AnamUsageAttempt[] => listAttempts.all(since) as AnamUsageAttempt[];

  const usedWindows = (at: number): { daily: number; monthly: number } => {
    const row = sumWindows.get(at - DAY_MS, at - MONTH_MS) as { daily: number; monthly: number };
    return row;
  };

  const stopTransaction = db.transaction((attemptId: string, at: number): void => {
    // A browser-reported stop is unverified and the issued provider token stays
    // usable, so it may record the end of the attempt but must never refund the
    // reservation. Only the server-side release path lowers a charge.
    finishStatement.run(at, attemptId);
  });

  const withinStandardLimits = (at: number): boolean => {
    const used = usedWindows(at);
    return !(
      options.dailyLimitSeconds === 0 ||
      used.daily + options.sessionCapSeconds > options.dailyLimitSeconds ||
      options.monthlyLimitSeconds === 0 ||
      used.monthly + options.sessionCapSeconds > options.monthlyLimitSeconds
    );
  };

  const reserveTransaction = db.transaction(
    (attemptId: string, at: number, standard: boolean, allows: () => boolean): AnamReserveResult => {
      if ((standard && !withinStandardLimits(at)) || !allows()) return { ok: false, reason: 'usage-limit' };
      insert.run(attemptId, at, options.sessionCapSeconds, options.sessionCapSeconds);
      return { ok: true };
    },
  );

  return {
    reserve(attemptId: string, at: number): AnamReserveResult {
      return reserveTransaction.immediate(attemptId, at, true, () => true);
    },
    reserveGuarded(attemptId, at, guard): AnamReserveResult {
      return reserveTransaction.immediate(attemptId, at, guard.applyStandardLimits, () => guard.allows(attemptsSince(0)));
    },
    attempts: attemptsSince,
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
