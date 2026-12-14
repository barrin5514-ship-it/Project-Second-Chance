import type {
  Extraction,
  ExtractionLoad,
  FieldChange,
  FieldKey,
  FieldView,
  ManualAssertionChange,
  ManualAssertionInput,
  ManualAssertionView,
  PageState,
  PageView,
  UnknownReason,
  UnsupportedExtraction,
  UpgradeInvalidationNotice,
  WarningView,
} from './extractionTypes';
import { MAX_MANUAL_PAGE, MAX_MANUAL_VALUE_CHARS } from './extractionTypes';
import type { ExtractionReviewClient, ManualEntryClient } from './extractionClient';

/**
 * API-mode extraction-review client (UI-only checkpoint).
 *
 * Talks to the routes in docs/architecture/MYRA-L2-persistence-api-contract.md
 * (§6, §7.2, §18 F-09, §19 CP-P8 Option B), matching the shapes verified on the
 * persistence branch (CP-P8 acknowledgement, CP-P9 manual assertions). The
 * server is not on this branch: everything here is exercised against an
 * injected fetch double only. It is not end-to-end evidence.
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
  /** Re-extraction refused until the upgrade warning is acknowledged (409). */
  | { code: 'acknowledgement-required'; notice: UpgradeInvalidationNotice | null }
  /** CP-P9 per-document manual-assertion bound reached (422 manual-limit). */
  | { code: 'limit-reached' }
  /** The acknowledgement deleted the earlier review, but the follow-up read failed. */
  | { code: 'refresh-failed' };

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

/** F-09 manual assertions: server checkpoint CP-P9 is verified on the persistence branch. */
export const MANUAL_ASSERTION_STATUS = 'available' as const;

export type ManualUpdateValue = { kind: 'stored'; assertion: ManualAssertionView } | { kind: 'deleted' };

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
  /** Destructive: deletes the outdated generation(s), then reads latest. There is no dismiss. */
  acknowledgeUpgradeNotice(caseId: string, documentId: string): Promise<ApiResult<LatestValue>>;
  createManualAssertion(
    caseId: string,
    documentId: string,
    input: ManualAssertionInput,
  ): Promise<ApiResult<ManualAssertionView>>;
  /** Confirmed assertions only (the server never lists pending or revoked ones). */
  listManualAssertions(caseId: string, documentId: string): Promise<ApiResult<ManualAssertionView[]>>;
  updateManualAssertion(
    caseId: string,
    documentId: string,
    assertionId: string,
    change: ManualAssertionChange,
  ): Promise<ApiResult<ManualUpdateValue>>;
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
      return {
        ...base,
        status: 'error',
        failureKind: failure === null ? 'unknown' : str(failure['kind']),
        ...(ext['retryable'] === true ? { retryable: true } : {}),
      };
    default:
      throw new InvalidResponse();
  }
}

/**
 * The only reader-version grammar the engine emits (extraction engine contract):
 * `myra-l2-engine/r<revision>+pdfjs-dist@<exact version>`. Paths, `..`,
 * control characters and over-long labels never match.
 */
const EXTRACTOR_VERSION = /^myra-l2-engine\/r[1-9]\d{0,3}\+pdfjs-dist@\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const MAX_OLD_VERSIONS = 16;
const MAX_EPOCH_MS = 8_640_000_000_000_000;

function extractorVersion(value: unknown): string {
  const version = str(value);
  if (!EXTRACTOR_VERSION.test(version)) throw new InvalidResponse();
  return version;
}

/** Rebuilds the verified CP-P8 `upgrade` object from its contract fields only. */
function noticeFrom(value: unknown): UpgradeInvalidationNotice {
  const notice = record(value);
  const old = notice['oldExtractorVersions'];
  if (!Array.isArray(old) || old.length === 0 || old.length > MAX_OLD_VERSIONS) throw new InvalidResponse();
  const reviewLoss = notice['reviewLoss'];
  if (typeof reviewLoss !== 'boolean') throw new InvalidResponse();
  const deletionAt = int(notice['deletionAt']);
  if (deletionAt > MAX_EPOCH_MS) throw new InvalidResponse();
  const deletionAtIso = str(notice['deletionAtIso']);
  // The two forms of the deadline must name the same instant.
  if (new Date(deletionAt).toISOString() !== deletionAtIso) throw new InvalidResponse();
  return {
    oldExtractorVersions: old.map(extractorVersion),
    newExtractorVersion: extractorVersion(notice['newExtractorVersion']),
    reviewLoss,
    deletionAt,
    deletionAtIso,
  };
}

