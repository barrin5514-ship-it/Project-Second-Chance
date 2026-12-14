/**
 * Local servers share browser cookies across ports. Each local instance must
 * therefore use cookie names scoped to its own listening port, while hosted
 * mode keeps the single-site names.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import type { Express } from 'express';
import { createApp, LOCAL_ORIGINS } from '../app';
import { AttemptRegistry } from '../avatar/attemptRegistry';
import { createHostedAccessPolicy, type AccessPolicy } from '../security/accessPolicy';
import { createAuth, type AuthDependencies } from './auth';

const HOST = '127.0.0.1:3001';
const ORIGIN = LOCAL_ORIGINS[0];
const SECRET = 'test-only-session-secret-value-32-bytes-minimum';
const PASSWORD = 'correct horse battery staple';
const PUBLIC_ORIGIN = 'https://psc-demo.onrender.com';
const PUBLIC_HOST = 'psc-demo.onrender.com';

const tempDirs: string[] = [];
const auths: AuthDependencies[] = [];

afterEach(() => {
  for (const auth of auths.splice(0)) {
    try {
      auth.close();
    } catch {
      // already closed
    }
  }
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function makeApp(options: {
  listenPort: number;
  absoluteTtlMs?: number;
  now?: () => number;
  accessPolicy?: AccessPolicy;
}): { app: Express; auth: AuthDependencies } {
  const dir = mkdtempSync(join(tmpdir(), 'psc-cookie-per-instance-'));
  tempDirs.push(dir);
  const auth = createAuth({
    databasePath: join(dir, 'auth.sqlite'),
    sessionSecret: SECRET,
    listenPort: options.listenPort,
    ...(options.absoluteTtlMs === undefined ? {} : { absoluteTtlMs: options.absoluteTtlMs }),
    ...(options.now === undefined ? {} : { now: options.now }),
    ...(options.accessPolicy === undefined ? {} : { accessPolicy: options.accessPolicy }),
  });
  auths.push(auth);
  const app = createApp({
    hasApiKey: false,
    readApiKey: () => null,
    fetchImpl: (async () => {
      throw new Error('provider must not be called by cookie isolation tests');
    }) as never,
    registry: new AttemptRegistry({ clock: { now: () => Date.now() }, tokenTtlMs: 60_000 }),
    clock: { now: () => Date.now() },
    auth,
    listenPort: options.listenPort,
    ...(options.accessPolicy === undefined ? {} : { accessPolicy: options.accessPolicy }),
  });
  return { app, auth };
}

function setCookies(response: { headers: Record<string, unknown> }): string[] {
  const raw = response.headers['set-cookie'];
  if (raw === undefined) return [];
  return Array.isArray(raw) ? raw.map(String) : [String(raw)];
}

function cookiePair(response: { headers: Record<string, unknown> }, name: string): string {
  const entry = setCookies(response).find((value) => value.startsWith(`${name}=`));
  expect(entry, `expected Set-Cookie for ${name}, got: ${setCookies(response).join(' | ')}`).toBeDefined();
  return (entry ?? '').split(';')[0] ?? '';
}

function cookieNames(response: { headers: Record<string, unknown> }): string[] {
  return setCookies(response).map((value) => value.slice(0, value.indexOf('=')));
}

async function csrf(agent: ReturnType<typeof request.agent>): Promise<string> {
  const response = await agent.get('/api/auth/csrf').set('Host', HOST);
  expect(response.status).toBe(200);
  return (response.body as { csrfToken: string }).csrfToken;
}

async function registerAndLogin(
  agent: ReturnType<typeof request.agent>,
  email: string,
): Promise<{ login: request.Response; csrfToken: string }> {
  const token = await csrf(agent);
  const register = await agent
    .post('/api/auth/register')
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .send({ email, password: PASSWORD });
  expect(register.status).toBe(201);
  const login = await agent
    .post('/api/auth/login')
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .send({ email, password: PASSWORD });
  expect(login.status).toBe(200);
  return { login, csrfToken: (login.body as { csrfToken: string }).csrfToken };
}

describe('per-instance local cookie names', () => {
  it('sets different auth and avatar cookie names for local apps on different ports', async () => {
    const first = makeApp({ listenPort: 3101 });
    const second = makeApp({ listenPort: 3180 });

    const firstAgent = request.agent(first.app);
    const { login: firstLogin } = await registerAndLogin(firstAgent, 'first@example.test');
    const secondAgent = request.agent(second.app);
    const { login: secondLogin } = await registerAndLogin(secondAgent, 'second@example.test');

    expect(cookieNames(firstLogin)).toEqual(['psc_auth_sid_3101']);
    expect(cookieNames(secondLogin)).toEqual(['psc_auth_sid_3180']);
    expect(cookiePair(firstLogin, 'psc_auth_sid_3101')).toMatch(/^psc_auth_sid_3101=.+/);
    expect(cookiePair(secondLogin, 'psc_auth_sid_3180')).toMatch(/^psc_auth_sid_3180=.+/);

    const firstBootstrap = await request(first.app)
      .get('/api/avatar/bootstrap')
      .set('Host', `127.0.0.1:3101`)
      .set('Origin', ORIGIN);
    expect(firstBootstrap.status).toBe(200);
    expect(cookieNames(firstBootstrap)).toEqual(['psc_sid_3101']);

    const secondBootstrap = await request(second.app)
      .get('/api/avatar/bootstrap')
      .set('Host', `127.0.0.1:3180`)
      .set('Origin', ORIGIN);
    expect(secondBootstrap.status).toBe(200);
    expect(cookieNames(secondBootstrap)).toEqual(['psc_sid_3180']);
  });

  it('does not authenticate one local app with another app cookie and leaves both sessions undisturbed', async () => {
    const first = makeApp({ listenPort: 3101 });
    const second = makeApp({ listenPort: 3180 });

    const firstAgent = request.agent(first.app);
    const { login: firstLogin } = await registerAndLogin(firstAgent, 'first@example.test');
    const secondAgent = request.agent(second.app);
    const { login: secondLogin } = await registerAndLogin(secondAgent, 'second@example.test');

    const firstCookie = cookiePair(firstLogin, 'psc_auth_sid_3101');
    const secondCookie = cookiePair(secondLogin, 'psc_auth_sid_3180');

    // A browser sends both cookies to both ports; each app must use only its own.
    const crossToSecond = await request(second.app)
      .get('/api/auth/me')
      .set('Host', HOST)
      .set('Cookie', firstCookie);
    expect(crossToSecond.status).toBe(401);

    const secondWithBoth = await request(second.app)
      .get('/api/auth/me')
      .set('Host', HOST)
      .set('Cookie', `${firstCookie}; ${secondCookie}`);
    expect(secondWithBoth.status).toBe(200);
    expect(secondWithBoth.body).toMatchObject({ user: { email: 'second@example.test' } });

    const firstWithBoth = await request(first.app)
      .get('/api/auth/me')
      .set('Host', HOST)
      .set('Cookie', `${firstCookie}; ${secondCookie}`);
    expect(firstWithBoth.status).toBe(200);
    expect(firstWithBoth.body).toMatchObject({ user: { email: 'first@example.test' } });

    const firstStillValid = await request(first.app)
      .get('/api/auth/me')
      .set('Host', HOST)
      .set('Cookie', firstCookie);
    expect(firstStillValid.status).toBe(200);
    expect(firstStillValid.body).toMatchObject({ user: { email: 'first@example.test' } });
    expect((await firstAgent.get('/api/auth/me').set('Host', HOST)).status).toBe(200);
    expect((await secondAgent.get('/api/auth/me').set('Host', HOST)).status).toBe(200);
  });

  it('keeps the original cookie names in hosted mode even when a local port is supplied', async () => {
    const accessPolicy = createHostedAccessPolicy(PUBLIC_ORIGIN);
    const hosted = makeApp({ listenPort: 3101, accessPolicy });

    const csrfResponse = await request(hosted.app)
      .get('/api/auth/csrf')
      .set('Host', PUBLIC_HOST)
      .set('X-Forwarded-Proto', 'https');
    expect(csrfResponse.status).toBe(200);
    expect(cookieNames(csrfResponse)).toEqual(['psc_auth_sid']);
    expect(cookiePair(csrfResponse, 'psc_auth_sid')).toMatch(/^psc_auth_sid=.+/);

    const bootstrap = await request(hosted.app)
      .get('/api/avatar/bootstrap')
      .set('Host', PUBLIC_HOST)
      .set('Origin', PUBLIC_ORIGIN)
      .set('X-Forwarded-Proto', 'https');
    expect(bootstrap.status).toBe(200);
    expect(cookieNames(bootstrap)).toEqual(['psc_sid']);
  });

  it('clears the per-instance auth cookie on logout', async () => {
    const { app } = makeApp({ listenPort: 3101 });
    const agent = request.agent(app);
    const { login, csrfToken } = await registerAndLogin(agent, 'logout@example.test');
    expect(cookieNames(login)).toEqual(['psc_auth_sid_3101']);

    const logout = await agent
      .post('/api/auth/logout')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', csrfToken)
      .send({});
    expect(logout.status).toBe(204);
    const cleared = setCookies(logout);
    expect(cleared.length).toBeGreaterThan(0);
    for (const entry of cleared) expect(entry.startsWith('psc_auth_sid_3101=')).toBe(true);
    expect(cleared.some((entry) => /Expires=Thu, 01 Jan 1970 00:00:00 GMT/i.test(entry))).toBe(true);
    expect((await agent.get('/api/auth/me').set('Host', HOST)).status).toBe(401);
  });

  it('clears the per-instance auth cookie when the absolute lifetime ends', async () => {
    let now = Date.now();
    const { app } = makeApp({
      listenPort: 3101,
      absoluteTtlMs: 1_000,
      now: () => now,
    });
    const agent = request.agent(app);
    await registerAndLogin(agent, 'absolute@example.test');

    now += 2_000;
    const expired = await agent.get('/api/auth/me').set('Host', HOST);
    expect(expired.status).toBe(401);
    const cleared = setCookies(expired);
    expect(cleared.some((entry) => entry.startsWith('psc_auth_sid_3101='))).toBe(true);
    expect(cleared.some((entry) => /Expires=Thu, 01 Jan 1970 00:00:00 GMT/i.test(entry))).toBe(true);
  });
});
