// Hosted cost/access protection: password registration is off and the live
// Myra token route requires an allow-listed signed-in account. Synthetic data.
import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Express } from 'express';
import { createApp } from '../app';
import { AttemptRegistry } from '../avatar/attemptRegistry';
import { createAuth, type AuthDependencies } from '../auth/auth';
import { hashPassword } from '../auth/password';
import { createHostedAccessPolicy } from '../security/accessPolicy';

const PUBLIC_ORIGIN = 'https://psc-demo.onrender.com';
const PUBLIC_HOST = 'psc-demo.onrender.com';
const SESSION_SECRET = 'synthetic-hosted-protection-secret-32-bytes-minimum';
const PASSWORD = 'correct horse battery staple';
const FAKE_TOKEN = 'st_' + 'b'.repeat(40);

const dirs: string[] = [];
const auths: AuthDependencies[] = [];

afterEach(() => {
  for (const auth of auths.splice(0)) {
    try {
      auth.close();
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

function makeHostedApp(options: { allow?: (email: string) => boolean; withAnam?: boolean } = {}): {
  app: Express;
  auth: AuthDependencies;
  mint: ReturnType<typeof vi.fn>;
} {
  const dir = tempDir();
  const accessPolicy = createHostedAccessPolicy(PUBLIC_ORIGIN);
  const auth = createAuth({
    databasePath: join(dir, 'auth.sqlite'),
    sessionSecret: SESSION_SECRET,
    accessPolicy,
  } as Parameters<typeof createAuth>[0]);
  auths.push(auth);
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
  return { app, auth, mint };
}

function cookieFrom(response: request.Response, name: string): string {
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

async function login(app: Express, email: string): Promise<string> {
  const boot = await csrfBootstrap(app);
  const response = await request(app)
    .post('/api/auth/login')
    .set('Host', PUBLIC_HOST)
    .set('Origin', PUBLIC_ORIGIN)
    .set('X-Forwarded-Proto', 'https')
    .set('Cookie', boot.cookie)
    .set('x-csrf-token', boot.csrf)
    .send({ email, password: PASSWORD });
  expect(response.status).toBe(200);
  return cookieFrom(response, 'psc_auth_sid');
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
    const { app, auth } = makeHostedApp();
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

describe('hosted live Myra token allow-list', () => {
  it('requires an allow-listed signed-in account before any reservation or mint', async () => {
    const { app, auth, mint } = makeHostedApp({
      withAnam: true,
      allow: (email) => email.toLowerCase() === 'owner@example.test',
    });
    const passwordHash = await hashPassword(PASSWORD);
    auth.accountStore.create({ email: 'owner@example.test', passwordHash });
    auth.accountStore.create({ email: 'other@example.test', passwordHash });

    const avatar = await avatarBootstrap(app);
    const ownerAuth = await login(app, 'owner@example.test');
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

    const otherAuth = await login(app, 'other@example.test');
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
