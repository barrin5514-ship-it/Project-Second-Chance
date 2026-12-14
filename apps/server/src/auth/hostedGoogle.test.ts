// Hosted Google sign-in: exact public-origin redirect URI and allow-listed
// verified emails only. Uses the local synthetic OIDC issuer; no Google call.
import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Express } from 'express';
import { createApp } from '../app';
import { AttemptRegistry } from '../avatar/attemptRegistry';
import { createAuth, type AuthDependencies } from '../auth/auth';
import { createHostedAccessPolicy } from '../security/accessPolicy';
import { FakeOidcIssuer } from './testSupport/fakeOidcIssuer';
import { callbackPath, readAuthorization } from './testSupport/googleTestHarness';

const PUBLIC_ORIGIN = 'https://psc-demo.onrender.com';
const PUBLIC_HOST = 'psc-demo.onrender.com';
const GOOGLE_CLIENT_ID = 'synthetic-hosted-google-client-id.apps.googleusercontent.com';
const GOOGLE_CLIENT_SECRET = 'synthetic-hosted-google-client-secret';
const REDIRECT_URI = `${PUBLIC_ORIGIN}/api/auth/google/callback`;
const SESSION_SECRET = 'synthetic-hosted-google-session-secret-32-bytes';

interface HostedGoogleHarness {
  readonly app: Express;
  readonly auth: AuthDependencies;
  readonly issuer: FakeOidcIssuer;
  close(): Promise<void>;
}

const harnesses: HostedGoogleHarness[] = [];
afterEach(async () => {
  for (const value of harnesses.splice(0)) await value.close();
});

