// Hosted cost/access protection: password registration/login/reauthentication are
// off and the live Myra token route requires an allow-listed signed-in account.
// Synthetic data only.
import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Express } from 'express';
import { createApp } from '../app';
import { createAccountRouter } from '../account/accountRoutes';
import { AttemptRegistry } from '../avatar/attemptRegistry';
import { createAuth, type AuthDependencies } from '../auth/auth';
import { hashPassword } from '../auth/password';
import { createHostedAccessPolicy } from '../security/accessPolicy';
import { FakeOidcIssuer } from '../auth/testSupport/fakeOidcIssuer';

const PUBLIC_ORIGIN = 'https://psc-demo.onrender.com';
const PUBLIC_HOST = 'psc-demo.onrender.com';
const SESSION_SECRET = 'synthetic-hosted-protection-secret-32-bytes-minimum';
const PASSWORD = 'correct horse battery staple';
const FAKE_TOKEN = 'st_' + 'b'.repeat(40);
const GOOGLE_CLIENT_ID = 'synthetic-hosted-protection-client-id.apps.googleusercontent.com';
const GOOGLE_CLIENT_SECRET = 'synthetic-hosted-protection-client-secret';

const dirs: string[] = [];
const auths: AuthDependencies[] = [];
const issuers: FakeOidcIssuer[] = [];

afterEach(async () => {
  for (const auth of auths.splice(0)) {
    try {
      auth.close();
    } catch {
      // already closed
    }
  }
  for (const issuer of issuers.splice(0)) {
    try {
      await issuer.close();
    } catch {
      // already closed
    }
  }
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'psc-hosted-protection-'));
  dirs.push(dir);
  return dir;
}

async function makeHostedApp(options: {
  allow?: (email: string) => boolean;
  withAnam?: boolean;
  googleAllowedEmails?: string[];
} = {}): Promise<{
  app: Express;
  auth: AuthDependencies;
  mint: ReturnType<typeof vi.fn>;
  issuer: FakeOidcIssuer;
}> {
  const dir = tempDir();
  const accessPolicy = createHostedAccessPolicy(PUBLIC_ORIGIN);
  const issuer = await FakeOidcIssuer.start({
    clientId: GOOGLE_CLIENT_ID,
    clientSecret: GOOGLE_CLIENT_SECRET,
  });
  issuers.push(issuer);
  const auth = createAuth({
    databasePath: join(dir, 'auth.sqlite'),
    sessionSecret: SESSION_SECRET,
    accessPolicy,
    rateLimit: {
      windowMs: 60_000,
      loginPerEmail: 1_000,
      loginPerIp: 1_000,
      registerPerIp: 1_000,
    },
    google: {
      settings: {
        clientId: GOOGLE_CLIENT_ID,
        clientSecret: GOOGLE_CLIENT_SECRET,
        redirectUri: `${PUBLIC_ORIGIN}/api/auth/google/callback`,
      },
      issuer: new URL(issuer.baseUrl),
      fetchImpl: globalThis.fetch,
      allowInsecureRequests: true,
      allowedEmails: new Set(options.googleAllowedEmails ?? []),
    },
  } as Parameters<typeof createAuth>[0]);
  auths.push(auth);
  const accountRouter = createAccountRouter({
    auth,
    deletion: {
      requestDeletion: () => {
        throw new Error('account deletion must not be called by hosted protection tests');
      },
    },
    findAccount: (ownerId) => auth.accountStore.findById(ownerId),
  });
  const clock = { now: () => Date.now() };
  const mint = vi.fn(async () => ({ ok: true as const, token: FAKE_TOKEN }));
  const app = createApp({
    hasApiKey: false,
    readApiKey: () => null,
    fetchImpl: (async () => {
      throw new Error('provider must not be called by hosted protection tests');
    }) as never,
    registry: new AttemptRegistry({ clock, tokenTtlMs: 300_000 }),
    clock,
    auth,
    accessPolicy,
    accountLifecycle: { router: accountRouter },
    ...(options.withAnam === true
      ? {
          anam: {
            available: true,
            requireSignIn: true,
            isAccountAllowed: (user: Express.User) =>
              options.allow === undefined ? false : options.allow(user.email),
            mint,
          },
        }
      : {}),
  } as Parameters<typeof createApp>[0]);
  return { app, auth, mint, issuer };
}