const MANUAL_STATES = new Set(['pending', 'confirmed', 'revoked']);

/** The state a stored assertion must be in after each action; an edit always needs re-confirming. */
const UPDATED_STATE = { confirm: 'confirmed', edit: 'pending', revoke: 'revoked' } as const;

/** Strict CP-P9 assertion mapping; ids/scope are checked, extra fields dropped. */
function mapAssertion(value: unknown, scope: { caseId: string; documentId: string }): ManualAssertionView {
  const assertion = record(value);
  const id = str(assertion['id']);
  if (!MANUAL_ASSERTION_ID.test(id)) throw new InvalidResponse();
  if (assertion['caseId'] !== scope.caseId || assertion['documentId'] !== scope.documentId) throw new InvalidResponse();
  const fieldId = str(assertion['fieldId']);
  if (!FIELD_KEYS.has(fieldId)) throw new InvalidResponse();
  const page = int(assertion['page'], 1);
  if (page > MAX_MANUAL_PAGE) throw new InvalidResponse();
  const text = str(assertion['value']);
  if (text.length === 0 || text.length > MAX_MANUAL_VALUE_CHARS) throw new InvalidResponse();
  const state = str(assertion['confirmationState']);
  if (!MANUAL_STATES.has(state)) throw new InvalidResponse();
  if (assertion['source'] !== 'manual_assertion' || assertion['notIndependentlyVerified'] !== true) {
    throw new InvalidResponse();
  }
  return {
    id,
    fieldId: fieldId as FieldKey,
    page,
    value: text,
    confirmationState: state as ManualAssertionView['confirmationState'],
    revision: int(assertion['revision'], 1),
    dataVersion: int(assertion['dataVersion'], 1),
    source: 'manual_assertion',
    notIndependentlyVerified: true,
  };
}

function failed(failure: ExtractionApiFailure): { ok: false; failure: ExtractionApiFailure } {
  return { ok: false, failure };
}

