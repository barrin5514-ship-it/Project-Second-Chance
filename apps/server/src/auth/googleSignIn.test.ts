import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  HOST,
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  GOOGLE_REDIRECT_URI,
  authCookieId,
  callbackPath,
  createGoogleHarness,
  readAuthorization,
  type GoogleHarness,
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

describe('Google sign-in — start and happy path', () => {
  it('answers 404 for all Google routes when configuration is absent, while password auth keeps working', async () => {
    const { app } = await harness({ google: false });
    const agent = request.agent(app);
    for (const path of [
      '/api/auth/google/status',
      '/api/auth/google/start',
      '/api/auth/google/callback?code=x&state=y',
    ]) {
      const response = await agent.get(path).set('Host', HOST);
      expect(response.status, path).toBe(404);
      expect(response.headers['cache-control'], path).toBe('no-store');
    }
    const csrf = await agent.get('/api/auth/csrf').set('Host', HOST);
    expect(csrf.status).toBe(200);
  });

  it('reports enabled as a boolean only', async () => {
    const { app } = await harness();
    const response = await request(app).get('/api/auth/google/status').set('Host', HOST);
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).toEqual({ enabled: true });
    expect(JSON.stringify(response.body)).not.toContain(GOOGLE_CLIENT_SECRET);
    expect(JSON.stringify(response.headers)).not.toContain(GOOGLE_CLIENT_SECRET);
  });

  it('starts an authorization-code flow with PKCE S256, state, nonce and the fixed redirect URI', async () => {
    const { app, issuer } = await harness();
    const agent = request.agent(app);
    const response = await agent.get('/api/auth/google/start').set('Host', HOST);
    expect(response.status).toBe(302);
    expect(response.headers['cache-control']).toBe('no-store');

    const authorization = readAuthorization(response.headers.location);
    expect(authorization.location.origin).toBe(issuer.baseUrl);
    expect(authorization.location.pathname).toBe('/authorize');
    expect(authorization.location.searchParams.get('response_type')).toBe('code');
    expect(authorization.location.searchParams.get('scope')).toBe('openid email');
    expect(authorization.location.searchParams.get('redirect_uri')).toBe(GOOGLE_REDIRECT_URI);
    expect(authorization.location.searchParams.get('client_id')).toBe(GOOGLE_CLIENT_ID);
    expect(authorization.codeChallengeMethod).toBe('S256');
    expect(authorization.codeChallenge).toMatch(/^[A-Za-z0-9_-]{43,128}$/);
    expect(authorization.state.length).toBeGreaterThanOrEqual(16);
    expect(authorization.nonce.length).toBeGreaterThanOrEqual(16);
    expect(authorization.location.searchParams.get('prompt')).toBeNull();
    expect(authorization.location.searchParams.get('max_age')).toBeNull();
    expect(JSON.stringify(response.headers)).not.toContain(GOOGLE_CLIENT_SECRET);
  });

  it('creates one passwordless account and identity, regenerates the session, issues a fresh CSRF token and redirects to /dashboard', async () => {
    const { app, auth, issuer } = await harness();
    const agent = request.agent(app);
    const start = await agent.get('/api/auth/google/start').set('Host', HOST);
    const authorization = readAuthorization(start.headers.location);
    const before = authCookieId(start);
    expect(before).not.toBeNull();

    const callback = await agent
      .get(callbackPath(issuer, authorization, { sub: 'google-subject-1', email: 'Person@Example.TEST' }))
      .set('Host', HOST);
    expect(callback.status).toBe(302);
    expect(callback.headers.location).toBe('/dashboard');
    expect(callback.headers['cache-control']).toBe('no-store');

    const after = authCookieId(callback);
    expect(after).not.toBeNull();
    expect(after).not.toBe(before);

    const me = await agent.get('/api/auth/me').set('Host', HOST);
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({
      user: { email: 'person@example.test', passwordSet: false },
    });

    const account = auth.accountStore.findByEmail('person@example.test');
    expect(account?.passwordSet).toBe(false);
    expect(account?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(account?.passwordHash).not.toContain('person@example.test');
    const identity = auth.accountStore.findIdentity('google', 'google-subject-1');
    expect(identity?.userId).toBe(account?.id);
    expect(identity?.emailAtLink).toBe('person@example.test');
    const identityRows = auth.accountStore.db
      .prepare('SELECT COUNT(*) AS n FROM account_identities')
      .get() as { n: number };
    expect(identityRows.n).toBe(1);

    // A fresh CSRF token issued after regeneration works for a mutation.
    const csrf = await agent.get('/api/auth/csrf').set('Host', HOST);
    const token = (csrf.body as { csrfToken: string }).csrfToken;
    const logout = await agent
      .post('/api/auth/logout')
      .set('Host', HOST)
      .set('Origin', 'http://127.0.0.1:5173')
      .set('x-csrf-token', token)
      .send({});
    expect(logout.status).toBe(204);
    expect((await agent.get('/api/auth/me').set('Host', HOST)).status).toBe(401);
  });

  it('ignores any returnTo parameter and redirects only to /dashboard', async () => {
    const { app, issuer } = await harness();
    const agent = request.agent(app);
    const start = await agent
      .get('/api/auth/google/start?returnTo=https://example.test/steal')
      .set('Host', HOST);
    const authorization = readAuthorization(start.headers.location);
    const callback = await agent
      .get(callbackPath(issuer, authorization))
      .query({ returnTo: 'https://example.test/steal' })
      .set('Host', HOST);
    expect(callback.status).toBe(302);
    expect(callback.headers.location).toBe('/dashboard');
  });
});
