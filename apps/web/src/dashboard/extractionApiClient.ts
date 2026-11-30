import type {
  Extraction,
  ExtractionLoad,
  FieldChange,
  FieldKey,
  FieldView,
  PageState,
  PageView,
  UnknownReason,
  UnsupportedExtraction,
  UpgradeInvalidationNotice,
  WarningView,
} from './extractionTypes';
import type { ExtractionReviewClient } from './extractionClient';

/**
 * API-mode extraction-review client (UI-only checkpoint).
 *
 * Talks to the routes in docs/architecture/MYRA-L2-persistence-api-contract.md
 * (§6, §7.2, §17 F-08, §18 F-09). The server side does not exist on this
 * branch: everything here is exercised against an injected fetch double only.
 * It is not end-to-end evidence and certifies no server behavior.
 *
 * SYNTHETIC ONLY: every accepted extraction must carry `synthetic: true`.
 * No real documents, no external AI, no provider calls.
 */

/** Closed failure set. Carries no server text, ids, paths or values. */
export type ExtractionApiFailure =
  | { code: 'unauthenticated' }
  | { code: 'forbidden' }
  | { code: 'not-found' }
  | { code: 'in-progress'; retryAfterSeconds: number | null }
  | { code: 'version-conflict'; dataVersion: number | null }
  | { code: 'conflict' }
  | { code: 'invalid-request' }
  | { code: 'rate-limited'; retryAfterSeconds: number | null }
  | { code: 'busy'; retryAfterSeconds: number | null }
  | { code: 'inactive' }
  | { code: 'unavailable'; retryAfterSeconds: number | null }
  | { code: 'stale-session' }
  | { code: 'pending-server' };

export type ApiResult<T> = { ok: true; value: T } | { ok: false; failure: ExtractionApiFailure };

export type LatestValue =
  | { kind: 'none'; inProgress: boolean }
  | { kind: 'upgrade-invalidated'; notice: UpgradeInvalidationNotice }
  | { kind: 'loaded'; extraction: Extraction };

export interface SessionIdentity {
  readonly id: string;
  readonly sessionRef: string;
}

export interface ExtractionApiDeps {
  readonly fetch: typeof fetch;
  /** Fresh CSRF token for one mutation. */
  readonly csrf: () => Promise<string>;
  /** The currently signed-in identity, or null when signed out. */
  readonly session: () => SessionIdentity | null;
  /** Display label; the API never returns document names. */
  readonly documentLabel?: string;
}

/** F-09 manual assertions are approved but their server checkpoint (CP-P9) is not built. */
export const MANUAL_ASSERTION_STATUS = 'pending-server-cp-p9' as const;

export interface ExtractionApiClient {
  readonly mode: 'api';
  readonly manualAssertionStatus: typeof MANUAL_ASSERTION_STATUS;
  latest(caseId: string, documentId: string): Promise<ApiResult<LatestValue>>;
  extract(caseId: string, documentId: string, options?: { retry?: boolean }): Promise<ApiResult<LatestValue>>;
  review(
    caseId: string,
    documentId: string,
    extractionId: string,
    fieldId: string,
    change: FieldChange | { state: 'revert' },
    expectedDataVersion: number,
  ): Promise<ApiResult<Extraction>>;
  acknowledgeUpgradeNotice(caseId: string, documentId: string): Promise<ApiResult<LatestValue>>;
  dismissUpgradeNotice(caseId: string, documentId: string): Promise<ApiResult<LatestValue>>;
  createManualAssertion(caseId: string, documentId: string): Promise<ApiResult<never>>;
}

const JSON_BUDGET_MS = 10_000;
/** Contract §6.1: responses over 2 MiB are refused server-side; never accept more here. */
const MAX_RESPONSE_CHARS = 2 * 1024 * 1024;
const DEFAULT_DOCUMENT_LABEL = 'Fictional document (synthetic)';

const PAGE_STATES = new Set(['text', 'blank', 'image-only', 'unsupported', 'uncertain']);
const FIELD_KEYS = new Set([
  'document-type',
  'pre-adverse-notice-marker',
  'adverse-notice-marker',
  'case-number',
  'court-name',
  'organization-name',
  'stated-date',
  'quoted-passage',
]);
const UNKNOWN_REASONS = new Set(['not-found', 'not-found-in-extracted-pages', 'candidates-withheld']);

