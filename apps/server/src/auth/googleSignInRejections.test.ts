import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import {
  HOST,
  callbackPath,
  createGoogleHarness,
  readAuthorization,
  type GoogleHarness,
  type StartedAuthorization,
} from './testSupport/googleTestHarness';

const harnesses: GoogleHarness[] = [];

async function harness(options: Parameters<typeof createGoogleHarness>[0] = {}): Promise<GoogleHarness> {
  const created = await createGoogleHarness(options);
  harnesses.push(created);
  return created;
}

afterEach(async () => {
  for (const current of harnesses.splice(0)) await current.close();
});

async function begin(app: Express): Promise<{
  agent: ReturnType<typeof request.agent>;
  authorization: StartedAuthorization;
}> {
  const agent = request.agent(app);
  const response = await agent.get('/api/auth/google/start').set('Host', HOST);
  expect(response.status).toBe(302);
  return { agent, authorization: readAuthorization(response.headers.location) };
}

async function expectGenericRefusal(
  agent: ReturnType<typeof request.agent>,
  path: string,
  outcome = 'failed',
): Promise<void> {
  const response = await agent.get(path).set('Host', HOST);
  expect(response.status).toBe(302);
  expect(response.headers['cache-control']).toBe('no-store');
  expect(response.headers.location).toBe(`/account?google=${outcome}`);
  // A refused callback may still carry the anonymous session cookie that held
  // the consumed state, but it must never authenticate the person.
  expect((await agent.get('/api/auth/me').set('Host', HOST)).status).toBe(401);
}

describe('Google sign-in — callback refusals', () => {
  it('refuses a missing state', async () => {
    const { app, issuer } = await harness();
    const { agent, authorization } = await begin(app);
    const code = issuer.issueCode({ nonce: authorization.nonce });
    await expectGenericRefusal(agent, `/api/auth/google/callback?code=${code}`);
  });

  it('refuses a mismatched state without cancelling the honest pending state', async () => {
    const { app, issuer } = await harness();
    const { agent, authorization } = await begin(app);
    await expectGenericRefusal(
      agent,
      callbackPath(issuer, authorization, {}, 'wrong-state-value'),
    );
    // The real state was not consumed by the forged attempt and still works.
    const callback = await agent.get(callbackPath(issuer, authorization)).set('Host', HOST);
    expect(callback.status).toBe(302);
    expect(callback.headers.location).toBe('/dashboard');
  });

  it('refuses a reused state', async () => {
    const { app, issuer } = await harness();
    const { agent, authorization } = await begin(app);
    const path = callbackPath(issuer, authorization);
    expect((await agent.get(path).set('Host', HOST)).headers.location).toBe('/dashboard');
    expect((await agent.get('/api/auth/me').set('Host', HOST)).status).toBe(200);
    const replay = await agent.get(path).set('Host', HOST);
    expect(replay.status).toBe(302);
    expect(replay.headers.location).toBe('/account?google=failed');
    // The first sign-in remains valid; the replay does not create a session.
    expect((await agent.get('/api/auth/me').set('Host', HOST)).status).toBe(200);
  });

  it('refuses a state older than ten minutes', async () => {
    const { app, issuer, clock } = await harness();
    const { agent, authorization } = await begin(app);
    clock.now += 10 * 60 * 1000 + 1;
    await expectGenericRefusal(agent, callbackPath(issuer, authorization));
  });

  it.each([
    ['wrong nonce', { nonce: 'a-different-nonce-value' }],
    ['wrong audience', { aud: 'someone-else.apps.googleusercontent.com' }],
    ['wrong issuer', { iss: 'https://issuer.example.test' }],
    ['expired token', { expiresIn: -60 }],
    ['unsigned token', { alg: 'none' as const }],
    ['unverified email', { emailVerified: false }],
    ['missing email', { omitEmail: true }],
  ])('refuses an ID token with %s', async (_label, token) => {
    const { app, issuer } = await harness();
    const { agent, authorization } = await begin(app);
    await expectGenericRefusal(agent, callbackPath(issuer, authorization, token));
  });

  it('refuses an ID token whose RS256 signature does not verify against the JWKS', async () => {
    const { app, issuer, auth } = await harness();
    const { agent, authorization } = await begin(app);
    await expectGenericRefusal(
      agent,
      callbackPath(issuer, authorization, { corruptSignature: true }),
    );
    expect(auth.accountStore.findByEmail('google-user@example.test')).toBeNull();
    expect(auth.accountStore.findIdentity('google', 'google-subject-1')).toBeNull();
    const userRows = auth.accountStore.db.prepare('SELECT COUNT(*) AS n FROM users').get() as {
      n: number;
    };
    expect(userRows.n).toBe(0);
  });

  it('shows the cancelled outcome for error=access_denied', async () => {
    const { app } = await harness();
    const { agent, authorization } = await begin(app);
    const response = await agent
      .get(`/api/auth/google/callback?error=access_denied&state=${encodeURIComponent(authorization.state)}`)
      .set('Host', HOST);
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/account?google=cancelled');
    expect((await agent.get('/api/auth/me').set('Host', HOST)).status).toBe(401);
  });

  it('refuses a callback with no code', async () => {
    const { app } = await harness();
    const { agent, authorization } = await begin(app);
    const response = await agent
      .get(`/api/auth/google/callback?state=${encodeURIComponent(authorization.state)}`)
      .set('Host', HOST);
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/account?google=failed');
  });

  it('refuses a token-endpoint error without creating a session', async () => {
    const { app, issuer } = await harness();
    const { agent, authorization } = await begin(app);
    issuer.failTokenEndpoint('invalid_grant');
    await expectGenericRefusal(agent, callbackPath(issuer, authorization));
  });
});

describe('Google sign-in — host, methods and rate limiting', () => {
  it('rejects a non-loopback Host on every Google route', async () => {
    const { app } = await harness();
    const agent = request.agent(app);
    for (const path of [
      '/api/auth/google/status',
      '/api/auth/google/start',
      '/api/auth/google/callback?code=x&state=y',
    ]) {
      const response = await agent.get(path).set('Host', 'evil.example');
      expect(response.status, path).toBe(403);
      expect(response.headers['cache-control'], path).toBe('no-store');
    }
  });

  it('answers 405 for non-GET methods on the Google routes', async () => {
    const { app } = await harness();
    for (const path of [
      '/api/auth/google/status',
      '/api/auth/google/start',
      '/api/auth/google/callback',
    ]) {
      const response = await request(app).post(path).set('Host', HOST).send({});
      expect(response.status, path).toBe(405);
      expect(response.headers['cache-control'], path).toBe('no-store');
    }
  });

  it('uses the same per-IP login rate limit as password sign-in', async () => {
    const { app } = await harness({ loginPerIp: 2 });
    const agent = request.agent(app);
    expect((await agent.get('/api/auth/google/start').set('Host', HOST)).status).toBe(302);
    expect((await agent.get('/api/auth/google/start').set('Host', HOST)).status).toBe(302);
    const limited = await agent.get('/api/auth/google/start').set('Host', HOST);
    expect(limited.status).toBe(429);
    expect(limited.body).toEqual({ error: 'rate-limited' });
    expect(limited.headers['cache-control']).toBe('no-store');
    expect(limited.headers['retry-after']).toBeDefined();
  });
});
