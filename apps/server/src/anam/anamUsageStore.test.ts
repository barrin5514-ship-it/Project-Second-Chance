import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createAnamUsageStore, type AnamUsageStore } from './anamUsageStore';

const cleanup: Array<{ store?: AnamUsageStore; dir: string }> = [];

afterEach(() => {
  for (const item of cleanup) {
    try {
      item.store?.close();
    } catch {
      // A test may already have closed or failed to open this store.
    }
  }
  const dirs = new Set(cleanup.splice(0).map((item) => item.dir));
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

function openStore(): {
  store: AnamUsageStore;
  dir: string;
  databasePath: string;
} {
  const root = join(process.cwd(), 'test-results');
  mkdirSync(root, { recursive: true });
  const dir = mkdtempSync(join(root, 'anam-usage-'));
  const databasePath = join(dir, 'usage.sqlite');
  const entry: { store?: AnamUsageStore; dir: string } = { dir };
  cleanup.push(entry);
  const store = createAnamUsageStore({ databasePath });
  entry.store = store;
  return { store, dir, databasePath };
}

const AT = Date.UTC(2026, 11, 7, 12, 0, 0);

describe('Anam usage ledger (record only)', () => {
  it('records every start and never refuses because of a total', () => {
    const { store } = openStore();
    for (let index = 0; index < 50; index += 1) {
      expect(store.recordStart(`att_${index}`, AT)).toBeUndefined();
    }

    const snapshot = store.read(AT);
    expect(snapshot.daily.usedSeconds).toBe(0);
    expect(snapshot.monthly.usedSeconds).toBe(0);
    expect(snapshot.attempts).toHaveLength(50);
    expect(snapshot.attempts[0]).toEqual({
      attemptId: 'att_0',
      startedAt: AT,
      endedAt: null,
      seconds: null,
    });
  });

  it('records the end and elapsed length when a stop is reported', () => {
    const { store } = openStore();
    store.recordStart('att_1', AT);

    store.recordStop('att_1', AT + 12_300);
    expect(store.read(AT)).toEqual({
      daily: { usedSeconds: 13 },
      monthly: { usedSeconds: 13 },
      attempts: [{ attemptId: 'att_1', startedAt: AT, endedAt: AT + 12_300, seconds: 13 }],
    });

    // A second or unknown stop never rewrites the record.
    store.recordStop('att_1', AT + 99_000);
    store.recordStop('att_unknown', AT + 99_000);
    expect(store.read(AT).attempts[0]?.seconds).toBe(13);
    expect(store.read(AT).daily.usedSeconds).toBe(13);
  });

  it('records a zero-length end when no token reached the browser', () => {
    const { store } = openStore();
    store.recordStart('att_1', AT);
    store.recordRelease('att_1', AT + 250);

    expect(store.read(AT)).toEqual({
      daily: { usedSeconds: 0 },
      monthly: { usedSeconds: 0 },
      attempts: [{ attemptId: 'att_1', startedAt: AT, endedAt: AT + 250, seconds: 0 }],
    });
  });

  it('persists records and totals across a reopen', () => {
    const first = openStore();
    first.store.recordStart('att_1', AT);
    first.store.recordStop('att_1', AT + 45_000);
    first.store.close();

    const reopened = createAnamUsageStore({ databasePath: first.databasePath });
    cleanup.push({ store: reopened, dir: first.dir });
    expect(reopened.read(AT)).toEqual({
      daily: { usedSeconds: 45 },
      monthly: { usedSeconds: 45 },
      attempts: [{ attemptId: 'att_1', startedAt: AT, endedAt: AT + 45_000, seconds: 45 }],
    });
  });

  it('keeps older records visible but out of each rolling total', () => {
    const { store } = openStore();
    const day = 24 * 60 * 60 * 1000;

    store.recordStart('att_now', AT);
    store.recordStop('att_now', AT + 10_000);
    store.recordStart('att_yesterday', AT - day - 1);
    store.recordStop('att_yesterday', AT - day + 19_999);
    store.recordStart('att_last_month', AT - 31 * day - 1);
    store.recordStop('att_last_month', AT - 31 * day + 29_999);

    const snapshot = store.read(AT);
    expect(snapshot.daily.usedSeconds).toBe(10);
    expect(snapshot.monthly.usedSeconds).toBe(30);
    expect(snapshot.attempts.map((attempt) => attempt.attemptId)).toEqual([
      'att_last_month',
      'att_yesterday',
      'att_now',
    ]);
  });

  it('treats an attempt minted exactly at a window boundary as outside it', () => {
    const { store } = openStore();
    const day = 24 * 60 * 60 * 1000;

    store.recordStart('att_exact_day', AT - day);
    store.recordStop('att_exact_day', AT - day + 15_000);
    store.recordStart('att_exact_month', AT - 31 * day);
    store.recordStop('att_exact_month', AT - 31 * day + 20_000);

    const snapshot = store.read(AT);
    expect(snapshot.daily.usedSeconds).toBe(0);
    expect(snapshot.monthly.usedSeconds).toBe(15);
  });

  it('records zero rather than a negative length after a backward clock correction', () => {
    const { store } = openStore();
    store.recordStart('att_1', AT);
    store.recordStop('att_1', AT - 1_000);

    expect(store.read(AT).attempts[0]).toEqual({
      attemptId: 'att_1',
      startedAt: AT,
      endedAt: AT - 1_000,
      seconds: 0,
    });
  });
});