/** Thrown inside the mapper only; always converted to a closed failure. */
class InvalidResponse extends Error {}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new InvalidResponse();
  return value as Record<string, unknown>;
}

function str(value: unknown): string {
  if (typeof value !== 'string') throw new InvalidResponse();
  return value;
}

function int(value: unknown, min = 0): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min) throw new InvalidResponse();
  return value;
}

function mapPages(value: unknown): PageView[] {
  if (!Array.isArray(value)) throw new InvalidResponse();
  return value.map((entry) => {
    const page = record(entry);
    const state = str(page['state']);
    if (!PAGE_STATES.has(state)) throw new InvalidResponse();
    const view: PageView = { page: int(page['page'], 1), state: state as PageState };
    if (typeof page['reason'] === 'string') view.reason = page['reason'];
    return view;
  });
}

/** Engine warning codes (closed set). Unknown or malformed entries refuse the whole extraction. */
const PAGE_LIST_WARNINGS = new Set(['pages-not-extracted', 'blank-pages', 'images-not-read', 'annotations-not-extracted', 'bidi-controls']);
const COUNT_WARNINGS = new Set(['field-value-too-long', 'field-unsafe-value', 'ambiguous-date', 'invalid-date']);

function warningPages(value: unknown): number[] {
  if (!Array.isArray(value) || value.length === 0) throw new InvalidResponse();
  return value.map((page) => int(page, 1));
}

/** Rebuilds each warning from its contract fields only; nothing else reaches the renderer. */
function mapWarnings(value: unknown): WarningView[] {
  if (!Array.isArray(value)) throw new InvalidResponse();
  return value.map((entry): WarningView => {
    const warning = record(entry);
    const code = str(warning['code']);
    if (PAGE_LIST_WARNINGS.has(code)) {
      return { code: code as 'pages-not-extracted', pages: warningPages(warning['pages']) };
    }
    if (COUNT_WARNINGS.has(code)) {
      return { code: code as 'ambiguous-date', count: int(warning['count'], 1), pages: warningPages(warning['pages']) };
    }
    if (code === 'no-usable-text') return { code };
    throw new InvalidResponse();
  });
}

function mapField(value: unknown): FieldView {
  const field = record(value);
  const key = str(field['key']);
  if (!FIELD_KEYS.has(key)) throw new InvalidResponse();
  const original = record(field['original']);
  const review = record(field['review']);
  const view: FieldView = {
    id: str(field['id']),
    key: key as FieldKey,
    state: 'unknown',
    originalValue: null,
    correctedValue: null,
    source: null,
  };
  if (original['state'] === 'extracted') {
    const text = str(original['text']);
    const source = record(original['source']);
    view.state = 'extracted';
    view.originalValue = text;
    view.source = { page: int(source['page'], 1), start: int(source['start']), end: int(source['end']), excerpt: text };
    if (original['transform'] !== null && original['transform'] !== undefined) {
      const transform = record(original['transform']);
      if (transform['kind'] !== 'date-iso') throw new InvalidResponse();
      view.normalizedDate = str(transform['normalized']);
    }
  } else if (original['state'] === 'unknown') {
    const reason = str(original['unknownReason']);
    if (!UNKNOWN_REASONS.has(reason)) throw new InvalidResponse();
    view.unknownReason = reason as UnknownReason;
  } else {
    throw new InvalidResponse();
  }
  switch (review['state']) {
    case 'unreviewed':
      break;
    case 'confirmed':
      view.state = 'confirmed';
      break;
    case 'marked-unknown':
      view.state = 'unknown';
      break;
    case 'corrected':
      view.state = 'corrected';
      view.correctedValue = str(review['value']);
      break;
    default:
      throw new InvalidResponse();
  }
  return view;
}

