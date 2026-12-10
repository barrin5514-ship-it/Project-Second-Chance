/**
 * The owner's temporary testing allowance (approved 2026-12-10): up to 30
 * minutes a day within the verified included minutes, 10 minutes kept for
 * December 17, nothing after it. No provider is contacted by these tests.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { createAnamUsageStore, type AnamUsageStore } from './anamUsageStore';
import type { AnamSessionRecord } from './anamSessionHistory';
import { createTemporaryAllowance, loadTemporaryAllowance, loadVerifiedMinutes } from './anamTemporaryAllowance';

const OWNER = 'owner@example.test';
const at = (day: number, hour = 12, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
const MINUTE = 60_000;

const stores: AnamUsageStore[] = [];
afterEach(() => {
  for (const store of stores.splice(0)) store.close();
});

function setup(
  options: { remaining?: number; verifiedAt?: number; sessions?: AnamSessionRecord[] | null; noOutsideUse?: boolean } = {},
) {
  const store = createAnamUsageStore({
    databasePath: ':memory:',
    dailyLimitSeconds: 600,
    monthlyLimitSeconds: 1200,
    sessionCapSeconds: 270,
  });
  stores.push(store);
  const provider = { sessions: options.sessions === undefined ? [] : options.sessions };
  const allowance = createTemporaryAllowance({
    store,
    terms: {
      ownerEmail: OWNER,
      remainingSeconds: options.remaining ?? 2700,
      verifiedAt: options.verifiedAt ?? at(10, 9),
      // Matters only when the session list cannot be read.
      noOutsideUse: options.noOutsideUse ?? true,
    },
    history: async () => provider.sessions,
  });
  let next = 0;
  /** One start through the app; when `seconds` is given the session then ends. */
  const start = async (time: number, seconds?: number, email = OWNER) => {
    const id = `attempt-${(next += 1)}`;
    const result = await allowance.reserve(id, time, email);
    if (result.ok && seconds !== undefined) {
      store.stop(id, time + seconds * 1000);
      provider.sessions?.push({ createdAt: time + 2_000, seconds });
    }
    return result.ok;
  };
  return { store, allowance, provider, start };
}

