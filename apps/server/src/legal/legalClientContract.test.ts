/**
 * MYRA-L1 R2: API-to-client contract. The production client runs against the
 * actual application (real auth and session store, production synthetic corpus,
 * synthetic claim evaluator, retrieval service and router); nothing mocks away
 * the A4 evaluation. Each response is relayed byte-for-byte unless a test
 * deliberately alters it to prove the client rejects that inconsistency.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestLegalRetrieval, type LegalRequestInput, type LegalResponse } from '../../../web/src/legal/legalClient';
import { createApp, LOCAL_ORIGINS } from '../app';
import { createAuth } from '../auth/auth';
import { AttemptRegistry } from '../avatar/attemptRegistry';
import { createLegalRouter } from './legalRoutes';
import { LegalRetrievalService } from './retrievalService';
import { createLegalSourceRepository } from './sourceRepository';
import { createSyntheticClaimSupportEvaluator, SYNTHETIC_CLAIM_MAPPINGS } from './syntheticClaims';
import { SYNTHETIC_LEGAL_SOURCES } from './syntheticCorpus';

const HOST = '127.0.0.1:3001';
const ORIGIN = LOCAL_ORIGINS[0];
const PASSWORD = 'correct horse battery staple';

type Agent = ReturnType<typeof request.agent>;
type Transform = (body: Record<string, unknown>) => unknown;

const cleanups: Array<() => void> = [];
afterEach(() => {
  vi.unstubAllGlobals();
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
});

function makeApp(evaluate: boolean): Express {
  const dir = mkdtempSync(join(tmpdir(), 'psc-legal-contract-'));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  const auth = createAuth({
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
        auth,
        service: new LegalRetrievalService({ repository }),
        ...(evaluate ? { claimSupport: createSyntheticClaimSupportEvaluator() } : {}),
      }),
    },
  });
}

async function signIn(agent: Agent): Promise<void> {
  for (const path of ['/api/auth/register', '/api/auth/login']) {
    const token = (await agent.get('/api/auth/csrf').set('Host', HOST)).body.csrfToken as string;
    await agent.post(path).set('Host', HOST).set('Origin', ORIGIN).set('x-csrf-token', token)
      .send({ email: 'contract@example.test', password: PASSWORD });
  }
}

/** Route the browser client's same-origin fetches to the real app. */
function bridge(agent: Agent, transform?: Transform): void {
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const path = String(input);
    const method = init.method ?? 'GET';
    let req = method === 'POST' ? agent.post(path) : agent.get(path);
    req = req.set('Host', HOST);
    if (method === 'POST') req = req.set('Origin', ORIGIN);
    for (const [name, value] of Object.entries((init.headers ?? {}) as Record<string, string>)) req = req.set(name, value);
    const res = await (method === 'POST' ? req.send(JSON.parse(String(init.body))) : req);
    const headers = new Headers();
    for (const [name, value] of Object.entries(res.headers)) {
      if (typeof value === 'string') headers.set(name, value);
    }
    let text = res.text;
    if (transform !== undefined && path === '/api/legal/retrieve' && res.status === 200) {
      text = JSON.stringify(transform(JSON.parse(text) as Record<string, unknown>));
    }
    return new Response(text, { status: res.status, headers });
  });
}

async function client(evaluate: boolean, transform?: Transform) {
  const agent = request.agent(makeApp(evaluate));
  await signIn(agent);
  bridge(agent, transform);
  return (input: LegalRequestInput): Promise<LegalResponse> =>
    requestLegalRetrieval(input, new AbortController().signal);
}

const GA: LegalRequestInput = { jurisdiction: 'GA', asOf: '2026-06-01', query: 'fictional notice copy' };
const NE: LegalRequestInput = { jurisdiction: 'NE', asOf: '2026-06-01', query: 'fictional background check copy' };

function firstMatch(body: Record<string, unknown>): Record<string, unknown> {
  return (body['matches'] as Array<Record<string, unknown>>)[0]!;
}

function withFirstMatch(change: (match: Record<string, unknown>) => Record<string, unknown>): Transform {
  return (body) => ({ ...body, matches: [change(firstMatch(body)), ...(body['matches'] as unknown[]).slice(1)] });
}

describe('legal API-to-client contract (R2)', () => {
  it('accepts the evaluated production response and exposes only server-supported claims', async () => {
    const retrieve = await client(true);
    for (const [input, mapping] of [[GA, SYNTHETIC_CLAIM_MAPPINGS[0]!], [NE, SYNTHETIC_CLAIM_MAPPINGS[1]!]] as const) {
      const result = await retrieve(input);
      expect(result.status).toBe('ok');
      expect(result.claimSupport).toBe('evaluated');
      expect(result.matches[0]!.claimStatus).toBe('supported');
      expect(result.matches[0]!.claim).toEqual({ claimId: mapping.claimId, text: mapping.claimText, status: 'supported' });
      for (const match of result.matches) {
        expect(match.claimStatus).toBeDefined();
        expect(match.claim !== null && match.claim !== undefined).toBe(match.claimStatus === 'supported');
      }
    }
  });

  it('accepts production abstention and unevaluated responses', async () => {
    const evaluated = await client(true);
    const abstained = await evaluated({ jurisdiction: 'GA', asOf: '2026-06-01', query: 'zzqx' });
    expect(abstained).toMatchObject({ status: 'abstained', matches: [], uncertainty: [] });
    expect(typeof abstained.reason).toBe('string');

    const unevaluated = await (await client(false))(GA);
    expect(unevaluated.claimSupport).toBe('not-evaluated');
    for (const match of unevaluated.matches) {
      expect(match.claimStatus).toBe('not-evaluated');
      expect(match.claim).toBeNull();
    }
  });

  // Ten real sign-ins (Argon2) take ~5 s, right at vitest's default timeout, so
  // under load this timed out intermittently. Only the time limit changes.
  it('rejects real production responses altered into contradictory or unverified claim states', { timeout: 30_000 }, async () => {
    const alterations: Transform[] = [
      withFirstMatch((match) => ({ ...match, claimStatus: 'unsupported' })),
      withFirstMatch((match) => ({ ...match, claimStatus: 'conflicting' })),
      withFirstMatch((match) => ({ ...match, claim: null })),
      withFirstMatch(({ claimStatus: _omitted, ...match }) => match),
      (body) => ({ ...body, claimSupport: 'not-evaluated' }),
      (body) => ({ ...body, matches: [firstMatch(body), firstMatch(body)] }),
      withFirstMatch((match) => ({ ...match, sourceVersionId: 'syn-ga-other-v1' })),
      (body) => ({ ...body, status: 'unavailable', reason: null, matches: [] }),
      (body) => ({ ...body, status: 'abstained', reason: 'x'.repeat(201), matches: [] }),
      (body) => ({ ...body, uncertainty: ['Rely on this as the final answer'] }),
    ];
    for (const alteration of alterations) {
      const retrieve = await client(true, alteration);
      await expect(retrieve(GA)).rejects.toMatchObject({ message: 'invalid-response' });
    }
  });

  it('rejects an unevaluated production response altered to claim verification', async () => {
    const retrieve = await client(false, withFirstMatch((match) => ({
      ...match,
      claimStatus: 'supported',
      claim: { claimId: 'forged', text: String(match['excerpt']), status: 'supported' },
    })));
    await expect(retrieve(GA)).rejects.toMatchObject({ message: 'invalid-response' });
  });
});
