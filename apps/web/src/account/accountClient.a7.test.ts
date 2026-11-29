/**
 * MYRA-L1 A7: sign-in and sign-out tell other tabs to re-check the session at
 * once. The signal carries no identity.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { subscribeSessionChange } from '../session/sessionSignal';
import { accountClient } from './accountClient';

function respond(status: number, body: unknown) {
  vi.stubGlobal('fetch', vi.fn(async () =>
    new Response(status === 204 ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })));
}

async function signals(action: () => Promise<unknown>): Promise<unknown[]> {
  const received: unknown[] = [];
  const unsubscribe = subscribeSessionChange(() => received.push('changed'));
  try {
    await action().catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 50));
  } finally {
    unsubscribe();
  }
  return received;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('session-change signal from the account client (A7)', () => {
  it('signals after a successful sign-in', async () => {
    respond(200, { user: { id: 'u1', email: 'a@example.test' }, csrfToken: 'token' });
    expect(await signals(() => accountClient.login('a@example.test', 'pw', 'csrf'))).toEqual(['changed']);
  });

  it('signals after a sign-out attempt, even when its answer is unclear', async () => {
    respond(204, null);
    expect(await signals(() => accountClient.logout('csrf'))).toEqual(['changed']);
    respond(503, { error: 'unavailable' });
    expect(await signals(() => accountClient.logout('csrf'))).toEqual(['changed']);
  });

  it('signals when a sign-in outcome is unknown', async () => {
    respond(503, { error: 'unavailable' });
    expect(await signals(() => accountClient.login('a@example.test', 'pw', 'csrf'))).toEqual(['changed']);
  });

  it('signals when the sign-in request fails without any answer', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('network failure');
    }));
    expect(await signals(() => accountClient.login('a@example.test', 'pw', 'csrf'))).toEqual(['changed']);
  });

  it('does not signal for rejected credentials, rate limiting or account creation', async () => {
    respond(401, { error: 'invalid-credentials' });
    expect(await signals(() => accountClient.login('a@example.test', 'wrong', 'csrf'))).toEqual([]);
    respond(429, { error: 'rate-limited' });
    expect(await signals(() => accountClient.login('a@example.test', 'pw', 'csrf'))).toEqual([]);
    respond(201, { ok: true });
    expect(await signals(() => accountClient.register('a@example.test', 'pw', 'csrf'))).toEqual([]);
  });
});
