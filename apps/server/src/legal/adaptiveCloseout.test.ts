/**
 * MYRA adaptive retrieval closeout: evidence-quality fallback through the real
 * router, retrieval service, repository, local strategies and claim evaluator,
 * plus local resource bounds. Synthetic fixtures only.
 */
import { createHash } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import type { AuthDependencies } from '../auth/auth';
import { ClaimSupportEvaluator, type ApprovedClaimPassage } from './claimSupport';
import { createLegalRouter } from './legalRoutes';
import { LegalRetrievalService, type LegalRetrievalOptions } from './retrievalService';
import { LOCAL_STRATEGIES, type RetrievalMethod, type RetrievalStrategy } from './retrievalStrategies';
import {
  createLegalSourceRepository,
  LegalSourceBoundError,
  MAX_APPLICABLE_CONTENT_CHARS,
  MAX_APPLICABLE_SOURCES,
  type LegalSourceRepository,
} from './sourceRepository';
import type { SourceVersionInput } from './sourceRegistry';

const HOST = '127.0.0.1:3001';
const ORIGIN = 'http://127.0.0.1:5173';
const AS_OF = '2026-06-01';
const CLAIM = 'Employees may request a copy of the notice.';
const DENSE_CLAIM = 'Workers may copy each copy of a copy record.';
const cleanups: Array<() => void> = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
});

function checksum(content: string): string {
  return `sha256:${createHash('sha256').update(content, 'utf8').digest('hex')}`;
}

function source(id: string, content: string, overrides: Partial<SourceVersionInput> = {}): SourceVersionInput {
  return {
    sourceId: id,
    sourceVersionId: `${id}-v1`,
    authority: 'Synthetic Georgia Authority',
    title: `Synthetic ${id}`,
    officialUrl: `https://example.invalid/${id}`,
    jurisdiction: 'GA',
    versionLabel: 'v1',
    retrievedAt: '2026-01-01T00:00:00.000Z',
    reviewedAt: '2026-01-02T00:00:00.000Z',
    reviewStatus: 'reviewed',
    effectiveFrom: '2026-01-01',
    effectiveTo: null,
    content,
    excerpt: content,
    checksum: checksum(content),
    synthetic: true,
    ...overrides,
  };
}

const FILLER = Array.from({ length: 120 }, () => 'filler').join(' ');
// Three "copy" occurrences in a long document: first by SQLite term count,
// below CLAIMED under BM25 length normalization.
const DENSE = source('syn-dense', `${DENSE_CLAIM} ${FILLER}`);
// One "copy" in a short document that carries the approved claim.
const CLAIMED = source('syn-claimed', `Synthetic guidance. ${CLAIM}`);
// Shares no search term with the queries, so retrieval never returns it.
const CONTRARY = source('syn-contrary', 'Synthetic contrary text. Workers are refused any duplicate.');

function mapping(
  target: SourceVersionInput,
  claimText: string,
  stance: 'supports' | 'contradicts',
  claimId: string,
): ApprovedClaimPassage {
  const found = target.content.indexOf(claimText);
  return {
    claimId,
    claimText,
    sourceVersionId: target.sourceVersionId,
    passageStart: found >= 0 ? found : 0,
    passageEnd: found >= 0 ? found + claimText.length : target.content.length,
    stance,
  };
}

const CLAIMED_SUPPORTS = mapping(CLAIMED, CLAIM, 'supports', 'syn-copy');

function fakeAuth(): AuthDependencies {
  const pass = (_req: express.Request, _res: express.Response, next: express.NextFunction) => next();
  return {
    requireLoopbackHost: pass,
    requireAuth: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      req.user = { id: 'user1', email: 'user1@example.invalid' };
      next();
    },
    requireExactOrigin: pass,
    csrfProtection: pass,
    isAuthorized: () => true,
    sessionReference: () => 'test-session-reference-user1',
    rejectUnauthorized: (_req: express.Request, res: express.Response) => {
      res.status(401).json({ error: 'unauthenticated' });
    },
  } as unknown as AuthDependencies;
}

type Counted = Record<RetrievalMethod, RetrievalStrategy> & { calls: Record<RetrievalMethod, number> };

