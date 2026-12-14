/**
 * MYRA-L1 A7: a page's background session checks must not keep an idle
 * sign-in alive. Real auth, real session store, a short idle lifetime.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { LOCAL_ORIGINS } from '../security/localOrigins';
import { createAuth, SESSION_ACTIVITY_HEADER } from './auth';

const HOST = '127.0.0.1:3001';
const ORIGIN = LOCAL_ORIGINS[0];
const PASSWORD = 'correct horse battery staple';
// Cookie Expires has one-second granularity, so margins stay above a second.
const IDLE_MS = 3_000;

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
});

function makeApp(
  options: {
    idleTtlMs?: number;
    absoluteTtlMs?: number;
    slowPassive?: { gate: Promise<void>; reached: () => void };
  } = {},
) {
  const dir = mkdtempSync(join(tmpdir(), 'psc-passive-'));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  const auth = createAuth({
    databasePath: join(dir, 'auth.sqlite'),
    sessionSecret: 'test-only-session-secret-value-32-bytes-minimum',
    idleTtlMs: options.idleTtlMs ?? IDLE_MS,
    ...(options.absoluteTtlMs === undefined ? {} : { absoluteTtlMs: options.absoluteTtlMs }),
  });
  cleanups.push(() => auth.close());
  const app = express();
  app.use(express.json());
  app.use(...auth.middleware);
  app.use(auth.router);
  // A background check that is still in flight while real activity happens.
  const slow = options.slowPassive;
  if (slow !== undefined) {
    app.get('/test/slow-check', auth.requireAuth, (_req, res) => {
      slow.reached();
      void slow.gate.then(() => res.status(200).json({ ok: true }));
    });
  }
  return app;
}

type Agent = ReturnType<typeof request.agent>;

async function send(agent: Agent, path: string, body: object) {
  const token = (await agent.get('/api/auth/csrf').set('Host', HOST)).body.csrfToken as string;
  return agent.post(path).set('Host', HOST).set('Origin', ORIGIN).set('x-csrf-token', token).send(body);
}

async function signedIn(app: express.Express = makeApp()): Promise<Agent> {
  return (await signIn(app)).agent;
}

/** Signs in and also returns the raw cookie, to probe the server without a cookie jar. */
async function signIn(app: express.Express): Promise<{ agent: Agent; cookie: string }> {
  const agent = request.agent(app);
  const email = `passive-${Math.random().toString(36).slice(2)}@example.test`;
  await send(agent, '/api/auth/register', { email, password: PASSWORD });
  const login = await send(agent, '/api/auth/login', { email, password: PASSWORD });
  expect(login.status).toBe(200);
  const setCookie = ([] as string[]).concat(login.headers['set-cookie'] ?? []);
  const cookie = setCookie.find((value) => value.startsWith('psc_auth_sid_3001='))?.split(';')[0];
  expect(cookie).toBeDefined();
  return { agent, cookie: cookie as string };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const me = (agent: Agent, passive: boolean) => {
  const req = agent.get('/api/auth/me').set('Host', HOST);
  return passive ? req.set(SESSION_ACTIVITY_HEADER, 'passive') : req;
};

describe('passive background session checks (A7)', { timeout: 20_000 }, () => {
  it('does not extend the idle lifetime through passive checks', async () => {
    const agent = await signedIn();
    const loginAt = Date.now();
    while (Date.now() - loginAt < IDLE_MS - 1_300) {
      expect((await me(agent, true)).status).toBe(200);
      await sleep(250);
    }
    await sleep(Math.max(0, IDLE_MS + 300 - (Date.now() - loginAt)));
    expect((await me(agent, false)).status).toBe(401);
  });

  it('still lets real activity extend the idle lifetime', async () => {
    const agent = await signedIn();
    const loginAt = Date.now();
    while (Date.now() - loginAt < IDLE_MS + 1_000) {
      expect((await me(agent, false)).status).toBe(200);
      await sleep(250);
    }
  });

  it('answers a passive check with the same identity and session reference', async () => {
    const agent = await signedIn();
    const active = await me(agent, false);
    const passive = await me(agent, true);
    expect(passive.status).toBe(200);
    expect(passive.body).toEqual(active.body);
    expect(passive.headers['x-psc-session-ref']).toBe(active.headers['x-psc-session-ref']);
  });

  it('rejects a passive check after sign-out', async () => {
    const agent = await signedIn();
    expect((await send(agent, '/api/auth/logout', {})).status).toBe(204);
    expect((await me(agent, true)).status).toBe(401);
  });
});

// Longer idle lifetime so the one-second cookie granularity leaves clear margins.
const MIXED_IDLE_MS = 4_000;

describe('passive checks neither extend nor shorten the expiry (A7 closeout F1)', { timeout: 30_000 }, () => {
  it('keeps the expiry set by real activity while passive checks continue', async () => {
    const agent = await signedIn(makeApp({ idleTtlMs: MIXED_IDLE_MS }));
    const loginAt = Date.now();
    await sleep(2_000);
    expect((await me(agent, false)).status).toBe(200);
    const activeAt = Date.now();
    // Passive polling past the login-time expiry, still inside the activity's expiry.
    while (Date.now() - loginAt < MIXED_IDLE_MS + 600) {
      expect((await me(agent, true)).status).toBe(200);
      await sleep(250);
    }
    // And the activity's expiry still ends the session; passive checks did not extend it.
    await sleep(Math.max(0, MIXED_IDLE_MS + 400 - (Date.now() - activeAt)));
    expect((await me(agent, true)).status).toBe(401);
    expect((await me(agent, false)).status).toBe(401);
  });

  it('does not answer a passive check with a cookie that rewrites the browser expiry', async () => {
    const agent = await signedIn(makeApp({ idleTtlMs: MIXED_IDLE_MS }));
    await sleep(1_100);
    expect((await me(agent, false)).headers['set-cookie']).toBeDefined();
    const passive = await me(agent, true);
    expect(passive.status).toBe(200);
    expect(passive.headers['set-cookie']).toBeUndefined();
  });

  it('does not let an overlapping passive check undo concurrent real activity', async () => {
    let release!: () => void;
    let reached!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const inFlight = new Promise<void>((resolve) => (reached = resolve));
    const app = makeApp({ idleTtlMs: MIXED_IDLE_MS, slowPassive: { gate, reached } });
    const { agent, cookie } = await signIn(app);
    const loginAt = Date.now();
    await sleep(2_000);

    // The passive check loads the session before the real activity and answers after it.
    const slow = agent.get('/test/slow-check').set('Host', HOST).set(SESSION_ACTIVITY_HEADER, 'passive').then((r) => r);
    await inFlight;
    expect((await me(agent, false)).status).toBe(200);
    release();
    expect((await slow).status).toBe(200);

    // Past the login-time expiry: both the stored session and the browser cookie survive.
    await sleep(Math.max(0, MIXED_IDLE_MS + 600 - (Date.now() - loginAt)));
    const raw = await request(app).get('/api/auth/me').set('Host', HOST).set('Cookie', cookie);
    expect(raw.status).toBe(200);
    expect((await me(agent, true)).status).toBe(200);
  });

  it('does not extend the stored expiry through passive checks (server side, no cookie jar)', async () => {
    const app = makeApp({ idleTtlMs: MIXED_IDLE_MS });
    const { agent, cookie } = await signIn(app);
    const loginAt = Date.now();
    while (Date.now() - loginAt < MIXED_IDLE_MS - 1_300) {
      expect((await me(agent, true)).status).toBe(200);
      await sleep(250);
    }
    await sleep(Math.max(0, MIXED_IDLE_MS + 400 - (Date.now() - loginAt)));
    // The browser's cookie copy would have lapsed anyway; ask the server directly.
    const raw = await request(app).get('/api/auth/me').set('Host', HOST).set('Cookie', cookie);
    expect(raw.status).toBe(401);
  });

  it('keeps concurrent passive checks from extending an idle session', async () => {
    const agent = await signedIn(makeApp({ idleTtlMs: MIXED_IDLE_MS }));
    const loginAt = Date.now();
    while (Date.now() - loginAt < MIXED_IDLE_MS - 1_300) {
      const burst = await Promise.all([me(agent, true), me(agent, true), me(agent, true)]);
      expect(burst.map((r) => r.status)).toEqual([200, 200, 200]);
      await sleep(200);
    }
    await sleep(Math.max(0, MIXED_IDLE_MS + 400 - (Date.now() - loginAt)));
    expect((await me(agent, true)).status).toBe(401);
  });

  it('ends the session at the absolute lifetime despite mixed activity', async () => {
    const absoluteTtlMs = 2_500;
    const agent = await signedIn(makeApp({ idleTtlMs: 10_000, absoluteTtlMs }));
    const loginAt = Date.now();
    let toggle = false;
    while (Date.now() - loginAt < absoluteTtlMs - 400) {
      expect((await me(agent, toggle)).status).toBe(200);
      toggle = !toggle;
      await sleep(150);
    }
    await sleep(Math.max(0, absoluteTtlMs + 300 - (Date.now() - loginAt)));
    expect((await me(agent, true)).status).toBe(401);
    expect((await me(agent, false)).status).toBe(401);
  });
});
