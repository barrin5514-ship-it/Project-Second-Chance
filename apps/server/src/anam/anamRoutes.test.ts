import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp, LOCAL_ORIGINS } from '../app';
import { AttemptRegistry } from '../avatar/attemptRegistry';
import type { FetchLike } from '../avatar/nuanceGateway';
import { createAuth, type AuthDependencies } from '../auth/auth';
import type { AnamMintResult } from './anamGateway';
import { createAnamUsageStore, type AnamUsageStore } from './anamUsageStore';

const FAKE_TOKEN = 'st_' + 'a'.repeat(40);
const AUTH_EMAIL = 'anam-usage-reader@example.test';
const AUTH_PASSWORD = 'correct horse battery staple';
const AUTH_SECRET = 'test-only-anam-routes-session-secret-32-bytes';

const usageStores: AnamUsageStore[] = [];
const authHarnesses: Array<{ auth: AuthDependencies; root: string }> = [];

afterEach(() => {
  for (const store of usageStores.splice(0)) {
    try {
      store.close();
    } catch {
      // Individual tests may already have closed the store.
    }
  }
  for (const item of authHarnesses.splice(0)) {
    try {
      item.auth.close();
    } catch {
      // Individual tests may already have closed auth.
    }
    rmSync(item.root, { recursive: true, force: true });
  }
});

function harness(options: {
  available?: boolean;
  mint?: () => Promise<AnamMintResult>;
  dailyLimitSeconds?: number;
  monthlyLimitSeconds?: number;
  usage?: AnamUsageStore | null;
  /**
   * Server-held per-session cap (ledger reservation and token grant). The
   * ledger-mechanics tests below use an arbitrary 150-second cap, which the
   * mechanics do not depend on; tests about the real cap pass 270 explicitly.
   */
  capSeconds?: number;
  restartCooldownMs?: number;
  /** Production wiring: a token is minted only for a signed-in account. */
  requireSignIn?: boolean;
  auth?: boolean;
  allowance?: NonNullable<Parameters<typeof createApp>[0]['anam']>['allowance'];
  accountLifecycle?: Parameters<typeof createApp>[0]['accountLifecycle'];
} = {}): ReturnType<typeof createApp> & {
  testClock: { advance(ms: number): void };
  usage: AnamUsageStore | null;
} {
  let now = Date.UTC(2026, 11, 4, 0, 0, 0);
  const clock = {
    now: () => now,
    advance: (ms: number) => {
      now += ms;
    },
  };
  const usage =
    options.usage === null
      ? null
      : options.usage ??
        createAnamUsageStore({
          databasePath: ':memory:',
          dailyLimitSeconds: options.dailyLimitSeconds ?? 900,
          monthlyLimitSeconds: options.monthlyLimitSeconds ?? 2700,
          sessionCapSeconds: options.capSeconds ?? 150,
        });
  if (usage !== null) usageStores.push(usage);
  let auth: AuthDependencies | null = null;
  if (options.auth !== false) {
    const root = mkdtempSync(join(tmpdir(), 'psc-anam-routes-'));
    auth = createAuth({ databasePath: join(root, 'auth.sqlite'), sessionSecret: AUTH_SECRET });
    authHarnesses.push({ auth, root });
  }
  const app = createApp({
    hasApiKey: false,
    readApiKey: () => null,
    fetchImpl: async () => new Response('{}'),
    // Matches the production token-start ownership window (Anam tokens are
    // valid for up to 300 seconds).
    registry: new AttemptRegistry({
      clock,
      tokenTtlMs: 300_000,
      restartCooldownMs: options.restartCooldownMs ?? 3_000,
    }),
    clock,
    ...(usage === null ? {} : { anamUsage: usage }),
    ...(auth === null ? {} : { auth }),
    ...(options.accountLifecycle === undefined ? {} : { accountLifecycle: options.accountLifecycle }),
    anam: {
      available: options.available ?? true,
      maxSessionSeconds: options.capSeconds ?? 150,
      ...(options.requireSignIn === true ? { requireSignIn: true } : {}),
      ...(options.allowance === undefined ? {} : { allowance: options.allowance }),
      mint: options.mint ?? (async () => ({ ok: true, token: FAKE_TOKEN })),
    },
  });
  return Object.assign(app, { testClock: clock, usage });
}