async function makeHostedGoogle(options: {
  allowedEmails: Iterable<string>;
  loginPerIp?: number;
}): Promise<HostedGoogleHarness> {
  const issuer = await FakeOidcIssuer.start({
    clientId: GOOGLE_CLIENT_ID,
    clientSecret: GOOGLE_CLIENT_SECRET,
  });
  const dir = mkdtempSync(join(tmpdir(), 'psc-hosted-google-'));
  const accessPolicy = createHostedAccessPolicy(PUBLIC_ORIGIN);
  const auth = createAuth({
    databasePath: join(dir, 'auth.sqlite'),
    sessionSecret: SESSION_SECRET,
    accessPolicy,
    rateLimit: {
      windowMs: 60_000,
      loginPerIp: options.loginPerIp ?? 1_000,
      loginPerEmail: 1_000,
      registerPerIp: 1_000,
    },
    google: {
      settings: {
        clientId: GOOGLE_CLIENT_ID,
        clientSecret: GOOGLE_CLIENT_SECRET,
        redirectUri: REDIRECT_URI,
      },
      issuer: new URL(issuer.baseUrl),
      fetchImpl: globalThis.fetch,
      allowInsecureRequests: true,
      allowedEmails: new Set(options.allowedEmails),
    },
  } as Parameters<typeof createAuth>[0]);
  const app = createApp({
    hasApiKey: false,
    readApiKey: () => null,
    fetchImpl: (async () => {
      throw new Error('provider must not be called by hosted Google tests');
    }) as never,
    registry: new AttemptRegistry({ clock: { now: () => Date.now() }, tokenTtlMs: 60_000 }),
    clock: { now: () => Date.now() },
    auth,
    accessPolicy,
  } as Parameters<typeof createApp>[0]);
  const created: HostedGoogleHarness = {
    app,
    auth,
    issuer,
    async close() {
      try {
        auth.close();
      } catch {
        // already closed
      }
      await issuer.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
  harnesses.push(created);
  return created;
}

function cookieFrom(response: { headers: Record<string, unknown> }, name: string): string {
  const raw = response.headers['set-cookie'];
  const list = Array.isArray(raw) ? raw : raw === undefined ? [] : [raw];
  const entry = list.find((value) => String(value).startsWith(`${name}=`));
  return entry === undefined ? '' : String(entry).split(';')[0] ?? '';
}

async function begin(harness: HostedGoogleHarness): Promise<{
  response: request.Response;
  cookie: string;
  authorization: ReturnType<typeof readAuthorization>;
}> {
  const response = await request(harness.app)
    .get('/api/auth/google/start')
    .set('Host', PUBLIC_HOST)
    .set('X-Forwarded-Proto', 'https');
  expect(response.status).toBe(302);
  return {
    response,
    cookie: cookieFrom(response, 'psc_auth_sid'),
    authorization: readAuthorization(response.headers.location),
  };
}

describe('hosted Google sign-in', () => {
  it('uses the exact hosted redirect URI and keeps state, nonce and PKCE', async () => {
    const harness = await makeHostedGoogle({ allowedEmails: ['owner@example.test'] });
    const start = await begin(harness);
    const { authorization, response } = start;
    expect(response.headers['cache-control']).toBe('no-store');
    expect(authorization.location.origin).toBe(harness.issuer.baseUrl);
    expect(authorization.location.searchParams.get('redirect_uri')).toBe(REDIRECT_URI);
    expect(authorization.location.searchParams.get('client_id')).toBe(GOOGLE_CLIENT_ID);
    expect(authorization.location.searchParams.get('response_type')).toBe('code');
    expect(authorization.location.searchParams.get('scope')).toBe('openid email');
    expect(authorization.codeChallengeMethod).toBe('S256');
    expect(authorization.state.length).toBeGreaterThanOrEqual(16);
    expect(authorization.nonce.length).toBeGreaterThanOrEqual(16);
    expect(JSON.stringify(response.headers)).not.toContain(GOOGLE_CLIENT_SECRET);
    expect(start.cookie).toContain('psc_auth_sid=');
  });

  it('admits a verified allow-listed email case-insensitively and creates one account', async () => {
    const harness = await makeHostedGoogle({ allowedEmails: ['owner@example.test'] });
    const start = await begin(harness);
    const code = harness.issuer.issueCode({
      nonce: start.authorization.nonce,
      sub: 'hosted-owner-subject',
      email: 'Owner@Example.TEST',
    });
    const callback = await request(harness.app)
      .get(
        `/api/auth/google/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(start.authorization.state)}`,
      )
      .set('Host', PUBLIC_HOST)
      .set('X-Forwarded-Proto', 'https')
      .set('Cookie', start.cookie);
    expect(callback.status).toBe(302);
    expect(callback.headers.location).toBe('/dashboard');
    expect(callback.headers['cache-control']).toBe('no-store');
    expect(harness.auth.accountStore.findByEmail('owner@example.test')).not.toBeNull();
    const identity = harness.auth.accountStore.findIdentity('google', 'hosted-owner-subject');
    expect(identity).not.toBeNull();
    const authCookie = cookieFrom(callback, 'psc_auth_sid');
    expect(authCookie).toContain('psc_auth_sid=');
    expect(String(callback.headers['set-cookie'])).toMatch(/Secure/i);
    const me = await request(harness.app)
      .get('/api/auth/me')
      .set('Host', PUBLIC_HOST)
      .set('Cookie', authCookie);
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({ user: { email: 'owner@example.test' } });
  });

  it('refuses a verified email not on the allow-list with the existing failed outcome and creates no account', async () => {
    const harness = await makeHostedGoogle({ allowedEmails: ['owner@example.test'] });
    const start = await begin(harness);
    const code = harness.issuer.issueCode({
      nonce: start.authorization.nonce,
      sub: 'hosted-other-subject',
      email: 'not-allowed@example.test',
    });
    const callback = await request(harness.app)
      .get(
        `/api/auth/google/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(start.authorization.state)}`,
      )
      .set('Host', PUBLIC_HOST)
      .set('X-Forwarded-Proto', 'https')
      .set('Cookie', start.cookie);
    expect(callback.status).toBe(302);
    expect(callback.headers.location).toBe('/account?google=failed');
    expect(harness.auth.accountStore.findByEmail('not-allowed@example.test')).toBeNull();
    expect(harness.auth.accountStore.findIdentity('google', 'hosted-other-subject')).toBeNull();
    const counts = harness.auth.accountStore.db
      .prepare('SELECT (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM account_identities) AS identities')
      .get() as { users: number; identities: number };
    expect(counts).toEqual({ users: 0, identities: 0 });
    const me = await request(harness.app)
      .get('/api/auth/me')
      .set('Host', PUBLIC_HOST)
      .set('Cookie', cookieFrom(callback, 'psc_auth_sid'));
    expect(me.status).toBe(401);
  });

  it('refuses everyone when the hosted allow-list is empty', async () => {
    const harness = await makeHostedGoogle({ allowedEmails: [] });
    const start = await begin(harness);
    const callback = await request(harness.app)
      .get(callbackPath(harness.issuer, start.authorization, { email: 'owner@example.test' }))
      .set('Host', PUBLIC_HOST)
      .set('X-Forwarded-Proto', 'https')
      .set('Cookie', start.cookie);
    expect(callback.status).toBe(302);
    expect(callback.headers.location).toBe('/account?google=failed');
    const users = harness.auth.accountStore.db.prepare('SELECT COUNT(*) AS n FROM users').get() as {
      n: number;
    };
    expect(users.n).toBe(0);
  });

  it('still refuses an unverified email even when it is on the allow-list', async () => {
    const harness = await makeHostedGoogle({ allowedEmails: ['owner@example.test'] });
    const start = await begin(harness);
    const code = harness.issuer.issueCode({
      nonce: start.authorization.nonce,
      sub: 'hosted-unverified-subject',
      email: 'owner@example.test',
      emailVerified: false,
    });
    const callback = await request(harness.app)
      .get(
        `/api/auth/google/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(start.authorization.state)}`,
      )
      .set('Host', PUBLIC_HOST)
      .set('X-Forwarded-Proto', 'https')
      .set('Cookie', start.cookie);
    expect(callback.status).toBe(302);
    expect(callback.headers.location).toBe('/account?google=failed');
    expect(harness.auth.accountStore.findByEmail('owner@example.test')).toBeNull();
  });

  it('keeps rate limiting on the Google start route in hosted mode', async () => {
    const harness = await makeHostedGoogle({ allowedEmails: ['owner@example.test'], loginPerIp: 1 });
    expect(
      (
        await request(harness.app)
          .get('/api/auth/google/start')
          .set('Host', PUBLIC_HOST)
          .set('X-Forwarded-Proto', 'https')
      ).status,
    ).toBe(302);
    const limited = await request(harness.app)
      .get('/api/auth/google/start')
      .set('Host', PUBLIC_HOST)
      .set('X-Forwarded-Proto', 'https');
    expect(limited.status).toBe(429);
    expect(limited.body).toEqual({ error: 'rate-limited' });
    expect(limited.headers['cache-control']).toBe('no-store');
    expect(limited.headers['retry-after']).toBeDefined();
  });
});