function mapExtraction(value: unknown, documentName: string): Extraction {
  const ext = record(value);
  // Synthetic-only boundary (R08/R22): anything not labelled fictional is refused.
  if (ext['synthetic'] !== true) throw new InvalidResponse();
  const base = {
    id: str(ext['id']),
    documentName,
    extractorVersion: str(ext['extractorVersion']),
    // The API never returns the checksum to the browser.
    documentSha256: '',
    dataVersion: int(ext['dataVersion'], 1),
    updatedAt: int(ext['updatedAt']),
  };
  const failure = ext['failure'] === null || ext['failure'] === undefined ? null : record(ext['failure']);
  switch (ext['status']) {
    case 'ready': {
      if (!Array.isArray(ext['fields'])) throw new InvalidResponse();
      const completeness = ext['completeness'];
      if (completeness !== 'complete' && completeness !== 'partial') throw new InvalidResponse();
      return {
        ...base,
        status: 'ready',
        completeness,
        pages: mapPages(ext['pages']),
        fields: ext['fields'].map(mapField),
        warnings: mapWarnings(ext['warnings']),
      };
    }
    case 'unsupported': {
      const view: UnsupportedExtraction = {
        ...base,
        status: 'unsupported',
        pages: mapPages(ext['pages']),
        warnings: mapWarnings(ext['warnings']),
      };
      if (failure !== null && typeof failure['reason'] === 'string') view.failureReason = failure['reason'];
      return view;
    }
    case 'error':
      return { ...base, status: 'error', failureKind: failure === null ? 'unknown' : str(failure['kind']) };
    default:
      throw new InvalidResponse();
  }
}

function noticeFrom(value: unknown): UpgradeInvalidationNotice {
  const notice = record(value);
  const phase = notice['phase'];
  if (phase !== 'removal-pending' && phase !== 'removed') throw new InvalidResponse();
  const count = notice['reviewedFieldCount'];
  return { phase, reviewedFieldCount: count === null ? null : int(count) };
}

function failed(failure: ExtractionApiFailure): { ok: false; failure: ExtractionApiFailure } {
  return { ok: false, failure };
}

/** Contract path-parameter shapes (§6.1). Anything else is never sent. */
const CASE_ID = /^case_[A-Za-z0-9_-]{22}$/;
const DOCUMENT_ID = /^doc_[A-Za-z0-9_-]{22}$/;
const EXTRACTION_ID = /^ext_[A-Za-z0-9_-]{22}$/;
const FIELD_ID =
  /^(?:f-[1-9]\d?-\d{1,6}-\d{1,6}|u)-(?:document-type|pre-adverse-notice-marker|adverse-notice-marker|case-number|court-name|organization-name|stated-date|quoted-passage)$/;

const REVIEW_ACTIONS = { confirmed: 'confirm', unknown: 'mark-unknown', revert: 'revert' } as const;

/** Whole seconds only (contract F-07); an HTTP-date or absurd value is not trusted. */
const MAX_RETRY_AFTER_SECONDS = 24 * 60 * 60;
function retryAfter(response: Response): number | null {
  const raw = response.headers.get('Retry-After');
  if (raw === null || !/^\d{1,6}$/.test(raw.trim())) return null;
  const seconds = Number(raw.trim());
  return seconds <= MAX_RETRY_AFTER_SECONDS ? seconds : null;
}

/** Maps a non-2xx response to the closed set. Only known codes are read from the body. */
function failureFor(response: Response, body: Record<string, unknown> | null): ExtractionApiFailure {
  const error = body?.['error'];
  const wait = retryAfter(response);
  switch (response.status) {
    case 401:
      return { code: 'unauthenticated' };
    case 403:
      return { code: 'forbidden' };
    case 404:
      return { code: 'not-found' };
    case 409:
      if (error === 'extraction-in-progress') return { code: 'in-progress', retryAfterSeconds: wait };
      if (error === 'version-conflict') {
        const version = body?.['dataVersion'];
        return {
          code: 'version-conflict',
          dataVersion: typeof version === 'number' && Number.isSafeInteger(version) && version >= 1 ? version : null,
        };
      }
      return { code: 'conflict' };
    case 400:
    case 413:
    case 415:
    case 422:
      return { code: 'invalid-request' };
    case 429:
      return { code: 'rate-limited', retryAfterSeconds: wait };
    case 503:
      if (error === 'extraction-inactive') return { code: 'inactive' };
      if (error === 'extraction-busy') return { code: 'busy', retryAfterSeconds: wait };
      return { code: 'unavailable', retryAfterSeconds: wait };
    default:
      return { code: 'unavailable', retryAfterSeconds: null };
  }
}

