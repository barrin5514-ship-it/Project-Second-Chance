export interface LegalRequestInput {
  readonly jurisdiction: 'GA' | 'NE';
  readonly asOf: string;
  readonly query: string;
  readonly limit?: number;
}

export interface LegalMatch {
  readonly citationId: string;
  readonly sourceId: string;
  readonly sourceVersionId: string;
  readonly authority: string;
  readonly title: string;
  readonly officialUrl: string;
  readonly officialUrlTrusted: false;
  readonly jurisdiction: 'GA' | 'NE';
  readonly versionLabel: string;
  readonly effectiveFrom: string;
  readonly effectiveTo: string | null;
  readonly excerpt: string;
  readonly passageStart: number;
  readonly passageEnd: number;
  readonly synthetic: true;
}

export interface LegalResponse {
  readonly status: 'ok' | 'abstained' | 'unavailable';
  readonly reason: string | null;
  readonly syntheticOnly: true;
  readonly syntheticOrigin: 'synthetic-fixture';
  readonly claimSupport: 'not-evaluated';
  readonly disclaimer: string;
  readonly query: string;
  readonly jurisdiction: 'GA' | 'NE' | null;
  readonly asOf: string | null;
  readonly uncertainty: readonly string[];
  readonly matches: readonly LegalMatch[];
}

export class LegalApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'LegalApiError';
  }
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new LegalApiError(response.status, 'invalid-response');
  }
}

function validDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match === null) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return (
    date.getUTCFullYear() === Number(match[1]) &&
    date.getUTCMonth() === Number(match[2]) - 1 &&
    date.getUTCDate() === Number(match[3])
  );
}

function isMatch(value: unknown, input: LegalRequestInput): value is LegalMatch {
  if (typeof value !== 'object' || value === null) return false;
  const match = value as Partial<LegalMatch>;
  return (
    typeof match.citationId === 'string' &&
    match.citationId.length > 0 &&
    match.citationId.length <= 400 &&
    typeof match.sourceId === 'string' &&
    match.sourceId.length > 0 &&
    match.sourceId.length <= 200 &&
    typeof match.sourceVersionId === 'string' &&
    match.sourceVersionId.length > 0 &&
    match.sourceVersionId.length <= 200 &&
    typeof match.authority === 'string' &&
    match.authority.length > 0 &&
    match.authority.length <= 200 &&
    typeof match.title === 'string' &&
    match.title.length > 0 &&
    match.title.length <= 200 &&
    typeof match.officialUrl === 'string' &&
    match.officialUrl.length > 0 &&
    match.officialUrl.length <= 2048 &&
    match.officialUrlTrusted === false &&
    match.jurisdiction === input.jurisdiction &&
    typeof match.versionLabel === 'string' &&
    match.versionLabel.length <= 80 &&
    typeof match.effectiveFrom === 'string' &&
    validDate(match.effectiveFrom) &&
    match.effectiveFrom <= input.asOf &&
    (match.effectiveTo === null ||
      (typeof match.effectiveTo === 'string' &&
        validDate(match.effectiveTo) &&
        match.effectiveTo >= match.effectiveFrom &&
        match.effectiveTo >= input.asOf)) &&
    match.synthetic === true &&
    typeof match.excerpt === 'string' &&
    match.excerpt.length > 0 &&
    match.excerpt.length <= 400 &&
    Number.isInteger(match.passageStart) &&
    Number.isInteger(match.passageEnd) &&
    match.passageStart! >= 0 &&
    match.passageEnd! > match.passageStart! &&
    match.passageEnd! - match.passageStart! === match.excerpt.length
  );
}

function isLegalResponse(value: unknown, input: LegalRequestInput): value is LegalResponse {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  if (
    (record['status'] !== 'ok' && record['status'] !== 'abstained' && record['status'] !== 'unavailable') ||
    record['syntheticOnly'] !== true ||
    record['syntheticOrigin'] !== 'synthetic-fixture' ||
    record['claimSupport'] !== 'not-evaluated' ||
    typeof record['disclaimer'] !== 'string' ||
    record['disclaimer'].length === 0 ||
    record['disclaimer'].length > 500 ||
    (record['reason'] !== null && typeof record['reason'] !== 'string') ||
    (record['status'] === 'abstained' && (typeof record['reason'] !== 'string' || record['reason'].length === 0)) ||
    (record['status'] === 'ok' && record['reason'] !== null) ||
    record['query'] !== input.query ||
    record['jurisdiction'] !== input.jurisdiction ||
    record['asOf'] !== input.asOf ||
    !Array.isArray(record['matches']) ||
    !Array.isArray(record['uncertainty']) ||
    (record['uncertainty'] as unknown[]).length > 8 ||
    (record['uncertainty'] as unknown[]).some((reason) => typeof reason !== 'string' || reason.length === 0 || reason.length > 80)
  ) {
    return false;
  }
  const matches = record['matches'] as unknown[];
  if (record['status'] === 'ok') {
    return matches.length > 0 && matches.length <= 5 && matches.every((match) => isMatch(match, input));
  }
  return matches.length === 0;
}

/** Fetch a short-lived CSRF token, then perform the authenticated retrieval. */
export async function requestLegalRetrieval(
  input: LegalRequestInput,
  signal: AbortSignal,
): Promise<LegalResponse> {
  const csrfResponse = await fetch('/api/auth/csrf', {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (csrfResponse.status === 401 || csrfResponse.status === 403) {
    throw new LegalApiError(csrfResponse.status, 'sign-in-required');
  }
  if (!csrfResponse.ok) throw new LegalApiError(csrfResponse.status, 'csrf-unavailable');
  const csrfBody = await readJson(csrfResponse);
  const csrfToken = typeof csrfBody === 'object' && csrfBody !== null
    ? (csrfBody as { csrfToken?: unknown }).csrfToken
    : undefined;
  if (typeof csrfToken !== 'string' || csrfToken.length === 0) {
    throw new LegalApiError(502, 'csrf-malformed');
  }

  const response = await fetch('/api/legal/retrieve', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'x-csrf-token': csrfToken,
    },
    body: JSON.stringify(input),
    signal,
  });
  const body = await readJson(response);
  if (!response.ok) {
    throw new LegalApiError(response.status, 'request-failed');
  }
  if (!isLegalResponse(body, input)) throw new LegalApiError(502, 'invalid-response');
  return body;
}
