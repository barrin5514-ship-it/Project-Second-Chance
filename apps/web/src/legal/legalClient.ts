import { DEFAULT_LANGUAGE, type Language } from '../i18n/languages';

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
  readonly claimStatus?: 'supported' | 'unsupported' | 'conflicting' | 'insufficient' | 'not-evaluated';
  readonly claim?: {
    readonly claimId: string;
    readonly text: string;
    readonly status: 'supported';
  } | null;
}

export interface LegalResponse {
  readonly status: 'ok' | 'abstained' | 'unavailable';
  readonly reason: string | null;
  readonly syntheticOnly: true;
  readonly syntheticOrigin: 'synthetic-fixture';
  readonly claimSupport: 'not-evaluated' | 'evaluated';
  readonly disclaimer: string;
  readonly query: string;
  readonly jurisdiction: 'GA' | 'NE' | null;
  readonly asOf: string | null;
  readonly uncertainty: readonly string[];
  readonly matches: readonly LegalMatch[];
  /**
   * Optional server-written plain-language summary in the requested language.
   * Only an "ok" response with passages may carry one; the client never writes it.
   */
  readonly summary?: string | null;
}

export const MAX_SUMMARY_LENGTH = 1200;

export class LegalApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'LegalApiError';
  }
}

const ABSTAIN_REASONS = new Set([
  'no-applicable-sources',
  'untrusted-source',
  'excerpt-bound-too-small',
  'insufficient-evidence',
]);

export interface SessionIdentity {
  readonly id: string;
  /** Server label for this sign-in; a later sign-in gets a different one. */
  readonly sessionRef: string;
}

const SESSION_REFERENCE_HEADER = 'x-psc-session-ref';
const SESSION_REFERENCE = /^[A-Za-z0-9_-]{16,128}$/;

export function isSameSession(first: SessionIdentity, second: SessionIdentity): boolean {
  return first.id === second.id && first.sessionRef === second.sessionRef;
}

const SESSION_ACTIVITY_HEADER = 'X-PSC-Session-Activity';

/**
 * Establish authoritative account identity before/after a legal request. A
 * passive check is a background re-check that must not extend the session.
 */
export async function fetchSessionIdentity(
  signal: AbortSignal,
  options: { readonly passive?: boolean } = {},
): Promise<SessionIdentity | null> {
  const response = await fetch('/api/auth/me', {
    method: 'GET',
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      ...(options.passive === true ? { [SESSION_ACTIVITY_HEADER]: 'passive' } : {}),
    },
    signal,
  });
  // A reply nobody reads stays open and holds one of the browser's few connections.
  if (!response.ok) await response.text().catch(() => '');
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new LegalApiError(response.status, 'session-unavailable');
  const body: unknown = await readJson(response);
  if (typeof body !== 'object' || body === null) return null;
  const user = (body as { user?: unknown }).user;
  if (typeof user !== 'object' || user === null) return null;
  const id = (user as { id?: unknown }).id;
  if (typeof id !== 'string' || id.length === 0) return null;
  const sessionRef = response.headers.get(SESSION_REFERENCE_HEADER);
  if (sessionRef === null || !SESSION_REFERENCE.test(sessionRef)) {
    throw new LegalApiError(502, 'session-unverifiable');
  }
  return { id, sessionRef };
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

const CLAIM_STATUSES = ['supported', 'unsupported', 'conflicting', 'insufficient', 'not-evaluated'];
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 80;

function isSlug(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_SLUG_LENGTH && SLUG.test(value);
}

function isSupportedClaim(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const claim = value as Partial<NonNullable<LegalMatch['claim']>>;
  return (
    typeof claim.claimId === 'string' &&
    claim.claimId.length > 0 &&
    claim.claimId.length <= 200 &&
    typeof claim.text === 'string' &&
    claim.text.length > 0 &&
    claim.text.length <= 1000 &&
    claim.status === 'supported'
  );
}

/**
 * A claim is shown only when the server evaluated claims, marked this passage
 * supported and attached a valid claim; every other combination is refused.
 */
function hasConsistentClaim(match: Partial<LegalMatch>, claimSupport: LegalResponse['claimSupport']): boolean {
  const hasClaim = match.claim !== undefined && match.claim !== null;
  if (claimSupport === 'not-evaluated') {
    return (match.claimStatus === undefined || match.claimStatus === 'not-evaluated') && !hasClaim;
  }
  if (match.claimStatus === undefined || !CLAIM_STATUSES.includes(match.claimStatus)) return false;
  if (match.claimStatus === 'supported') {
    // The verified claim must be stated by the very excerpt it cites.
    return (
      isSupportedClaim(match.claim) &&
      typeof match.excerpt === 'string' &&
      match.excerpt.includes((match.claim as NonNullable<LegalMatch['claim']>).text)
    );
  }
  return !hasClaim;
}

/** Citations are unique, and one source version always names the same source and metadata. */
function hasConsistentCitations(matches: readonly LegalMatch[]): boolean {
  const citations = new Set<string>();
  const versions = new Map<string, string>();
  for (const match of matches) {
    if (citations.has(match.citationId)) return false;
    citations.add(match.citationId);
    const identity = JSON.stringify([
      match.sourceId,
      match.authority,
      match.title,
      match.officialUrl,
      match.jurisdiction,
      match.versionLabel,
      match.effectiveFrom,
      match.effectiveTo,
    ]);
    const known = versions.get(match.sourceVersionId);
    if (known !== undefined && known !== identity) return false;
    versions.set(match.sourceVersionId, identity);
  }
  return true;
}

