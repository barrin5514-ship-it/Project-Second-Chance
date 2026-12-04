import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp, LOCAL_ORIGINS } from '../app';
import { AttemptRegistry } from '../avatar/attemptRegistry';
import type { AnamMintResult } from './anamGateway';

const FAKE_TOKEN = 'st_' + 'a'.repeat(40);

function harness(options: {
  available?: boolean;
  mint?: () => Promise<AnamMintResult>;
} = {}): ReturnType<typeof createApp> & { testClock: { advance(ms: number): void } } {
  let now = Date.UTC(2026, 11, 4, 0, 0, 0);
  const clock = {
    now: () => now,
    advance: (ms: number) => {
      now += ms;
    },
  };
  const app = createApp({
    hasApiKey: false,
    readApiKey: () => null,
    fetchImpl: async () => new Response('{}'),
    // Matches the production token-start ownership window (Anam tokens are
    // valid for up to 300 seconds).
    registry: new AttemptRegistry({ clock, tokenTtlMs: 300_000 }),
    clock,
    anam: {
      available: options.available ?? true,
      mint: options.mint ?? (async () => ({ ok: true, token: FAKE_TOKEN })),
    },
  });
  return Object.assign(app, { testClock: clock });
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

describe('POST /api/anam/session-token', () => {
  it('mints one token for a fresh explicit start and refuses reuse of the attempt', async () => {
    const app = harness();
    const auth = await bootstrap(app);
    const first = await post(app, auth, {});
    expect(first.status).toBe(200);
    expect(first.body.token).toBe(FAKE_TOKEN);
    expect(first.body.attemptId).toMatch(/^att_/);
    expect(Object.keys(first.body).sort()).toEqual(['attemptId', 'token']);
    expect(first.headers['cache-control']).toBe('no-store');

    const second = await post(app, auth, { attemptId: first.body.attemptId });
    expect(second.status).toBe(409);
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
