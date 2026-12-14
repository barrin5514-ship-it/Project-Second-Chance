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

  /** A 200 whose body cannot be read; the reader fails after `during` runs. */
  function unreadable(during: () => void): Response {
    const response = ok({ extraction: publicExtraction() });
    Object.defineProperty(response, 'text', {
      value: async () => {
        during();
        throw new TypeError('/srv/private/body-read-detail');
      },
    });
    return response;
  }

  it('reports a rejected request as stale, not retryable, when the user signed out or switched accounts meanwhile', async () => {
    let t: ReturnType<typeof setup>;
    t = setup([
      () => {
        t.setSession(null);
        throw new TypeError('/srv/private/network-detail');
      },
      () => {
        t.setSession({ id: 'acct-fictional-2', sessionRef: 'sessref-fictional-0002' });
        throw new TypeError('/srv/private/network-detail');
      },
      () => {
        t.setSession({ id: ACCOUNT, sessionRef: 'sessref-fictional-0003' });
        throw new TypeError('/srv/private/network-detail');
      },
    ]);
    expect(await t.client.latest(CASE, DOC)).toEqual(stale);
    t.setSession(SESSION);
    expect(await t.client.extract(CASE, DOC)).toEqual(stale);
    t.setSession(SESSION);
    expect(await t.client.acknowledgeUpgradeNotice(CASE, DOC)).toEqual(stale);
  });

  it('reports an aborted request as stale when the session changed while it was in flight', async () => {
    let t: ReturnType<typeof setup>;
    const aborted = () => new DOMException('The operation was aborted.', 'AbortError');
    t = setup([
      () => {
        t.setSession(null);
        throw aborted();
      },
      () => {
        t.setSession({ id: 'acct-fictional-2', sessionRef: 'sessref-fictional-0002' });
        throw aborted();
      },
    ]);
    expect(await t.client.acknowledgeUpgradeNotice(CASE, DOC)).toEqual(stale);
    t.setSession(SESSION);
    expect(await t.client.latest(CASE, DOC)).toEqual(stale);
  });

  it('reports a failed body read as stale when the user signed out or switched accounts meanwhile', async () => {
    let t: ReturnType<typeof setup>;
    t = setup([
      unreadable(() => t.setSession(null)),
      unreadable(() => t.setSession({ id: 'acct-fictional-2', sessionRef: 'sessref-fictional-0002' })),
    ]);
    const signedOut = await t.client.latest(CASE, DOC);
    t.setSession(SESSION);
    const switched = await t.client.acknowledgeUpgradeNotice(CASE, DOC);
    for (const result of [signedOut, switched]) {
      expect(result).toEqual(stale);
      expect(JSON.stringify(result)).not.toMatch(/srv|detail|Example Widgets/);
    }
  });

  it('reports an oversized or unparseable body as stale when the session changed while it was in flight', async () => {
    let t: ReturnType<typeof setup>;
    const headers = { 'X-PSC-Session-Ref': SESSION.sessionRef };
    t = setup([
      () => {
        t.setSession(null);
        return new Response('x'.repeat(2 * 1024 * 1024 + 1), { status: 200, headers });
      },
      () => {
        t.setSession({ id: 'acct-fictional-2', sessionRef: 'sessref-fictional-0002' });
        return new Response('not json', { status: 200, headers });
      },
    ]);
    expect(await t.client.latest(CASE, DOC)).toEqual(stale);
    t.setSession(SESSION);
    expect(await t.client.acknowledgeUpgradeNotice(CASE, DOC)).toEqual(stale);
  });

  it('keeps network, abort and body-read failures retryable while the same session is signed in', async () => {
    const t = setup([
      () => {
        throw new TypeError('/srv/private/network-detail');
      },
      () => {
        throw new DOMException('The operation was aborted.', 'AbortError');
      },
      unreadable(() => undefined),
    ]);
    const unavailable = { ok: false, failure: { code: 'unavailable', retryAfterSeconds: null } };
    expect(await t.client.latest(CASE, DOC)).toEqual(unavailable);
    expect(await t.client.extract(CASE, DOC)).toEqual(unavailable);
    expect(await t.client.latest(CASE, DOC)).toEqual(unavailable);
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

  it('reports a CSRF failure as stale when the session changed while the token was pending', async () => {
    const other: SessionIdentity = { id: 'acct-fictional-2', sessionRef: 'sessref-fictional-0002' };
    for (const [label, next] of [
      ['sign-out', null],
      ['account switch', other],
      ['session reference change', { id: ACCOUNT, sessionRef: 'sessref-fictional-0003' }],
    ] as const) {
      let session: SessionIdentity | null = SESSION;
      const fetchMock = vi.fn();
      const client = createExtractionApiClient({
        fetch: fetchMock as unknown as typeof fetch,
        csrf: async () => {
          session = next;
          throw new Error(`csrf-detail-${label}`);
        },
        session: () => session,
      });
      await expect(client.extract(CASE, DOC)).resolves.toEqual({
        ok: false,
        failure: { code: 'stale-session' },
      });
      expect(fetchMock, label).not.toHaveBeenCalled();
    }
    // An unchanged session keeps an ordinary CSRF failure retryable.
    const unchanged = createExtractionApiClient({
      fetch: vi.fn() as unknown as typeof fetch,
      csrf: async () => {
        throw new Error('csrf-detail');
      },
      session: () => SESSION,
    });
    await expect(unchanged.extract(CASE, DOC)).resolves.toEqual({
      ok: false,
      failure: { code: 'unavailable', retryAfterSeconds: null },
    });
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

const OLD_VERSION = 'myra-l2-engine/r3+pdfjs-dist@6.5.438';
const NEW_VERSION = 'myra-l2-engine/r4+pdfjs-dist@6.5.438';
const DELETION_AT = Date.UTC(2026, 11, 15, 15, 4, 5);
function upgrade(overrides: Record<string, unknown> = {}) {
  return {
    oldExtractorVersions: [OLD_VERSION],
    newExtractorVersion: NEW_VERSION,
    reviewLoss: true,
    deletionAt: DELETION_AT,
    deletionAtIso: new Date(DELETION_AT).toISOString(),
    ...overrides,
  };
}
const NOTICE_VIEW = {
  oldExtractorVersions: [OLD_VERSION],
  newExtractorVersion: NEW_VERSION,
  reviewLoss: true,
  deletionAt: DELETION_AT,
  deletionAtIso: '2026-12-15T15:04:05.000Z',
};
const ACK = `/api/cases/${CASE}/documents/${DOC}/extractions/invalidation/ack`;

describe('CP-P8 retention warning and acknowledgement (F-08, OD-3, Option B)', () => {
  it('maps the verified latest `upgrade` object and never returns values alongside it', async () => {
    const t = setup([ok({ extraction: null, upgrade: upgrade() }), ok({ extraction: publicExtraction(), upgrade: upgrade() })]);
    expect(await t.client.latest(CASE, DOC)).toEqual({ ok: true, value: { kind: 'upgrade-invalidated', notice: NOTICE_VIEW } });
    const second = await t.client.latest(CASE, DOC);
    expect(second).toEqual({ ok: true, value: { kind: 'upgrade-invalidated', notice: NOTICE_VIEW } });
    expect(JSON.stringify(second)).not.toContain('Example Widgets');
  });

  it('keeps only the contract fields of the upgrade object', async () => {
    const t = setup([ok({ extraction: null, upgrade: upgrade({ path: '/srv/secret', reviewedFieldCount: 2 }) })]);
    expect(await t.client.latest(CASE, DOC)).toEqual({ ok: true, value: { kind: 'upgrade-invalidated', notice: NOTICE_VIEW } });
  });

  it('ignores the superseded proposed `upgradeNotice` shape', async () => {
    const t = setup([ok({ extraction: null, upgradeNotice: { phase: 'removal-pending', reviewedFieldCount: 2 } })]);
    expect(await t.client.latest(CASE, DOC)).toEqual({ ok: true, value: { kind: 'none', inProgress: false } });
  });

  it.each([
    ['legacy phase shape', { phase: 'removal-pending', reviewedFieldCount: 2 }],
    ['no old versions', upgrade({ oldExtractorVersions: [] })],
    ['non-string old version', upgrade({ oldExtractorVersions: [3] })],
    ['unsafe old version text', upgrade({ oldExtractorVersions: ['<script>/srv/x</script>'] })],
    ['missing new version', upgrade({ newExtractorVersion: undefined })],
    ['non-boolean reviewLoss', upgrade({ reviewLoss: 'yes' })],
    ['fractional deletionAt', upgrade({ deletionAt: 1.5 })],
    ['negative deletionAt', upgrade({ deletionAt: -1 })],
    ['ISO that disagrees with deletionAt', upgrade({ deletionAtIso: '2027-01-01T00:00:00.000Z' })],
    ['non-string ISO', upgrade({ deletionAtIso: DELETION_AT })],
    ['array', [upgrade()]],
  ])('refuses a malformed upgrade object (%s) rather than guessing', async (_label, value) => {
    const t = setup([ok({ extraction: null, upgrade: value })]);
    expect(await t.client.latest(CASE, DOC)).toEqual({ ok: false, failure: { code: 'unavailable', retryAfterSeconds: null } });
  });

  it('acknowledges by POSTing exactly {} with CSRF to the verified ack route, then reads latest', async () => {
    const t = setup([ok({ acknowledged: true, deletionAt: DELETION_AT }), ok({ extraction: null })]);
    const result = await t.client.acknowledgeUpgradeNotice(CASE, DOC);
    const ack = t.call(0);
    expect(ack.url).toBe(ACK);
    expect(ack.init.method).toBe('POST');
    expect(ack.init.body).toBe('{}');
    expect(ack.headers.get('x-csrf-token')).toBe('csrf-fictional-token');
    expect(ack.headers.get('content-type')).toBe('application/json');
    const after = t.call(1);
    expect(after.url).toBe(LATEST);
    expect(after.init.method).toBe('GET');
    expect(result).toEqual({ ok: true, value: { kind: 'none', inProgress: false } });
    expect(t.fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not read latest when the ack response is not an acknowledgement', async () => {
    const t = setup([ok({ acknowledged: false, deletionAt: DELETION_AT })]);
    expect(await t.client.acknowledgeUpgradeNotice(CASE, DOC)).toEqual({
      ok: false,
      failure: { code: 'unavailable', retryAfterSeconds: null },
    });
    expect(t.fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reports a confirmed acknowledgement whose follow-up read fails as refresh-failed, never as an ack failure', async () => {
    const t = setup([
      ok({ acknowledged: true, deletionAt: DELETION_AT }),
      json(503, { error: 'unavailable' }),
      ok({ acknowledged: true, deletionAt: DELETION_AT }),
      json(404, { error: 'not-found' }),
    ]);
    expect(await t.client.acknowledgeUpgradeNotice(CASE, DOC)).toEqual({ ok: false, failure: { code: 'refresh-failed' } });
    // A missing document after the deletion is still reported truthfully.
    expect(await t.client.acknowledgeUpgradeNotice(CASE, DOC)).toEqual({ ok: false, failure: { code: 'not-found' } });
    expect(t.fetchMock).toHaveBeenCalledTimes(4);
  });

  it('has no dismiss operation: the warning is persistent and non-dismissible', () => {
    const t = setup([]);
    expect('dismissUpgradeNotice' in t.client).toBe(false);
  });

  it('maps ack failures through the closed set without a follow-up read', async () => {
    const t = setup([
      json(404, { error: 'not-found' }),
      json(429, { error: 'rate-limited' }, { 'Retry-After': '30' }),
      json(503, { error: 'unavailable' }, { 'Retry-After': '60' }),
    ]);
    expect(await t.client.acknowledgeUpgradeNotice(CASE, DOC)).toEqual({ ok: false, failure: { code: 'not-found' } });
    expect(await t.client.acknowledgeUpgradeNotice(CASE, DOC)).toEqual({
      ok: false,
      failure: { code: 'rate-limited', retryAfterSeconds: 30 },
    });
    expect(await t.client.acknowledgeUpgradeNotice(CASE, DOC)).toEqual({
      ok: false,
      failure: { code: 'unavailable', retryAfterSeconds: 60 },
    });
    expect(t.fetchMock).toHaveBeenCalledTimes(3);
  });

  it('maps extract 409 upgrade-acknowledgement-required to a closed failure carrying the validated notice', async () => {
    const t = setup([
      json(409, { error: 'upgrade-acknowledgement-required', upgrade: upgrade() }),
      json(409, { error: 'upgrade-acknowledgement-required', upgrade: { phase: 'gone' } }),
    ]);
    expect(await t.client.extract(CASE, DOC)).toEqual({
      ok: false,
      failure: { code: 'acknowledgement-required', notice: NOTICE_VIEW },
    });
    expect(await t.client.extract(CASE, DOC)).toEqual({
      ok: false,
      failure: { code: 'acknowledgement-required', notice: null },
    });
    expect(t.fetchMock).toHaveBeenCalledTimes(2);
  });

  it('discards a 409 notice when the user switched accounts or signed out while it was in flight', async () => {
    let t: ReturnType<typeof setup>;
    const refused = () => json(409, { error: 'upgrade-acknowledgement-required', upgrade: upgrade() });
    t = setup([
      () => {
        t.setSession({ id: 'acct-fictional-2', sessionRef: 'sessref-fictional-0002' });
        return refused();
      },
      () => {
        t.setSession(null);
        return refused();
      },
    ]);
    const switched = await t.client.extract(CASE, DOC);
    t.setSession(SESSION);
    const signedOut = await t.client.extract(CASE, DOC);
    for (const result of [switched, signedOut]) {
      expect(result).toEqual({ ok: false, failure: { code: 'stale-session' } });
      expect(JSON.stringify(result)).not.toContain('myra-l2-engine');
    }
  });

  it('discards a 409 notice whose session reference is missing or belongs to another sign-in', async () => {
    const t = setup([
      json(409, { error: 'upgrade-acknowledgement-required', upgrade: upgrade() }, { 'X-PSC-Session-Ref': 'sessref-other' }),
      new Response(JSON.stringify({ error: 'upgrade-acknowledgement-required', upgrade: upgrade() }), { status: 409 }),
    ]);
    expect(await t.client.extract(CASE, DOC)).toEqual({ ok: false, failure: { code: 'stale-session' } });
    expect(await t.client.extract(CASE, DOC)).toEqual({ ok: false, failure: { code: 'stale-session' } });
  });

  it('discards any failure when the session changed while it was in flight', async () => {
    let t: ReturnType<typeof setup>;
    t = setup([
      () => {
        t.setSession({ id: 'acct-fictional-2', sessionRef: 'sessref-fictional-0002' });
        return json(503, { error: 'unavailable' }, { 'Retry-After': '60' });
      },
    ]);
    expect(await t.client.acknowledgeUpgradeNotice(CASE, DOC)).toEqual({ ok: false, failure: { code: 'stale-session' } });
  });

  it.each([
    ['path-like', 'srv/private/secret.pdf'],
    ['dot-dot', '..'],
    ['traversal', '../../etc/passwd'],
    ['traversal inside a version', 'myra-l2-engine/../r3+pdfjs-dist@6.5.438'],
    ['suffix path', `${OLD_VERSION}/../../secret`],
    ['control character', `${OLD_VERSION}\u0000`],
    ['newline', `myra-l2-engine/r3\n+pdfjs-dist@6.5.438`],
    ['bidi control', `myra-l2-engine/r3+pdfjs-dist@6.5.438${String.fromCharCode(0x202e)}`],
    ['excessive length', `myra-l2-engine/r3+pdfjs-dist@6.5.${'4'.repeat(200)}`],
    ['other engine', 'other-engine/r3+pdfjs-dist@6.5.438'],
    ['empty', ''],
  ])('refuses an unsupported reader version (%s) instead of rendering it', async (_label, version) => {
    const t = setup([
      ok({ extraction: null, upgrade: upgrade({ oldExtractorVersions: [version] }) }),
      ok({ extraction: null, upgrade: upgrade({ newExtractorVersion: version }) }),
      json(409, { error: 'upgrade-acknowledgement-required', upgrade: upgrade({ oldExtractorVersions: [version] }) }),
    ]);
    const unavailable = { ok: false, failure: { code: 'unavailable', retryAfterSeconds: null } };
    expect(await t.client.latest(CASE, DOC)).toEqual(unavailable);
    expect(await t.client.latest(CASE, DOC)).toEqual(unavailable);
    expect(await t.client.extract(CASE, DOC)).toEqual({ ok: false, failure: { code: 'acknowledgement-required', notice: null } });
  });
});

const MAN ='man_DDDDDDDDDDDDDDDDDDDDDD';
const MANUAL = `/api/cases/${CASE}/documents/${DOC}/manual-assertions`;
function assertion(overrides: Record<string, unknown> = {}) {
  return {
    id: MAN,
    caseId: CASE,
    documentId: DOC,
    fieldId: 'case-number',
    page: 2,
    value: 'FICT-0001 (fictional)',
    confirmationState: 'pending',
    revision: 1,
    dataVersion: 1,
    source: 'manual_assertion',
    notIndependentlyVerified: true,
    createdAt: 10,
    updatedAt: 10,
    ...overrides,
  };
}
const ASSERTION_VIEW = {
  id: MAN,
  fieldId: 'case-number',
  page: 2,
  value: 'FICT-0001 (fictional)',
  confirmationState: 'pending',
  revision: 1,
  dataVersion: 1,
  source: 'manual_assertion',
  notIndependentlyVerified: true,
};
function created(body: Record<string, unknown>): Response {
  return json(201, { accountId: ACCOUNT, caseId: CASE, documentId: DOC, ...body });
}

describe('CP-P9 manual assertions (F-09)', () => {
  it('reports manual assertions as available in api mode', () => {
    const t = setup([]);
    expect(t.client.mode).toBe('api');
    expect(t.client.manualAssertionStatus).toBe('available');
  });

  it('creates with POST of exactly {fieldId,page,value} and CSRF, mapping the 201 assertion strictly', async () => {
    const t = setup([created({ assertion: assertion({ extra: '/srv/secret' }) })]);
    const result = await t.client.createManualAssertion(CASE, DOC, {
      fieldId: 'case-number',
      page: 2,
      value: 'FICT-0001 (fictional)',
    });
    const { url, init, headers } = t.call(0);
    expect(url).toBe(MANUAL);
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('same-origin');
    expect(JSON.parse(String(init.body))).toEqual({ fieldId: 'case-number', page: 2, value: 'FICT-0001 (fictional)' });
    expect(headers.get('x-csrf-token')).toBe('csrf-fictional-token');
    expect(result).toEqual({ ok: true, value: ASSERTION_VIEW });
  });

  it.each([
    ['unknown field', { fieldId: 'ssn', page: 1, value: 'x' }],
    ['page 0', { fieldId: 'case-number', page: 0, value: 'x' }],
    ['page 51', { fieldId: 'case-number', page: 51, value: 'x' }],
    ['fractional page', { fieldId: 'case-number', page: 1.5, value: 'x' }],
    ['blank value', { fieldId: 'case-number', page: 1, value: '   ' }],
    ['value over 1000', { fieldId: 'case-number', page: 1, value: 'x'.repeat(1001) }],
  ])('refuses an invalid create (%s) before any request', async (_label, input) => {
    const t = setup([]);
    expect(await t.client.createManualAssertion(CASE, DOC, input as never)).toEqual({
      ok: false,
      failure: { code: 'invalid-request' },
    });
    expect(t.fetchMock).not.toHaveBeenCalled();
    expect(t.csrf).not.toHaveBeenCalled();
  });

  it('lists with a GET (no CSRF) and maps confirmed assertions', async () => {
    const t = setup([ok({ assertions: [assertion({ confirmationState: 'confirmed', revision: 2, dataVersion: 2 })] })]);
    const result = await t.client.listManualAssertions(CASE, DOC);
    const { url, init, headers } = t.call(0);
    expect(url).toBe(MANUAL);
    expect(init.method).toBe('GET');
    expect(headers.has('x-csrf-token')).toBe(false);
    expect(result).toEqual({
      ok: true,
      value: [{ ...ASSERTION_VIEW, confirmationState: 'confirmed', revision: 2, dataVersion: 2 }],
    });
  });

  it.each([
    ['pending', [assertion()]],
    ['revoked', [assertion({ confirmationState: 'revoked' })]],
  ])('refuses a confirmed list that contains a %s assertion', async (_label, assertions) => {
    const t = setup([ok({ assertions })]);
    expect(await t.client.listManualAssertions(CASE, DOC)).toEqual({
      ok: false,
      failure: { code: 'unavailable', retryAfterSeconds: null },
    });
  });

  it.each([
    ['bad id', assertion({ id: 'man_short' })],
    ['other case', assertion({ caseId: 'case_ZZZZZZZZZZZZZZZZZZZZZZ' })],
    ['other document', assertion({ documentId: 'doc_ZZZZZZZZZZZZZZZZZZZZZZ' })],
    ['unknown field', assertion({ fieldId: 'ssn' })],
    ['page 0', assertion({ page: 0 })],
    ['page 51', assertion({ page: 51 })],
    ['unknown state', assertion({ confirmationState: 'verified' })],
    ['wrong source', assertion({ source: 'extraction' })],
    ['claims verified', assertion({ notIndependentlyVerified: false })],
    ['revision 0', assertion({ revision: 0 })],
    ['dataVersion 0', assertion({ dataVersion: 0 })],
    ['empty value', assertion({ value: '' })],
    ['over-long value', assertion({ value: 'x'.repeat(1001) })],
  ])('refuses a malformed assertion (%s)', async (_label, value) => {
    const t = setup([created({ assertion: value })]);
    expect(await t.client.createManualAssertion(CASE, DOC, { fieldId: 'case-number', page: 2, value: 'x' })).toEqual({
      ok: false,
      failure: { code: 'unavailable', retryAfterSeconds: null },
    });
  });

  it('updates with PATCH of the exact action bodies', async () => {
    const t = setup([
      ok({ assertion: assertion({ confirmationState: 'confirmed', revision: 2, dataVersion: 2 }) }),
      ok({ assertion: assertion({ value: 'FICT-0002 (fictional)', revision: 3, dataVersion: 3 }) }),
      ok({ assertion: assertion({ confirmationState: 'revoked', revision: 4, dataVersion: 4 }) }),
      ok({ deleted: true }),
    ]);
    const confirm = await t.client.updateManualAssertion(CASE, DOC, MAN, { action: 'confirm', expectedDataVersion: 1 });
    await t.client.updateManualAssertion(CASE, DOC, MAN, {
      action: 'edit',
      expectedDataVersion: 2,
      value: 'FICT-0002 (fictional)',
    });
    await t.client.updateManualAssertion(CASE, DOC, MAN, { action: 'revoke', expectedDataVersion: 3 });
    const deleted = await t.client.updateManualAssertion(CASE, DOC, MAN, { action: 'delete', expectedDataVersion: 4 });
    expect(t.call(0).url).toBe(`${MANUAL}/${MAN}`);
    expect(t.call(0).init.method).toBe('PATCH');
    expect(t.call(0).headers.get('x-csrf-token')).toBe('csrf-fictional-token');
    expect(JSON.parse(String(t.call(0).init.body))).toEqual({ action: 'confirm', expectedDataVersion: 1 });
    expect(JSON.parse(String(t.call(1).init.body))).toEqual({
      action: 'edit',
      expectedDataVersion: 2,
      value: 'FICT-0002 (fictional)',
    });
    expect(JSON.parse(String(t.call(2).init.body))).toEqual({ action: 'revoke', expectedDataVersion: 3 });
    expect(JSON.parse(String(t.call(3).init.body))).toEqual({ action: 'delete', expectedDataVersion: 4 });
    expect(confirm).toEqual({
      ok: true,
      value: { kind: 'stored', assertion: { ...ASSERTION_VIEW, confirmationState: 'confirmed', revision: 2, dataVersion: 2 } },
    });
    expect(deleted).toEqual({ ok: true, value: { kind: 'deleted' } });
  });

  it.each([
    ['confirm answered pending', 'confirm', () => ok({ assertion: assertion() })],
    ['confirm answered revoked', 'confirm', () => ok({ assertion: assertion({ confirmationState: 'revoked' }) })],
    ['confirm answered deleted', 'confirm', () => ok({ deleted: true })],
    ['edit answered confirmed', 'edit', () => ok({ assertion: assertion({ confirmationState: 'confirmed' }) })],
    ['edit answered revoked', 'edit', () => ok({ assertion: assertion({ confirmationState: 'revoked' }) })],
    ['edit answered deleted', 'edit', () => ok({ deleted: true })],
    ['revoke answered confirmed', 'revoke', () => ok({ assertion: assertion({ confirmationState: 'confirmed' }) })],
    ['revoke answered pending', 'revoke', () => ok({ assertion: assertion() })],
    ['revoke answered deleted', 'revoke', () => ok({ deleted: true })],
    ['delete answered an assertion', 'delete', () => ok({ assertion: assertion() })],
    ['delete answered deleted plus an assertion', 'delete', () => ok({ deleted: true, assertion: assertion() })],
    ['delete answered deleted:false', 'delete', () => ok({ deleted: false })],
    ['confirm answered confirmed plus deleted', 'confirm', () =>
      ok({ deleted: true, assertion: assertion({ confirmationState: 'confirmed' }) })],
  ] as const)('refuses a response that does not match the action (%s)', async (_label, action, response) => {
    const t = setup([response()]);
    const change =
      action === 'edit'
        ? { action, expectedDataVersion: 1, value: 'FICT-0001 (fictional)' }
        : { action, expectedDataVersion: 1 };
    const result = await t.client.updateManualAssertion(CASE, DOC, MAN, change);
    expect(result).toEqual({ ok: false, failure: { code: 'unavailable', retryAfterSeconds: null } });
    expect(JSON.stringify(result)).not.toContain('FICT-0001');
  });

  it('refuses a stored response for a different assertion id', async () => {
    const t = setup([ok({ assertion: assertion({ id: 'man_ZZZZZZZZZZZZZZZZZZZZZZ' }) })]);
    expect(await t.client.updateManualAssertion(CASE, DOC, MAN, { action: 'confirm', expectedDataVersion: 1 })).toEqual({
      ok: false,
      failure: { code: 'stale-session' },
    });
  });

  it('refuses malformed ids, versions and edits before any request', async () => {
    const t = setup([]);
    expect(await t.client.updateManualAssertion(CASE, DOC, 'man_bad', { action: 'confirm', expectedDataVersion: 1 })).toEqual({
      ok: false,
      failure: { code: 'not-found' },
    });
    expect(await t.client.listManualAssertions('../etc', DOC)).toEqual({ ok: false, failure: { code: 'not-found' } });
    expect(await t.client.updateManualAssertion(CASE, DOC, MAN, { action: 'confirm', expectedDataVersion: 0 })).toEqual({
      ok: false,
      failure: { code: 'invalid-request' },
    });
    expect(await t.client.updateManualAssertion(CASE, DOC, MAN, { action: 'edit', expectedDataVersion: 1 })).toEqual({
      ok: false,
      failure: { code: 'invalid-request' },
    });
    expect(await t.client.updateManualAssertion(CASE, DOC, MAN, { action: 'edit', expectedDataVersion: 1, page: 99 })).toEqual({
      ok: false,
      failure: { code: 'invalid-request' },
    });
    expect(t.fetchMock).not.toHaveBeenCalled();
    expect(t.csrf).not.toHaveBeenCalled();
  });

  it('maps manual failures to the closed set without server text, values or paths', async () => {
    const t = setup([
      json(409, { error: 'version-conflict', dataVersion: 3 }),
      json(404, { error: `/srv/${MAN} not found` }),
      json(422, { error: 'invalid-value', value: 'FICT-0001 (fictional)' }),
      json(422, { error: 'manual-limit' }),
      json(429, { error: 'rate-limited' }, { 'Retry-After': '12' }),
      json(503, { error: 'extraction-unavailable' }, { 'Retry-After': '60' }),
    ]);
    const change = { action: 'confirm', expectedDataVersion: 1 } as const;
    const results = [];
    for (let i = 0; i < 6; i += 1) results.push(await t.client.updateManualAssertion(CASE, DOC, MAN, change));
    expect(results.map((r) => !r.ok && r.failure)).toEqual([
      { code: 'version-conflict', dataVersion: 3 },
      { code: 'not-found' },
      { code: 'invalid-request' },
      { code: 'limit-reached' },
      { code: 'rate-limited', retryAfterSeconds: 12 },
      { code: 'unavailable', retryAfterSeconds: 60 },
    ]);
    const serialized = JSON.stringify(results);
    for (const leak of ['/srv', MAN, 'FICT-0001', 'manual-limit']) expect(serialized).not.toContain(leak);
  });

  it('sends nothing when signed out', async () => {
    const t = setup([]);
    t.setSession(null);
    expect(await t.client.listManualAssertions(CASE, DOC)).toEqual({ ok: false, failure: { code: 'unauthenticated' } });
    expect(t.fetchMock).not.toHaveBeenCalled();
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
      ok({ extraction: null, upgrade: upgrade() }),
    ]);
    const screen = asReviewClient(t.client);
    expect(screen.mode).toBe('api');
    const kinds = [];
    for (let i = 0; i < 7; i += 1) kinds.push((await screen.loadLatest(CASE, DOC)).kind);
    expect(kinds).toEqual(['none', 'unavailable', 'deleted', 'stale', 'not-available-on-server', 'unavailable', 'upgrade-invalidated']);
  });

  it('maps extraction-inactive to a clear not-available-on-server state without retrying', async () => {
    const t = setup([
      json(503, { error: 'extraction-inactive' }),
      json(503, { error: 'extraction-inactive' }),
    ]);
    const screen = asReviewClient(t.client);
    expect(await screen.loadLatest(CASE, DOC)).toEqual({ kind: 'not-available-on-server' });
    expect(await screen.requestExtraction(CASE, DOC)).toEqual({ kind: 'not-available-on-server' });
    expect(t.fetchMock).toHaveBeenCalledTimes(2);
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

  it('acknowledgeUpgradeNotice posts the destructive acknowledgement and returns the fresh latest state', async () => {
    const t = setup([ok({ acknowledged: true, deletionAt: DELETION_AT }), ok({ extraction: null })]);
    const screen = asReviewClient(t.client);
    expect(await screen.acknowledgeUpgradeNotice(CASE, DOC)).toEqual({ kind: 'none' });
    expect(t.call(0).url).toBe(ACK);
    expect(t.call(1).url).toBe(LATEST);
  });

  it('reports a deletion it could not follow with a readable state as acknowledged-unrefreshed, not unavailable', async () => {
    const t = setup([
      ok({ acknowledged: true, deletionAt: DELETION_AT }),
      json(503, { error: 'unavailable' }),
      ok({ acknowledged: true, deletionAt: DELETION_AT }),
      ok({ extraction: null, inProgress: true }),
    ]);
    const screen = asReviewClient(t.client);
    expect(await screen.acknowledgeUpgradeNotice(CASE, DOC)).toEqual({ kind: 'acknowledged-unrefreshed' });
    expect(await screen.acknowledgeUpgradeNotice(CASE, DOC)).toEqual({ kind: 'acknowledged-unrefreshed' });
  });

  it('reports a failed acknowledgement as retryable only while the same session is signed in', async () => {
    let t: ReturnType<typeof setup>;
    t = setup([
      json(429, { error: 'rate-limited' }, { 'Retry-After': '30' }),
      json(503, { error: 'unavailable' }),
      () => {
        t.setSession({ id: 'acct-fictional-2', sessionRef: 'sessref-fictional-0002' });
        return json(503, { error: 'unavailable' });
      },
    ]);
    const screen = asReviewClient(t.client);
    expect(await screen.acknowledgeUpgradeNotice(CASE, DOC)).toEqual({ kind: 'unavailable' });
    expect(await screen.acknowledgeUpgradeNotice(CASE, DOC)).toEqual({ kind: 'unavailable' });
    // Another account's warning must not stay on screen as "try again".
    expect(await screen.acknowledgeUpgradeNotice(CASE, DOC)).toEqual({ kind: 'stale' });
    t.setSession(null);
    expect(await screen.acknowledgeUpgradeNotice(CASE, DOC)).toEqual({ kind: 'stale' });
    expect(t.fetchMock).toHaveBeenCalledTimes(3);
  });

  it('enters the stale state, not a retry, when the acknowledgement request fails after sign-out or an account switch', async () => {
    let t: ReturnType<typeof setup>;
    const brokenBody = ok({ acknowledged: true, deletionAt: DELETION_AT });
    Object.defineProperty(brokenBody, 'text', {
      value: async () => {
        t.setSession({ id: 'acct-fictional-2', sessionRef: 'sessref-fictional-0002' });
        throw new TypeError('body-read-detail');
      },
    });
    t = setup([
      () => {
        t.setSession(null);
        throw new TypeError('network-detail');
      },
      () => {
        t.setSession({ id: 'acct-fictional-2', sessionRef: 'sessref-fictional-0002' });
        throw new DOMException('The operation was aborted.', 'AbortError');
      },
      brokenBody,
    ]);
    const screen = asReviewClient(t.client);
    for (let i = 0; i < 3; i += 1) {
      t.setSession(SESSION);
      expect(await screen.acknowledgeUpgradeNotice(CASE, DOC)).toEqual({ kind: 'stale' });
    }
  });

  it('keeps the warning when re-extraction is refused pending acknowledgement (409)', async () => {
    const t = setup([json(409, { error: 'upgrade-acknowledgement-required', upgrade: upgrade() })]);
    const screen = asReviewClient(t.client);
    expect(await screen.requestExtraction(CASE, DOC)).toEqual({ kind: 'upgrade-invalidated', notice: NOTICE_VIEW });
  });

  it('exposes manual entry, mapping results and failures to screen reasons', async () => {
    const t = setup([
      created({ assertion: assertion() }),
      ok({ assertions: [] }),
      ok({ deleted: true }),
      json(409, { error: 'version-conflict', dataVersion: 2 }),
      json(422, { error: 'manual-limit' }),
      json(404, { error: 'not-found' }),
      json(503, { error: 'extraction-unavailable' }),
    ]);
    const manual = asReviewClient(t.client).manual!;
    expect(await manual.create(CASE, DOC, { fieldId: 'case-number', page: 2, value: 'FICT-0001 (fictional)' })).toEqual({
      ok: true,
      assertion: ASSERTION_VIEW,
    });
    expect(await manual.list(CASE, DOC)).toEqual({ ok: true, assertions: [] });
    expect(await manual.update(CASE, DOC, MAN, { action: 'delete', expectedDataVersion: 1 })).toEqual({
      ok: true,
      assertion: null,
    });
    const reasons = [];
    for (let i = 0; i < 4; i += 1) {
      const result = await manual.update(CASE, DOC, MAN, { action: 'revoke', expectedDataVersion: 1 });
      reasons.push(!result.ok && result.reason);
    }
    expect(reasons).toEqual(['conflict', 'limit', 'deleted', 'unavailable']);
  });
});

describe('reading a document while the server is busy (the "could not be read" problem)', () => {
  const READ = () => ok({ extraction: publicExtraction() });

  it('waits as the server asks and reads again, instead of giving up on a busy answer', async () => {
    const t = setup([json(503, { error: 'extraction-busy' }, { 'Retry-After': '5' }), READ()]);
    const waits: number[] = [];
    const screen = asReviewClient(t.client, { wait: async (ms) => void waits.push(ms) });

    const load = await screen.requestExtraction(CASE, DOC);

    expect(load.kind).toBe('loaded');
    expect(t.fetchMock).toHaveBeenCalledTimes(2);
    expect(waits).toEqual([5000]);
  });

  it('waits and reads again when the same document is still being read', async () => {
    const t = setup([json(409, { error: 'extraction-in-progress' }, { 'Retry-After': '5' }), READ()]);
    const waits: number[] = [];
    const screen = asReviewClient(t.client, { wait: async (ms) => void waits.push(ms) });

    expect((await screen.requestExtraction(CASE, DOC)).kind).toBe('loaded');
    expect(waits).toEqual([5000]);
  });

  it('gives up after a few tries, with the same unavailable answer as before', async () => {
    const busy = () => json(503, { error: 'extraction-busy' }, { 'Retry-After': '5' });
    const t = setup([busy(), busy(), busy(), busy()]);
    const waits: number[] = [];
    const screen = asReviewClient(t.client, { wait: async (ms) => void waits.push(ms) });

    expect((await screen.requestExtraction(CASE, DOC)).kind).toBe('unavailable');
    expect(t.fetchMock).toHaveBeenCalledTimes(3);
    expect(waits).toHaveLength(2);
  });

  it('does not keep asking after answers that waiting cannot fix', async () => {
    for (const response of [
      json(503, { error: 'extraction-unavailable' }),
      json(429, { error: 'rate-limited' }, { 'Retry-After': '60' }),
      json(404, { error: 'not-found' }),
      json(401, { error: 'unauthenticated' }),
    ]) {
      const t = setup([response, READ()]);
      const waits: number[] = [];
      const screen = asReviewClient(t.client, { wait: async (ms) => void waits.push(ms) });

      await screen.requestExtraction(CASE, DOC);

      expect(t.fetchMock).toHaveBeenCalledTimes(1);
      expect(waits).toEqual([]);
    }
  });

  it('never waits long on a server that asks for a very long pause', async () => {
    const t = setup([json(503, { error: 'extraction-busy' }, { 'Retry-After': '3000' }), READ()]);
    const waits: number[] = [];
    const screen = asReviewClient(t.client, { wait: async (ms) => void waits.push(ms) });

    await screen.requestExtraction(CASE, DOC);

    expect(Math.max(...waits)).toBeLessThanOrEqual(10_000);
  });
});

describe('a read that failed on time, which the server will redo if asked (the "try again later" problem)', () => {
  const FAILED = (retryable: boolean) =>
    ok({
      extraction: publicExtraction({
        status: 'error',
        completeness: null,
        warnings: [],
        pages: [],
        fields: [],
        failure: { kind: 'timeout', reason: 'deadline' },
        retryable,
      }),
    });
  const READY = () => ok({ extraction: publicExtraction() });
  const wait = async () => undefined;

  it('asks the server to redo a timed-out read once, and shows the new result', async () => {
    const t = setup([FAILED(true), READY()]);
    const screen = asReviewClient(t.client, { wait });

    const load = await screen.requestExtraction(CASE, DOC);

    expect(load.kind === 'loaded' && load.extraction.status).toBe('ready');
    expect(t.fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(t.call(1).init.body))).toEqual({ retry: true });
    expect(JSON.parse(String(t.call(0).init.body))).toEqual({});
  });

  it('does not redo a read the server says cannot be redone', async () => {
    const t = setup([FAILED(false), READY()]);
    const screen = asReviewClient(t.client, { wait });

    const load = await screen.requestExtraction(CASE, DOC);

    expect(load.kind === 'loaded' && load.extraction.status).toBe('error');
    expect(t.fetchMock).toHaveBeenCalledTimes(1);
  });

  it('redoes it only once, then shows the failure', async () => {
    const t = setup([FAILED(true), FAILED(true), READY()]);
    const screen = asReviewClient(t.client, { wait });

    const load = await screen.requestExtraction(CASE, DOC);

    expect(load.kind === 'loaded' && load.extraction.status).toBe('error');
    expect(t.fetchMock).toHaveBeenCalledTimes(2);
  });

  it('keeps the failure on screen if the redo is refused', async () => {
    const t = setup([FAILED(true), json(429, { error: 'rate-limited' }, { 'Retry-After': '60' })]);
    const screen = asReviewClient(t.client, { wait });

    const load = await screen.requestExtraction(CASE, DOC);

    expect(load.kind === 'loaded' && load.extraction.status).toBe('error');
  });
});

/** Review finding A-READ-01: a redo must not hide that the person, or the document, has changed. */
describe('a redo that finds the session or the document gone', () => {
  const FAILED = () =>
    ok({
      extraction: publicExtraction({
        status: 'error',
        completeness: null,
        warnings: [],
        pages: [],
        fields: [],
        failure: { kind: 'timeout', reason: 'deadline' },
        retryable: true,
      }),
    });
  const wait = async () => undefined;

  it.each([
    ['signed out', json(401, { error: 'unauthenticated' }), 'unavailable'],
    ['forbidden', json(403, { error: 'forbidden' }), 'unavailable'],
    ['deleted meanwhile', json(404, { error: 'not-found' }), 'deleted'],
  ])('shows nothing of the earlier read when the redo says %s', async (_name, refusal, expected) => {
    const t = setup([FAILED(), refusal]);
    const screen = asReviewClient(t.client, { wait });

    const load = await screen.requestExtraction(CASE, DOC);

    expect(load.kind).toBe(expected);
    expect(JSON.stringify(load)).not.toContain(EXT);
  });

  it('shows nothing of the earlier read when another person signed in during the redo', async () => {
    const holder: { t?: ReturnType<typeof setup> } = {};
    const other: SessionIdentity = { id: 'acct-fictional-2', sessionRef: 'sessref-fictional-0002' };
    holder.t = setup([
      FAILED(),
      () => {
        holder.t!.setSession(other);
        return ok({ extraction: publicExtraction() });
      },
    ]);
    const screen = asReviewClient(holder.t.client, { wait });

    const load = await screen.requestExtraction(CASE, DOC);

    expect(load.kind).not.toBe('loaded');
    expect(JSON.stringify(load)).not.toContain(EXT);
  });

  it('still keeps the earlier failure when the redo is only refused for now', async () => {
    for (const refusal of [json(503, { error: 'extraction-unavailable' }), json(429, { error: 'rate-limited' }, { 'Retry-After': '60' })]) {
      const t = setup([FAILED(), refusal]);
      const load = await asReviewClient(t.client, { wait }).requestExtraction(CASE, DOC);
      expect(load.kind === 'loaded' && load.extraction.status).toBe('error');
    }
  });
});