function cookieFrom(response: { headers: Record<string, unknown> }, name: string): string {
  const raw = response.headers['set-cookie'];
  const list = Array.isArray(raw) ? raw : raw === undefined ? [] : [raw];
  const entry = list.find((value) => String(value).startsWith(`${name}=`));
  return entry === undefined ? '' : String(entry).split(';')[0] ?? '';
}

async function csrfBootstrap(app: Express): Promise<{ cookie: string; csrf: string }> {
  const response = await request(app)
    .get('/api/auth/csrf')
    .set('Host', PUBLIC_HOST)
    .set('X-Forwarded-Proto', 'https');
  expect(response.status).toBe(200);
  return {
    cookie: cookieFrom(response, 'psc_auth_sid'),
    csrf: (response.body as { csrfToken?: string }).csrfToken ?? '',
  };
}

async function googleLogin(
  app: Express,
  issuer: FakeOidcIssuer,
  email: string,
  sub: string,
): Promise<string> {
  const start = await request(app)
    .get('/api/auth/google/start')
    .set('Host', PUBLIC_HOST)
    .set('X-Forwarded-Proto', 'https');
  expect(start.status).toBe(302);
  const location = new URL(String(start.headers.location));
  const state = location.searchParams.get('state') ?? '';
  const nonce = location.searchParams.get('nonce') ?? '';
  const code = issuer.issueCode({ nonce, sub, email });
  const callback = await request(app)
    .get(`/api/auth/google/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`)
    .set('Host', PUBLIC_HOST)
    .set('X-Forwarded-Proto', 'https')
    .set('Cookie', cookieFrom(start, 'psc_auth_sid'));
  expect(callback.status).toBe(302);
  expect(callback.headers.location).toBe('/dashboard');
  const authCookie = cookieFrom(callback, 'psc_auth_sid');
  expect(authCookie).toContain('psc_auth_sid=');
  return authCookie;
}

async function avatarBootstrap(app: Express): Promise<{ cookie: string; csrf: string }> {
  const response = await request(app)
    .get('/api/avatar/bootstrap')
    .set('Host', PUBLIC_HOST)
    .set('Origin', PUBLIC_ORIGIN)
    .set('X-Forwarded-Proto', 'https');
  expect(response.status).toBe(200);
  return {
    cookie: cookieFrom(response, 'psc_sid'),
    csrf: (response.body as { csrfToken?: string }).csrfToken ?? '',
  };
}

describe('hosted password registration', () => {
  it('is disabled in hosted mode and creates no account', async () => {
    const { app, auth } = await makeHostedApp();
    const boot = await csrfBootstrap(app);
    const response = await request(app)
      .post('/api/auth/register')
      .set('Host', PUBLIC_HOST)
      .set('Origin', PUBLIC_ORIGIN)
      .set('X-Forwarded-Proto', 'https')
      .set('Cookie', boot.cookie)
      .set('x-csrf-token', boot.csrf)
      .send({ email: 'new-account@example.test', password: PASSWORD });
    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: 'forbidden' });
    expect(response.headers['cache-control']).toBe('no-store');
    expect(auth.accountStore.findByEmail('new-account@example.test')).toBeNull();
    const users = auth.accountStore.db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number };
    expect(users.n).toBe(0);
  });
});

