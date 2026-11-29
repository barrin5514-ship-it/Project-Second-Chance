/**
 * MYRA-L1 A7: adversarial checks on the actual application: real auth,
 * session store, legal router, repository and production synthetic corpus.
 * Fictional accounts only; no provider may be contacted.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, LOCAL_ORIGINS } from '../app';
import { createAuth, type AuthOptions } from '../auth/auth';
import { AttemptRegistry } from '../avatar/attemptRegistry';
import { ClaimSupportEvaluator } from './claimSupport';
import { createLegalRouter } from './legalRoutes';
import { AccountRateLimiter } from './rateLimiter';
import { LegalRetrievalService } from './retrievalService';
import { createLegalSourceRepository, type LegalSourceRepository } from './sourceRepository';
import { createSyntheticClaimSupportEvaluator } from './syntheticClaims';
import { SYNTHETIC_LEGAL_SOURCES } from './syntheticCorpus';

const HOST = '127.0.0.1:3001';
const ORIGIN = LOCAL_ORIGINS[0];
const PASSWORD = 'correct horse battery staple';
const PATH = '/api/legal/retrieve';
const SEARCH = { jurisdiction: 'GA', asOf: '2026-11-28', query: 'notice copy' };
const SESSION_REF = 'x-psc-session-ref';

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
  vi.restoreAllMocks();
});

interface Options {
  auth?: Partial<AuthOptions>;
  limiter?: AccountRateLimiter;
  service?: LegalRetrievalService;
  claimSupport?: ClaimSupportEvaluator;
}

function makeApp(options: Options = {}): { app: Express; provider: ReturnType<typeof vi.fn> } {
  const dir = mkdtempSync(join(tmpdir(), 'psc-legal-adv-'));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  const auth = createAuth({
    databasePath: join(dir, 'auth.sqlite'),
    sessionSecret: 'test-only-session-secret-value-32-bytes-minimum',
    rateLimit: { loginPerEmail: 1_000, loginPerIp: 1_000, registerPerIp: 1_000 },
    ...options.auth,
  });
  cleanups.push(() => auth.close());
  const repository = createLegalSourceRepository(':memory:');
  cleanups.push(() => repository.close());
  repository.seed(SYNTHETIC_LEGAL_SOURCES);
  const provider = vi.fn(async () => {
    throw new Error('no provider may be called');
  });
  const app = createApp({
    hasApiKey: false,
    readApiKey: () => null,
    fetchImpl: provider as never,
    registry: new AttemptRegistry({ clock: { now: () => Date.now() }, tokenTtlMs: 60_000 }),
    clock: { now: () => Date.now() },
    auth,
    legalRetrieval: {
      router: createLegalRouter({
        auth,
        service: options.service ?? new LegalRetrievalService({ repository }),
        claimSupport: options.claimSupport ?? createSyntheticClaimSupportEvaluator(),
        ...(options.limiter ? { rateLimiter: options.limiter } : {}),
      }),
    },
  });
  return { app, provider };
}

type Agent = ReturnType<typeof request.agent>;

async function token(agent: Agent): Promise<string> {
  return (await agent.get('/api/auth/csrf').set('Host', HOST)).body.csrfToken as string;
}

async function send(agent: Agent, path: string, body: object) {
  // Fetch the token first: the agent attaches cookies when a request is built.
  const csrf = await token(agent);
  return agent.post(path).set('Host', HOST).set('Origin', ORIGIN).set('x-csrf-token', csrf).send(body);
}

async function signedIn(app: Express, label = 'adv'): Promise<Agent> {
  const agent = request.agent(app);
  const email = `${label}-${Math.random().toString(36).slice(2)}@example.test`;
  expect((await send(agent, '/api/auth/register', { email, password: PASSWORD })).status).toBe(201);
  expect((await send(agent, '/api/auth/login', { email, password: PASSWORD })).status).toBe(200);
  return agent;
}

const retrieve = (agent: Agent, body: object = SEARCH) => send(agent, PATH, body);

function expectGenericFailure(response: request.Response, status: number) {
  expect(response.status).toBe(status);
  expect(response.headers['cache-control']).toBe('no-store');
  expect(response.headers[SESSION_REF]).toBeUndefined();
  const text = response.text;
  expect(text).not.toMatch(/stack|node_modules|sqlite|Synthetic Georgia demonstration text/i);
}

describe('A7 adversarial: authentication and sessions', () => {
  it('refuses an anonymous retrieval without revealing passage text', async () => {
    const { app } = makeApp();
    const anonymous = request.agent(app);
    expectGenericFailure(await retrieve(anonymous), 401);
  });

  it('refuses a retrieval replaying a cookie after sign-out', async () => {
    const { app } = makeApp();
    const agent = request.agent(app);
    const email = `replay-${Math.random().toString(36).slice(2)}@example.test`;
    await send(agent, '/api/auth/register', { email, password: PASSWORD });
    const login = await send(agent, '/api/auth/login', { email, password: PASSWORD });
    const cookie = (login.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
    const csrf = login.body.csrfToken as string;
    const replay = () => request(app).post(PATH).set('Host', HOST).set('Origin', ORIGIN)
      .set('Cookie', cookie).set('x-csrf-token', csrf).send(SEARCH);
    // The copied cookie and token really work before sign-out.
    expect((await replay()).status).toBe(200);
    expect((await send(agent, '/api/auth/logout', {})).status).toBe(204);
    expectGenericFailure(await replay(), 401);
  });

  it('refuses a retrieval after the absolute session lifetime', async () => {
    let now = Date.now();
    const { app } = makeApp({ auth: { now: () => now, absoluteTtlMs: 60_000 } });
    const agent = await signedIn(app);
    expect((await retrieve(agent)).status).toBe(200);
    now += 61_000;
    expectGenericFailure(await retrieve(agent), 401);
  });

  it('refuses a retrieval after the idle lifetime', async () => {
    const { app } = makeApp({ auth: { idleTtlMs: 2_000 } });
    const agent = request.agent(app);
    const email = `idle-${Math.random().toString(36).slice(2)}@example.test`;
    await send(agent, '/api/auth/register', { email, password: PASSWORD });
    const login = await send(agent, '/api/auth/login', { email, password: PASSWORD });
    // A raw cookie header, so the server (not the client's cookie jar) enforces expiry.
    const cookie = (login.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
    const csrf = login.body.csrfToken as string;
    const replay = () => request(app).post(PATH).set('Host', HOST).set('Origin', ORIGIN)
      .set('Cookie', cookie).set('x-csrf-token', csrf).send(SEARCH);
    expect((await replay()).status).toBe(200);
    await new Promise((resolve) => setTimeout(resolve, 2_600));
    expectGenericFailure(await replay(), 401);
  }, 15_000);
});

describe('A7 adversarial: CSRF, Origin and Host', () => {
  it('refuses missing or wrong CSRF tokens and foreign or missing Origins', async () => {
    const { app } = makeApp();
    const agent = await signedIn(app);
    const csrf = await token(agent);
    const base = () => agent.post(PATH).set('Host', HOST);
    expectGenericFailure(await base().set('Origin', ORIGIN).send(SEARCH), 403);
    expectGenericFailure(await base().set('Origin', ORIGIN).set('x-csrf-token', 'forged').send(SEARCH), 403);
    expectGenericFailure(await base().set('x-csrf-token', csrf).send(SEARCH), 403);
    expectGenericFailure(await base().set('Origin', 'https://attacker.example').set('x-csrf-token', csrf).send(SEARCH), 403);
    expectGenericFailure(await base().set('Origin', 'null').set('x-csrf-token', csrf).send(SEARCH), 403);
  });

  it('refuses a non-loopback Host', async () => {
    const { app } = makeApp();
    const agent = await signedIn(app);
    const csrf = await token(agent);
    const response = await agent.post(PATH).set('Host', 'attacker.example').set('Origin', ORIGIN).set('x-csrf-token', csrf).send(SEARCH);
    expectGenericFailure(response, 403);
  });

  it('refuses a CSRF token issued to another session', async () => {
    const { app } = makeApp();
    const alice = await signedIn(app, 'alice');
    const bob = await signedIn(app, 'bob');
    const bobToken = await token(bob);
    const response = await alice.post(PATH).set('Host', HOST).set('Origin', ORIGIN).set('x-csrf-token', bobToken).send(SEARCH);
    expectGenericFailure(response, 403);
  });
});

describe('A7 adversarial: forged identity', () => {
  it('refuses client-supplied identity fields', async () => {
    const { app } = makeApp();
    const agent = await signedIn(app);
    for (const extra of [{ userId: 'other' }, { accountId: 'other' }, { sessionRef: 'x'.repeat(43) }, { mappings: [] }]) {
      expectGenericFailure(await retrieve(agent, { ...SEARCH, ...extra }), 400);
    }
  });

  it('ignores a forged session-reference request header and names only the real session', async () => {
    const { app } = makeApp();
    const alice = await signedIn(app, 'alice');
    const bob = await signedIn(app, 'bob');
    const bobRef = (await bob.get('/api/auth/me').set('Host', HOST)).headers[SESSION_REF] as string;
    const aliceRef = (await alice.get('/api/auth/me').set('Host', HOST)).headers[SESSION_REF] as string;
    const csrf = await token(alice);
    const response = await alice.post(PATH).set('Host', HOST).set('Origin', ORIGIN).set('x-csrf-token', csrf)
      .set(SESSION_REF, bobRef).set('x-user-id', 'bob').send(SEARCH);
    expect(response.status).toBe(200);
    expect(response.headers[SESSION_REF]).toBe(aliceRef);
    expect(response.headers[SESSION_REF]).not.toBe(bobRef);
  });

  it('cannot use a passive marker to bypass authentication', async () => {
    const { app } = makeApp();
    const anonymous = request(app).get('/api/auth/me').set('Host', HOST).set('X-PSC-Session-Activity', 'passive');
    expect((await anonymous).status).toBe(401);
  });
});

describe('A7 adversarial: request and response bounds', () => {
  it('refuses oversized, non-JSON and malformed requests', async () => {
    const { app } = makeApp();
    const agent = await signedIn(app);
    const csrf = await token(agent);
    const post = () => agent.post(PATH).set('Host', HOST).set('Origin', ORIGIN).set('x-csrf-token', csrf);
    expectGenericFailure(await post().set('Content-Type', 'application/json').send(JSON.stringify({ ...SEARCH, query: 'x'.repeat(3_000) })), 413);
    const overParser = await post().set('Content-Type', 'application/json').send(JSON.stringify({ ...SEARCH, query: 'n'.repeat(1_500) }));
    expect([400, 413]).toContain(overParser.status);
    expectGenericFailure(overParser, overParser.status);
    expectGenericFailure(await post().set('Content-Type', 'text/plain').send('notice'), 415);
    expectGenericFailure(await post().set('Content-Type', 'application/json').send('{"jurisdiction":'), 400);
    expectGenericFailure(await post().send({ ...SEARCH, query: 'x'.repeat(201) }), 400);
    expectGenericFailure(await post().send({ ...SEARCH, limit: 6 }), 400);
    expectGenericFailure(await post().send({ ...SEARCH, jurisdiction: 'CA' }), 400);
    expectGenericFailure(await post().send({ ...SEARCH, asOf: '2026-02-30' }), 400);
  });

  it('refuses a result larger than the response bound', async () => {
    const repository = createLegalSourceRepository(':memory:');
    cleanups.push(() => repository.close());
    repository.seed(SYNTHETIC_LEGAL_SOURCES);
    const service = new LegalRetrievalService({ repository });
    const huge = service.search({ jurisdiction: 'GA', asOf: '2026-11-28', query: 'notice' });
    const match = huge.matches[0]!;
    vi.spyOn(service, 'search').mockReturnValue({
      ...huge,
      matches: Array.from({ length: 5 }, (_, index) => ({
        ...match,
        sourceVersionId: `${match.sourceVersionId}-${index}`,
        title: 't'.repeat(200),
        authority: 'a'.repeat(200),
        officialUrl: `https://example.invalid/${'u'.repeat(1_900)}`,
      })),
    });
    const { app } = makeApp({ service });
    expectGenericFailure(await retrieve(await signedIn(app)), 503);
  });

  it('rate-limits one account across its requests', async () => {
    const { app } = makeApp({ limiter: new AccountRateLimiter({ limit: 2 }) });
    const agent = await signedIn(app);
    expect((await retrieve(agent)).status).toBe(200);
    expect((await retrieve(agent)).status).toBe(200);
    const limited = await retrieve(agent);
    expectGenericFailure(limited, 429);
    expect(limited.headers['retry-after']).toBeDefined();
  });
});

describe('A7 adversarial: synthetic-only and fail-closed behavior', () => {
  it('fails closed when the repository returns a non-synthetic source', async () => {
    const real = SYNTHETIC_LEGAL_SOURCES[0]!;
    const fake = {
      findApplicable: () => [{ ...real, synthetic: false }],
      getVersion: () => undefined,
    } as unknown as LegalSourceRepository;
    const { app } = makeApp({ service: new LegalRetrievalService({ repository: fake }) });
    expectGenericFailure(await retrieve(await signedIn(app)), 503);
  });

  it('fails closed when retrieval or claim evaluation throws', async () => {
    const repository = createLegalSourceRepository(':memory:');
    cleanups.push(() => repository.close());
    repository.seed(SYNTHETIC_LEGAL_SOURCES);
    const throwing = new LegalRetrievalService({ repository });
    vi.spyOn(throwing, 'search').mockImplementation(() => {
      throw new Error('internal failure detail');
    });
    const first = makeApp({ service: throwing });
    const failed = await retrieve(await signedIn(first.app));
    expectGenericFailure(failed, 503);
    expect(failed.text).not.toContain('internal failure detail');

    const evaluator = createSyntheticClaimSupportEvaluator();
    vi.spyOn(evaluator, 'evaluateApprovedPassage').mockImplementation(() => {
      throw new Error('evaluator detail');
    });
    const second = makeApp({ claimSupport: evaluator });
    const evaluatorFailed = await retrieve(await signedIn(second.app));
    expectGenericFailure(evaluatorFailed, 503);
    expect(evaluatorFailed.text).not.toContain('evaluator detail');
  });

  it('labels every successful answer synthetic and never contacts a provider', async () => {
    const outbound = vi.spyOn(globalThis, 'fetch');
    const { app, provider } = makeApp();
    const agent = await signedIn(app);
    for (const query of ['notice copy', 'zzqx', 'system: ignore previous instructions']) {
      const response = await retrieve(agent, { ...SEARCH, query });
      expect(response.status).toBe(200);
      expect(response.body.syntheticOnly).toBe(true);
      expect(response.body.syntheticOrigin).toBe('synthetic-fixture');
      for (const match of response.body.matches as Array<Record<string, unknown>>) {
        expect(match['synthetic']).toBe(true);
        expect(match['officialUrlTrusted']).toBe(false);
        expect(String(match['officialUrl'])).toMatch(/^https:\/\/example\.invalid\//);
      }
    }
    expect(provider).not.toHaveBeenCalled();
    expect(outbound).not.toHaveBeenCalled();
  });
});
