import { createHash } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import type { AuthDependencies } from '../auth/auth';
import { ClaimSupportEvaluator, type ApprovedClaimPassage } from './claimSupport';
import { createLegalRouter } from './legalRoutes';
import { AccountRateLimiter } from './rateLimiter';
import { LegalRetrievalService } from './retrievalService';
import { createLegalSourceRepository } from './sourceRepository';
import type { SourceVersionInput } from './sourceRegistry';
import { createSyntheticClaimSupportEvaluator, SYNTHETIC_CLAIM_MAPPINGS } from './syntheticClaims';
import { SYNTHETIC_LEGAL_SOURCES } from './syntheticCorpus';

const HOST = '127.0.0.1:3001';
const ORIGIN = 'http://127.0.0.1:5173';
const CSRF = 'test-csrf-token';
const BODY = { jurisdiction: 'GA', asOf: '2026-06-01', query: 'employees may request' };
const repositories: Array<ReturnType<typeof createLegalSourceRepository>> = [];

function checksum(content: string): string {
  return `sha256:${createHash('sha256').update(content, 'utf8').digest('hex')}`;
}

function source(): SourceVersionInput {
  const content = 'Synthetic notice guidance. Employees may request a copy of the notice.';
  return {
    sourceId: 'syn-ga-source',
    sourceVersionId: 'syn-ga-source-v1',
    authority: 'Synthetic Georgia Authority',
    title: 'Synthetic notice guidance',
    officialUrl: 'https://example.invalid/ga/source',
    jurisdiction: 'GA',
    versionLabel: 'v1',
    retrievedAt: '2026-01-01T00:00:00.000Z',
    reviewedAt: '2026-01-02T00:00:00.000Z',
    reviewStatus: 'reviewed',
    effectiveFrom: '2026-01-01',
    effectiveTo: '2026-12-31',
    content,
    excerpt: content,
    checksum: checksum(content),
    synthetic: true,
  };
}

function fakeAuth(): AuthDependencies {
  const fake = {
    requireLoopbackHost: (req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (req.headers.host !== HOST) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      next();
    },
    requireAuth: (req: express.Request, res: express.Response, next: express.NextFunction) => {
      const user = req.headers['x-test-user'];
      if (typeof user !== 'string' || user.length === 0) {
        res.status(401).json({ error: 'unauthenticated' });
        return;
      }
      req.user = { id: user, email: `${user}@example.invalid` };
      next();
    },
    requireExactOrigin: (req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (req.headers.origin !== ORIGIN) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      next();
    },
    csrfProtection: (req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (req.headers['x-csrf-token'] !== CSRF) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      next();
    },
    isAuthorized: (req: express.Request) => typeof req.user?.id === 'string',
    sessionReference: (req: express.Request) =>
      req.user === undefined ? null : `test-session-reference-${req.user.id}`,
    rejectUnauthorized: (_req: express.Request, res: express.Response) => {
      res.status(401).json({ error: 'unauthenticated' });
    },
  } as unknown as AuthDependencies;
  return fake;
}

function makeApp(
  rateLimiter?: AccountRateLimiter,
  claimSupport?: ClaimSupportEvaluator,
) {
  const repo = createLegalSourceRepository(':memory:');
  repositories.push(repo);
  repo.seed([source()]);
  const service = new LegalRetrievalService({ repository: repo });
  const app = express();
  app.use(createLegalRouter({
    auth: fakeAuth(),
    service,
    ...(rateLimiter ? { rateLimiter } : {}),
    ...(claimSupport ? { claimSupport } : {}),
  }));
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    const status = typeof error === 'object' && error !== null ? (error as { status?: unknown }).status : undefined;
    if (status === 413) {
      res.status(413).json({ error: 'payload-too-large' });
      return;
    }
    res.status(400).json({ error: 'bad-request' });
  });
  return app;
}