/** The real local strategies, counted. Selection and fallback stay in the service. */
function countedStrategies(): Counted {
  const calls: Record<RetrievalMethod, number> = { bm25: 0, 'sqlite-term': 0, hybrid: 0 };
  const wrap = (method: RetrievalMethod): RetrievalStrategy => (ctx) => {
    calls[method] += 1;
    return LOCAL_STRATEGIES[method](ctx);
  };
  return { bm25: wrap('bm25'), 'sqlite-term': wrap('sqlite-term'), hybrid: wrap('hybrid'), calls };
}

function appWith(
  served: readonly SourceVersionInput[],
  evaluator: ClaimSupportEvaluator | undefined,
  options: Omit<LegalRetrievalOptions, 'repository'> = {},
) {
  const repository = createLegalSourceRepository(':memory:');
  cleanups.push(() => repository.close());
  repository.seed(served);
  const app = express();
  app.use(createLegalRouter({
    auth: fakeAuth(),
    service: new LegalRetrievalService({ repository, ...options }),
    ...(evaluator ? { claimSupport: evaluator } : {}),
  }));
  return { app, repository };
}

async function retrieve(app: express.Express, query: string, limit = 1) {
  return request(app)
    .post('/api/legal/retrieve')
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .send({ jurisdiction: 'GA', asOf: AS_OF, query, limit });
}

type Match = { sourceVersionId: string; claimStatus: string; claim: { text: string; status: string } | null };

