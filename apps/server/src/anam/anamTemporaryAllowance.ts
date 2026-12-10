/**
 * The owner's temporary testing allowance, approved 2026-12-10 (see the owner
 * decision register). While it is on:
 *  - the owner account may use up to 30 minutes in 24 hours;
 *  - nobody can start a session that could pass the included minutes that were
 *    verified, so nothing extra can be billed through this app;
 *  - 10 of those minutes are held back until December 17;
 *  - the extra owner minutes end after December 17 and cannot be set to last
 *    longer; the verified minutes stay as a ceiling on every new session.
 * If Anam's session list cannot be read, sessions started elsewhere are
 * invisible, so nothing starts unless the owner states there were none.
 * Everyone else keeps the standard limits. Ledger records are never changed.
 */
import type { AnamSessionRecord } from './anamSessionHistory';
import type { AnamReserveResult, AnamUsageAttempt, AnamUsageSnapshot, GuardedAnamUsageStore } from './anamUsageStore';

export interface TemporaryAllowanceTerms {
  readonly ownerEmail: string;
  /** Included seconds left when the owner's billing page was checked. */
  readonly remainingSeconds: number;
  readonly verifiedAt: number;
  /** The owner's statement that nothing outside this app has used minutes since then. */
  readonly noOutsideUse: boolean;
}

const OWNER_DAILY_SECONDS = 30 * 60;
const DEMO_RESERVE_SECONDS = 10 * 60;
/** The plan ends any conversation at 5 minutes, so one start costs at most this. */
const WORST_SESSION_SECONDS = 300;
/**
 * A token lives 300 s and its one session at most 300 s, plus a margin: a start
 * this recent may not yet show on the billing page the owner read.
 */
const STILL_SPENDABLE_MS = 660_000;
/** The plan's included minutes; a larger figure is a typing mistake. */
const PLAN_SECONDS = 50 * 60;
const DAY_MS = 24 * 60 * 60 * 1000;
const CLOCK_SLACK_MS = 60_000;
// Local time on the machine running the demonstration.
const RESERVE_OPENS = new Date(2026, 11, 17).getTime();
const EXPIRES = new Date(2026, 11, 18).getTime();

export function loadTemporaryAllowance(env: NodeJS.ProcessEnv, now: number): TemporaryAllowanceTerms | null {
  return now >= EXPIRES ? null : loadVerifiedMinutes(env, now);
}

/** The same settings without the end date: they keep capping sessions afterwards. */
export function loadVerifiedMinutes(env: NodeJS.ProcessEnv, now: number): TemporaryAllowanceTerms | null {
  const ownerEmail = env['PSC_ANAM_TEMP_OWNER_EMAIL']?.trim().toLowerCase() ?? '';
  const remaining = env['PSC_ANAM_TEMP_REMAINING_SECONDS']?.trim() ?? '';
  const verifiedAt = Date.parse(env['PSC_ANAM_TEMP_VERIFIED_AT'] ?? '');
  if (ownerEmail === '' || !/^\d+$/.test(remaining) || Number(remaining) > PLAN_SECONDS) return null;
  if (!Number.isFinite(verifiedAt) || verifiedAt > now) return null;
  const noOutsideUse = env['PSC_ANAM_TEMP_NO_OUTSIDE_USE'] === 'yes';
  return { ownerEmail, remainingSeconds: Number(remaining), verifiedAt, noOutsideUse };
}

/**
 * Seconds spent from `since`. Every start through the app counts in full and
 * nothing is released. Anam's list does not say which session came from which
 * start, so the two are added: assuming they overlap could hide an open token
 * behind somebody else's session.
 */
function spentSince(
  since: number,
  attempts: readonly AnamUsageAttempt[],
  sessions: readonly AnamSessionRecord[] | null,
): number {
  const started =
    attempts.filter((attempt) => attempt.chargedSeconds > 0 && attempt.mintedAt >= since).length * WORST_SESSION_SECONDS;
  const reported = (sessions ?? [])
    .filter((session) => session.createdAt >= since - CLOCK_SLACK_MS)
    .reduce((total, session) => total + (session.seconds ?? WORST_SESSION_SECONDS), 0);
  return started + reported;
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
  const countFrom = terms.verifiedAt - STILL_SPENDABLE_MS;

  return {
    async reserve(attemptId, at, email) {
      const sessions = await options.history(Math.min(countFrom, at - DAY_MS) - CLOCK_SLACK_MS);
      // Without the list the remaining minutes and the reserve cannot be established.
      if (sessions === null && !terms.noOutsideUse) return { ok: false, reason: 'usage-limit' };
      const owner = at < EXPIRES && isOwner(email);
      const budget = terms.remainingSeconds - (at < RESERVE_OPENS ? DEMO_RESERVE_SECONDS : 0);
      return store.reserveGuarded(attemptId, at, {
        applyStandardLimits: !owner,
        allows: (attempts) =>
          spentSince(countFrom, attempts, sessions) + WORST_SESSION_SECONDS <= budget &&
          (!owner || spentSince(at - DAY_MS, attempts, sessions) + WORST_SESSION_SECONDS <= OWNER_DAILY_SECONDS),
      });
    },
    usage(at, email) {
      const standard = store.read(at);
      if (at >= EXPIRES || !isOwner(email)) return standard;
      // Shown as it is counted: each start in full.
      const since = spentSince(countFrom, store.attempts(countFrom), null);
      return {
        daily: { usedSeconds: standard.daily.usedSeconds, limitSeconds: OWNER_DAILY_SECONDS },
        monthly: { usedSeconds: since, limitSeconds: terms.remainingSeconds },
        sessionCapSeconds: standard.sessionCapSeconds,
      };
    },
  };
}