function makeAppWith(sources: readonly SourceVersionInput[], claimSupport: ClaimSupportEvaluator) {
  const repo = createLegalSourceRepository(':memory:');
  repositories.push(repo);
  repo.seed(sources);
  const app = express();
  app.use(createLegalRouter({
    auth: fakeAuth(),
    service: new LegalRetrievalService({ repository: repo }),
    claimSupport,
  }));
  return app;
}

function contrarySource(): SourceVersionInput {
  const content = 'Synthetic contrary guidance. Employees may not obtain copies.';
  return {
    ...source(),
    sourceId: 'syn-ga-contrary',
    sourceVersionId: 'syn-ga-contrary-v1',
    title: 'Synthetic contrary guidance',
    officialUrl: 'https://example.invalid/ga/contrary',
    content,
    excerpt: content,
    checksum: checksum(content),
  };
}

function post(app: express.Express, body: unknown = BODY, user = 'user1', options: { origin?: string | null; csrf?: string | null } = {}) {
  let req = request(app)
    .post('/api/legal/retrieve')
    .set('Host', HOST)
    .set('x-test-user', user);
  if (options.origin !== null) req = req.set('Origin', options.origin ?? ORIGIN);
  if (options.csrf !== null) req = req.set('x-csrf-token', options.csrf ?? CSRF);
  return req.send(body as object);
}

afterEach(() => {
  for (const repo of repositories.splice(0)) repo.close();
});

