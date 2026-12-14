/**
 * MYRA-L1 R1: the real app attests which sign-in session answered, so the page
 * can tell a later session apart, including a new login by the same account.
 * Real auth, real session store and the production synthetic corpus.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, LOCAL_ORIGINS } from '../app';
import { createAuth, type AuthDependencies } from '../auth/auth';
import { AttemptRegistry } from '../avatar/attemptRegistry';
import { createLegalRouter } from './legalRoutes';
import { LegalRetrievalService } from './retrievalService';
import { createLegalSourceRepository } from './sourceRepository';
import { createSyntheticClaimSupportEvaluator } from './syntheticClaims';
import { SYNTHETIC_LEGAL_SOURCES } from './syntheticCorpus';

const HOST = '127.0.0.1:3001';
const ORIGIN = LOCAL_ORIGINS[0];
const HEADER = 'x-psc-session-ref';
const PASSWORD = 'correct horse battery staple';
const SEARCH = { jurisdiction: 'GA', asOf: '2026-11-28', query: 'notice' };

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
});

function makeApp(overrides: Partial<AuthDependencies> = {}): Express {
  const dir = mkdtempSync(join(tmpdir(), 'psc-legal-session-'));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  const auth: AuthDependencies = createAuth({
    databasePath: join(dir, 'auth.sqlite'),
    sessionSecret: 'test-only-session-secret-value-32-bytes-minimum',
  });
  cleanups.push(() => auth.close());
  const repository = createLegalSourceRepository(':memory:');
  cleanups.push(() => repository.close());
  repository.seed(SYNTHETIC_LEGAL_SOURCES);
  return createApp({
    hasApiKey: false,
    readApiKey: () => null,
    fetchImpl: (async () => {
      throw new Error('no provider may be called');
    }) as never,
    registry: new AttemptRegistry({ clock: { now: () => Date.now() }, tokenTtlMs: 60_000 }),
    clock: { now: () => Date.now() },
    auth,
    legalRetrieval: {
      router: createLegalRouter({
        auth: { ...auth, ...overrides },
        service: new LegalRetrievalService({ repository }),
        claimSupport: createSyntheticClaimSupportEvaluator(),
      }),
    },
  });
}

type Agent = ReturnType<typeof request.agent>;

async function send(agent: Agent, path: string, body: object) {
  const token = (await agent.get('/api/auth/csrf').set('Host', HOST)).body.csrfToken as string;
  return agent.post(path).set('Host', HOST).set('Origin', ORIGIN).set('x-csrf-token', token).send(body);
}

async function signIn(agent: Agent, email: string) {
  await send(agent, '/api/auth/register', { email, password: PASSWORD });
  const login = await send(agent, '/api/auth/login', { email, password: PASSWORD });
  expect(login.status).toBe(200);
  return login;
}

const me = (agent: Agent) => agent.get('/api/auth/me').set('Host', HOST);

describe('session provenance on the actual application', () => {
  it('names the current session on /me without changing the body', async () => {
    const agent = request.agent(makeApp());
    await signIn(agent, 'one@example.test');
    const first = await me(agent);
    const second = await me(agent);
    expect(first.status).toBe(200);
    expect(Object.keys(first.body)).toEqual(['user']);
    expect(first.headers[HEADER]).toMatch(/^[A-Za-z0-9_-]{32,64}$/);
    expect(second.headers[HEADER]).toBe(first.headers[HEADER]);
    expect(first.headers['cache-control']).toBe('no-store');
  });

  it('stamps a retrieval with the same reference as the session that ran it', async () => {
    const agent = request.agent(makeApp());
    await signIn(agent, 'one@example.test');
    const identity = await me(agent);
    const retrieval = await send(agent, '/api/legal/retrieve', SEARCH);
    expect(retrieval.status).toBe(200);
    expect(retrieval.headers[HEADER]).toBeDefined();
    expect(retrieval.headers[HEADER]).toBe(identity.headers[HEADER]);
  });

  it('gives the same account a different reference after signing in again', async () => {
    const agent = request.agent(makeApp());
    await signIn(agent, 'one@example.test');
    const before = await me(agent);
    expect((await send(agent, '/api/auth/logout', {})).status).toBe(204);
    await signIn(agent, 'one@example.test');
    const after = await me(agent);
    expect(after.body).toEqual(before.body);
    expect(after.headers[HEADER]).toBeDefined();
    expect(after.headers[HEADER]).not.toBe(before.headers[HEADER]);
    expect((await send(agent, '/api/legal/retrieve', SEARCH)).headers[HEADER]).toBe(after.headers[HEADER]);
  });

  it('gives two accounts different references and never exposes the session id', async () => {
    const app = makeApp();
    const first = request.agent(app);
    const second = request.agent(app);
    const firstLogin = await signIn(first, 'one@example.test');
    await signIn(second, 'two@example.test');
    const firstRef = (await me(first)).headers[HEADER] as string;
    const secondRef = (await me(second)).headers[HEADER] as string;
    expect(firstRef).toBeDefined();
    expect(firstRef).not.toBe(secondRef);

    const cookie = decodeURIComponent(/psc_auth_sid_3001=([^;]+)/.exec(String(firstLogin.headers['set-cookie']))![1]!);
    const sessionId = cookie.replace(/^s:/, '').split('.')[0]!;
    expect(sessionId.length).toBeGreaterThan(20);
    expect(firstRef).not.toContain(sessionId);
    expect(sessionId).not.toContain(firstRef);
    // The reference is only a label: it does not authenticate anything.
    const forged = await request(app).get('/api/auth/me').set('Host', HOST).set('Cookie', `psc_auth_sid_3001=${firstRef}`);
    expect(forged.status).toBe(401);
  });

  // Added after the implementation (not RED-first).
  it('sends no result at all when the session cannot be named', async () => {
    const agent = request.agent(makeApp({ sessionReference: () => null }));
    await signIn(agent, 'one@example.test');
    const retrieval = await send(agent, '/api/legal/retrieve', SEARCH);
    expect(retrieval.status).toBe(503);
    expect(retrieval.body).toEqual({ error: 'unavailable' });
  });

  it('sends no reference when there is no authorized session', async () => {
    const app = makeApp();
    const anonymous = await request(app).get('/api/auth/me').set('Host', HOST);
    expect(anonymous.status).toBe(401);
    expect(anonymous.headers[HEADER]).toBeUndefined();
    const agent = request.agent(app);
    const retrieval = await send(agent, '/api/legal/retrieve', SEARCH);
    expect(retrieval.status).toBe(401);
    expect(retrieval.headers[HEADER]).toBeUndefined();
  });
});