function isMatch(value: unknown, input: LegalRequestInput, claimSupport: LegalResponse['claimSupport']): value is LegalMatch {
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
    match.officialUrl.startsWith('https://') &&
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
    match.passageEnd! - match.passageStart! === match.excerpt.length &&
    match.citationId === `cit_${String(match.sourceVersionId)}_${String(match.passageStart)}_${String(match.passageEnd)}` &&
    (match.claimStatus === undefined || CLAIM_STATUSES.includes(match.claimStatus)) &&
    (match.claim === undefined || match.claim === null || isSupportedClaim(match.claim)) &&
    hasConsistentClaim(match, claimSupport)
  );
}

function isLegalResponse(value: unknown, input: LegalRequestInput): value is LegalResponse {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  const allowedReasons = ABSTAIN_REASONS;
  if (
    (record['status'] !== 'ok' && record['status'] !== 'abstained' && record['status'] !== 'unavailable') ||
    record['syntheticOnly'] !== true ||
    record['syntheticOrigin'] !== 'synthetic-fixture' ||
    record['claimSupport'] !== 'not-evaluated' &&
    record['claimSupport'] !== 'evaluated' ||
    typeof record['disclaimer'] !== 'string' ||
    record['disclaimer'].length === 0 ||
    record['disclaimer'].length > 500 ||
    (record['reason'] !== null &&
      (typeof record['reason'] !== 'string' || record['reason'].length === 0 || record['reason'].length > 200)) ||
    (record['status'] === 'abstained' &&
      (typeof record['reason'] !== 'string' || !allowedReasons.has(record['reason']))) ||
    (record['status'] === 'ok' && record['reason'] !== null) ||
    (record['status'] === 'unavailable' && !isSlug(record['reason'])) ||
    record['query'] !== input.query ||
    record['jurisdiction'] !== input.jurisdiction ||
    record['asOf'] !== input.asOf ||
    !Array.isArray(record['matches']) ||
    !Array.isArray(record['uncertainty']) ||
    (record['uncertainty'] as unknown[]).length > 8 ||
    (record['uncertainty'] as unknown[]).some((reason) => typeof reason !== 'string' || reason.length === 0 || reason.length > 80) ||
    !(record['uncertainty'] as unknown[]).every(isSlug) ||
    new Set(record['uncertainty'] as unknown[]).size !== (record['uncertainty'] as unknown[]).length
  ) {
    return false;
  }
  const summary = record['summary'];
  if (summary !== undefined && summary !== null) {
    // A summary must be real text, bounded, and only accompany retrieved passages.
    if (typeof summary !== 'string' || summary.trim().length === 0 || summary.length > MAX_SUMMARY_LENGTH) return false;
    if (record['status'] !== 'ok') return false;
  }
  const matches = record['matches'] as unknown[];
  const claimSupport = record['claimSupport'] as LegalResponse['claimSupport'];
  if (record['status'] === 'ok') {
    return (
      matches.length > 0 &&
      matches.length <= 5 &&
      matches.every((match) => isMatch(match, input, claimSupport)) &&
      hasConsistentCitations(matches as LegalMatch[])
    );
  }
  // Nothing was produced, so there is nothing to be uncertain about.
  return matches.length === 0 && (record['uncertainty'] as unknown[]).length === 0;
}

/** Fetch a short-lived CSRF token, then perform the authenticated retrieval. */
export async function requestLegalRetrieval(
  input: LegalRequestInput,
  signal: AbortSignal,
  expectedIdentity?: SessionIdentity,
  /** Called before anything can be answered, so the caller can bind to this session. */
  onIdentity?: (identity: SessionIdentity) => void,
  /**
   * Requested summary language. Non-English is sent as `?lang=` plus
   * Accept-Language; the strict JSON body never changes. English requests are
   * unchanged, and the server treats a missing `lang` as English.
   */
  language: Language = DEFAULT_LANGUAGE,
): Promise<LegalResponse> {
  const before = await fetchSessionIdentity(signal);
  if (before === null) throw new LegalApiError(401, 'sign-in-required');
  if (expectedIdentity !== undefined && !isSameSession(before, expectedIdentity)) {
    throw new LegalApiError(409, 'account-changed');
  }
  onIdentity?.(before);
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

  const localized = language !== DEFAULT_LANGUAGE;
  const response = await fetch(localized ? `/api/legal/retrieve?lang=${encodeURIComponent(language)}` : '/api/legal/retrieve', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'x-csrf-token': csrfToken,
      ...(localized ? { 'Accept-Language': language } : {}),
    },
    body: JSON.stringify(input),
    signal,
  });
  const body = await readJson(response);
  if (!response.ok) {
    throw new LegalApiError(response.status, 'request-failed');
  }
  if (!isLegalResponse(body, input)) throw new LegalApiError(502, 'invalid-response');
  // /me before and after cannot see a session that came and went in between, so
  // the response itself must name the session that produced it.
  if (response.headers.get(SESSION_REFERENCE_HEADER) !== before.sessionRef) {
    throw new LegalApiError(409, 'account-changed');
  }
  const after = await fetchSessionIdentity(signal);
  if (after === null || !isSameSession(after, before)) {
    throw new LegalApiError(409, 'account-changed');
  }
  return body;
}
