import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Express } from 'express';
import { createApp, LOCAL_ORIGINS } from '../app';
import { AttemptRegistry } from '../avatar/attemptRegistry';
import { createAuth, type AuthDependencies } from '../auth/auth';
import { hashPassword } from '../auth/password';
import { resolveWebRoot } from './hostedConfig';

const PUBLIC_ORIGIN = 'https://psc-demo.onrender.com';
const PUBLIC_HOST = 'psc-demo.onrender.com';
const LOCAL_ORIGIN = LOCAL_ORIGINS[0];
const LOCAL_HOST = '127.0.0.1:3001';
const SESSION_SECRET = 'synthetic-hosted-access-session-secret-32-bytes';
const PASSWORD = 'correct horse battery staple';

const POLICIES = {
  mode: 'hosted',
  allowedOrigins: [PUBLIC_ORIGIN],
  isAllowedHost: (host: string | undefined) => host === PUBLIC_HOST,
  isAllowedOriginForBootstrap: (origin: string | undefined) =>
    origin === undefined || origin === PUBLIC_ORIGIN,
  isAllowedOriginForPost: (origin: string | undefined) => origin === PUBLIC_ORIGIN,
  cookieSecure: true,
  trustProxy: 1,
  hsts: true,
  serveWebApp: true,
} as const;

const dirs: string[] = [];
const auths: AuthDependencies[] = [];

