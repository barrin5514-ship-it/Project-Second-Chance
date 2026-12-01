// CP-P8 deadline scheduler tests. Written before implementation (expected RED).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createExtractionDeadlineScheduler } from './extractionScheduler';

interface FakeStore {
  deadlines: number[];
  sweeps: number[];
  failNextSweep: boolean;
  sweepExpired(input?: { now?: number }): { expiredNotices: number; removedExtractions: number };
  nextInvalidationDeadline(): number | null;
}

function fakeStore(): FakeStore {
  const store: FakeStore = {
    deadlines: [],
    sweeps: [],
    failNextSweep: false,
    sweepExpired(input) {
      if (store.failNextSweep) {
        store.failNextSweep = false;
        throw new Error('storage-unavailable');
      }
      const at = input?.now ?? Date.now();
      store.sweeps.push(at);
      store.deadlines = store.deadlines.filter((deadline) => deadline > at);
      return { expiredNotices: 0, removedExtractions: 0 };
    },
    nextInvalidationDeadline() {
      return store.deadlines.length === 0 ? null : Math.min(...store.deadlines);
    },
  };
  return store;
}

let now: number;
function clock(): number {
  return now;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(1_700_000_000_000));
  now = 1_700_000_000_000;
});
afterEach(() => {
  vi.useRealTimers();
});

describe('CP-P8 deadline scheduler', () => {
  it('sweeps overdue data on start, then arms exactly to the earliest deadline (no planned allowance)', () => {
    const store = fakeStore();
    store.deadlines = [now + 5_000, now + 2_000];
    const scheduler = createExtractionDeadlineScheduler({ store, now: clock });
    scheduler.start();
    expect(store.sweeps).toEqual([now]);
    expect(scheduler.state()).toMatchObject({ armed: true, nextDeadline: now + 2_000, degraded: false });
    now += 1_999;
    vi.advanceTimersByTime(1_999);
    expect(store.sweeps).toEqual([now - 1_999]);
    now += 1;
    vi.advanceTimersByTime(1);
    expect(store.sweeps).toEqual([now - 2_000, now]);
    expect(scheduler.state().armed).toBe(true);
    expect(scheduler.state().nextDeadline).toBe(now + 3_000);
    now += 3_000;
    vi.advanceTimersByTime(3_000);
    expect(store.sweeps.at(-1)).toBe(now);
    expect(scheduler.state()).toMatchObject({ armed: false, nextDeadline: null });
    scheduler.stop();
  });

  it('reschedules when notices change without relaxing any deadline', () => {
    const store = fakeStore();
    store.deadlines = [now + 10_000];
    const scheduler = createExtractionDeadlineScheduler({ store, now: clock });
    scheduler.start();
    store.deadlines = [now + 1_000];
    scheduler.reschedule();
    expect(scheduler.state().nextDeadline).toBe(now + 1_000);
    now += 1_000;
    vi.advanceTimersByTime(1_000);
    expect(store.sweeps.at(-1)).toBe(now);
    scheduler.stop();
  });

  it('clears its timer on stop and never fires after shutdown', () => {
    const store = fakeStore();
    store.deadlines = [now + 1_000];
    const scheduler = createExtractionDeadlineScheduler({ store, now: clock });
    scheduler.start();
    scheduler.stop();
    expect(scheduler.state()).toMatchObject({ armed: false, degraded: false });
    now += 1_000;
    vi.advanceTimersByTime(1_000);
    expect(store.sweeps).toEqual([now - 1_000]);
  });

  it('marks degraded on storage failure, retries operationally, and clears degraded after success', () => {
    const store = fakeStore();
    store.deadlines = [now + 1_000];
    store.failNextSweep = true;
    const failures: unknown[] = [];
    const scheduler = createExtractionDeadlineScheduler({
      store,
      now: clock,
      onFailure: (error) => failures.push(error),
    });
    scheduler.start();
    expect(failures).toHaveLength(1);
    expect(scheduler.state().degraded).toBe(true);
    // Retry is an operational retry, not a retention allowance.
    now += 60_000;
    vi.advanceTimersByTime(60_000);
    expect(scheduler.state().degraded).toBe(false);
    expect(store.sweeps.length).toBeGreaterThan(0);
    scheduler.stop();
  });

  it('does not hold a timer when there are no pending deadlines', () => {
    const store = fakeStore();
    const scheduler = createExtractionDeadlineScheduler({ store, now: clock });
    scheduler.start();
    expect(store.sweeps).toEqual([now]);
    expect(scheduler.state()).toMatchObject({ armed: false, nextDeadline: null, degraded: false });
    vi.advanceTimersByTime(365 * 24 * 60 * 60 * 1000);
    expect(store.sweeps).toEqual([now]);
    scheduler.stop();
  });

  it('reports degraded state without throwing when the deadline query fails', () => {
    const store = fakeStore();
    const original = store.nextInvalidationDeadline;
    store.nextInvalidationDeadline = () => {
      throw new Error('storage-unavailable');
    };
    const failures: unknown[] = [];
    const scheduler = createExtractionDeadlineScheduler({
      store,
      now: clock,
      onFailure: (error) => failures.push(error),
    });
    scheduler.start();
    expect(failures.length).toBeGreaterThanOrEqual(1);
    expect(() => scheduler.state()).not.toThrow();
    expect(scheduler.state()).toMatchObject({ degraded: true });
    // Keep a retry armed so recovery is possible without another request.
    expect(scheduler.state().armed).toBe(true);
    store.nextInvalidationDeadline = original;
    now += 60_000;
    vi.advanceTimersByTime(60_000);
    expect(scheduler.state().degraded).toBe(false);
    scheduler.stop();
  });

  it('preserves an armed retry when reschedule cannot read storage', () => {
    const store = fakeStore();
    store.deadlines = [now + 60_000];
    const scheduler = createExtractionDeadlineScheduler({ store, now: clock });
    scheduler.start();
    expect(scheduler.state().armed).toBe(true);
    const original = store.nextInvalidationDeadline;
    store.nextInvalidationDeadline = () => {
      throw new Error('storage-unavailable');
    };
    expect(() => scheduler.reschedule()).not.toThrow();
    expect(scheduler.state()).toMatchObject({ degraded: true, armed: true });
    store.nextInvalidationDeadline = original;
    now += 60_000;
    vi.advanceTimersByTime(60_000);
    expect(scheduler.state().degraded).toBe(false);
    scheduler.stop();
  });
});