function parseObject(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function createExtractionApiClient(deps: ExtractionApiDeps): ExtractionApiClient {
  const documentName = deps.documentLabel ?? DEFAULT_DOCUMENT_LABEL;
  const unavailable = failed({ code: 'unavailable', retryAfterSeconds: null });
  const notFound = failed({ code: 'not-found' });

  /**
   * One request. A 2xx body is accepted only when it belongs to the session
   * that was signed in when the request started and still is, and names the
   * requested case/document (§7.2). Anything else is discarded unseen.
   */
  async function send(
    path: string,
    init: RequestInit,
    scope: { caseId: string; documentId: string },
  ): Promise<ApiResult<Record<string, unknown>>> {
    const before = deps.session();
    if (before === null) return failed({ code: 'unauthenticated' });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), JSON_BUDGET_MS);
    try {
      const response = await deps.fetch(path, {
        ...init,
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller.signal,
      });
      const text = await response.text();
      if (text.length > MAX_RESPONSE_CHARS) return unavailable;
      const body = parseObject(text);
      if (!response.ok) return failed(failureFor(response, body));
      if (body === null) return unavailable;
      const now = deps.session();
      const extraction = body['extraction'];
      const sameSession =
        now !== null &&
        now.id === before.id &&
        now.sessionRef === before.sessionRef &&
        response.headers.get('X-PSC-Session-Ref') === before.sessionRef &&
        body['accountId'] === before.id &&
        body['caseId'] === scope.caseId &&
        body['documentId'] === scope.documentId &&
        (typeof extraction !== 'object' ||
          extraction === null ||
          ((extraction as Record<string, unknown>)['caseId'] === scope.caseId &&
            (extraction as Record<string, unknown>)['documentId'] === scope.documentId));
      return sameSession ? { ok: true, value: body } : failed({ code: 'stale-session' });
    } catch {
      return unavailable;
    } finally {
      clearTimeout(timer);
      controller.abort();
    }
  }

  /** A mutation: fresh CSRF token each time, exact JSON body, never retried here. */
  async function mutate(
    path: string,
    method: 'POST' | 'PATCH',
    body: Record<string, unknown>,
    scope: { caseId: string; documentId: string },
  ): Promise<ApiResult<Record<string, unknown>>> {
    let token: string;
    try {
      token = await deps.csrf();
    } catch {
      return unavailable;
    }
    if (typeof token !== 'string' || token.length === 0) return failed({ code: 'forbidden' });
    return send(
      path,
      {
        method,
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'x-csrf-token': token },
        body: JSON.stringify(body),
      },
      scope,
    );
  }

  function latestFrom(body: Record<string, unknown>): LatestValue {
    // Outdated values are never shown while a notice stands (OD-3).
    if (body['upgradeNotice'] !== undefined && body['upgradeNotice'] !== null) {
      return { kind: 'upgrade-invalidated', notice: noticeFrom(body['upgradeNotice']) };
    }
    if (body['extraction'] === null) return { kind: 'none', inProgress: body['inProgress'] === true };
    return { kind: 'loaded', extraction: mapExtraction(body['extraction'], documentName) };
  }

  function guard<T>(map: () => T): ApiResult<T> {
    try {
      return { ok: true, value: map() };
    } catch {
      return unavailable;
    }
  }

  const base = (caseId: string, documentId: string) =>
    `/api/cases/${encodeURIComponent(caseId)}/documents/${encodeURIComponent(documentId)}/extractions`;

  /**
   * PROPOSED ROUTES. Contract §17 F-08 requires a persisted notice "until the
   * user acknowledges or re-extracts" but fixes no route or body. These paths
   * and the `upgradeNotice` field on the latest read are this client's
   * proposal, pending the server checkpoint and contract confirmation.
   */
  async function noticeAction(
    caseId: string,
    documentId: string,
    action: 'acknowledge' | 'dismiss',
  ): Promise<ApiResult<LatestValue>> {
    if (!CASE_ID.test(caseId) || !DOCUMENT_ID.test(documentId)) return notFound;
    const result = await mutate(`${base(caseId, documentId)}/upgrade-notice/${action}`, 'POST', {}, { caseId, documentId });
    if (!result.ok) return result;
    return guard(() => latestFrom(result.value));
  }

  return {
    mode: 'api',
    manualAssertionStatus: MANUAL_ASSERTION_STATUS,
    async latest(caseId, documentId) {
      if (!CASE_ID.test(caseId) || !DOCUMENT_ID.test(documentId)) return notFound;
      const result = await send(
        `${base(caseId, documentId)}/latest`,
        { method: 'GET', headers: { Accept: 'application/json' } },
        { caseId, documentId },
      );
      if (!result.ok) return result;
      return guard(() => latestFrom(result.value));
    },
    async extract(caseId, documentId, options = {}) {
      if (!CASE_ID.test(caseId) || !DOCUMENT_ID.test(documentId)) return notFound;
      const result = await mutate(base(caseId, documentId), 'POST', options.retry === true ? { retry: true } : {}, {
        caseId,
        documentId,
      });
      if (!result.ok) return result;
      return guard(() => latestFrom(result.value));
    },
    async review(caseId, documentId, extractionId, fieldId, change, expectedDataVersion) {
      if (
        !CASE_ID.test(caseId) ||
        !DOCUMENT_ID.test(documentId) ||
        !EXTRACTION_ID.test(extractionId) ||
        !FIELD_ID.test(fieldId)
      ) {
        return notFound;
      }
      if (!Number.isSafeInteger(expectedDataVersion) || expectedDataVersion < 1) {
        return failed({ code: 'invalid-request' });
      }
      const body =
        change.state === 'corrected'
          ? { expectedDataVersion, action: 'correct', value: change.value }
          : { expectedDataVersion, action: REVIEW_ACTIONS[change.state] };
      const result = await mutate(
        `${base(caseId, documentId)}/${encodeURIComponent(extractionId)}/fields/${encodeURIComponent(fieldId)}`,
        'PATCH',
        body,
        { caseId, documentId },
      );
      if (!result.ok) return result;
      const mapped = guard(() => mapExtraction(result.value['extraction'], documentName));
      if (mapped.ok && mapped.value.id !== extractionId) return failed({ code: 'stale-session' });
      return mapped;
    },
    acknowledgeUpgradeNotice: (caseId, documentId) => noticeAction(caseId, documentId, 'acknowledge'),
    dismissUpgradeNotice: (caseId, documentId) => noticeAction(caseId, documentId, 'dismiss'),
    // F-09 is approved, but its routes arrive with server CP-P9. Nothing is sent until then.
    createManualAssertion: async () => failed({ code: 'pending-server' }),
  };
}

