/**
 * API-mode extraction client against an injected fetch double. No network, no
 * server, no real documents: every payload below is fictional. Passing these
 * tests says nothing about the (unbuilt) server routes.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  asReviewClient,
  createExtractionApiClient,
  type ExtractionApiDeps,
  type SessionIdentity,
} from './extractionApiClient';

const CASE = 'case_AAAAAAAAAAAAAAAAAAAAAA';
const DOC = 'doc_BBBBBBBBBBBBBBBBBBBBBB';
const EXT = 'ext_CCCCCCCCCCCCCCCCCCCCCC';
const ORG = 'f-1-40-71-organization-name';
const ACCOUNT = 'acct-fictional-1';
const SESSION: SessionIdentity = { id: ACCOUNT, sessionRef: 'sessref-fictional-0001' };
const LATEST = `/api/cases/${CASE}/documents/${DOC}/extractions/latest`;

function publicExtraction(overrides: Record<string, unknown> = {}) {
  return {
    id: EXT,
    documentId: DOC,
    caseId: CASE,
    status: 'ready',
    completeness: 'partial',
    extractorVersion: 'myra-l2-engine/r4+pdfjs-dist@6.5.438',
    dataVersion: 1,
    pageCount: 2,
    pages: [
      { page: 1, state: 'text', reason: null },
      { page: 2, state: 'uncertain', reason: 'unmapped-glyphs' },
    ],
    warnings: [{ code: 'pages-not-extracted', pages: [2] }],
    failure: null,
    retryable: false,
    fields: [
      {
        id: ORG,
        key: 'organization-name',
        original: {
          state: 'extracted',
          text: 'Example Widgets Co. (fictional)',
          transform: null,
          source: { page: 1, start: 40, end: 71 },
        },
        review: { state: 'unreviewed' },
        reviewCount: 0,
      },
      {
        id: 'u-case-number',
        key: 'case-number',
        original: { state: 'unknown', unknownReason: 'not-found-in-extracted-pages' },
        review: { state: 'unreviewed' },
        reviewCount: 0,
      },
    ],
    createdAt: 1,
    updatedAt: 2,
    synthetic: true,
    ...overrides,
  };
}

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-PSC-Session-Ref': SESSION.sessionRef, ...headers },
  });
}

function ok(body: Record<string, unknown>): Response {
  return json(200, { accountId: ACCOUNT, caseId: CASE, documentId: DOC, ...body });
}

function setup(responses: Array<Response | (() => Response)>, overrides: Partial<ExtractionApiDeps> = {}) {
  const queue = [...responses];
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => {
    const next = queue.shift();
    if (next === undefined) throw new Error('unexpected fetch');
    return typeof next === 'function' ? next() : next;
  });
  const csrf = vi.fn(async () => 'csrf-fictional-token');
  let session: SessionIdentity | null = SESSION;
  const client = createExtractionApiClient({
    fetch: fetchMock as unknown as typeof fetch,
    csrf,
    session: () => session,
    ...overrides,
  });
  return {
    client,
    fetchMock,
    csrf,
    setSession: (next: SessionIdentity | null) => {
      session = next;
    },
    call: (i: number) => {
      const [url, init] = fetchMock.mock.calls[i]!;
      return { url: String(url), init: init ?? {}, headers: new Headers(init?.headers) };
    },
  };
}

describe('latest read', () => {
  it('sends a same-origin, no-store GET with no CSRF header and maps the public extraction', async () => {
    const t = setup([ok({ extraction: publicExtraction() })]);
    const result = await t.client.latest(CASE, DOC);
    const { url, init, headers } = t.call(0);
    expect(url).toBe(LATEST);
    expect(init.method).toBe('GET');
    expect(init.credentials).toBe('same-origin');
    expect(init.cache).toBe('no-store');
    expect(init.body).toBeUndefined();
    expect(headers.has('x-csrf-token')).toBe(false);
    expect(t.csrf).not.toHaveBeenCalled();

    if (!result.ok || result.value.kind !== 'loaded') throw new Error(`expected loaded: ${JSON.stringify(result)}`);
    const extraction = result.value.extraction;
    if (extraction.status !== 'ready') throw new Error('expected ready');
    expect(extraction.completeness).toBe('partial');
    expect(extraction.pages).toEqual([
      { page: 1, state: 'text' },
      { page: 2, state: 'uncertain', reason: 'unmapped-glyphs' },
    ]);
    expect(extraction.fields[0]).toEqual({
      id: ORG,
      key: 'organization-name',
      state: 'extracted',
      originalValue: 'Example Widgets Co. (fictional)',
      correctedValue: null,
      source: { page: 1, start: 40, end: 71, excerpt: 'Example Widgets Co. (fictional)' },
    });
    expect(extraction.fields[1]).toMatchObject({
      state: 'unknown',
      originalValue: null,
      source: null,
      unknownReason: 'not-found-in-extracted-pages',
    });
  });

  it('maps 200 extraction:null to none, and inProgress to an in-progress none', async () => {
    const t = setup([ok({ extraction: null }), ok({ extraction: null, inProgress: true })]);
    expect(await t.client.latest(CASE, DOC)).toEqual({ ok: true, value: { kind: 'none', inProgress: false } });
    expect(await t.client.latest(CASE, DOC)).toEqual({ ok: true, value: { kind: 'none', inProgress: true } });
  });

  it('keeps corrected values separate from originals and maps review states', async () => {
    const extraction = publicExtraction({
      dataVersion: 3,
      fields: [
        {
          id: ORG,
          key: 'organization-name',
          original: {
            state: 'extracted',
            text: 'Example Widgets Co. (fictional)',
            transform: null,
            source: { page: 1, start: 40, end: 71 },
          },
          review: { state: 'corrected', value: 'Sample Gadgets LLC (fictional)', revision: 3, reviewedAt: 5 },
          reviewCount: 2,
        },
        {
          id: 'f-1-90-103-stated-date',
          key: 'stated-date',
          original: {
            state: 'extracted',
            text: 'March 3, 2026',
            transform: { kind: 'date-iso', normalized: '2026-03-03' },
            source: { page: 1, start: 90, end: 103 },
          },
          review: { state: 'marked-unknown', revision: 2, reviewedAt: 4 },
          reviewCount: 1,
        },
      ],
    });
    const t = setup([ok({ extraction })]);
    const result = await t.client.latest(CASE, DOC);
    if (!result.ok || result.value.kind !== 'loaded' || result.value.extraction.status !== 'ready') {
      throw new Error('expected ready');
    }
    const [org, date] = result.value.extraction.fields;
    expect(org).toMatchObject({
      state: 'corrected',
      originalValue: 'Example Widgets Co. (fictional)',
      correctedValue: 'Sample Gadgets LLC (fictional)',
    });
    expect(date).toMatchObject({ state: 'unknown', originalValue: 'March 3, 2026', normalizedDate: '2026-03-03' });
    expect(result.value.extraction.dataVersion).toBe(3);
  });
});

describe('closed status mapping (contract §6.8)', () => {
  const cases: Array<[string, Response, unknown]> = [
    ['404 deleted/not-found', json(404, { error: 'not-found' }), { code: 'not-found' }],
    ['401 expired session', json(401, { error: 'unauthenticated' }), { code: 'unauthenticated' }],
    ['403 origin/CSRF refusal', json(403, { error: 'forbidden' }), { code: 'forbidden' }],
    [
      '409 extraction in progress',
      json(409, { error: 'extraction-in-progress' }, { 'Retry-After': '5' }),
      { code: 'in-progress', retryAfterSeconds: 5 },
    ],
    ['409 stale data version', json(409, { error: 'version-conflict', dataVersion: 4 }), { code: 'version-conflict', dataVersion: 4 }],
    ['409 not reviewable', json(409, { error: 'not-reviewable' }), { code: 'conflict' }],
    ['409 retry not allowed', json(409, { error: 'retry-not-allowed' }), { code: 'conflict' }],
    ['415 media type', json(415, { error: 'unsupported-media-type' }), { code: 'invalid-request' }],
    ['400 parse failure', json(400, { error: 'invalid-request' }), { code: 'invalid-request' }],
    ['413 body bound', json(413, { error: 'payload-too-large' }), { code: 'invalid-request' }],
    ['422 invalid value', json(422, { error: 'invalid-value' }), { code: 'invalid-request' }],
    [
      '429 rate limited',
      json(429, { error: 'rate-limited' }, { 'Retry-After': '42' }),
      { code: 'rate-limited', retryAfterSeconds: 42 },
    ],
    ['503 inactive', json(503, { error: 'extraction-inactive' }), { code: 'inactive' }],
    [
      '503 busy',
      json(503, { error: 'extraction-busy' }, { 'Retry-After': '5' }),
      { code: 'busy', retryAfterSeconds: 5 },
    ],
    ['503 unavailable', json(503, { error: 'extraction-unavailable' }), { code: 'unavailable', retryAfterSeconds: null }],
    ['500 internal', json(500, { error: 'internal' }), { code: 'unavailable', retryAfterSeconds: null }],
    ['non-JSON error body', new Response('<html>/srv/secret/path</html>', { status: 502 }), { code: 'unavailable', retryAfterSeconds: null }],
  ];

  it.each(cases)('%s', async (_name, response, failure) => {
    const t = setup([response]);
    expect(await t.client.latest(CASE, DOC)).toEqual({ ok: false, failure });
  });

  it('ignores a malformed or absurd Retry-After rather than trusting it', async () => {
    const t = setup([
      json(429, { error: 'rate-limited' }, { 'Retry-After': 'Wed, 21 Oct 2026 07:28:00 GMT' }),
      json(429, { error: 'rate-limited' }, { 'Retry-After': '99999999' }),
    ]);
    expect(await t.client.latest(CASE, DOC)).toEqual({ ok: false, failure: { code: 'rate-limited', retryAfterSeconds: null } });
    expect(await t.client.latest(CASE, DOC)).toEqual({ ok: false, failure: { code: 'rate-limited', retryAfterSeconds: null } });
  });

  it('never echoes server text, paths, ids or values in a failure', async () => {
    const t = setup([
      json(404, { error: `/api/cases/${CASE}/documents/${DOC} Example Widgets`, stack: 'at /srv/app.ts:1' }),
      json(409, { error: 'version-conflict', dataVersion: 'Example Widgets' }),
      json(400, { error: 'Unexpected token } in JSON at position 3 (/srv/body.json)' }),
    ]);
    const results = [await t.client.latest(CASE, DOC), await t.client.latest(CASE, DOC), await t.client.latest(CASE, DOC)];
    expect(results.map((r) => !r.ok && r.failure)).toEqual([
      { code: 'not-found' },
      { code: 'version-conflict', dataVersion: null },
      { code: 'invalid-request' },
    ]);
    const serialized = JSON.stringify(results);
    for (const leak of [CASE, DOC, 'Example Widgets', '/srv', 'Unexpected token', 'api/cases']) {
      expect(serialized).not.toContain(leak);
    }
  });

  it('maps a network or timeout failure to unavailable with no detail', async () => {
    const t = setup([
      () => {
        throw new TypeError(`Failed to fetch ${LATEST}`);
      },
    ]);
    const result = await t.client.latest(CASE, DOC);
    expect(result).toEqual({ ok: false, failure: { code: 'unavailable', retryAfterSeconds: null } });
  });

  it('refuses an extraction not labelled synthetic (synthetic-only boundary)', async () => {
    const t = setup([ok({ extraction: publicExtraction({ synthetic: false }) }), ok({ extraction: publicExtraction({ synthetic: undefined }) })]);
    expect((await t.client.latest(CASE, DOC)).ok).toBe(false);
    expect((await t.client.latest(CASE, DOC)).ok).toBe(false);
  });

  it.each([
    ['null entry', null],
    ['string entry', 'pages-not-extracted'],
    ['array entry', ['pages-not-extracted']],
    ['unknown code', { code: 'something-new', pages: [1] }],
    ['non-string code', { code: 7, pages: [1] }],
    ['page-list warning without pages', { code: 'images-not-read' }],
    ['page-list warning with non-array pages', { code: 'blank-pages', pages: '1' }],
    ['page-list warning with empty pages', { code: 'blank-pages', pages: [] }],
    ['page number zero', { code: 'images-not-read', pages: [0] }],
    ['fractional page number', { code: 'images-not-read', pages: [1.5] }],
    ['string page number', { code: 'images-not-read', pages: ['1'] }],
    ['count warning without count', { code: 'ambiguous-date', pages: [1] }],
    ['count warning with zero count', { code: 'invalid-date', count: 0, pages: [1] }],
    ['count warning without pages', { code: 'field-unsafe-value', count: 1 }],
  ])('refuses a ready extraction carrying a malformed warning (%s) as unavailable (UIV-02)', async (_label, warning) => {
    const t = setup([ok({ extraction: publicExtraction({ warnings: [warning] }) })]);
    expect(await t.client.latest(CASE, DOC)).toEqual({ ok: false, failure: { code: 'unavailable', retryAfterSeconds: null } });
  });

  it.each([
    ['null entry', null],
    ['unknown code', { code: 'something-new' }],
    ['page-list warning without pages', { code: 'pages-not-extracted' }],
  ])('refuses an unsupported extraction carrying a malformed warning (%s) as unavailable (UIV-02)', async (_label, warning) => {
    const unsupported = publicExtraction({
      status: 'unsupported',
      completeness: null,
      fields: [],
      pages: [{ page: 1, state: 'image-only', reason: null }],
      warnings: [warning],
    });
    const t = setup([ok({ extraction: unsupported })]);
    expect(await t.client.latest(CASE, DOC)).toEqual({ ok: false, failure: { code: 'unavailable', retryAfterSeconds: null } });
  });

  it('accepts every well-formed warning shape and keeps only its contract fields', async () => {
    const warnings = [
      { code: 'pages-not-extracted', pages: [2] },
      { code: 'blank-pages', pages: [1, 2] },
      { code: 'images-not-read', pages: [1] },
      { code: 'annotations-not-extracted', pages: [2] },
      { code: 'bidi-controls', pages: [1] },
      { code: 'field-value-too-long', count: 2, pages: [1] },
      { code: 'field-unsafe-value', count: 1, pages: [1] },
      { code: 'ambiguous-date', count: 1, pages: [1] },
      { code: 'invalid-date', count: 3, pages: [1, 2], extra: '/srv/secret' },
    ];
    const t = setup([ok({ extraction: publicExtraction({ warnings }) })]);
    const result = await t.client.latest(CASE, DOC);
    if (!result.ok || result.value.kind !== 'loaded' || result.value.extraction.status !== 'ready') {
      throw new Error(`expected ready: ${JSON.stringify(result)}`);
    }
    expect(result.value.extraction.warnings).toEqual(
      warnings.map(({ code, pages, count }) => (count === undefined ? { code, pages } : { code, count, pages })),
    );
  });

  it('accepts the no-usable-text warning on an unsupported extraction', async () => {
    const unsupported = publicExtraction({
      status: 'unsupported',
      completeness: null,
      fields: [],
      pages: [{ page: 1, state: 'image-only', reason: null }],
      warnings: [{ code: 'images-not-read', pages: [1] }, { code: 'no-usable-text' }],
    });
    const t = setup([ok({ extraction: unsupported })]);
    const result = await t.client.latest(CASE, DOC);
    if (!result.ok || result.value.kind !== 'loaded' || result.value.extraction.status !== 'unsupported') {
      throw new Error(`expected unsupported: ${JSON.stringify(result)}`);
    }
    expect(result.value.extraction.warnings).toEqual([{ code: 'images-not-read', pages: [1] }, { code: 'no-usable-text' }]);
  });

  it('refuses malformed ids without any request (uniform not-found, no path echo)', async () => {
    const t = setup([]);
    expect(await t.client.latest('../../etc/passwd', DOC)).toEqual({ ok: false, failure: { code: 'not-found' } });
    expect(await t.client.latest(CASE, 'doc_short')).toEqual({ ok: false, failure: { code: 'not-found' } });
    expect(t.fetchMock).not.toHaveBeenCalled();
  });
});

describe('session provenance and stale responses (contract §7.2)', () => {
  const stale = { ok: false, failure: { code: 'stale-session' } };

  it('does not send a request when signed out', async () => {
    const t = setup([]);
    t.setSession(null);
    expect(await t.client.latest(CASE, DOC)).toEqual({ ok: false, failure: { code: 'unauthenticated' } });
    expect(t.fetchMock).not.toHaveBeenCalled();
  });

  it('discards a response from a different sign-in session', async () => {
    const t = setup([
      new Response(JSON.stringify({ accountId: ACCOUNT, caseId: CASE, documentId: DOC, extraction: publicExtraction() }), {
        status: 200,
        headers: { 'X-PSC-Session-Ref': 'sessref-someone-else-01' },
      }),
    ]);
    const result = await t.client.latest(CASE, DOC);
    expect(result).toEqual(stale);
    expect(JSON.stringify(result)).not.toContain('Example Widgets');
  });

  it('discards a response with no session reference', async () => {
    const t = setup([
      new Response(JSON.stringify({ accountId: ACCOUNT, caseId: CASE, documentId: DOC, extraction: null }), { status: 200 }),
    ]);
    expect(await t.client.latest(CASE, DOC)).toEqual(stale);
  });

  it('discards a response for another account, case or document', async () => {
    const t = setup([
      ok({ accountId: 'acct-other', extraction: null }),
      ok({ caseId: 'case_ZZZZZZZZZZZZZZZZZZZZZZ', extraction: null }),
      ok({ documentId: 'doc_ZZZZZZZZZZZZZZZZZZZZZZ', extraction: null }),
      ok({ extraction: publicExtraction({ caseId: 'case_ZZZZZZZZZZZZZZZZZZZZZZ' }) }),
    ]);
    for (let i = 0; i < 4; i += 1) expect(await t.client.latest(CASE, DOC)).toEqual(stale);
  });

  it('discards a response when the user signed out or switched accounts while it was in flight', async () => {
    let t: ReturnType<typeof setup>;
    t = setup([
      () => {
        t.setSession({ id: 'acct-fictional-2', sessionRef: 'sessref-fictional-0002' });
        return ok({ extraction: publicExtraction() });
      },
      () => {
        t.setSession(null);
        return ok({ extraction: publicExtraction() });
      },
    ]);
    expect(await t.client.latest(CASE, DOC)).toEqual(stale);
    expect(await t.client.latest(CASE, DOC)).toEqual(stale);
  });
});

describe('mutations (CSRF, exact bodies, no automatic retry)', () => {
  const PATCH = `/api/cases/${CASE}/documents/${DOC}/extractions/${EXT}/fields/${ORG}`;

  it('extract POSTs exactly {} with a fresh CSRF token and JSON headers', async () => {
    const t = setup([ok({ replayed: false, extraction: publicExtraction() })]);
    const result = await t.client.extract(CASE, DOC);
    const { url, init, headers } = t.call(0);
    expect(url).toBe(`/api/cases/${CASE}/documents/${DOC}/extractions`);
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('same-origin');
    expect(init.cache).toBe('no-store');
    expect(init.body).toBe('{}');
    expect(headers.get('x-csrf-token')).toBe('csrf-fictional-token');
    expect(headers.get('content-type')).toBe('application/json');
    expect(result.ok && result.value.kind).toBe('loaded');
  });

  it('extract sends exactly {"retry":true} only when retry is requested', async () => {
    const t = setup([ok({ replayed: false, extraction: publicExtraction() })]);
    await t.client.extract(CASE, DOC, { retry: true });
    expect(t.call(0).init.body).toBe('{"retry":true}');
  });

  it('fetches a new CSRF token for every mutation', async () => {
    const t = setup([ok({ replayed: false, extraction: publicExtraction() }), ok({ replayed: true, extraction: publicExtraction() })]);
    await t.client.extract(CASE, DOC);
    await t.client.extract(CASE, DOC);
    expect(t.csrf).toHaveBeenCalledTimes(2);
  });

  it('sends no mutation when the CSRF token cannot be obtained', async () => {
    const empty = setup([], { csrf: async () => '' });
    expect(await empty.client.extract(CASE, DOC)).toEqual({ ok: false, failure: { code: 'forbidden' } });
    expect(empty.fetchMock).not.toHaveBeenCalled();
    const throwing = setup([], {
      csrf: async () => {
        throw new Error('csrf endpoint /api/auth/csrf failed');
      },
    });
    const result = await throwing.client.extract(CASE, DOC);
    expect(result).toEqual({ ok: false, failure: { code: 'unavailable', retryAfterSeconds: null } });
    expect(throwing.fetchMock).not.toHaveBeenCalled();
  });

  it('reports a CSRF/Origin refusal as forbidden and does not retry it', async () => {
    const t = setup([json(403, { error: 'forbidden' })]);
    expect(await t.client.extract(CASE, DOC)).toEqual({ ok: false, failure: { code: 'forbidden' } });
    expect(t.fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reports an expired session on a mutation as unauthenticated', async () => {
    const t = setup([json(401, { error: 'unauthenticated' })]);
    expect(await t.client.extract(CASE, DOC)).toEqual({ ok: false, failure: { code: 'unauthenticated' } });
  });

  it('review PATCHes the document-scoped field route with the contract action body', async () => {
    const t = setup([
      ok({ extraction: publicExtraction({ dataVersion: 2 }) }),
      ok({ extraction: publicExtraction({ dataVersion: 3 }) }),
      ok({ extraction: publicExtraction({ dataVersion: 4 }) }),
      ok({ extraction: publicExtraction({ dataVersion: 5 }) }),
    ]);
    const result = await t.client.review(CASE, DOC, EXT, ORG, { state: 'corrected', value: 'Sample Gadgets LLC (fictional)' }, 1);
    await t.client.review(CASE, DOC, EXT, ORG, { state: 'confirmed' }, 2);
    await t.client.review(CASE, DOC, EXT, ORG, { state: 'unknown' }, 3);
    await t.client.review(CASE, DOC, EXT, ORG, { state: 'revert' }, 4);
    const first = t.call(0);
    expect(first.url).toBe(PATCH);
    expect(first.init.method).toBe('PATCH');
    expect(first.headers.get('x-csrf-token')).toBe('csrf-fictional-token');
    expect(JSON.parse(String(first.init.body))).toEqual({
      expectedDataVersion: 1,
      action: 'correct',
      value: 'Sample Gadgets LLC (fictional)',
    });
    expect(JSON.parse(String(t.call(1).init.body))).toEqual({ expectedDataVersion: 2, action: 'confirm' });
    expect(JSON.parse(String(t.call(2).init.body))).toEqual({ expectedDataVersion: 3, action: 'mark-unknown' });
    expect(JSON.parse(String(t.call(3).init.body))).toEqual({ expectedDataVersion: 4, action: 'revert' });
    expect(result.ok && result.value.dataVersion).toBe(2);
  });

  it('returns a stale data version as version-conflict once, without re-sending the write', async () => {
    const t = setup([json(409, { error: 'version-conflict', dataVersion: 3 })]);
    const result = await t.client.review(CASE, DOC, EXT, ORG, { state: 'confirmed' }, 1);
    expect(result).toEqual({ ok: false, failure: { code: 'version-conflict', dataVersion: 3 } });
    expect(t.fetchMock).toHaveBeenCalledTimes(1);
  });

  it('refuses malformed extraction/field ids and versions before any request', async () => {
    const t = setup([]);
    expect(await t.client.review(CASE, DOC, 'ext_bad', ORG, { state: 'confirmed' }, 1)).toEqual({
      ok: false,
      failure: { code: 'not-found' },
    });
    expect(await t.client.review(CASE, DOC, EXT, 'f-1-0-1-made-up', { state: 'confirmed' }, 1)).toEqual({
      ok: false,
      failure: { code: 'not-found' },
    });
    expect(await t.client.review(CASE, DOC, EXT, ORG, { state: 'confirmed' }, 0)).toEqual({
      ok: false,
      failure: { code: 'invalid-request' },
    });
    expect(t.fetchMock).not.toHaveBeenCalled();
    expect(t.csrf).not.toHaveBeenCalled();
  });

  it('discards a review response that belongs to a different extraction', async () => {
    const t = setup([ok({ extraction: publicExtraction({ id: 'ext_ZZZZZZZZZZZZZZZZZZZZZZ' }) })]);
    expect(await t.client.review(CASE, DOC, EXT, ORG, { state: 'confirmed' }, 1)).toEqual({
      ok: false,
      failure: { code: 'stale-session' },
    });
  });
});

describe('upgrade-invalidation notice (F-08, OD-3) and manual assertions (F-09)', () => {
  const NOTICE = `/api/cases/${CASE}/documents/${DOC}/extractions/upgrade-notice`;

  it('surfaces a notice from the latest read and never returns values alongside it', async () => {
    const t = setup([
      ok({ extraction: null, upgradeNotice: { phase: 'removal-pending', reviewedFieldCount: 2 } }),
      ok({ extraction: publicExtraction(), upgradeNotice: { phase: 'removed', reviewedFieldCount: null } }),
    ]);
    expect(await t.client.latest(CASE, DOC)).toEqual({
      ok: true,
      value: { kind: 'upgrade-invalidated', notice: { phase: 'removal-pending', reviewedFieldCount: 2 } },
    });
    const second = await t.client.latest(CASE, DOC);
    expect(second).toEqual({
      ok: true,
      value: { kind: 'upgrade-invalidated', notice: { phase: 'removed', reviewedFieldCount: null } },
    });
    expect(JSON.stringify(second)).not.toContain('Example Widgets');
  });

  it('refuses a malformed notice rather than guessing', async () => {
    const t = setup([ok({ extraction: null, upgradeNotice: { phase: 'gone', reviewedFieldCount: -1 } })]);
    expect((await t.client.latest(CASE, DOC)).ok).toBe(false);
  });

  it('acknowledge and dismiss POST {} with CSRF to the notice routes', async () => {
    const t = setup([
      ok({ extraction: null, upgradeNotice: { phase: 'removal-pending', reviewedFieldCount: 2 } }),
      ok({ extraction: null }),
    ]);
    const acknowledged = await t.client.acknowledgeUpgradeNotice(CASE, DOC);
    const dismissed = await t.client.dismissUpgradeNotice(CASE, DOC);
    expect(t.call(0).url).toBe(`${NOTICE}/acknowledge`);
    expect(t.call(1).url).toBe(`${NOTICE}/dismiss`);
    for (const i of [0, 1]) {
      const { init, headers } = t.call(i);
      expect(init.method).toBe('POST');
      expect(init.body).toBe('{}');
      expect(headers.get('x-csrf-token')).toBe('csrf-fictional-token');
    }
    // Acknowledging a pending removal does not hide the notice; only a re-run does.
    expect(acknowledged.ok && acknowledged.value.kind).toBe('upgrade-invalidated');
    expect(dismissed).toEqual({ ok: true, value: { kind: 'none', inProgress: false } });
  });

  it('maps notice-route failures through the same closed set', async () => {
    const t = setup([json(404, { error: 'not-found' }), json(409, { error: 'notice-pending' })]);
    expect(await t.client.acknowledgeUpgradeNotice(CASE, DOC)).toEqual({ ok: false, failure: { code: 'not-found' } });
    expect(await t.client.dismissUpgradeNotice(CASE, DOC)).toEqual({ ok: false, failure: { code: 'conflict' } });
  });

  it('marks manual assertions pending server CP-P9 and never sends a request', async () => {
    const t = setup([]);
    expect(t.client.manualAssertionStatus).toBe('pending-server-cp-p9');
    expect(await t.client.createManualAssertion(CASE, DOC)).toEqual({ ok: false, failure: { code: 'pending-server' } });
    expect(t.fetchMock).not.toHaveBeenCalled();
    expect(t.csrf).not.toHaveBeenCalled();
  });
});

describe('review-screen adapter (ExtractionReviewClient, mode "api")', () => {
  it('labels itself api mode and maps loads onto the screen states', async () => {
    const t = setup([
      ok({ extraction: null }),
      ok({ extraction: null, inProgress: true }),
      json(404, { error: 'not-found' }),
      json(409, { error: 'conflict' }),
      json(503, { error: 'extraction-inactive' }),
      json(401, { error: 'unauthenticated' }),
      ok({ extraction: null, upgradeNotice: { phase: 'removed', reviewedFieldCount: 1 } }),
    ]);
    const screen = asReviewClient(t.client);
    expect(screen.mode).toBe('api');
    const kinds = [];
    for (let i = 0; i < 7; i += 1) kinds.push((await screen.loadLatest(CASE, DOC)).kind);
    expect(kinds).toEqual(['none', 'unavailable', 'deleted', 'stale', 'unavailable', 'unavailable', 'upgrade-invalidated']);
  });

  it('routes updateField to the document of the loaded extraction and maps failures', async () => {
    const t = setup([
      ok({ extraction: publicExtraction() }),
      ok({ extraction: publicExtraction({ dataVersion: 2 }) }),
      json(409, { error: 'version-conflict', dataVersion: 2 }),
      json(422, { error: 'invalid-value' }),
      json(404, { error: 'not-found' }),
      json(503, { error: 'extraction-unavailable' }),
    ]);
    const screen = asReviewClient(t.client);
    await screen.loadLatest(CASE, DOC);
    const updated = await screen.updateField(CASE, EXT, ORG, { state: 'confirmed' }, 1);
    expect(t.call(1).url).toBe(`/api/cases/${CASE}/documents/${DOC}/extractions/${EXT}/fields/${ORG}`);
    expect(updated.ok && updated.extraction.dataVersion).toBe(2);
    const reasons = [];
    for (let i = 0; i < 4; i += 1) {
      const result = await screen.updateField(CASE, EXT, ORG, { state: 'confirmed' }, 1);
      reasons.push(!result.ok && result.reason);
    }
    expect(reasons).toEqual(['conflict', 'invalid', 'deleted', 'unavailable']);
  });

  it('treats an extraction it has not loaded as deleted, sending nothing', async () => {
    const t = setup([]);
    const screen = asReviewClient(t.client);
    expect(await screen.updateField(CASE, EXT, ORG, { state: 'confirmed' }, 1)).toEqual({ ok: false, reason: 'deleted' });
    expect(t.fetchMock).not.toHaveBeenCalled();
  });

  it('acknowledgeUpgradeNotice dismisses a removed notice via the dismiss route', async () => {
    const t = setup([ok({ extraction: null })]);
    const screen = asReviewClient(t.client);
    expect(await screen.acknowledgeUpgradeNotice(CASE, DOC)).toEqual({ kind: 'none' });
    expect(t.call(0).url).toBe(`/api/cases/${CASE}/documents/${DOC}/extractions/upgrade-notice/dismiss`);
  });
});
