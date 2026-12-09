import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createAnamUsageStore,
  loadAnamUsageLimits,
  type AnamUsageStore,
} from './anamUsageStore';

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

function openStore(overrides: Partial<Parameters<typeof createAnamUsageStore>[0]> = {}): {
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
  const store = createAnamUsageStore({
    databasePath,
    dailyLimitSeconds: 900,
    monthlyLimitSeconds: 2700,
    sessionCapSeconds: 150,
    ...overrides,
  });
  entry.store = store;
  return { store, dir, databasePath };
}

const AT = Date.UTC(2026, 11, 7, 12, 0, 0);

describe('Anam usage ledger', () => {
  it('persists a full-cap reservation and reports it in both rolling windows', () => {
    const first = openStore();
    expect(first.store.reserve('att_1', AT)).toEqual({ ok: true });
    expect(first.store.read(AT)).toEqual({
      daily: { usedSeconds: 150, limitSeconds: 900 },
      monthly: { usedSeconds: 150, limitSeconds: 2700 },
      sessionCapSeconds: 150,
    });

    first.store.close();
    const reopened = createAnamUsageStore({
      databasePath: first.databasePath,
      dailyLimitSeconds: 900,
      monthlyLimitSeconds: 2700,
      sessionCapSeconds: 150,
    });
    cleanup.push({ store: reopened, dir: first.dir });
    expect(reopened.read(AT)).toEqual({
      daily: { usedSeconds: 150, limitSeconds: 900 },
      monthly: { usedSeconds: 150, limitSeconds: 2700 },
      sessionCapSeconds: 150,
    });
  });

  it('refuses a reservation that would exceed the daily limit without writing', () => {
    const { store } = openStore({ dailyLimitSeconds: 300, monthlyLimitSeconds: 2700 });

    expect(store.reserve('att_1', AT)).toEqual({ ok: true });
    expect(store.reserve('att_2', AT)).toEqual({ ok: true });
    expect(store.reserve('att_3', AT)).toEqual({ ok: false, reason: 'usage-limit' });
    expect(store.read(AT)).toEqual({
      daily: { usedSeconds: 300, limitSeconds: 300 },
      monthly: { usedSeconds: 300, limitSeconds: 2700 },
      sessionCapSeconds: 150,
    });
  });

  it('refuses a reservation that would exceed the monthly limit while the daily limit has room', () => {
    const { store } = openStore({ dailyLimitSeconds: 900, monthlyLimitSeconds: 300 });

    expect(store.reserve('att_1', AT)).toEqual({ ok: true });
    expect(store.reserve('att_2', AT)).toEqual({ ok: true });
    expect(store.reserve('att_3', AT)).toEqual({ ok: false, reason: 'usage-limit' });
    expect(store.read(AT)).toEqual({
      daily: { usedSeconds: 300, limitSeconds: 900 },
      monthly: { usedSeconds: 300, limitSeconds: 300 },
      sessionCapSeconds: 150,
    });
  });

  it('falls back for invalid limits, accepts safe integers and disables live sessions at zero', () => {
    expect(loadAnamUsageLimits({})).toEqual({ dailyLimitSeconds: 900, monthlyLimitSeconds: 2700 });
    for (const invalid of ['', '  ', '-1', '1.5', '1e3', 'abc', '+1', '9007199254740992']) {
      expect(
        loadAnamUsageLimits({
          PSC_ANAM_DAILY_SECONDS: invalid,
          PSC_ANAM_MONTHLY_SECONDS: invalid,
        }),
      ).toEqual({ dailyLimitSeconds: 900, monthlyLimitSeconds: 2700 });
    }
    expect(
      loadAnamUsageLimits({
        PSC_ANAM_DAILY_SECONDS: '0',
        PSC_ANAM_MONTHLY_SECONDS: '120',
      }),
    ).toEqual({ dailyLimitSeconds: 0, monthlyLimitSeconds: 120 });

    const { store } = openStore({ dailyLimitSeconds: 0, monthlyLimitSeconds: 0 });
    expect(store.reserve('att_1', AT)).toEqual({ ok: false, reason: 'usage-limit' });
    expect(store.read(AT).daily.usedSeconds).toBe(0);
  });

  it('releases a failed reservation so it no longer counts', () => {
    const { store } = openStore();
    expect(store.reserve('att_1', AT)).toEqual({ ok: true });
    expect(store.read(AT).daily.usedSeconds).toBe(150);

    store.release('att_1', AT + 1_000);
    expect(store.read(AT).daily.usedSeconds).toBe(0);
    expect(store.read(AT).monthly.usedSeconds).toBe(0);

    store.release('att_unknown', AT + 2_000);
    expect(store.read(AT).daily.usedSeconds).toBe(0);
  });

  it('keeps the full reservation on stop and never lowers on a second or unknown stop', () => {
    const { store } = openStore({ sessionCapSeconds: 150 });

    expect(store.reserve('att_1', AT)).toEqual({ ok: true });
    store.stop('att_1', AT + 12_300);
    expect(store.read(AT).daily.usedSeconds).toBe(150);

    store.stop('att_1', AT + 1_000);
    expect(store.read(AT).daily.usedSeconds).toBe(150);
    store.stop('att_unknown', AT + 20_000);
    expect(store.read(AT).daily.usedSeconds).toBe(150);

    expect(store.reserve('att_2', AT)).toEqual({ ok: true });
    store.stop('att_2', AT + 999_000);
    expect(store.read(AT).daily.usedSeconds).toBe(300);
  });

  it('rejects invalid limits and a non-positive session cap at the store boundary', () => {
    for (const options of [
      { sessionCapSeconds: 0 },
      { sessionCapSeconds: -1 },
      { sessionCapSeconds: 1.5 },
      { sessionCapSeconds: Number.NaN },
      { dailyLimitSeconds: -1 },
      { monthlyLimitSeconds: 1.5 },
    ]) {
      expect(() => openStore(options)).toThrow();
    }
  });

  it('keeps the full cap when a backward clock would make elapsed negative', () => {
    const { store } = openStore();
    expect(store.reserve('att_1', AT)).toEqual({ ok: true });

    store.stop('att_1', AT - 1_000);
    expect(store.read(AT).daily.usedSeconds).toBe(150);
  });

  it('stops counting attempts outside each rolling window', () => {
    const { store } = openStore();
    const day = 24 * 60 * 60 * 1000;

    expect(store.reserve('att_now', AT)).toEqual({ ok: true });
    expect(store.reserve('att_yesterday', AT - day - 1)).toEqual({ ok: true });
    expect(store.reserve('att_last_month', AT - 31 * day - 1)).toEqual({ ok: true });

    const snapshot = store.read(AT);
    expect(snapshot.daily.usedSeconds).toBe(150);
    expect(snapshot.monthly.usedSeconds).toBe(300);
  });

  it('treats an attempt minted exactly at the window boundary as outside', () => {
    const { store } = openStore();
    const day = 24 * 60 * 60 * 1000;

    expect(store.reserve('att_exact_day', AT - day)).toEqual({ ok: true });
    expect(store.reserve('att_exact_month', AT - 31 * day)).toEqual({ ok: true });

    const snapshot = store.read(AT);
    expect(snapshot.daily.usedSeconds).toBe(0);
    expect(snapshot.monthly.usedSeconds).toBe(150);
  });

  it('shares the reservation limit across two connections to the same ledger', () => {
    const first = openStore({ dailyLimitSeconds: 150 });
    const second = createAnamUsageStore({
      databasePath: first.databasePath,
      dailyLimitSeconds: 150,
      monthlyLimitSeconds: 2700,
      sessionCapSeconds: 150,
    });
    cleanup.push({ store: second, dir: first.dir });

    expect(first.store.reserve('att_1', AT)).toEqual({ ok: true });
    expect(second.reserve('att_2', AT)).toEqual({ ok: false, reason: 'usage-limit' });
  });

  // The default allowances (900 s a day, 2700 s a month) were NOT raised when the
  // session cap went from 150 to 270 s: each start now reserves more of them.
  it('reserves the full 270-second cap per start, so a 600 s day fits 2 starts and a 900 s day 3', () => {
    const sixHundred = openStore({ sessionCapSeconds: 270, dailyLimitSeconds: 600 });
    expect(sixHundred.store.reserve('a1', AT)).toEqual({ ok: true });
    expect(sixHundred.store.reserve('a2', AT)).toEqual({ ok: true });
    expect(sixHundred.store.reserve('a3', AT)).toEqual({ ok: false, reason: 'usage-limit' });

    const nineHundred = openStore({ sessionCapSeconds: 270 });
    for (const id of ['b1', 'b2', 'b3']) expect(nineHundred.store.reserve(id, AT)).toEqual({ ok: true });
    expect(nineHundred.store.reserve('b4', AT)).toEqual({ ok: false, reason: 'usage-limit' });
    expect(nineHundred.store.read(AT).daily.usedSeconds).toBe(810);
  });
});
