/**
 * The owner's temporary testing allowance, approved 2026-12-10 (see the owner
 * decision register). While it is on:
 *  - the owner account may use up to 30 minutes in 24 hours;
 *  - nobody can start a session that could pass the included minutes that were
 *    verified, so nothing extra can be billed through this app;
 *  - 10 of those minutes are held back until December 17;
 *  - it ends after December 17 and cannot be set to last longer.
 * Everyone else keeps the standard limits. Ledger records are never changed.
 */
import type { AnamSessionRecord } from './anamSessionHistory';
import type { AnamReserveResult, AnamUsageAttempt, AnamUsageSnapshot, GuardedAnamUsageStore } from './anamUsageStore';

export interface TemporaryAllowanceTerms {
  readonly ownerEmail: string;
  /** Included seconds left when the owner's billing page was checked. */
  readonly remainingSeconds: number;
  readonly verifiedAt: number;
}

const OWNER_DAILY_SECONDS = 30 * 60;
const DEMO_RESERVE_SECONDS = 10 * 60;
/** The plan ends any conversation at 5 minutes, so one start costs at most this. */
const WORST_SESSION_SECONDS = 300;
/** A token lives 300 s and allows one session of at most 300 s, plus a margin. */
const UNSETTLED_MS = 660_000;
/** The plan's included minutes; a larger figure is a typing mistake. */
const PLAN_SECONDS = 50 * 60;
const DAY_MS = 24 * 60 * 60 * 1000;
const CLOCK_SLACK_MS = 60_000;
// Local time on the machine running the demonstration.
const RESERVE_OPENS = new Date(2026, 11, 17).getTime();
const EXPIRES = new Date(2026, 11, 18).getTime();

export function loadTemporaryAllowance(env: NodeJS.ProcessEnv, now: number): TemporaryAllowanceTerms | null {
  const ownerEmail = env['PSC_ANAM_TEMP_OWNER_EMAIL']?.trim().toLowerCase() ?? '';
  const remaining = env['PSC_ANAM_TEMP_REMAINING_SECONDS']?.trim() ?? '';
  const verifiedAt = Date.parse(env['PSC_ANAM_TEMP_VERIFIED_AT'] ?? '');
  if (ownerEmail === '' || !/^\d+$/.test(remaining) || Number(remaining) > PLAN_SECONDS) return null;
  if (!Number.isFinite(verifiedAt) || verifiedAt > now || now >= EXPIRES) return null;
  return { ownerEmail, remainingSeconds: Number(remaining), verifiedAt };
}

/**
 * Starts that may still use minutes the provider has not reported: recent ones,
 * unless the browser reported the end and Anam shows that session finished.
 */
function unsettled(attempts: readonly AnamUsageAttempt[], sessions: readonly AnamSessionRecord[], at: number): number[] {
  const finished = sessions.filter((session) => session.seconds !== null);
  const used = new Set<AnamSessionRecord>();
  return attempts
    .filter((attempt) => attempt.chargedSeconds > 0 && attempt.mintedAt > at - UNSETTLED_MS)
    .filter((attempt) => {
      const { mintedAt, endedAt } = attempt;
      if (endedAt === null) return true;
      const match = finished.find(
        (session) =>
          !used.has(session) && session.createdAt >= mintedAt - 5_000 && session.createdAt <= endedAt + 30_000,
      );
      if (match === undefined) return true;
      used.add(match);
      return false;
    })
    .map((attempt) => attempt.mintedAt);
}

/** Seconds spent from `since`, counting anything unknown at its worst. */
function spentSince(
  since: number,
  attempts: readonly AnamUsageAttempt[],
  sessions: readonly AnamSessionRecord[] | null,
  at: number,
): number {
  if (sessions === null) {
    return attempts.filter((a) => a.chargedSeconds > 0 && a.mintedAt >= since).length * WORST_SESSION_SECONDS;
  }
  const reported = sessions
    .filter((session) => session.createdAt >= since - CLOCK_SLACK_MS)
    .reduce((total, session) => total + (session.seconds ?? WORST_SESSION_SECONDS), 0);
  const open = unsettled(attempts, sessions, at).filter((mintedAt) => mintedAt >= since).length;
  return reported + open * WORST_SESSION_SECONDS;
}

export function createTemporaryAllowance(options: {
  store: GuardedAnamUsageStore;
  terms: TemporaryAllowanceTerms;
  history: (since: number) => Promise<AnamSessionRecord[] | null>;
}): {
  reserve(attemptId: string, at: number, email: string | null): Promise<AnamReserveResult>;
  usage(at: number, email: string | null): AnamUsageSnapshot;
} {
  const { store, terms } = options;
  const isOwner = (email: string | null) => email?.trim().toLowerCase() === terms.ownerEmail;

  return {
    async reserve(attemptId, at, email) {
      if (at >= EXPIRES) return store.reserve(attemptId, at);
      const sessions = await options.history(Math.min(terms.verifiedAt, at - DAY_MS) - CLOCK_SLACK_MS);
      // When Anam cannot be asked, every start counts in full and nothing is
      // released. Sessions started outside this app are then not seen.
      const owner = isOwner(email);
      const budget = terms.remainingSeconds - (at < RESERVE_OPENS ? DEMO_RESERVE_SECONDS : 0);
      return store.reserveGuarded(attemptId, at, {
        applyStandardLimits: !owner,
        allows: (attempts) =>
          spentSince(terms.verifiedAt, attempts, sessions, at) + WORST_SESSION_SECONDS <= budget &&
          (!owner || spentSince(at - DAY_MS, attempts, sessions, at) + WORST_SESSION_SECONDS <= OWNER_DAILY_SECONDS),
      });
    },
    usage(at, email) {
      const standard = store.read(at);
      if (at >= EXPIRES || !isOwner(email)) return standard;
      const since = store
        .attempts(terms.verifiedAt)
        .reduce((total, attempt) => total + attempt.chargedSeconds, 0);
      return {
        daily: { usedSeconds: standard.daily.usedSeconds, limitSeconds: OWNER_DAILY_SECONDS },
        monthly: { usedSeconds: since, limitSeconds: terms.remainingSeconds },
        sessionCapSeconds: standard.sessionCapSeconds,
      };
    },
  };
}
