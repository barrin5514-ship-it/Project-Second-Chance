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

function isLegalResponse(value: unknown): value is LegalResponse {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    (record['status'] === 'ok' || record['status'] === 'abstained' || record['status'] === 'unavailable') &&
    record['syntheticOnly'] === true &&
    record['syntheticOrigin'] === 'synthetic-fixture' &&
    record['claimSupport'] === 'not-evaluated' &&
    Array.isArray(record['matches'])
  );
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
  if (!isLegalResponse(body)) throw new LegalApiError(502, 'invalid-response');
  return body;
}
