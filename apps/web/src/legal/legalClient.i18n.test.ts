/**
 * E1-S3 legal-content language hook. Contract: legal retrieval accepts
 * `lang` = en|es (sent as a query parameter so the strict JSON body is
 * unchanged), and a response may include a plain-language `summary` string
 * alongside the existing citation fields. The client never invents one.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LegalApiError, requestLegalRetrieval, type LegalRequestInput } from './legalClient';

const INPUT: LegalRequestInput = { jurisdiction: 'GA', asOf: '2026-11-28', query: 'notice' };
const HEADERS = { 'Content-Type': 'application/json', 'x-psc-session-ref': 'test-session-reference-user-1' };

function body(overrides: Record<string, unknown> = {}) {
  return {
    status: 'ok',
    reason: null,
    syntheticOnly: true,
    syntheticOrigin: 'synthetic-fixture',
    claimSupport: 'not-evaluated',
    disclaimer: 'Synthetic demonstration only. Legal information, not legal advice.',
    query: INPUT.query,
    jurisdiction: INPUT.jurisdiction,
    asOf: INPUT.asOf,
    uncertainty: [],
    matches: [
      {
        citationId: 'cit_syn-v1_0_33',
        sourceId: 'syn',
        sourceVersionId: 'syn-v1',
        authority: 'Synthetic Georgia Authority',
        title: 'Synthetic notice title',
        officialUrl: 'https://example.invalid/synthetic',
        officialUrlTrusted: false,
        jurisdiction: 'GA',
        versionLabel: 'synthetic-v1',
        effectiveFrom: '2026-01-01',
        effectiveTo: null,
        excerpt: 'Synthetic excerpt about a notice.',
        passageStart: 0,
        passageEnd: 33,
        synthetic: true,
      },
    ],
    ...overrides,
  };
}

function serve(legal: unknown) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/api/auth/me')) {
      return new Response(JSON.stringify({ user: { id: 'user-1' } }), { status: 200, headers: HEADERS });
    }
    if (url.endsWith('/api/auth/csrf')) {
      return new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200, headers: HEADERS });
    }
    if (url.includes('/api/legal/retrieve')) {
      return new Response(JSON.stringify(legal), { status: 200, headers: HEADERS });
    }
    return new Response('{}', { status: 404 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function retrievalCall(fetchMock: ReturnType<typeof serve>) {
  const call = fetchMock.mock.calls.find((entry) => String(entry[0]).includes('/api/legal/retrieve'));
  if (call === undefined) throw new Error('no retrieval call');
  return { url: String(call[0]), init: call[1] as RequestInit };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('legal retrieval language', () => {
  it('sends lang=es as a query parameter and keeps the JSON body to the existing keys', async () => {
    const fetchMock = serve(body({ summary: 'Resumen.' }));
    const result = await requestLegalRetrieval(INPUT, new AbortController().signal, undefined, undefined, 'es');
    const { url, init } = retrievalCall(fetchMock);
    expect(url).toBe('/api/legal/retrieve?lang=es');
    expect(JSON.parse(String(init.body))).toEqual(INPUT);
    expect(new Headers(init.headers).get('Accept-Language')).toBe('es');
    expect(result.summary).toBe('Resumen.');
  });

  it('leaves an English request byte-for-byte unchanged', async () => {
    const fetchMock = serve(body());
    await requestLegalRetrieval(INPUT, new AbortController().signal);
    const { url, init } = retrievalCall(fetchMock);
    expect(url).toBe('/api/legal/retrieve');
    expect(new Headers(init.headers).has('Accept-Language')).toBe(false);
  });

  it('accepts a response without a summary', async () => {
    serve(body());
    const result = await requestLegalRetrieval(INPUT, new AbortController().signal, undefined, undefined, 'es');
    expect(result.summary).toBeUndefined();
  });

  it.each([
    ['a number', 42],
    ['an empty string', ''],
    ['an over-long string', 'x'.repeat(1201)],
  ])('rejects a summary that is %s', async (_label, summary) => {
    serve(body({ summary }));
    await expect(
      requestLegalRetrieval(INPUT, new AbortController().signal, undefined, undefined, 'es'),
    ).rejects.toEqual(new LegalApiError(502, 'invalid-response'));
  });

  it('rejects a summary on a response that produced no passages', async () => {
    serve(body({ status: 'abstained', reason: 'insufficient-evidence', matches: [], summary: 'Invented.' }));
    await expect(
      requestLegalRetrieval(INPUT, new AbortController().signal, undefined, undefined, 'es'),
    ).rejects.toEqual(new LegalApiError(502, 'invalid-response'));
  });
});
