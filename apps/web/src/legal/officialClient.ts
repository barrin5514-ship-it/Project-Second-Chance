import type { Language } from '../i18n/languages';

export interface OfficialMatch {
  readonly citationId: string;
  readonly sourceId: string;
  readonly authority: string;
  readonly title: string;
  readonly officialUrl: string;
  readonly jurisdiction: 'GA' | 'NE' | 'US';
  readonly scenarios: readonly string[];
  readonly summary: string;
  readonly limitations: string;
  readonly reviewedAt: string;
  readonly origin: 'authoritative';
  readonly synthetic: false;
}

export interface OfficialResponse {
  readonly status: 'ok' | 'insufficient';
  readonly reason: string | null;
  readonly language: Language;
  readonly syntheticOnly: false;
  readonly origin: 'authoritative';
  readonly disclaimer: string;
  readonly matches: readonly OfficialMatch[];
}

export class OfficialApiError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
    this.name = 'OfficialApiError';
  }
}

const JURISDICTIONS = new Set(['GA', 'NE', 'US']);

function isMatch(value: unknown): value is OfficialMatch {
  if (typeof value !== 'object' || value === null) return false;
  const match = value as Record<string, unknown>;
  if (match['origin'] !== 'authoritative' || match['synthetic'] !== false) return false;
  for (const key of ['citationId', 'sourceId', 'authority', 'title', 'summary', 'limitations', 'reviewedAt']) {
    if (typeof match[key] !== 'string' || (match[key] as string).trim().length === 0) return false;
  }
  if (typeof match['officialUrl'] !== 'string' || !match['officialUrl'].startsWith('https://')) return false;
  if (match['officialUrl'].includes('example.')) return false;
  if (typeof match['jurisdiction'] !== 'string' || !JURISDICTIONS.has(match['jurisdiction'])) return false;
  return Array.isArray(match['scenarios']);
}

function parse(body: unknown, language: Language): OfficialResponse {
  if (typeof body !== 'object' || body === null) throw new OfficialApiError(200, 'invalid-official-response');
  const record = body as Record<string, unknown>;
  if (record['status'] !== 'ok' && record['status'] !== 'insufficient') throw new OfficialApiError(200, 'invalid-official-response');
  if (record['language'] !== language) throw new OfficialApiError(200, 'invalid-official-response');
  if (record['syntheticOnly'] !== false || record['origin'] !== 'authoritative') throw new OfficialApiError(200, 'invalid-official-response');
  if (typeof record['disclaimer'] !== 'string' || !Array.isArray(record['matches'])) throw new OfficialApiError(200, 'invalid-official-response');
  const matches = record['matches'];
  if (!matches.every(isMatch)) throw new OfficialApiError(200, 'invalid-official-response');
  if (record['status'] === 'ok' && matches.length === 0) throw new OfficialApiError(200, 'invalid-official-response');
  if (record['status'] === 'insufficient' && matches.length !== 0) throw new OfficialApiError(200, 'invalid-official-response');
  const reason = typeof record['reason'] === 'string' ? record['reason'] : null;
  return {
    status: record['status'],
    reason,
    language,
    syntheticOnly: false,
    origin: 'authoritative',
    disclaimer: record['disclaimer'],
    matches: matches as OfficialMatch[],
  };
}

async function readBody(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new OfficialApiError(response.status, 'invalid-official-response');
  }
}

/** Requests official-source summaries for the current query in the selected language. */
export async function requestOfficialSources(input: {
  query: string;
  language: Language;
  signal?: AbortSignal;
}): Promise<OfficialResponse> {
  const { query, language, signal } = input;
  const csrfResponse = await fetch('/api/auth/csrf', {
    credentials: 'same-origin',
    headers: { accept: 'application/json' },
    ...(signal === undefined ? {} : { signal }),
  });
  if (csrfResponse.status === 401 || csrfResponse.status === 403) {
    throw new OfficialApiError(csrfResponse.status, 'sign-in-required');
  }
  if (!csrfResponse.ok) throw new OfficialApiError(csrfResponse.status, 'csrf-unavailable');
  const csrfBody = await readBody(csrfResponse);
  const csrfToken = typeof csrfBody === 'object' && csrfBody !== null ? (csrfBody as Record<string, unknown>)['csrfToken'] : undefined;
  if (typeof csrfToken !== 'string' || csrfToken.length === 0) throw new OfficialApiError(csrfResponse.status, 'csrf-invalid');

  const response = await fetch('/api/legal/official', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json',
      'x-csrf-token': csrfToken,
      'accept-language': language,
    },
    body: JSON.stringify({ query, lang: language }),
    ...(signal === undefined ? {} : { signal }),
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new OfficialApiError(response.status, 'sign-in-required');
    if (response.status === 429) throw new OfficialApiError(429, 'rate-limited');
    if (response.status === 400) throw new OfficialApiError(400, 'invalid-request');
    if (response.status === 413) throw new OfficialApiError(413, 'request-too-large');
    throw new OfficialApiError(response.status, 'unavailable');
  }
  return parse(await readBody(response), language);
}
