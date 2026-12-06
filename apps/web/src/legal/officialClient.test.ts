import { describe, expect, it, vi, afterEach } from 'vitest';
import { requestOfficialSources } from './officialClient';

const MATCH = {
  citationId: 'official_off-ga-dol',
  sourceId: 'off-ga-dol',
  authority: 'Georgia Department of Labor',
  title: 'Georgia Department of Labor',
  officialUrl: 'https://dol.georgia.gov/',
  jurisdiction: 'GA',
  scenarios: ['employment'],
  summary: 'The Georgia Department of Labor publishes employment information.',
  limitations: 'Not legal advice.',
  reviewedAt: '2026-12-06T00:00:00.000Z',
  origin: 'authoritative',
  synthetic: false,
};

function stubFetch(body: unknown, init: { csrf?: number; post?: number } = {}) {
  const calls: string[] = [];
  const impl = vi.fn(async (input: RequestInfo | URL, options?: RequestInit) => {
    const url = String(input);
    calls.push(`${options?.method ?? 'GET'} ${url}`);
    if (url === '/api/auth/csrf') {
      return new Response(JSON.stringify({ csrfToken: 'csrf-1' }), {
        status: init.csrf ?? 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response(JSON.stringify(body), {
      status: init.post ?? 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', impl);
  return { calls };
}

afterEach(() => vi.unstubAllGlobals());

describe('official sources client', () => {
  it('requests csrf then posts the query with the selected language', async () => {
    const { calls } = stubFetch({ status: 'ok', reason: null, language: 'es', syntheticOnly: false, origin: 'authoritative', disclaimer: 'd', matches: [MATCH] });
    const result = await requestOfficialSources({ query: 'empleo', language: 'es' });
    expect(calls[0]).toBe('GET /api/auth/csrf');
    expect(calls[1]).toBe('POST /api/legal/official');
    expect(result.matches[0]!.officialUrl).toBe('https://dol.georgia.gov/');
    expect(result.matches[0]!.origin).toBe('authoritative');
  });

  it('rejects an invalid response shape', async () => {
    stubFetch({ status: 'ok', matches: [{ synthetic: true, officialUrl: 'https://example.invalid/x' }] });
    await expect(requestOfficialSources({ query: 'housing', language: 'en' })).rejects.toThrow(/invalid-official-response/);
  });

  it('maps sign-in requirements and rate limits to typed errors', async () => {
    stubFetch({}, { csrf: 401 });
    await expect(requestOfficialSources({ query: 'housing', language: 'en' })).rejects.toMatchObject({ code: 'sign-in-required' });
    stubFetch({ error: 'rate-limited' }, { post: 429 });
    await expect(requestOfficialSources({ query: 'housing', language: 'en' })).rejects.toMatchObject({ code: 'rate-limited', status: 429 });
  });
});