describe('hosted password sign-in', () => {
  it('refuses password login for every account, including one outside the allow-list, and leaves no session', async () => {
    const { app, auth } = await makeHostedApp({
      googleAllowedEmails: ['owner@example.test'],
    });
    const passwordHash = await hashPassword(PASSWORD);
    auth.accountStore.create({ email: 'outsider@example.test', passwordHash });
    auth.accountStore.create({ email: 'owner@example.test', passwordHash });

    for (const email of ['outsider@example.test', 'owner@example.test']) {
      const boot = await csrfBootstrap(app);
      const response = await request(app)
        .post('/api/auth/login')
        .set('Host', PUBLIC_HOST)
        .set('Origin', PUBLIC_ORIGIN)
        .set('X-Forwarded-Proto', 'https')
        .set('Cookie', boot.cookie)
        .set('x-csrf-token', boot.csrf)
        .send({ email, password: PASSWORD });
      expect(response.status, email).toBe(403);
      expect(response.body, email).toEqual({ error: 'forbidden' });
      expect(response.headers['cache-control'], email).toBe('no-store');

      const me = await request(app)
        .get('/api/auth/me')
        .set('Host', PUBLIC_HOST)
        .set('X-Forwarded-Proto', 'https')
        .set('Cookie', boot.cookie);
      expect(me.status, email).toBe(401);

      const sessions = auth.accountStore.db
        .prepare('SELECT sess FROM auth_sessions')
        .all() as Array<{ sess: string }>;
      expect(
        sessions.some((row) => (JSON.parse(row.sess) as { passport?: { user?: unknown } }).passport?.user !== undefined),
        email,
      ).toBe(false);
    }
  });

  it('refuses hosted password login even when the submitted fields are invalid', async () => {
    const { app } = await makeHostedApp();
    const boot = await csrfBootstrap(app);
    const response = await request(app)
      .post('/api/auth/login')
      .set('Host', PUBLIC_HOST)
      .set('Origin', PUBLIC_ORIGIN)
      .set('X-Forwarded-Proto', 'https')
      .set('Cookie', boot.cookie)
      .set('x-csrf-token', boot.csrf)
      .send({ email: '', password: '' });
    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: 'forbidden' });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('refuses hosted password reauthentication', async () => {
    const { app } = await makeHostedApp();
    const boot = await csrfBootstrap(app);
    const response = await request(app)
      .post('/api/auth/reauthenticate')
      .set('Host', PUBLIC_HOST)
      .set('Origin', PUBLIC_ORIGIN)
      .set('X-Forwarded-Proto', 'https')
      .set('Cookie', boot.cookie)
      .set('x-csrf-token', boot.csrf)
      .send({ password: PASSWORD });
    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: 'forbidden' });
    expect(response.headers['cache-control']).toBe('no-store');
  });
});

describe('hosted live Myra token allow-list', () => {
  it('requires an allow-listed signed-in account before any reservation or mint', async () => {
    const { app, issuer, mint } = await makeHostedApp({
      withAnam: true,
      allow: (email) => email.toLowerCase() === 'owner@example.test',
      googleAllowedEmails: ['owner@example.test', 'other@example.test'],
    });

    const avatar = await avatarBootstrap(app);
    const ownerAuth = await googleLogin(app, issuer, 'owner@example.test', 'hosted-protection-owner');
    const allowed = await request(app)
      .post('/api/anam/session-token')
      .set('Host', PUBLIC_HOST)
      .set('Origin', PUBLIC_ORIGIN)
      .set('X-Forwarded-Proto', 'https')
      .set('Cookie', `${avatar.cookie}; ${ownerAuth}`)
      .set('x-psc-csrf', avatar.csrf)
      .send({});
    expect(allowed.status).toBe(200);
    expect((allowed.body as { token?: string }).token).toBe(FAKE_TOKEN);
    expect(mint).toHaveBeenCalledTimes(1);

    const otherAuth = await googleLogin(app, issuer, 'other@example.test', 'hosted-protection-other');
    const otherAvatar = await avatarBootstrap(app);
    const denied = await request(app)
      .post('/api/anam/session-token')
      .set('Host', PUBLIC_HOST)
      .set('Origin', PUBLIC_ORIGIN)
      .set('X-Forwarded-Proto', 'https')
      .set('Cookie', `${otherAvatar.cookie}; ${otherAuth}`)
      .set('x-psc-csrf', otherAvatar.csrf)
      .send({});
    expect(denied.status).toBe(403);
    expect(denied.body).toEqual({ error: 'forbidden' });
    expect(denied.headers['cache-control']).toBe('no-store');
    expect(mint).toHaveBeenCalledTimes(1);
  });
});