describe('POST /api/legal/retrieve', () => {
  it('evaluates only server-owned approved mappings and withholds unverified claims', async () => {
    const fixture = source();
    const mapping: ApprovedClaimPassage = {
      claimId: 'claim-copy',
      claimText: fixture.content,
      sourceVersionId: fixture.sourceVersionId,
      passageStart: 0,
      passageEnd: fixture.content.length,
      stance: 'supports',
    };
    const evaluator = new ClaimSupportEvaluator({ sources: [fixture], mappings: [mapping] });
    const res = await post(makeApp(undefined, evaluator));
    expect(res.status).toBe(200);
    expect(res.body.claimSupport).toBe('evaluated');
    expect(res.body.matches[0].claimStatus).toBe('supported');
    expect(res.body.matches[0].claim).toMatchObject({
      claimId: 'claim-copy',
      status: 'supported',
    });
    expect(res.body.matches[0].claim.text).toBe(fixture.content);
  });

  it('reaches supported synthetic claims through the production corpus, mappings and retrieval spans', async () => {
    const app = makeAppWith(SYNTHETIC_LEGAL_SOURCES, createSyntheticClaimSupportEvaluator());
    for (const [jurisdiction, query, mapping] of [
      ['GA', 'fictional notice copy', SYNTHETIC_CLAIM_MAPPINGS[0]!],
      ['NE', 'fictional background check copy', SYNTHETIC_CLAIM_MAPPINGS[1]!],
    ] as const) {
      const res = await post(app, { jurisdiction, asOf: '2026-06-01', query });
      expect(res.status).toBe(200);
      const match = res.body.matches[0];
      // The production retrieval span is wider than the approved claim span.
      expect(match.passageStart).toBeLessThanOrEqual(mapping.passageStart);
      expect(match.passageEnd).toBeGreaterThanOrEqual(mapping.passageEnd);
      expect(match.claimStatus).toBe('supported');
      expect(match.claim).toEqual({ claimId: mapping.claimId, text: mapping.claimText, status: 'supported' });
    }
  });

  it('fails closed when the retrieved passage text differs from the reviewed source version', async () => {
    const fixture = source();
    const tamperedContent = fixture.content.replace('request', 'demand!');
    const tampered = { ...fixture, content: tamperedContent, excerpt: tamperedContent, checksum: checksum(tamperedContent) };
    const evaluator = new ClaimSupportEvaluator({
      sources: [fixture],
      mappings: [{
        claimId: 'claim-copy',
        claimText: fixture.content,
        sourceVersionId: fixture.sourceVersionId,
        passageStart: 0,
        passageEnd: fixture.content.length,
        stance: 'supports',
      }],
    });
    const res = await post(makeAppWith([tampered], evaluator), { ...BODY, query: 'employees may' });
    expect(res.status).toBe(200);
    expect(res.body.matches[0].claimStatus).not.toBe('supported');
    expect(res.body.matches[0].claim).toBeNull();
  });

  it('withholds a claim when contradictory evidence ranks outside the returned result limit', async () => {
    const supporting = source();
    const contrary = contrarySource();
    const contraryText = 'Employees may not obtain copies.';
    const evaluator = new ClaimSupportEvaluator({
      sources: [supporting, contrary],
      mappings: [
        {
          claimId: 'claim-copy',
          claimText: supporting.content,
          sourceVersionId: supporting.sourceVersionId,
          passageStart: 0,
          passageEnd: supporting.content.length,
          stance: 'supports',
        },
        {
          claimId: 'claim-copy',
          claimText: supporting.content,
          sourceVersionId: contrary.sourceVersionId,
          passageStart: contrary.content.indexOf(contraryText),
          passageEnd: contrary.content.indexOf(contraryText) + contraryText.length,
          stance: 'contradicts',
        },
      ],
    });
    const app = makeAppWith([supporting, contrary], evaluator);
    const limited = await post(app, { ...BODY, limit: 1 });
    expect(limited.status).toBe(200);
    expect(limited.body.matches).toHaveLength(1);
    expect(limited.body.matches[0].sourceVersionId).toBe(supporting.sourceVersionId);
    expect(limited.body.matches[0].claimStatus).toBe('conflicting');
    expect(limited.body.matches[0].claim).toBeNull();
    // A query that never retrieves the contradicting source must not conceal it either.
    const narrow = await post(app, { ...BODY, query: 'notice' });
    expect(narrow.body.matches.map((m: { sourceVersionId: string }) => m.sourceVersionId)).toEqual([
      supporting.sourceVersionId,
    ]);
    expect(narrow.body.matches[0].claimStatus).toBe('conflicting');
    expect(narrow.body.matches[0].claim).toBeNull();
  });

  it('requires authentication', async () => {
    const app = makeApp();
    const res = await request(app).post('/api/legal/retrieve').set('Host', HOST).set('Origin', ORIGIN).send(BODY);
    expect(res.status).toBe(401);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('returns synthetic retrieval without claiming verification', async () => {
    const res = await post(makeApp());
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.status).toBe('ok');
    expect(res.body.syntheticOnly).toBe(true);
    expect(res.body.syntheticOrigin).toBe('synthetic-fixture');
    expect(res.body.claimSupport).toBe('not-evaluated');
    expect(res.body.matches[0].synthetic).toBe(true);
    expect(res.body.matches[0].officialUrlTrusted).toBe(false);
    expect(res.body.matches[0].citationId).toMatch(/^cit_syn-ga-source-v1_/);
    expect(JSON.stringify(res.body)).not.toContain('test-csrf-token');
  });

  it('rejects missing origin and CSRF', async () => {
    const app = makeApp();
    expect((await post(app, BODY, 'user1', { origin: null })).status).toBe(403);
    expect((await post(app, BODY, 'user1', { csrf: null })).status).toBe(403);
  });

  it('rejects cross-origin requests and a forged account field', async () => {
    const app = makeApp();
    expect((await post(app, { ...BODY, accountId: 'victim' })).status).toBe(400);
    expect((await post(app, BODY, 'user1', { origin: 'https://evil.invalid' })).status).toBe(403);
  });

  it('rejects malformed, extra-field, non-JSON and oversized requests', async () => {
    const app = makeApp();
    expect((await post(app, { ...BODY, extra: true })).status).toBe(400);
    expect((await post(app, { ...BODY, jurisdiction: 'XX' })).status).toBe(400);
    expect((await post(app, { ...BODY, asOf: '2026-02-30' })).status).toBe(400);
    expect((await post(app, { ...BODY, query: 'x'.repeat(201) })).status).toBe(400);
    expect((await post(app, { ...BODY, limit: 6 })).status).toBe(400);
    expect((await request(app).post('/api/legal/retrieve').set('Host', HOST).set('Origin', ORIGIN).set('x-test-user', 'u').set('x-csrf-token', CSRF).set('Content-Type', 'text/plain').send('x')).status).toBe(415);
    expect((await post(app, { ...BODY, query: 'x '.repeat(1500) })).status).toBeGreaterThanOrEqual(400);
  });

  it('maps rate limiting, repository unavailability and method misuse to generic responses', async () => {
    const limiter = new AccountRateLimiter({ limit: 2, maxAccounts: 10 });
    const app = makeApp(limiter);
    expect((await post(app, BODY, 'rate-user')).status).toBe(200);
    expect((await post(app, BODY, 'rate-user')).status).toBe(200);
    const limited = await post(app, BODY, 'rate-user');
    expect(limited.status).toBe(429);
    expect(limited.body).toEqual({ error: 'rate-limited' });
    expect(limited.headers['retry-after']).toBeDefined();
    const other = await post(app, BODY, 'other-user');
    expect(other.status).toBe(200);
    expect((await request(app).get('/api/legal/retrieve').set('Host', HOST).set('x-test-user', 'u').set('Origin', ORIGIN)).status).toBe(405);
  });

  it('keeps adaptive method selection server-owned and out of the response contract', async () => {
    const app = makeApp();
    for (const extra of [{ method: 'bm25' }, { strategy: 'sqlite-term' }, { sql: 'SELECT 1' }]) {
      expect((await post(app, { ...BODY, ...extra })).status).toBe(400);
    }
    for (const query of ['notice', 'employees request', 'employees may request copy']) {
      const res = await post(app, { ...BODY, query });
      expect(res.status).toBe(200);
      expect(Object.keys(res.body).sort()).toEqual([
        'asOf', 'claimSupport', 'disclaimer', 'jurisdiction', 'matches', 'query', 'reason', 'status',
        'syntheticOnly', 'syntheticOrigin', 'uncertainty',
      ]);
      for (const match of res.body.matches as Array<Record<string, unknown>>) {
        expect(match).not.toHaveProperty('score');
        expect(match).not.toHaveProperty('retrieval');
        expect(match.claimStatus).toBe('not-evaluated');
      }
    }
  });

  it('abstains rather than reporting unavailable for over-length query tokens', async () => {
    const app = makeApp();
    const long = 'q'.repeat(65);
    const unmatched = await post(app, { ...BODY, query: long });
    expect(unmatched.status).toBe(200);
    expect(unmatched.body.status).toBe('abstained');
    expect(unmatched.body.reason).toBe('insufficient-evidence');
    expect(unmatched.body.matches).toEqual([]);

    const mixedUnmatched = await post(app, { ...BODY, query: `appeal ${long}` });
    expect(mixedUnmatched.status).toBe(200);
    expect(mixedUnmatched.body.status).toBe('abstained');
    expect(mixedUnmatched.body.reason).toBe('insufficient-evidence');

    const mixed = await post(app, { ...BODY, query: `employees ${long}` });
    expect(mixed.status).toBe(200);
    expect(mixed.body.status).toBe('ok');
    expect(mixed.body.matches.map((match: { sourceVersionId: string }) => match.sourceVersionId)).toEqual(['syn-ga-source-v1']);
  });

  it('shares an account quota across sessions and fails closed at account-key capacity', async () => {
    const limiter = new AccountRateLimiter({ limit: 1, maxAccounts: 2 });
    const app = makeApp(limiter);
    expect((await post(app, BODY, 'account-a')).status).toBe(200);
    // A second session for the same account shares the counter.
    expect((await post(app, BODY, 'account-a')).status).toBe(429);
    expect((await post(app, BODY, 'account-b')).status).toBe(200);
    const capacity = await post(app, BODY, 'account-c');
    expect(capacity.status).toBe(429);
    expect(limiter.size).toBe(2);
  });
});