describe('temporary owner allowance', () => {
  it('lets the owner past the standard daily limit', async () => {
    const { start } = setup();
    expect(await start(at(10, 13), 45)).toBe(true);
    expect(await start(at(10, 13, 30), 94)).toBe(true);
    expect(await start(at(10, 14))).toBe(true);
  });

  it('releases nothing: a short session still counts in full', async () => {
    const { start } = setup({ remaining: 1300 }); // 700 usable before the 17th
    expect(await start(at(11, 10), 45)).toBe(true);
    expect(await start(at(11, 11), 45)).toBe(true);
    expect(await start(at(11, 12))).toBe(false);
  });

  // TA-01 (Codex): an incomplete history must not refund a start as time passes.
  it('keeps counting starts the history never mentions, also after a restart', async () => {
    const { start, store } = setup({ remaining: 900 });
    expect(await start(at(11, 10))).toBe(true);
    expect(await start(at(11, 10, 11))).toBe(false);
    expect(await start(at(14, 10))).toBe(false);
    const restarted = createTemporaryAllowance({
      store,
      terms: { ownerEmail: OWNER, remainingSeconds: 900, verifiedAt: at(10, 9), noOutsideUse: false },
      history: async () => [],
    });
    expect((await restarted.reserve('after-restart', at(14, 11), OWNER)).ok).toBe(false);
  });

  // TA-04 (Codex): outside use must add to the app's open starts, not hide one of them.
  it('adds sessions in the history to the starts made here', async () => {
    const { start, provider } = setup({ remaining: 1200 }); // 600 usable before the 17th
    expect(await start(at(11, 10))).toBe(true); // token not used yet
    provider.sessions!.push({ createdAt: at(11, 10, 1), seconds: 270 });
    expect(await start(at(11, 10, 5))).toBe(false);
  });

  // TA-05 (Codex): a token minted just before the figure was read can still be used.
  it('counts a start made shortly before the minutes were verified', async () => {
    const { start, store } = setup({ remaining: 900, verifiedAt: at(11, 10) }); // 300 usable
    expect(store.reserve('before-verification', at(11, 9, 59)).ok).toBe(true);
    expect(await start(at(11, 10, 1))).toBe(false);
  });

  it('does not count a start too old to be used any more', async () => {
    const { start, store } = setup({ remaining: 900, verifiedAt: at(11, 10) });
    expect(store.reserve('long-before', at(11, 9, 45)).ok).toBe(true);
    expect(await start(at(11, 10, 1))).toBe(true);
  });

  // TA-02 (Codex): another finished session must not stand in for this one.
  it('does not let an unrelated finished session release a start', async () => {
    const attemptAt = at(11, 10);
    const { start, store } = setup({ remaining: 901, sessions: [{ createdAt: attemptAt - 4_000, seconds: 1 }] });
    expect(await start(attemptAt)).toBe(true);
    store.stop('attempt-1', attemptAt + 1_000);
    expect(await start(attemptAt + 2_000)).toBe(false);
  });

  it('leaves everyone else on the standard limits', async () => {
    const { start } = setup();
    const other = 'someone@example.test';
    expect(await start(at(10, 13), 45, other)).toBe(true);
    expect(await start(at(10, 13, 30), 94, other)).toBe(true);
    expect(await start(at(10, 14), undefined, other)).toBe(false);
  });

  it('counts a session whose end is not confirmed at the provider’s full 300 seconds', async () => {
    const { start } = setup({ remaining: 1500 }); // 900 usable before the 17th
    expect(await start(at(10, 13, 0))).toBe(true);
    expect(await start(at(10, 13, 2))).toBe(true);
    expect(await start(at(10, 13, 4))).toBe(true);
    expect(await start(at(10, 13, 6))).toBe(false);
  });

  it('stops the owner at 30 minutes in a day', async () => {
    const { start } = setup({ remaining: 3000, sessions: null });
    const results: boolean[] = [];
    for (let i = 0; i < 8; i += 1) results.push(await start(at(10, 9) + i * 15 * MINUTE, 270));
    expect(results.filter(Boolean)).toHaveLength(6);
  });

  it('keeps 10 minutes for December 17 and opens them that day', async () => {
    const { start } = setup({ remaining: 900, sessions: null }); // 300 usable before the 17th
    expect(await start(at(11, 10), 270)).toBe(true);
    expect(await start(at(11, 11))).toBe(false);
    expect(await start(at(16, 23))).toBe(false);
    expect(await start(at(17, 9), 270)).toBe(true);
    expect(await start(at(17, 10), 270)).toBe(true);
    expect(await start(at(17, 11))).toBe(false); // the included minutes are gone
  });

  // With a readable history a start made here is counted twice rather than
  // risk hiding somebody else's session behind it.
  it('never allows more starts because the history can be read', async () => {
    const { start } = setup({ remaining: 3000 });
    const results: boolean[] = [];
    for (let i = 0; i < 8; i += 1) results.push(await start(at(10, 9) + i * 15 * MINUTE, 270));
    expect(results.filter(Boolean)).toHaveLength(3);
  });

  it('counts sessions made outside this app against the same minutes', async () => {
    const { start } = setup({ remaining: 1200, sessions: [{ createdAt: at(11, 8), seconds: 400 }] });
    expect(await start(at(11, 10))).toBe(false); // 600 usable, 400 already gone
  });

  it('ignores sessions from before the minutes were checked', async () => {
    const { start } = setup({ remaining: 900, sessions: [{ createdAt: at(9, 8), seconds: 3000 }] });
    expect(await start(at(11, 10))).toBe(true);
  });

  it('counts every start in full and releases nothing when the provider cannot be asked', async () => {
    const { start } = setup({ sessions: null, remaining: 1500 }); // 900 usable before the 17th
    for (const hour of [9, 10, 11]) expect(await start(at(11, hour), 45)).toBe(true);
    expect(await start(at(11, 12))).toBe(false);
    expect(await start(at(17, 10))).toBe(true);
  });

  it('ends after December 17 and returns to the standard limits', async () => {
    const { start, allowance } = setup();
    expect(await start(at(18, 9), 45)).toBe(true);
    expect(await start(at(18, 10), 45)).toBe(true);
    expect(await start(at(18, 11))).toBe(false);
    expect(allowance.usage(at(18, 11), OWNER).daily.limitSeconds).toBe(600);
  });

  // ALLOWANCE-01 (Codex): sessions started elsewhere cannot be ruled out without the list.
  it('refuses every start when the session list cannot be read and nobody has confirmed outside use', async () => {
    const { start, store } = setup({ remaining: 900, sessions: null, noOutsideUse: false });
    expect(await start(at(11, 10))).toBe(false);
    expect(await start(at(17, 10))).toBe(false);
    expect(await start(at(11, 11), undefined, 'someone@example.test')).toBe(false);
    expect(store.attempts(0)).toHaveLength(0);
  });

  it('needs no confirmation while the session list can be read', async () => {
    const { start } = setup({ noOutsideUse: false });
    expect(await start(at(11, 10))).toBe(true);
  });

  // ALLOWANCE-02 (Codex): ending the allowance must not drop the verified ceiling.
  it('keeps the verified minutes as the ceiling after December 17', async () => {
    const { start } = setup({ remaining: 900, sessions: null });
    for (const hour of [9, 10, 11]) expect(await start(at(17, hour), 270)).toBe(true);
    expect(await start(at(18, 12))).toBe(false);
    expect(await start(at(19, 12), undefined, 'someone@example.test')).toBe(false);
  });

  it('shows the owner the temporary limits and keeps every ledger record', async () => {
    const { start, allowance, store } = setup({ remaining: 2700 });
    await start(at(10, 13), 45);
    await start(at(10, 14), 94);
    expect(allowance.usage(at(10, 15), OWNER).daily).toEqual({ usedSeconds: 540, limitSeconds: 1800 });
    expect(allowance.usage(at(10, 15), 'someone@example.test').daily.limitSeconds).toBe(600);
    expect(store.attempts(0).map((attempt) => attempt.chargedSeconds)).toEqual([270, 270]);
  });
});