describe('evidence-quality fallback through the production router and claim evaluator', () => {
  it('returns the supported claim from the first method without trying another', async () => {
    const strategies = countedStrategies();
    const evaluator = new ClaimSupportEvaluator({ sources: [DENSE, CLAIMED], mappings: [CLAIMED_SUPPORTS] });
    const { app } = appWith([DENSE, CLAIMED], evaluator, { strategies });
    const response = await retrieve(app, 'request');
    expect(response.status).toBe(200);
    const matches = response.body.matches as Match[];
    expect(matches.map((match) => match.sourceVersionId)).toEqual([CLAIMED.sourceVersionId]);
    expect(matches[0]!.claimStatus).toBe('supported');
    expect(matches[0]!.claim).toEqual({ claimId: 'syn-copy', text: CLAIM, status: 'supported' });
    expect(strategies.calls).toEqual({ 'sqlite-term': 1, bm25: 0, hybrid: 0 });
  });

  it('falls back to the next local method when the first yields no approved evidence', async () => {
    const evaluator = new ClaimSupportEvaluator({ sources: [DENSE, CLAIMED], mappings: [CLAIMED_SUPPORTS] });
    // Precondition: without claim evaluation the first method's top passage is DENSE.
    const plain = appWith([DENSE, CLAIMED], undefined);
    const baseline = await retrieve(plain.app, 'copy');
    expect((baseline.body.matches as Match[]).map((match) => match.sourceVersionId)).toEqual([DENSE.sourceVersionId]);

    const strategies = countedStrategies();
    const { app } = appWith([DENSE, CLAIMED], evaluator, { strategies });
    const response = await retrieve(app, 'copy');
    expect(response.status).toBe(200);
    const matches = response.body.matches as Match[];
    expect(matches.map((match) => match.sourceVersionId)).toEqual([CLAIMED.sourceVersionId]);
    expect(matches[0]!.claimStatus).toBe('supported');
    expect(matches[0]!.claim?.text).toBe(CLAIM);
    expect(strategies.calls).toEqual({ 'sqlite-term': 1, bm25: 1, hybrid: 0 });
  });

  it('keeps the public response shape unchanged after a fallback', async () => {
    const evaluator = new ClaimSupportEvaluator({ sources: [DENSE, CLAIMED], mappings: [CLAIMED_SUPPORTS] });
    const { app } = appWith([DENSE, CLAIMED], evaluator);
    const response = await retrieve(app, 'copy');
    expect(Object.keys(response.body).sort()).toEqual([
      'asOf', 'claimSupport', 'disclaimer', 'jurisdiction', 'matches', 'query', 'reason', 'status',
      'syntheticOnly', 'syntheticOrigin', 'uncertainty',
    ]);
    expect(JSON.stringify(response.body)).not.toMatch(/bm25|sqlite|hybrid|attempt|method/i);
  });

  it('preserves a conflict from the first method and never evades it with another method', async () => {
    const strategies = countedStrategies();
    const evaluator = new ClaimSupportEvaluator({
      sources: [DENSE, CLAIMED, CONTRARY],
      mappings: [
        mapping(DENSE, DENSE_CLAIM, 'supports', 'syn-dense'),
        mapping(CONTRARY, DENSE_CLAIM, 'contradicts', 'syn-dense'),
        CLAIMED_SUPPORTS,
      ],
    });
    const { app } = appWith([DENSE, CLAIMED, CONTRARY], evaluator, { strategies });
    const response = await retrieve(app, 'copy');
    expect(response.status).toBe(200);
    const matches = response.body.matches as Match[];
    expect(matches.map((match) => match.sourceVersionId)).toEqual([DENSE.sourceVersionId]);
    expect(matches[0]!.claimStatus).toBe('conflicting');
    expect(matches[0]!.claim).toBeNull();
    expect(JSON.stringify(response.body)).not.toContain(CLAIM);
    expect(strategies.calls).toEqual({ 'sqlite-term': 1, bm25: 0, hybrid: 0 });
  });

  it('does not fall back around a withheld integrity mismatch in the first method', async () => {
    const strategies = countedStrategies();
    // The evaluator's record of CONTRARY differs from the served repository's.
    const servedContrary = source('syn-contrary', 'Synthetic altered contrary text.');
    const evaluator = new ClaimSupportEvaluator({
      sources: [DENSE, CLAIMED, CONTRARY],
      mappings: [
        mapping(DENSE, DENSE_CLAIM, 'supports', 'syn-dense'),
        mapping(CONTRARY, DENSE_CLAIM, 'supports', 'syn-dense'),
        CLAIMED_SUPPORTS,
      ],
    });
    const { app } = appWith([DENSE, CLAIMED, servedContrary], evaluator, { strategies });
    const response = await retrieve(app, 'copy');
    expect(response.status).toBe(200);
    const matches = response.body.matches as Match[];
    expect(matches.map((match) => match.sourceVersionId)).toEqual([DENSE.sourceVersionId]);
    expect(matches[0]!.claim).toBeNull();
    expect(matches[0]!.claimStatus).toBe('insufficient');
    expect(strategies.calls).toEqual({ 'sqlite-term': 1, bm25: 0, hybrid: 0 });
  });

  it('stops on a source integrity failure during claim verification without trying another method', async () => {
    const strategies = countedStrategies();
    // Expired, so it is never retrieved, but it is mapped evidence for DENSE's claim.
    const expired = source('syn-expired', `Old guidance. ${DENSE_CLAIM}`, {
      effectiveFrom: '2025-01-01',
      effectiveTo: '2025-12-31',
    });
    const evaluator = new ClaimSupportEvaluator({
      sources: [DENSE, CLAIMED, expired],
      mappings: [
        mapping(DENSE, DENSE_CLAIM, 'supports', 'syn-dense'),
        mapping(expired, DENSE_CLAIM, 'supports', 'syn-dense'),
        CLAIMED_SUPPORTS,
      ],
    });
    const { app, repository } = appWith([DENSE, CLAIMED, expired], evaluator, { strategies });
    repository.db
      .prepare('UPDATE legal_source_versions SET content = ? WHERE source_version_id = ?')
      .run('Corrupted synthetic text.', expired.sourceVersionId);
    const response = await retrieve(app, 'copy');
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: 'unavailable' });
    expect(strategies.calls).toEqual({ 'sqlite-term': 1, bm25: 0, hybrid: 0 });
  });

  it('returns the first method result with claims withheld when every method lacks evidence', async () => {
    const strategies = countedStrategies();
    const unrelated = source('syn-unrelated', 'Synthetic unrelated guidance. Appeals are scheduled monthly.');
    const evaluator = new ClaimSupportEvaluator({
      sources: [DENSE, CLAIMED, unrelated],
      mappings: [mapping(unrelated, 'Appeals are scheduled monthly.', 'supports', 'syn-appeal')],
    });
    const { app } = appWith([DENSE, CLAIMED, unrelated], evaluator, { strategies });
    const response = await retrieve(app, 'copy');
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
    const matches = response.body.matches as Match[];
    expect(matches.map((match) => match.sourceVersionId)).toEqual([DENSE.sourceVersionId]);
    expect(matches[0]!.claim).toBeNull();
    expect(matches[0]!.claimStatus).toBe('not-evaluated');
    expect(strategies.calls).toEqual({ 'sqlite-term': 1, bm25: 1, hybrid: 1 });
  });

  it('runs no evidence fallback when claim support is not configured', async () => {
    const strategies = countedStrategies();
    const { app } = appWith([DENSE, CLAIMED], undefined, { strategies });
    const response = await retrieve(app, 'copy');
    expect((response.body.matches as Match[]).map((match) => match.sourceVersionId)).toEqual([DENSE.sourceVersionId]);
    expect(strategies.calls).toEqual({ 'sqlite-term': 1, bm25: 0, hybrid: 0 });
  });
});