async function bootstrap(app: ReturnType<typeof createApp>) {
  const res = await request(app).get('/api/avatar/bootstrap').set('Host', '127.0.0.1:3001');
  return {
    cookie: String(res.headers['set-cookie']).split(';')[0] ?? '',
    csrf: String((res.body as { csrfToken?: string }).csrfToken ?? ''),
  };
}

function post(app: ReturnType<typeof createApp>, auth: { cookie: string; csrf: string }, body: object) {
  return request(app)
    .post('/api/anam/session-token')
    .set('Host', '127.0.0.1:3001')
    .set('Origin', LOCAL_ORIGINS[0])
    .set('Cookie', auth.cookie)
    .set('x-psc-csrf', auth.csrf)
    .send(body);
}

async function signIn(app: ReturnType<typeof createApp>): Promise<ReturnType<typeof request.agent>> {
  const agent = request.agent(app);
  const csrfResponse = await agent.get('/api/auth/csrf').set('Host', '127.0.0.1:3001');
  expect(csrfResponse.status).toBe(200);
  const csrf = String((csrfResponse.body as { csrfToken?: string }).csrfToken ?? '');
  const register = await agent
    .post('/api/auth/register')
    .set('Host', '127.0.0.1:3001')
    .set('Origin', LOCAL_ORIGINS[0])
    .set('x-csrf-token', csrf)
    .send({ email: AUTH_EMAIL, password: AUTH_PASSWORD });
  expect(register.status).toBe(201);
  const login = await agent
    .post('/api/auth/login')
    .set('Host', '127.0.0.1:3001')
    .set('Origin', LOCAL_ORIGINS[0])
    .set('x-csrf-token', csrf)
    .send({ email: AUTH_EMAIL, password: AUTH_PASSWORD });
  expect(login.status).toBe(200);
  return agent;
}

function getUsage(
  app: ReturnType<typeof createApp>,
  agent?: ReturnType<typeof request.agent>,
) {
  if (agent !== undefined) return agent.get('/api/anam/usage').set('Host', '127.0.0.1:3001');
  return request(app).get('/api/anam/usage').set('Host', '127.0.0.1:3001');
}

function lifecycle(
  app: ReturnType<typeof createApp>,
  auth: { cookie: string; csrf: string },
  attemptId: string,
  action: 'started' | 'stop',
) {
  return request(app)
    .post('/api/avatar/attempt-lifecycle')
    .set('Host', '127.0.0.1:3001')
    .set('Origin', LOCAL_ORIGINS[0])
    .set('Cookie', auth.cookie)
    .set('x-psc-csrf', auth.csrf)
    .send({ attemptId, action });
}