/** Contract path-parameter shapes (§6.1). Anything else is never sent. */
const CASE_ID = /^case_[A-Za-z0-9_-]{22}$/;
const DOCUMENT_ID = /^doc_[A-Za-z0-9_-]{22}$/;
const EXTRACTION_ID = /^ext_[A-Za-z0-9_-]{22}$/;
const MANUAL_ASSERTION_ID = /^man_[A-Za-z0-9_-]{22}$/;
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
      if (error === 'upgrade-acknowledgement-required') {
        let notice: UpgradeInvalidationNotice | null;
        try {
          notice = noticeFrom(body?.['upgrade']);
        } catch {
          notice = null;
        }
        return { code: 'acknowledgement-required', notice };
      }
      if (error === 'version-conflict') {
        const version = body?.['dataVersion'];
        return {
          code: 'version-conflict',
          dataVersion: typeof version === 'number' && Number.isSafeInteger(version) && version >= 1 ? version : null,
        };
      }
      return { code: 'conflict' };
    case 422:
      if (error === 'manual-limit') return { code: 'limit-reached' };
      return { code: 'invalid-request' };
    case 400:
    case 413:
    case 415:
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
  const stale = failed({ code: 'stale-session' });

  /**
   * One request. A 2xx body is accepted only when it belongs to the session
   * that was signed in when the request started and still is, and names the
   * requested case/document (§7.2). Anything else is discarded unseen.
   */
  async function send(
    path: string,
    init: RequestInit,
    scope: { caseId: string; documentId: string },
    expectedSession?: SessionIdentity,
  ): Promise<ApiResult<Record<string, unknown>>> {
    const before = expectedSession ?? deps.session();
    if (before === null) return failed({ code: 'unauthenticated' });
    const stillSignedIn = () => {
      const now = deps.session();
      return now !== null && now.id === before.id && now.sessionRef === before.sessionRef;
    };
    if (expectedSession !== undefined && !stillSignedIn()) return stale;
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
      const unchanged = stillSignedIn();
      if (text.length > MAX_RESPONSE_CHARS) return unchanged ? unavailable : stale;
      const body = parseObject(text);
      const ownSession = response.headers.get('X-PSC-Session-Ref') === before.sessionRef;
      if (!response.ok) {
        // A failure is only reported to the session that asked; one carrying
        // a notice must also name that session, or it is never shown.
        if (!unchanged) return stale;
        const failure = failureFor(response, body);
        if (failure.code === 'acknowledgement-required' && failure.notice !== null && !ownSession) {
          return stale;
        }
        return failed(failure);
      }
      if (body === null) return unchanged ? unavailable : stale;
      const extraction = body['extraction'];
      const sameSession =
        unchanged &&
        ownSession &&
        body['accountId'] === before.id &&
        body['caseId'] === scope.caseId &&
        body['documentId'] === scope.documentId &&
        (typeof extraction !== 'object' ||
          extraction === null ||
          ((extraction as Record<string, unknown>)['caseId'] === scope.caseId &&
            (extraction as Record<string, unknown>)['documentId'] === scope.documentId));
      return sameSession ? { ok: true, value: body } : stale;
    } catch {
      // A rejected, aborted or unreadable request is only retryable for the
      // session that asked; otherwise the caller must drop what it showed.
      return stillSignedIn() ? unavailable : stale;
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
    // Bind the mutation to the session that initiated it. A CSRF failure or a
    // session change while the token is pending must not fall back to a
    // retryable failure that would keep the previous session's warning on screen.
    const before = deps.session();
    if (before === null) return failed({ code: 'unauthenticated' });
    const sameSession = () => {
      const now = deps.session();
      return now !== null && now.id === before.id && now.sessionRef === before.sessionRef;
    };
    let token: string;
    try {
      token = await deps.csrf();
    } catch {
      return sameSession() ? unavailable : stale;
    }
    if (!sameSession()) return stale;
    if (typeof token !== 'string' || token.length === 0) return failed({ code: 'forbidden' });
    return send(
      path,
      {
        method,
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'x-csrf-token': token },
        body: JSON.stringify(body),
      },
      scope,
      before,
    );
  }

  function latestFrom(body: Record<string, unknown>): LatestValue {
    // Outdated values are never shown while a warning stands (OD-3, CP-P8).
    if (body['upgrade'] !== undefined) {
      return { kind: 'upgrade-invalidated', notice: noticeFrom(body['upgrade']) };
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

  const manualBase = (caseId: string, documentId: string) =>
    `/api/cases/${encodeURIComponent(caseId)}/documents/${encodeURIComponent(documentId)}/manual-assertions`;

  async function latest(caseId: string, documentId: string): Promise<ApiResult<LatestValue>> {
    if (!CASE_ID.test(caseId) || !DOCUMENT_ID.test(documentId)) return notFound;
    const result = await send(
      `${base(caseId, documentId)}/latest`,
      { method: 'GET', headers: { Accept: 'application/json' } },
      { caseId, documentId },
    );
    if (!result.ok) return result;
    return guard(() => latestFrom(result.value));
  }

  const validPage = (page: unknown): page is number =>
    typeof page === 'number' && Number.isSafeInteger(page) && page >= 1 && page <= MAX_MANUAL_PAGE;
  /** Trimmed value within the CP-P9 bound, or null. */
  const manualValue = (value: unknown): string | null => {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return trimmed.length === 0 || trimmed.length > MAX_MANUAL_VALUE_CHARS ? null : trimmed;
  };

  return {
    mode: 'api',
    manualAssertionStatus: MANUAL_ASSERTION_STATUS,
    latest,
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
    async acknowledgeUpgradeNotice(caseId, documentId) {
      if (!CASE_ID.test(caseId) || !DOCUMENT_ID.test(documentId)) return notFound;
      const result = await mutate(`${base(caseId, documentId)}/invalidation/ack`, 'POST', {}, { caseId, documentId });
      if (!result.ok) return result;
      const body = result.value;
      if (body['acknowledged'] !== true || typeof body['deletionAt'] !== 'number') return unavailable;
      // The acknowledgement only deletes; the next state comes from a fresh read.
      // Past this point the deletion happened, so a failed read must never be
      // reported as a failed acknowledgement. Session and not-found outcomes
      // stay as they are: they are true whatever the deletion did.
      const after = await latest(caseId, documentId);
      if (after.ok || ['not-found', 'stale-session', 'unauthenticated'].includes(after.failure.code)) return after;
      return failed({ code: 'refresh-failed' });
    },
    async createManualAssertion(caseId, documentId, input) {
      if (!CASE_ID.test(caseId) || !DOCUMENT_ID.test(documentId)) return notFound;
      const value = manualValue(input.value);
      if (!FIELD_KEYS.has(input.fieldId) || !validPage(input.page) || value === null) {
        return failed({ code: 'invalid-request' });
      }
      const scope = { caseId, documentId };
      const result = await mutate(
        manualBase(caseId, documentId),
        'POST',
        { fieldId: input.fieldId, page: input.page, value },
        scope,
      );
      if (!result.ok) return result;
      return guard(() => mapAssertion(result.value['assertion'], scope));
    },
    async listManualAssertions(caseId, documentId) {
      if (!CASE_ID.test(caseId) || !DOCUMENT_ID.test(documentId)) return notFound;
      const scope = { caseId, documentId };
      const result = await send(
        manualBase(caseId, documentId),
        { method: 'GET', headers: { Accept: 'application/json' } },
        scope,
      );
      if (!result.ok) return result;
      return guard(() => {
        const list = result.value['assertions'];
        if (!Array.isArray(list)) throw new InvalidResponse();
        const assertions = list.map((entry) => mapAssertion(entry, scope));
        // The list is the confirmed set; anything else is a contract breach.
        if (assertions.some((a) => a.confirmationState !== 'confirmed')) throw new InvalidResponse();
        return assertions;
      });
    },
    async updateManualAssertion(caseId, documentId, assertionId, change) {
      if (!CASE_ID.test(caseId) || !DOCUMENT_ID.test(documentId) || !MANUAL_ASSERTION_ID.test(assertionId)) {
        return notFound;
      }
      const { expectedDataVersion } = change;
      if (!Number.isSafeInteger(expectedDataVersion) || expectedDataVersion < 1) {
        return failed({ code: 'invalid-request' });
      }
      let body: Record<string, unknown>;
      if (change.action === 'edit') {
        if (change.value === undefined && change.page === undefined) return failed({ code: 'invalid-request' });
        body = { action: 'edit', expectedDataVersion };
        if (change.value !== undefined) {
          const value = manualValue(change.value);
          if (value === null) return failed({ code: 'invalid-request' });
          body['value'] = value;
        }
        if (change.page !== undefined) {
          if (!validPage(change.page)) return failed({ code: 'invalid-request' });
          body['page'] = change.page;
        }
      } else if (change.action === 'confirm' || change.action === 'revoke' || change.action === 'delete') {
        body = { action: change.action, expectedDataVersion };
      } else {
        return failed({ code: 'invalid-request' });
      }
      const scope = { caseId, documentId };
      const result = await mutate(
        `${manualBase(caseId, documentId)}/${encodeURIComponent(assertionId)}`,
        'PATCH',
        body,
        scope,
      );
      if (!result.ok) return result;
      const deleted = result.value['deleted'];
      const stored = result.value['assertion'];
      // Each action has exactly one acceptable outcome; any other shape is refused.
      if (change.action === 'delete') {
        return deleted === true && stored === undefined ? { ok: true, value: { kind: 'deleted' } } : unavailable;
      }
      if (deleted !== undefined) return unavailable;
      const mapped = guard(() => mapAssertion(stored, scope));
      if (!mapped.ok) return mapped;
      if (mapped.value.id !== assertionId) return failed({ code: 'stale-session' });
      if (mapped.value.confirmationState !== UPDATED_STATE[change.action]) return unavailable;
      return { ok: true, value: { kind: 'stored', assertion: mapped.value } };
    },
  };
}

/** How many times a read is tried when the server says it is busy. */
const READ_ATTEMPTS = 3;
const DEFAULT_PAUSE_SECONDS = 5;
const LONGEST_PAUSE_SECONDS = 10;

function isStillBusy(result: ApiResult<LatestValue>): boolean {
  return !result.ok && (result.failure.code === 'busy' || result.failure.code === 'in-progress');
}

function isRedoable(result: ApiResult<LatestValue>): boolean {
  return (
    result.ok &&
    result.value.kind === 'loaded' &&
    result.value.extraction.status === 'error' &&
    result.value.extraction.retryable === true
  );
}

/** Failures that mean the person or the document is no longer the one the earlier read belonged to. */
function losesTheDocument(result: ApiResult<LatestValue>): boolean {
  return (
    !result.ok &&
    (result.failure.code === 'stale-session' ||
      result.failure.code === 'unauthenticated' ||
      result.failure.code === 'forbidden' ||
      result.failure.code === 'not-found')
  );
}

function pauseFor(result: ApiResult<LatestValue>): number {
  const asked =
    !result.ok && (result.failure.code === 'busy' || result.failure.code === 'in-progress')
      ? result.failure.retryAfterSeconds
      : null;
  return Math.min(asked ?? DEFAULT_PAUSE_SECONDS, LONGEST_PAUSE_SECONDS) * 1000;
}

/**
 * Presents the API client through the review screen's existing interface.
 * The screen has fewer states than the API, so several failures collapse to
 * `unavailable`; callers needing sign-in handling should use the API client.
 */
export function asReviewClient(
  api: ExtractionApiClient,
  options: { wait?: (milliseconds: number) => Promise<void> } = {},
): ExtractionReviewClient {
  const wait = options.wait ?? ((milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds)));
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
      case 'acknowledgement-required':
        // The warning stays until the user acknowledges it; no values are shown.
        return result.failure.notice === null
          ? { kind: 'unavailable' }
          : { kind: 'upgrade-invalidated', notice: result.failure.notice };
      case 'not-found':
        return { kind: 'deleted' };
      case 'conflict':
      case 'version-conflict':
        return { kind: 'stale' };
      case 'inactive':
        return { kind: 'not-available-on-server' };
      default:
        return { kind: 'unavailable' };
    }
  };

  const remember = (documentId: string, result: ApiResult<LatestValue>) => {
    if (result.ok && result.value.kind === 'loaded') documentOf.set(result.value.extraction.id, documentId);
    return toLoad(result);
  };

  const manualReason = (failure: ExtractionApiFailure) => {
    switch (failure.code) {
      case 'version-conflict':
      case 'conflict':
        return 'conflict' as const;
      case 'not-found':
        return 'deleted' as const;
      case 'invalid-request':
        return 'invalid' as const;
      case 'limit-reached':
        return 'limit' as const;
      default:
        return 'unavailable' as const;
    }
  };

  const manual: ManualEntryClient = {
    async list(caseId, documentId) {
      const result = await api.listManualAssertions(caseId, documentId);
      if (result.ok) return { ok: true, assertions: result.value };
      return { ok: false, reason: result.failure.code === 'not-found' ? 'deleted' : 'unavailable' };
    },
    async create(caseId, documentId, input) {
      const result = await api.createManualAssertion(caseId, documentId, input);
      return result.ok ? { ok: true, assertion: result.value } : { ok: false, reason: manualReason(result.failure) };
    },
    async update(caseId, documentId, assertionId, change) {
      const result = await api.updateManualAssertion(caseId, documentId, assertionId, change);
      if (!result.ok) return { ok: false, reason: manualReason(result.failure) };
      return { ok: true, assertion: result.value.kind === 'stored' ? result.value.assertion : null };
    },
  };

  return {
    mode: 'api',
    manual,
    loadLatest: async (caseId, documentId) => remember(documentId, await api.latest(caseId, documentId)),
    // A busy server, or the same document still being read, usually clears within
    // seconds (a slow machine, two tabs, several people at once). Wait as the server
    // asks, a few times, before telling the person the document could not be read.
    requestExtraction: async (caseId, documentId) => {
      let result = await api.extract(caseId, documentId);
      for (let attempt = 1; attempt < READ_ATTEMPTS && isStillBusy(result); attempt += 1) {
        await wait(pauseFor(result));
        result = await api.extract(caseId, documentId);
      }
      // A read that timed out is stored, and shown again on every later request,
      // until someone asks the server to redo it. Ask once; if that is refused or
      // fails again, the earlier answer stands.
      if (isRedoable(result)) {
        const redo = await api.extract(caseId, documentId, { retry: true });
        // The earlier failure stands only while the person and the document are
        // still the same. If the redo found the session or the document gone,
        // nothing of the earlier read may be shown.
        if (redo.ok || losesTheDocument(redo)) result = redo;
      }
      return remember(documentId, result);
    },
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
    // The user's explicit, destructive acknowledgement; never a dismissal. The
    // screen keeps the warning on `unavailable`, so a changed or signed-out
    // session must not look retryable.
    async acknowledgeUpgradeNotice(caseId, documentId) {
      const result = await api.acknowledgeUpgradeNotice(caseId, documentId);
      if (!result.ok && (result.failure.code === 'stale-session' || result.failure.code === 'unauthenticated')) {
        return { kind: 'stale' };
      }
      if (!result.ok && result.failure.code === 'refresh-failed') return { kind: 'acknowledged-unrefreshed' };
      const load = toLoad(result);
      // A successful acknowledgement followed by a state the screen cannot show
      // (an in-progress read) is still a completed deletion, not a retryable failure.
      return result.ok && (load.kind === 'unavailable' || load.kind === 'not-available-on-server')
        ? { kind: 'acknowledged-unrefreshed' }
        : load;
    },
  };
}