afterEach(() => {
  for (const auth of auths.splice(0)) {
    try {
      auth.close();
    } catch {
      // already closed in a test
    }
  }
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(dir);
  return dir;
}

function makeAuth(hosted: boolean): AuthDependencies {
  const dir = tempDir('psc-hosted-access-auth-');
  const auth = createAuth({
    databasePath: join(dir, 'auth.sqlite'),
    sessionSecret: SESSION_SECRET,
    ...(hosted ? { accessPolicy: POLICIES } : {}),
  } as Parameters<typeof createAuth>[0]);
  auths.push(auth);
  return auth;
}

function makeApp(options: { hosted: boolean; webRoot?: string }): { app: Express; auth: AuthDependencies } {
  const auth = makeAuth(options.hosted);
  const app = createApp({
    hasApiKey: false,
    readApiKey: () => null,
    fetchImpl: (async () => {
      throw new Error('provider must not be called by access tests');
    }) as never,
    registry: new AttemptRegistry({ clock: { now: () => Date.now() }, tokenTtlMs: 60_000 }),
    clock: { now: () => Date.now() },
    auth,
    ...(options.hosted ? { accessPolicy: POLICIES } : {}),
    ...(options.webRoot === undefined ? {} : { webRoot: options.webRoot }),
  } as Parameters<typeof createApp>[0]);
  return { app, auth };
}

describe('hosted access boundary — Host and Origin', () => {
  it('accepts only the exact public origin and its host', async () => {
    const { app } = makeApp({ hosted: true });

    const allowed = await request(app)
      .get('/api/avatar/bootstrap')
      .set('Host', PUBLIC_HOST)
      .set('Origin', PUBLIC_ORIGIN);
    expect(allowed.status).toBe(200);

    const badHost = await request(app)
      .get('/api/avatar/bootstrap')
      .set('Host', 'evil.example')
      .set('Origin', PUBLIC_ORIGIN);
    expect(badHost.status).toBe(403);

    const loopbackHost = await request(app)
      .get('/api/avatar/bootstrap')
      .set('Host', LOCAL_HOST)
      .set('Origin', PUBLIC_ORIGIN);
    expect(loopbackHost.status).toBe(403);

    for (const origin of [
      'http://127.0.0.1:5173',
      'http://localhost:5173',
      'http://psc-demo.onrender.com',
      'https://evil.example',
    ]) {
      const response = await request(app)
        .get('/api/avatar/bootstrap')
        .set('Host', PUBLIC_HOST)
        .set('Origin', origin);
      expect(response.status, origin).toBe(403);
      expect(response.headers['set-cookie'], origin).toBeUndefined();
    }

    const foreignPost = await request(app)
      .post('/api/avatar/session-token')
      .set('Host', PUBLIC_HOST)
      .set('Origin', 'http://127.0.0.1:5173')
      .send({});
    expect(foreignPost.status).toBe(403);
  });

  it('keeps local mode on loopback and rejects the hosted origin', async () => {
    const { app } = makeApp({ hosted: false });
    const local = await request(app)
      .get('/api/avatar/bootstrap')
      .set('Host', LOCAL_HOST)
      .set('Origin', LOCAL_ORIGIN);
    expect(local.status).toBe(200);

    const hostedOnLocal = await request(app)
      .get('/api/avatar/bootstrap')
      .set('Host', PUBLIC_HOST)
      .set('Origin', PUBLIC_ORIGIN);
    expect(hostedOnLocal.status).toBe(403);
  });
});

describe('hosted proxy and cookie posture', () => {
  it('trusts one proxy and marks the auth session cookie Secure in hosted mode only', async () => {
    const hosted = makeApp({ hosted: true });
    expect(hosted.app.get('trust proxy')).toBe(1);
    const local = makeApp({ hosted: false });
    expect(local.app.get('trust proxy')).toBe(false);

    const passwordHash = await hashPassword(PASSWORD);
    hosted.auth.accountStore.create({ email: 'owner@example.test', passwordHash });
    const csrfResponse = await request(hosted.app)
      .get('/api/auth/csrf')
      .set('Host', PUBLIC_HOST)
      .set('X-Forwarded-Proto', 'https');
    expect(csrfResponse.status).toBe(200);
    const csrfToken = (csrfResponse.body as { csrfToken?: string }).csrfToken ?? '';
    const initialCookie = String(csrfResponse.headers['set-cookie'] ?? '').split(';')[0] ?? '';
    expect(initialCookie).toContain('psc_auth_sid=');
    expect(String(csrfResponse.headers['set-cookie'])).toMatch(/Secure/i);
    const login = await request(hosted.app)
      .post('/api/auth/login')
      .set('Host', PUBLIC_HOST)
      .set('Origin', PUBLIC_ORIGIN)
      .set('X-Forwarded-Proto', 'https')
      .set('Cookie', initialCookie)
      .set('x-csrf-token', csrfToken)
      .send({ email: 'owner@example.test', password: PASSWORD });
    expect(login.status).toBe(403);
    expect(login.body).toEqual({ error: 'forbidden' });
    const me = await request(hosted.app)
      .get('/api/auth/me')
      .set('Host', PUBLIC_HOST)
      .set('X-Forwarded-Proto', 'https')
      .set('Cookie', initialCookie);
    expect(me.status).toBe(401);

    const localHash = await hashPassword(PASSWORD);
    local.auth.accountStore.create({ email: 'local@example.test', passwordHash: localHash });
    const localAgent = request.agent(local.app);
    const localCsrf = await localAgent.get('/api/auth/csrf').set('Host', LOCAL_HOST);
    const localToken = (localCsrf.body as { csrfToken?: string }).csrfToken ?? '';
    const localLogin = await localAgent
      .post('/api/auth/login')
      .set('Host', LOCAL_HOST)
      .set('Origin', LOCAL_ORIGIN)
      .set('x-csrf-token', localToken)
      .send({ email: 'local@example.test', password: PASSWORD });
    expect(localLogin.status).toBe(200);
    expect(String(localLogin.headers['set-cookie'])).not.toMatch(/Secure/i);
  });
});

describe('hosted web app and headers', () => {
  function webRoot(): string {
    const root = tempDir('psc-hosted-web-');
    mkdirSync(join(root, 'assets'), { recursive: true });
    writeFileSync(join(root, 'index.html'), '<!doctype html><title>hosted-spa-marker</title>', 'utf8');
    writeFileSync(join(root, 'assets', 'app.js'), 'console.log("hosted-asset-marker");', 'utf8');
    return root;
  }

  it('serves the Vite build with SPA fallback for non-/api GET routes in hosted mode only', async () => {
    const root = webRoot();
    const hosted = makeApp({ hosted: true, webRoot: root }).app;
    const local = makeApp({ hosted: false, webRoot: root }).app;

    for (const path of ['/', '/dashboard', '/dashboard/review']) {
      const response = await request(hosted).get(path).set('Host', PUBLIC_HOST);
      expect(response.status, path).toBe(200);
      expect(response.text, path).toContain('hosted-spa-marker');
      expect(response.headers['cache-control'], path).toBe('no-store');
      expect(response.headers['x-content-type-options'], path).toBe('nosniff');
    }
    const asset = await request(hosted).get('/assets/app.js').set('Host', PUBLIC_HOST);
    expect(asset.status).toBe(200);
    expect(asset.text).toContain('hosted-asset-marker');
    expect(asset.headers['x-content-type-options']).toBe('nosniff');

    const api404 = await request(hosted).get('/api/not-a-real-route').set('Host', PUBLIC_HOST);
    expect(api404.status).toBe(404);
    expect(api404.body).toEqual({ error: 'not-found' });
    expect(api404.text).not.toContain('hosted-spa-marker');

    const nonGet = await request(hosted).post('/dashboard').set('Host', PUBLIC_HOST).send({});
    expect(nonGet.status).toBe(404);
    expect(nonGet.body).toEqual({ error: 'not-found' });

    const localResponse = await request(local).get('/dashboard').set('Host', LOCAL_HOST);
    expect(localResponse.status).toBe(404);
    expect(localResponse.body).toEqual({ error: 'not-found' });
    expect(localResponse.text).not.toContain('hosted-spa-marker');
  });

  it('never falls back to dist when dist/web/index.html is missing and keeps dist files unreachable', async () => {
    const root = tempDir('psc-hosted-web-missing-');
    mkdirSync(join(root, 'dist'), { recursive: true });
    writeFileSync(join(root, 'dist', 'outside.txt'), 'dist-outside-marker', 'utf8');
    writeFileSync(join(root, 'dist', 'index.html'), '<!doctype html><title>dist-fallback-marker</title>', 'utf8');

    const resolved = resolveWebRoot(root);
    const hosted = makeApp({
      hosted: true,
      ...(resolved === null ? {} : { webRoot: resolved }),
    }).app;

    const outside = await request(hosted).get('/outside.txt').set('Host', PUBLIC_HOST);
    expect(outside.status).toBe(404);
    expect(outside.body).toEqual({ error: 'not-found' });
    expect(outside.text).not.toContain('dist-outside-marker');

    const fallback = await request(hosted).get('/').set('Host', PUBLIC_HOST);
    expect(fallback.status).toBe(404);
    expect(fallback.body).toEqual({ error: 'not-found' });
    expect(fallback.text).not.toContain('dist-fallback-marker');

    const api = await request(hosted).get('/api/health').set('Host', PUBLIC_HOST);
    expect(api.status).toBe(200);

    expect(resolved).not.toBe(join(root, 'dist'));
    expect(resolved).toBeNull();
  });

  it('serves dist/web when present and keeps a synthetic dist file outside dist/web unreachable', async () => {
    const root = tempDir('psc-hosted-web-only-');
    mkdirSync(join(root, 'dist', 'web'), { recursive: true });
    writeFileSync(join(root, 'dist', 'web', 'index.html'), '<!doctype html><title>hosted-web-marker</title>', 'utf8');
    writeFileSync(join(root, 'dist', 'outside.txt'), 'dist-outside-marker', 'utf8');

    const resolved = resolveWebRoot(root);
    expect(resolved).toBe(join(root, 'dist', 'web'));
    const hosted = makeApp({
      hosted: true,
      ...(resolved === null ? {} : { webRoot: resolved }),
    }).app;

    const outside = await request(hosted).get('/outside.txt').set('Host', PUBLIC_HOST);
    expect(outside.status).toBe(200);
    expect(outside.text).toContain('hosted-web-marker');
    expect(outside.text).not.toContain('dist-outside-marker');

    const index = await request(hosted).get('/').set('Host', PUBLIC_HOST);
    expect(index.status).toBe(200);
    expect(index.text).toContain('hosted-web-marker');
  });

  it('adds HSTS in hosted mode while keeping the existing API security headers', async () => {
    const { app } = makeApp({ hosted: true });
    const hosted = await request(app).get('/api/health').set('Host', PUBLIC_HOST);
    expect(hosted.status).toBe(200);
    expect(hosted.headers['strict-transport-security']).toMatch(/max-age=\d+/);
    expect(hosted.headers['cache-control']).toBe('no-store');
    expect(hosted.headers['x-powered-by']).toBeUndefined();

    const local = await request(makeApp({ hosted: false }).app)
      .get('/api/health')
      .set('Host', LOCAL_HOST);
    expect(local.status).toBe(200);
    expect(local.headers['strict-transport-security']).toBeUndefined();
    expect(local.headers['cache-control']).toBe('no-store');
  });
});