describe('temporary allowance settings', () => {
  const env = {
    PSC_ANAM_TEMP_OWNER_EMAIL: OWNER,
    PSC_ANAM_TEMP_REMAINING_SECONDS: '2400',
    PSC_ANAM_TEMP_VERIFIED_AT: new Date(at(10, 9)).toISOString(),
  };

  it('is on only with all three settings, a checked time in the past and a plausible amount', () => {
    expect(loadTemporaryAllowance(env, at(10, 10))).toEqual({
      ownerEmail: OWNER,
      remainingSeconds: 2400,
      verifiedAt: at(10, 9),
      noOutsideUse: false,
    });
    for (const key of Object.keys(env)) expect(loadTemporaryAllowance({ ...env, [key]: '' }, at(10, 10))).toBeNull();
    expect(loadTemporaryAllowance({ ...env, PSC_ANAM_TEMP_REMAINING_SECONDS: '3001' }, at(10, 10))).toBeNull();
    expect(loadTemporaryAllowance({ ...env, PSC_ANAM_TEMP_REMAINING_SECONDS: '-5' }, at(10, 10))).toBeNull();
    expect(loadTemporaryAllowance(env, at(10, 8))).toBeNull();
  });

  it('takes only an exact yes as the statement that nothing else used the minutes', () => {
    const said = (value: string) =>
      loadTemporaryAllowance({ ...env, PSC_ANAM_TEMP_NO_OUTSIDE_USE: value }, at(10, 10))?.noOutsideUse;
    expect(said('yes')).toBe(true);
    for (const value of ['', 'no', '1', 'true', 'yes please']) expect(said(value)).toBe(false);
  });

  it('still reads the verified minutes after the allowance has ended, so a restart keeps the ceiling', () => {
    expect(loadVerifiedMinutes(env, at(19, 9))?.remainingSeconds).toBe(2400);
    expect(loadVerifiedMinutes({}, at(19, 9))).toBeNull();
  });

  it('cannot be switched on after December 17', () => {
    expect(loadTemporaryAllowance(env, at(18, 0))).toBeNull();
  });
});
