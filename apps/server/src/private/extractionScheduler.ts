// CP-P8 deadline scheduler (contract §19.8, owner Option B).
//
// The approved model is deadline-compliant, not periodic: exactly one timer is
// armed to the earliest persisted notice deadline, startup sweeps overdue data,
// and a read/startup sweep is a backstop only. There is no planned retention
// allowance. A storage failure marks the scheduler degraded, refuses new starts
// through the capability state and retries operationally; the retry delay is
// not a retention allowance. State reads must never throw because capability
// middleware depends on them.
import type { ExtractionStore } from './extractionStore';

export interface ExtractionDeadlineSchedulerState {
  armed: boolean;
  nextDeadline: number | null;
  degraded: boolean;
}

export interface ExtractionDeadlineScheduler {
  start(): void;
  stop(): void;
  reschedule(): void;
  state(): ExtractionDeadlineSchedulerState;
}

export const SCHEDULER_RETRY_DELAY_MS = 60_000;
// Node clamps setTimeout delays above 2^31-1 ms to 1 ms. A deadline-compliant
// scheduler must split a long wait into bounded wakeups; waking early only
// re-checks the persisted deadline and never relaxes it.
const MAX_TIMER_DELAY_MS = 2_147_483_647 - 1;

export function createExtractionDeadlineScheduler(options: {
  store: Pick<ExtractionStore, 'sweepExpired' | 'nextInvalidationDeadline'>;
  now?: () => number;
  onFailure?: (error: unknown) => void;
  retryDelayMs?: number;
}): ExtractionDeadlineScheduler {
  const now = options.now ?? Date.now;
  const retryDelayMs = options.retryDelayMs ?? SCHEDULER_RETRY_DELAY_MS;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = true;
  let degraded = false;
  let knownDeadline: number | null = null;

  const clear = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const scheduleRetry = (): void => {
    if (stopped) return;
    clear();
    timer = setTimeout(() => {
      timer = null;
      fire();
    }, retryDelayMs);
  };

  const fail = (error: unknown): void => {
    degraded = true;
    options.onFailure?.(error);
    scheduleRetry();
  };

  const arm = (): void => {
    if (stopped) return;
    // Recover only after a successful maintenance sweep; a readable deadline
    // query alone must not clear a storage-failure degradation.
    if (degraded) {
      try {
        options.store.sweepExpired({ now: now() });
        degraded = false;
      } catch (error) {
        fail(error);
        return;
      }
    }
    let deadline: number | null;
    try {
      deadline = options.store.nextInvalidationDeadline();
    } catch (error) {
      fail(error);
      return;
    }
    clear();
    knownDeadline = deadline;
    if (deadline === null) return;
    const delay = Math.min(MAX_TIMER_DELAY_MS, Math.max(0, deadline - now()));
    timer = setTimeout(() => {
      timer = null;
      fire();
    }, delay);
  };

  const fire = (): void => {
    if (stopped) return;
    try {
      options.store.sweepExpired({ now: now() });
      degraded = false;
      arm();
    } catch (error) {
      fail(error);
    }
  };

  return {
    start() {
      if (!stopped) return;
      stopped = false;
      fire();
    },
    stop() {
      stopped = true;
      clear();
      degraded = false;
      knownDeadline = null;
    },
    reschedule() {
      if (stopped) return;
      arm();
    },
    state() {
      return { armed: timer !== null, nextDeadline: stopped ? null : knownDeadline, degraded };
    },
  };
}