function manySources(count: number, prefix: string): SourceVersionInput[] {
  return Array.from({ length: count }, (_, index) =>
    source(`${prefix}-${index}`, `Synthetic bounded guidance number ${index} about a notice copy.`));
}

function repoWith(sources: readonly SourceVersionInput[]): LegalSourceRepository {
  const repository = createLegalSourceRepository(':memory:');
  cleanups.push(() => repository.close());
  repository.seed(sources);
  return repository;
}

describe('resource bounds on eligible corpus and candidate work', () => {
  it('serves an applicable set at the source-count bound', () => {
    const repository = repoWith(manySources(MAX_APPLICABLE_SOURCES, 'at'));
    expect(repository.findApplicable({ jurisdiction: 'GA', asOf: AS_OF })).toHaveLength(MAX_APPLICABLE_SOURCES);
    const result = new LegalRetrievalService({ repository }).search({ jurisdiction: 'GA', asOf: AS_OF, query: 'notice' });
    expect(result.status).toBe('ok');
  });

  it('fails closed when the applicable set exceeds the source-count bound', () => {
    const repository = repoWith(manySources(MAX_APPLICABLE_SOURCES + 1, 'over'));
    expect(() => repository.findApplicable({ jurisdiction: 'GA', asOf: AS_OF })).toThrow(LegalSourceBoundError);
    const strategies = countedStrategies();
    const result = new LegalRetrievalService({ repository, strategies })
      .search({ jurisdiction: 'GA', asOf: AS_OF, query: 'notice' });
    expect(result.status).toBe('unavailable');
    expect(result.reason).toBe('resource-bound-exceeded');
    expect(result.matches).toEqual([]);
    expect(strategies.calls).toEqual({ 'sqlite-term': 0, bm25: 0, hybrid: 0 });
  });

  it('ignores inapplicable rows when counting the applicable bound', () => {
    const expired = manySources(MAX_APPLICABLE_SOURCES, 'old').map((entry) =>
      ({ ...entry, effectiveFrom: '2025-01-01', effectiveTo: '2025-12-31' }));
    const repository = repoWith([...expired, ...manySources(2, 'live')]);
    expect(repository.findApplicable({ jurisdiction: 'GA', asOf: AS_OF })).toHaveLength(2);
  });

  it('fails closed when applicable content exceeds the character bound', () => {
    // The bound counts content plus excerpt; each fixture's excerpt is 'notice'.
    const half = MAX_APPLICABLE_CONTENT_CHARS / 2 - 'notice'.length;
    const body = (word: string) => `notice ${word.repeat(Math.ceil(half / word.length))}`.slice(0, half);
    const big = (id: string, content: string) => source(id, content, { excerpt: 'notice' });
    const atLimit = repoWith([big('big-a', body('a ')), big('big-b', body('b '))]);
    expect(atLimit.findApplicable({ jurisdiction: 'GA', asOf: AS_OF })).toHaveLength(2);

    const over = repoWith([big('big-c', body('c ')), big('big-d', `${body('d ')}x`)]);
    expect(() => over.findApplicable({ jurisdiction: 'GA', asOf: AS_OF })).toThrow(LegalSourceBoundError);
    const result = new LegalRetrievalService({ repository: over })
      .search({ jurisdiction: 'GA', asOf: AS_OF, query: 'notice' });
    expect(result.status).toBe('unavailable');
    expect(result.reason).toBe('resource-bound-exceeded');
    expect(result.matches).toEqual([]);
  });

  it('counts excerpt characters toward the applicable character bound', () => {
    const content = `notice ${'e '.repeat(MAX_APPLICABLE_CONTENT_CHARS / 2)}`.slice(0, MAX_APPLICABLE_CONTENT_CHARS / 2 + 1);
    const repository = repoWith([source('excerpt-heavy', content)]);
    expect(() => repository.findApplicable({ jurisdiction: 'GA', asOf: AS_OF })).toThrow(LegalSourceBoundError);
  });

  function expectRejectedBeforeMaterialization(repository: LegalSourceRepository): void {
    const statementPrototype = Object.getPrototypeOf(repository.db.prepare('SELECT 1')) as {
      all: (...args: unknown[]) => unknown;
      get: (...args: unknown[]) => unknown;
      iterate: (...args: unknown[]) => unknown;
    };
    const materialized: unknown[] = [];
    const record = (method: 'all' | 'get' | 'iterate') => {
      const original = statementPrototype[method];
      statementPrototype[method] = function (this: unknown, ...args: unknown[]) {
        const result = original.apply(this, args);
        if (method !== 'iterate') materialized.push(result);
        else materialized.push('iterator');
        return result;
      };
      cleanups.push(() => { statementPrototype[method] = original; });
    };
    record('all');
    record('get');
    record('iterate');

    expect(() => repository.findApplicable({ jurisdiction: 'GA', asOf: AS_OF })).toThrow(LegalSourceBoundError);
    const rows = materialized.flatMap((result) => (Array.isArray(result) ? result : [result]));
    expect(rows).not.toContain('iterator');
    for (const row of rows) {
      expect(row).not.toHaveProperty('content');
      expect(row).not.toHaveProperty('excerpt');
    }
  }

  it('rejects an oversized applicable payload before materializing any full source row', () => {
    const half = MAX_APPLICABLE_CONTENT_CHARS / 2;
    const repository = repoWith([
      source('pre-a', `notice ${'a '.repeat(half / 2)}`.slice(0, half)),
      // Content alone exceeds the bound, so the rejection is independent of excerpt counting.
      source('pre-b', `${`notice ${'b '.repeat(half / 2)}`.slice(0, half)}x`),
    ]);
    expectRejectedBeforeMaterialization(repository);
  });

  it('rejects oversized content behind an embedded NUL before materializing any full row', () => {
    // SQLite LENGTH on TEXT stops at the first NUL, so a code-point preflight sees 6 characters.
    const content = `notice\u0000${'n'.repeat(MAX_APPLICABLE_CONTENT_CHARS)}`;
    const repository = repoWith([source('nul-hidden', content, { excerpt: 'notice' })]);
    expectRejectedBeforeMaterialization(repository);
  });

  it('rejects astral content over the UTF-16 bound before materializing any full row', () => {
    // 600,000 code points (under the bound) but 1,200,000 UTF-16 units (over it).
    const content = `notice ${'\u{1F600}'.repeat(600_000)}`;
    expect(content.length).toBeGreaterThan(MAX_APPLICABLE_CONTENT_CHARS);
    const repository = repoWith([source('astral-wide', content, { excerpt: 'notice' })]);
    expectRejectedBeforeMaterialization(repository);
  });

  it('runs retrieval within the token-by-content work bound', () => {
    const sources = manySources(4, 'work');
    const repository = repoWith(sources);
    const chars = sources.reduce((sum, entry) => sum + entry.content.length, 0);
    const result = new LegalRetrievalService({ repository, maxRetrievalWork: chars * 2 })
      .search({ jurisdiction: 'GA', asOf: AS_OF, query: 'notice copy' });
    expect(result.status).toBe('ok');
  });

  it('fails closed before any method runs when the work bound is exceeded', () => {
    const sources = manySources(4, 'work');
    const repository = repoWith(sources);
    const chars = sources.reduce((sum, entry) => sum + entry.content.length, 0);
    const strategies = countedStrategies();
    const result = new LegalRetrievalService({ repository, strategies, maxRetrievalWork: chars * 2 - 1 })
      .search({ jurisdiction: 'GA', asOf: AS_OF, query: 'notice copy' });
    expect(result.status).toBe('unavailable');
    expect(result.reason).toBe('resource-bound-exceeded');
    expect(result.matches).toEqual([]);
    expect(strategies.calls).toEqual({ 'sqlite-term': 0, bm25: 0, hybrid: 0 });
  });

  it('rejects a non-positive work bound at construction', () => {
    const repository = repoWith(manySources(1, 'cfg'));
    expect(() => new LegalRetrievalService({ repository, maxRetrievalWork: 0 })).toThrow(/maxRetrievalWork/);
  });

  it('maps an exceeded bound to the generic unavailable API response', async () => {
    const { app } = appWith(manySources(MAX_APPLICABLE_SOURCES + 1, 'api'), undefined);
    const response = await retrieve(app, 'notice', 5);
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: 'unavailable' });
  });
});