/**
 * Presents the API client through the review screen's existing interface.
 * The screen has fewer states than the API, so several failures collapse to
 * `unavailable`; callers needing sign-in handling should use the API client.
 */
export function asReviewClient(api: ExtractionApiClient): ExtractionReviewClient {
  // The screen's updateField has no document id; it may only touch
  // extractions this adapter has loaded.
  const documentOf = new Map<string, string>();

  const toLoad = (result: ApiResult<LatestValue>): ExtractionLoad => {
    if (result.ok) {
      const value = result.value;
      if (value.kind === 'none') return value.inProgress ? { kind: 'unavailable' } : { kind: 'none' };
      return value;
    }
    switch (result.failure.code) {
      case 'not-found':
        return { kind: 'deleted' };
      case 'conflict':
      case 'version-conflict':
        return { kind: 'stale' };
      default:
        return { kind: 'unavailable' };
    }
  };

  const remember = (documentId: string, result: ApiResult<LatestValue>) => {
    if (result.ok && result.value.kind === 'loaded') documentOf.set(result.value.extraction.id, documentId);
    return toLoad(result);
  };

  return {
    mode: 'api',
    loadLatest: async (caseId, documentId) => remember(documentId, await api.latest(caseId, documentId)),
    requestExtraction: async (caseId, documentId) => remember(documentId, await api.extract(caseId, documentId)),
    async updateField(caseId, extractionId, fieldId, change, expectedDataVersion) {
      const documentId = documentOf.get(extractionId);
      if (documentId === undefined) return { ok: false, reason: 'deleted' };
      const result = await api.review(caseId, documentId, extractionId, fieldId, change, expectedDataVersion);
      if (result.ok) {
        return result.value.status === 'ready' ? { ok: true, extraction: result.value } : { ok: false, reason: 'invalid' };
      }
      switch (result.failure.code) {
        case 'version-conflict':
        case 'conflict':
          return { ok: false, reason: 'conflict' };
        case 'not-found':
          return { ok: false, reason: 'deleted' };
        case 'invalid-request':
          return { ok: false, reason: 'invalid' };
        default:
          return { ok: false, reason: 'unavailable' };
      }
    },
    // The screen's acknowledge dismisses an already-completed removal.
    acknowledgeUpgradeNotice: async (caseId, documentId) => toLoad(await api.dismissUpgradeNotice(caseId, documentId)),
  };
}