describe('POST /api/anam/session-token', () => {
  it('mints one token for a fresh explicit start and refuses reuse of the attempt', async () => {
    const app = harness({ capSeconds: 270 });
    const auth = await bootstrap(app);
    const first = await post(app, auth, {});
    expect(first.status).toBe(200);
    expect(first.body.token).toBe(FAKE_TOKEN);
    expect(first.body.attemptId).toMatch(/^att_/);
    expect(Object.keys(first.body).sort()).toEqual(['attemptId', 'maxSessionSeconds', 'token']);
    expect(first.body.maxSessionSeconds).toBe(270);
    expect(first.headers['cache-control']).toBe('no-store');

    const second = await post(app, auth, { attemptId: first.body.attemptId });
    expect(second.status).toBe(409);
  });

  it('returns the server-held session cap with the token, including a lowered one', async () => {
    const lowered = harness({ capSeconds: 120 });
    const res = await post(lowered, await bootstrap(lowered), {});
    expect(res.status).toBe(200);
    expect(res.body.maxSessionSeconds).toBe(120);
  });

  it('returns 503 when the live provider is not configured', async () => {
    const app = harness({ available: false });
    const auth = await bootstrap(app);
    const res = await post(app, auth, {});
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ error: 'unavailable' });
  });

  it('returns a generic provider error and releases the attempt', async () => {
    const app = harness({
      mint: async () => ({ ok: false, reason: 'provider-error', requestTimedOut: false }),
    });
    const auth = await bootstrap(app);
    const res = await post(app, auth, {});
    expect(res.status).toBe(502);
    expect(res.body).toEqual({ error: 'provider-unavailable' });
  });

  it('requires the loopback bootstrap cookie and CSRF header', async () => {
    const app = harness();
    const auth = await bootstrap(app);
    const res = await request(app)
      .post('/api/anam/session-token')
      .set('Host', '127.0.0.1:3001')
      .set('Origin', LOCAL_ORIGINS[0])
      .set('Cookie', auth.cookie)
      .send({});
    expect(res.status).toBe(403);
  });

  it('rejects a forged non-loopback Host before minting', async () => {
    const app = harness();
    const auth = await bootstrap(app);
    const res = await request(app)
      .post('/api/anam/session-token')
      .set('Host', 'evil.example')
      .set('Origin', LOCAL_ORIGINS[0])
      .set('Cookie', auth.cookie)
      .set('x-psc-csrf', auth.csrf)
      .send({});
    expect(res.status).toBe(403);
  });

  it('keeps the one-attempt slot longer than the 60-second window after a token is issued', async () => {
    const app = harness();
    const auth = await bootstrap(app);
    const first = await post(app, auth, {});
    expect(first.status).toBe(200);

    app.testClock.advance(60_001);
    const second = await post(app, auth, {});
    expect(second.status).toBe(409);
  });

  it('covers the full token validity window after a delayed mint completes', async () => {
    let releaseFirst: ((result: AnamMintResult) => void) | undefined;
    let calls = 0;
    const app = harness({
      mint: async () => {
        calls += 1;
        if (calls === 1) {
          return new Promise<AnamMintResult>((resolve) => {
            releaseFirst = resolve;
          });
        }
        return { ok: true, token: FAKE_TOKEN };
      },
    });
    const auth = await bootstrap(app);
    const firstPromise = new Promise<{ status: number; body: Record<string, unknown> }>((resolve, reject) => {
      post(app, auth, {}).end((error, response) => {
        if (error) reject(error);
        else resolve({ status: response.status, body: response.body as Record<string, unknown> });
      });
    });
    for (let i = 0; i < 50 && calls === 0; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(calls).toBe(1);
    // Ten seconds pass while the provider is minting.
    app.testClock.advance(10_000);
    releaseFirst?.({ ok: true, token: FAKE_TOKEN });
    const first = await firstPromise;
    expect(first.status).toBe(200);

    // The token minted at t=10s remains valid through t=310s; ownership must
    // still be held just before that boundary.
    app.testClock.advance(299_999);
    const blocked = await post(app, auth, {});
    expect(blocked.status).toBe(409);

    // After the token has expired, a fresh explicit Start may mint again.
    app.testClock.advance(2);
    const next = await post(app, auth, {});
    expect(next.status).toBe(200);
  });
});

describe('starting again after a conversation (Continue with Myra)', () => {
  it('refuses a second start while the first conversation is still open', async () => {
    let calls = 0;
    const app = harness({
      capSeconds: 270,
      mint: async () => {
        calls += 1;
        return { ok: true, token: FAKE_TOKEN };
      },
    });
    const auth = await bootstrap(app);
    const first = await post(app, auth, {});
    expect(first.status).toBe(200);
    expect((await lifecycle(app, auth, first.body.attemptId, 'started')).status).toBe(204);

    app.testClock.advance(60_000);
    const second = await post(app, auth, {});
    expect(second.status).toBe(409);
    expect(calls).toBe(1);
  });

  it('allows a new attempt only after the previous one is confirmed stopped', async () => {
    let calls = 0;
    const app = harness({
      capSeconds: 270,
      mint: async () => {
        calls += 1;
        return { ok: true, token: FAKE_TOKEN };
      },
    });
    const auth = await bootstrap(app);
    const reader = await signIn(app);
    const first = await post(app, auth, {});
    await lifecycle(app, auth, first.body.attemptId, 'started');
    app.testClock.advance(270_000);
    expect((await lifecycle(app, auth, first.body.attemptId, 'stop')).status).toBe(204);

    app.testClock.advance(3_001);
    const second = await post(app, auth, {});
    expect(second.status).toBe(200);
    expect(second.body.attemptId).not.toBe(first.body.attemptId);
    expect(calls).toBe(2);
    // Each start reserves the full 270-second cap; nothing is refunded.
    expect((await getUsage(app, reader)).body.daily.usedSeconds).toBe(540);
  });

  it('never frees the slot when the stop was not confirmed', async () => {
    const app = harness({ capSeconds: 270 });
    const auth = await bootstrap(app);
    const first = await post(app, auth, {});
    await lifecycle(app, auth, first.body.attemptId, 'started');
    // No stop report ever arrives: a running conversation keeps its slot.
    app.testClock.advance(10 * 60_000);
    expect((await post(app, auth, {})).status).toBe(409);
  });

  it('holds a short cooldown after a confirmed stop so a double click cannot start twice', async () => {
    let calls = 0;
    const app = harness({
      capSeconds: 270,
      mint: async () => {
        calls += 1;
        return { ok: true, token: FAKE_TOKEN };
      },
    });
    const auth = await bootstrap(app);
    const first = await post(app, auth, {});
    await lifecycle(app, auth, first.body.attemptId, 'started');
    await lifecycle(app, auth, first.body.attemptId, 'stop');

    app.testClock.advance(1_000);
    expect((await post(app, auth, {})).status).toBe(409);
    expect(calls).toBe(1);
    app.testClock.advance(2_001);
    expect((await post(app, auth, {})).status).toBe(200);
    expect(calls).toBe(2);
  });

  it('mints one token when two starts arrive together', async () => {
    let calls = 0;
    const app = harness({
      capSeconds: 270,
      mint: async () => {
        calls += 1;
        await new Promise((resolve) => setTimeout(resolve, 20));
        return { ok: true, token: FAKE_TOKEN };
      },
    });
    const auth = await bootstrap(app);
    const [a, b] = await Promise.all([post(app, auth, {}), post(app, auth, {})]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(calls).toBe(1);
  });

  it('refuses a restart once the ledger has no room for another full cap', async () => {
    let calls = 0;
    const app = harness({
      capSeconds: 270,
      dailyLimitSeconds: 540,
      monthlyLimitSeconds: 5400,
      mint: async () => {
        calls += 1;
        return { ok: true, token: FAKE_TOKEN };
      },
    });
    const auth = await bootstrap(app);
    for (let turn = 0; turn < 2; turn += 1) {
      const started = await post(app, auth, {});
      expect(started.status).toBe(200);
      await lifecycle(app, auth, started.body.attemptId, 'started');
      await lifecycle(app, auth, started.body.attemptId, 'stop');
      app.testClock.advance(3_001);
    }
    const third = await post(app, auth, {});
    expect(third.status).toBe(429);
    expect(third.body).toEqual({ error: 'usage-limit' });
    expect(calls).toBe(2);
  });
});

describe('GET /api/anam/usage', () => {
  it('rejects a signed-out usage read', async () => {
    const app = harness();

    const usage = await getUsage(app);
    expect(usage.status).toBe(401);
    expect(usage.body).toEqual({ error: 'unauthenticated' });
    expect(usage.headers['cache-control']).toBe('no-store');
  });

  it('applies the account-state guard before serving a signed-in usage read', async () => {
    const app = harness({
      accountLifecycle: {
        activeGuard: (req, res, next) => {
          if (req.path === '/api/anam/usage') {
            res.status(403).json({ error: 'account-unavailable' });
            return;
          }
          next();
        },
      },
    });
    const reader = await signIn(app);

    const usage = await getUsage(app, reader);
    expect(usage.status).toBe(403);
    expect(usage.body).toEqual({ error: 'account-unavailable' });
  });

  it('fails closed with 503 when authentication is not configured', async () => {
    const app = harness({ auth: false });

    const usage = await getUsage(app);
    expect(usage.status).toBe(503);
    expect(usage.body).toEqual({ error: 'unavailable' });
    expect(usage.headers['cache-control']).toBe('no-store');
  });

  it('returns the exact usage snapshot with no-store', async () => {
    const app = harness();
    const auth = await bootstrap(app);
    const reader = await signIn(app);
    const minted = await post(app, auth, {});
    expect(minted.status).toBe(200);

    const usage = await getUsage(app, reader);
    expect(usage.status).toBe(200);
    expect(usage.headers['cache-control']).toBe('no-store');
    expect(usage.body).toEqual({
      daily: { usedSeconds: 150, limitSeconds: 900 },
      monthly: { usedSeconds: 150, limitSeconds: 2700 },
      sessionCapSeconds: 150,
      scope: 'this-application-only',
    });
  });

  it('returns 429 and does not contact the provider when the next cap would not fit', async () => {
    let calls = 0;
    const app = harness({
      dailyLimitSeconds: 150,
      mint: async () => {
        calls += 1;
        return { ok: true, token: FAKE_TOKEN };
      },
    });
    const firstSession = await bootstrap(app);
    const secondSession = await bootstrap(app);
    const reader = await signIn(app);

    const first = await post(app, firstSession, {});
    expect(first.status).toBe(200);

    const second = await post(app, secondSession, {});
    expect(second.status).toBe(429);
    expect(second.body).toEqual({ error: 'usage-limit' });
    expect(second.headers['cache-control']).toBe('no-store');
    expect(calls).toBe(1);

    const usage = await getUsage(app, reader);
    expect(usage.body.daily).toEqual({ usedSeconds: 150, limitSeconds: 150 });
  });

  it('releases the reservation when the provider fails or times out', async () => {
    let timedOut = false;
    const app = harness({
      mint: async () =>
        timedOut
          ? { ok: false, reason: 'provider-unavailable', requestTimedOut: true }
          : { ok: false, reason: 'provider-error', requestTimedOut: false },
    });

    const failedSession = await bootstrap(app);
    const reader = await signIn(app);
    const failed = await post(app, failedSession, {});
    expect(failed.status).toBe(502);
    expect((await getUsage(app, reader)).body.daily.usedSeconds).toBe(0);

    timedOut = true;
    const timeoutSession = await bootstrap(app);
    const timeout = await post(app, timeoutSession, {});
    expect(timeout.status).toBe(504);
    expect((await getUsage(app, reader)).body.daily.usedSeconds).toBe(0);
  });

  it('keeps the full reservation when lifecycle stop is accepted and never lowers on a second stop', async () => {
    const app = harness();
    const auth = await bootstrap(app);
    const reader = await signIn(app);
    const minted = await post(app, auth, {});
    expect(minted.status).toBe(200);
    const attemptId = (minted.body as { attemptId: string }).attemptId;

    app.testClock.advance(12_300);
    const stopped = await lifecycle(app, auth, attemptId, 'stop');
    expect(stopped.status).toBe(204);
    expect((await getUsage(app, reader)).body.daily.usedSeconds).toBe(150);

    const repeated = await lifecycle(app, auth, attemptId, 'stop');
    expect(repeated.status).toBe(409);
    expect((await getUsage(app, reader)).body.daily.usedSeconds).toBe(150);
  });

  it('does not refund a reservation when a browser reports stop immediately', async () => {
    let calls = 0;
    const app = harness({
      dailyLimitSeconds: 150,
      monthlyLimitSeconds: 150,
      mint: async () => {
        calls += 1;
        return { ok: true, token: FAKE_TOKEN };
      },
    });
    const firstSession = await bootstrap(app);
    const first = await post(app, firstSession, {});
    expect(first.status).toBe(200);
    expect(calls).toBe(1);
    const attemptId = (first.body as { attemptId: string }).attemptId;

    const stopped = await lifecycle(app, firstSession, attemptId, 'stop');
    expect(stopped.status).toBe(204);

    const secondSession = await bootstrap(app);
    const second = await post(app, secondSession, {});
    expect(second.status).toBe(429);
    expect(second.body).toEqual({ error: 'usage-limit' });
    expect(second.headers['cache-control']).toBe('no-store');
    expect(calls).toBe(1);
  });

  it('serializes two concurrent sessions so only one reservation can fit', async () => {
    let calls = 0;
    let resolveProvider: ((result: AnamMintResult) => void) | undefined;
    const app = harness({
      dailyLimitSeconds: 150,
      mint: async () => {
        calls += 1;
        return new Promise<AnamMintResult>((resolve) => {
          resolveProvider = resolve;
        });
      },
    });
    const firstSession = await bootstrap(app);
    const secondSession = await bootstrap(app);

    const inFlight = post(app, firstSession, {}).then((response) => response);
    await vi.waitFor(() => expect(calls).toBe(1), { timeout: 2_000 });

    const second = await post(app, secondSession, {});
    expect(second.status).toBe(429);
    expect(second.body).toEqual({ error: 'usage-limit' });
    expect(calls).toBe(1);

    resolveProvider?.({ ok: true, token: FAKE_TOKEN });
    const first = await inFlight;
    expect(first.status).toBe(200);
  });

  it('is loopback-only and returns 405 for other methods', async () => {
    const app = harness();

    const foreign = await request(app).get('/api/anam/usage').set('Host', 'evil.example');
    expect(foreign.status).toBe(403);
    expect(foreign.body).toEqual({ error: 'forbidden' });
    expect(foreign.headers['cache-control']).toBe('no-store');

    const foreignPost = await request(app)
      .post('/api/anam/usage')
      .set('Host', 'evil.example')
      .send({});
    expect(foreignPost.status).toBe(403);

    for (const method of ['post', 'put', 'patch', 'delete'] as const) {
      const response = await request(app)
        [method]('/api/anam/usage')
        .set('Host', '127.0.0.1:3001')
        .send({});
      expect(response.status).toBe(405);
      expect(response.headers.allow).toBe('GET');
      expect(response.body).toEqual({ error: 'method-not-allowed' });
      expect(response.headers['cache-control']).toBe('no-store');
    }

    for (const method of ['head', 'options'] as const) {
      const response = await request(app)[method]('/api/anam/usage').set('Host', '127.0.0.1:3001');
      expect(response.status).toBe(405);
      expect(response.headers.allow).toBe('GET');
      expect(response.headers['cache-control']).toBe('no-store');
    }
  });

  it('applies a binding monthly limit and a zero limit at the route boundary', async () => {
    let calls = 0;
    const mint = async () => {
      calls += 1;
      return { ok: true as const, token: FAKE_TOKEN };
    };

    const monthlyApp = harness({ dailyLimitSeconds: 900, monthlyLimitSeconds: 150, mint });
    const monthlyFirst = await bootstrap(monthlyApp);
    const monthlySecond = await bootstrap(monthlyApp);
    expect((await post(monthlyApp, monthlyFirst, {})).status).toBe(200);
    const monthlyLimited = await post(monthlyApp, monthlySecond, {});
    expect(monthlyLimited.status).toBe(429);
    expect(calls).toBe(1);

    const zeroApp = harness({ dailyLimitSeconds: 0, monthlyLimitSeconds: 0, mint });
    const zeroSession = await bootstrap(zeroApp);
    const zeroLimited = await post(zeroApp, zeroSession, {});
    expect(zeroLimited.status).toBe(429);
    expect(zeroLimited.body).toEqual({ error: 'usage-limit' });
    expect(calls).toBe(1);
  });

  it('fails closed when the ledger is unavailable and leaves health working', async () => {
    let calls = 0;
    const app = harness({
      usage: null,
      mint: async () => {
        calls += 1;
        return { ok: true, token: FAKE_TOKEN };
      },
    });
    const auth = await bootstrap(app);
    const reader = await signIn(app);

    const minted = await post(app, auth, {});
    expect(minted.status).toBe(503);
    expect(minted.body).toEqual({ error: 'unavailable' });
    expect(minted.headers['cache-control']).toBe('no-store');
    expect(calls).toBe(0);

    const usage = await getUsage(app, reader);
    expect(usage.status).toBe(503);
    expect(usage.body).toEqual({ error: 'unavailable' });
    expect(usage.headers['cache-control']).toBe('no-store');

    const health = await request(app).get('/api/health').set('Host', '127.0.0.1:3001');
    expect(health.status).toBe(200);
  });

  it('does not let a failing Anam ledger block a Nuance attempt stop', async () => {
    const failing: AnamUsageStore = {
      reserve: () => {
        throw new Error('ledger-write-failed');
      },
      release: () => {
        throw new Error('ledger-write-failed');
      },
      stop: () => {
        throw new Error('ledger-write-failed');
      },
      read: () => {
        throw new Error('ledger-read-failed');
      },
      close: () => undefined,
    };
    const clock = { now: () => Date.UTC(2026, 11, 7, 12, 0, 0) };
    const app = createApp({
      hasApiKey: true,
      readApiKey: () => 'nk_test_nuance_000000000000000',
      fetchImpl: (async () =>
        new Response(JSON.stringify({ token: ['st', 'nuance', 'test', 'token'].join('_'), expires_at: 'x' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })) as unknown as FetchLike,
      registry: new AttemptRegistry({ clock, tokenTtlMs: 60_000 }),
      clock,
      anam: { available: true, mint: async () => ({ ok: true, token: FAKE_TOKEN }) },
      anamUsage: failing,
    });
    const auth = await bootstrap(app);

    const minted = await request(app)
      .post('/api/avatar/session-token')
      .set('Host', '127.0.0.1:3001')
      .set('Origin', LOCAL_ORIGINS[0])
      .set('Cookie', auth.cookie)
      .set('x-psc-csrf', auth.csrf)
      .send({});
    expect(minted.status).toBe(200);
    const attemptId = (minted.body as { attemptId: string }).attemptId;

    const stopped = await lifecycle(app, auth, attemptId, 'stop');
    expect(stopped.status).toBe(204);
  });

  it('releases the reservation and returns a generic 502 when the provider call throws', async () => {
    const app = harness({
      mint: async () => {
        throw new Error('provider transport failure with detail');
      },
    });
    const auth = await bootstrap(app);
    const reader = await signIn(app);

    const minted = await post(app, auth, {});
    expect(minted.status).toBe(502);
    expect(minted.body).toEqual({ error: 'provider-unavailable' });
    expect((await getUsage(app, reader)).body.daily.usedSeconds).toBe(0);
  });

  it('returns 503 when the release write itself fails after a provider error', async () => {
    const failingRelease: AnamUsageStore = {
      reserve: () => ({ ok: true }),
      release: () => {
        throw new Error('ledger-write-failed');
      },
      stop: () => undefined,
      read: () => ({
        daily: { usedSeconds: 150, limitSeconds: 900 },
        monthly: { usedSeconds: 150, limitSeconds: 2700 },
        sessionCapSeconds: 150,
      }),
      close: () => undefined,
    };
    const app = harness({
      usage: failingRelease,
      mint: async () => ({ ok: false, reason: 'provider-error', requestTimedOut: false }),
    });
    const auth = await bootstrap(app);

    const minted = await post(app, auth, {});
    expect(minted.status).toBe(503);
    expect(minted.body).toEqual({ error: 'unavailable' });
  });

  it('fails closed when the ledger read or reservation throws', async () => {
    const failing: AnamUsageStore = {
      reserve: () => {
        throw new Error('ledger-write-failed');
      },
      release: () => undefined,
      stop: () => undefined,
      read: () => {
        throw new Error('ledger-read-failed');
      },
      close: () => undefined,
    };
    let calls = 0;
    const app = harness({
      usage: failing,
      mint: async () => {
        calls += 1;
        return { ok: true, token: FAKE_TOKEN };
      },
    });
    const auth = await bootstrap(app);
    const reader = await signIn(app);

    const minted = await post(app, auth, {});
    expect(minted.status).toBe(503);
    expect(minted.body).toEqual({ error: 'unavailable' });
    expect(calls).toBe(0);

    const usage = await getUsage(app, reader);
    expect(usage.status).toBe(503);
    expect(usage.body).toEqual({ error: 'unavailable' });
    expect(usage.headers['cache-control']).toBe('no-store');
  });

  it('fails closed when the ledger write fails during stop', async () => {
    const failing: AnamUsageStore = {
      reserve: () => ({ ok: true }),
      release: () => {
        throw new Error('ledger-write-failed');
      },
      stop: () => {
        throw new Error('ledger-write-failed');
      },
      read: () => {
        throw new Error('ledger-read-failed');
      },
      close: () => undefined,
    };
    const app = harness({ usage: failing });
    const auth = await bootstrap(app);
    const minted = await post(app, auth, {});
    expect(minted.status).toBe(200);
    const attemptId = (minted.body as { attemptId: string }).attemptId;

    const stopped = await lifecycle(app, auth, attemptId, 'stop');
    expect(stopped.status).toBe(503);
    expect(stopped.body).toEqual({ error: 'unavailable' });
    expect(stopped.headers['cache-control']).toBe('no-store');
  });
});

describe('POST /api/anam/session-token when a signed-in account is required', () => {
  it('refuses a browser with no signed-in account before any provider contact', async () => {
    let mints = 0;
    const app = harness({
      requireSignIn: true,
      mint: async () => {
        mints += 1;
        return { ok: true, token: FAKE_TOKEN };
      },
    });
    const auth = await bootstrap(app);
    const res = await post(app, auth, {});
    expect(res.status).toBe(401);
    expect(mints).toBe(0);
    expect(JSON.stringify(res.body)).not.toContain(FAKE_TOKEN);
    expect(app.usage?.read(Date.UTC(2026, 11, 4, 0, 0, 1)).daily.usedSeconds ?? 0).toBe(0);
  });

  it('still mints for a signed-in account that started a browser session', async () => {
    const app = harness({ requireSignIn: true, capSeconds: 270 });
    const agent = await signIn(app);
    const boot = await agent.get('/api/avatar/bootstrap').set('Host', '127.0.0.1:3001');
    const csrf = String((boot.body as { csrfToken?: string }).csrfToken ?? '');
    const res = await agent
      .post('/api/anam/session-token')
      .set('Host', '127.0.0.1:3001')
      .set('Origin', LOCAL_ORIGINS[0])
      .set('x-psc-csrf', csrf)
      .send({});
    expect(res.status).toBe(200);
    expect(res.body.token).toBe(FAKE_TOKEN);
  });
});

describe('the temporary owner allowance on the routes', () => {
  const standard = { daily: { usedSeconds: 0, limitSeconds: 600 }, monthly: { usedSeconds: 0, limitSeconds: 1200 }, sessionCapSeconds: 150 };

  it('asks the allowance, with the signed-in account, instead of the standard limit', async () => {
    const asked: (string | null)[] = [];
    const app = harness({
      requireSignIn: true,
      dailyLimitSeconds: 0, // the standard limit would refuse every start
      allowance: {
        reserve: async (_attemptId, _at, email) => {
          asked.push(email);
          return { ok: true };
        },
        usage: (_at, email) => ({
          ...standard,
          daily: { usedSeconds: 0, limitSeconds: email === AUTH_EMAIL ? 1800 : 600 },
        }),
      },
    });
    const agent = await signIn(app);
    const csrf = await agent.get('/api/avatar/bootstrap').set('Host', '127.0.0.1:3001');
    const minted = await agent
      .post('/api/anam/session-token')
      .set('Host', '127.0.0.1:3001')
      .set('Origin', LOCAL_ORIGINS[0])
      .set('x-psc-csrf', String((csrf.body as { csrfToken?: string }).csrfToken ?? ''))
      .send({});
    expect(minted.status).toBe(200);
    expect(asked).toEqual([AUTH_EMAIL]);
    const usage = await getUsage(app, agent);
    expect(usage.body.daily.limitSeconds).toBe(1800);
  });

  it('refuses with the usual answer, contacting no provider, when the allowance says no', async () => {
    let mints = 0;
    const app = harness({
      mint: async () => {
        mints += 1;
        return { ok: true, token: FAKE_TOKEN };
      },
      allowance: { reserve: async () => ({ ok: false, reason: 'usage-limit' }), usage: () => standard },
    });
    const res = await post(app, await bootstrap(app), {});
    expect(res.status).toBe(429);
    expect(res.body).toEqual({ error: 'usage-limit' });
    expect(mints).toBe(0);
  });
});
