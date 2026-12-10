/**
 * The Case Review API client. It speaks only to same-origin /api/case-review
 * routes (docs/planning/CASE-REVIEW-SPEC-2026-12-09.md), sends the sign-in
 * cookie, and adds a CSRF token to every change. Every reply is validated
 * before the screen sees it: a malformed reply is "unavailable", never a
 * partly drawn case. Failures are a closed set and carry no server text.
 */
import { accountClient } from '../account/accountClient';
import {
  CaseReviewError,
  EVENT_KINDS,
  type CaseEvent,
  type CaseIssue,
  type CaseReviewApi,
  type CaseReviewData,
  type CaseReviewFailure,
  type Citation,
  type CorrectionInput,
  type DuplicateGroup,
  type Evidence,
  type EventCorrection,
  type InventoryItem,
  type MissingItem,
  type OpenResult,
  type ReportLanguage,
  type ReportPreview,
} from './types';

export interface CaseReviewDeps {
  fetch: typeof fetch;
  csrf: () => Promise<string>;
  /**
   * The signed-in page session's reference. The server refuses every change that does not carry the
   * current one (409 account-changed), so a change made after the account switched in another tab
   * cannot land on the wrong account. Production reads it from /api/auth/me.
   */
  sessionRef?: () => Promise<string>;
}

const SESSION_HEADER = 'X-PSC-Session-Ref';

/** Reads the current page-session reference; throws a closed failure when signed out or unavailable. */
export async function readSessionRef(fetchImpl: typeof fetch): Promise<string> {
  let response: Response;
  try {
    response = await fetchImpl('/api/auth/me', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
  } catch {
    return fail('unavailable');
  }
  if (response.status === 401 || response.status === 403) return fail('signed-out');
  const reference = response.headers.get(SESSION_HEADER);
  return response.ok && reference !== null && reference.length > 0 ? reference : fail('unavailable');
}

const BASE = '/api/case-review';
const CASE_ID = /^[A-Za-z0-9_-]{8,64}$/;
const EVENT_ID = /^[A-Za-z0-9_.-]{1,64}$/;
const DIGEST = /^[0-9a-f]{64}$/;
const MAX_BODY_CHARS = 2 * 1024 * 1024;
const BUDGET_MS = 15_000;

const browserDeps: CaseReviewDeps = {
  fetch: (input, init) => fetch(input, init),
  csrf: () => accountClient.csrf(),
  sessionRef: () => readSessionRef((input, init) => fetch(input, init)),
};

const fail = (code: CaseReviewFailure): never => {
  throw new CaseReviewError(code);
};

function codeForStatus(status: number): CaseReviewFailure {
  if (status === 401 || status === 403) return 'signed-out';
  if (status === 404) return 'not-found';
  if (status === 409) return 'changed';
  if (status === 429) return 'rate-limited';
  if (status === 400 || status === 413 || status === 422) return 'invalid';
  return 'unavailable';
}

// ---- reply validation ---------------------------------------------------

type Rec = Record<string, unknown>;
const isRec = (value: unknown): value is Rec => typeof value === 'object' && value !== null && !Array.isArray(value);
const str = (value: unknown): string => (typeof value === 'string' ? value : fail('unavailable'));
const nullableStr = (value: unknown): string | null => (value === null || value === undefined ? null : str(value));
const positiveInt = (value: unknown): number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 10_000 ? value : fail('unavailable');
const list = (value: unknown, max = 500): unknown[] => (Array.isArray(value) && value.length <= max ? value : fail('unavailable'));
const rec = (value: unknown): Rec => (isRec(value) ? value : fail('unavailable'));
const safeId = (value: unknown): string => {
  const id = str(value);
  return EVENT_ID.test(id) ? id : fail('unavailable');
};
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function evidenceOf(value: unknown): Evidence {
  const item = rec(value);
  return { documentId: str(item['documentId']), page: positiveInt(item['page']), excerpt: str(item['excerpt']) };
}

function correctionOf(value: unknown): EventCorrection | null {
  if (value === null || value === undefined) return null;
  const item = rec(value);
  const date = item['date'];
  return {
    ...(date === undefined ? {} : { date: date === null ? null : str(date) }),
    ...(item['label'] === undefined ? {} : { label: str(item['label']) }),
    ...(item['note'] === undefined ? {} : { note: str(item['note']) }),
    correctedAt: correctedAtOf(item['correctedAt']),
  };
}

/** The server stores the time as epoch milliseconds; the screen shows it as an ISO string. */
function correctedAtOf(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0 && value < 8.64e15) return new Date(value).toISOString();
  return str(value);
}

export function eventOf(value: unknown): CaseEvent {
  const item = rec(value);
  const kind = str(item['kind']);
  if (!(EVENT_KINDS as readonly string[]).includes(kind)) fail('unavailable');
  const source = str(item['source']);
  if (source !== 'case-index' && source !== 'extracted') fail('unavailable');
  const date = nullableStr(item['date']);
  if (date !== null && !ISO_DATE.test(date)) fail('unavailable');
  return {
    id: safeId(item['id']),
    documentId: str(item['documentId']),
    page: positiveInt(item['page']),
    excerpt: str(item['excerpt']),
    date,
    kind: kind as CaseEvent['kind'],
    labelEn: str(item['labelEn']),
    labelEs: str(item['labelEs']),
    plainEn: str(item['plainEn']),
    plainEs: str(item['plainEs']),
    source: source as CaseEvent['source'],
    corrected: correctionOf(item['corrected']),
  };
}

function citationOf(value: unknown): Citation {
  const item = rec(value);
  return {
    sourceId: str(item['sourceId']),
    authority: str(item['authority']),
    title: str(item['title']),
    officialUrl: str(item['officialUrl']),
    jurisdiction: str(item['jurisdiction']),
  };
}

function issueOf(value: unknown): CaseIssue {
  const item = rec(value);
  const evidence = list(item['evidence'], 50).map(evidenceOf);
  // "No issue without evidence": a concern that shows no page is not shown at all.
  if (evidence.length === 0) fail('unavailable');
  const status = str(item['citationStatus']);
  if (status !== 'verified-source' && status !== 'none-available') fail('unavailable');
  return {
    id: safeId(item['id']),
    ruleId: str(item['ruleId']),
    severity: 'review',
    titleEn: str(item['titleEn']),
    titleEs: str(item['titleEs']),
    explanationEn: str(item['explanationEn']),
    explanationEs: str(item['explanationEs']),
    evidence,
    citations: list(item['citations'], 20).map(citationOf),
    citationStatus: status as CaseIssue['citationStatus'],
  };
}

/** The server names nine kinds of paper; the screen groups them into the five it has words for. */
const DOCUMENT_TYPE_OF_KIND: Readonly<Record<string, string | null>> = {
  'notice-of-hearing': 'court-notice',
  'notice-of-hearing-copy': 'court-notice',
  'order-setting-hearing': 'court-order',
  'probation-conditions-order': 'court-order',
  'continuance-order': 'court-order',
  'disposition-order': 'court-order',
  'charging-summary': 'charging-summary',
  'employment-adverse-action-letter': 'employment-notice',
  'proof-of-service': null,
};

function extractedValue(extracted: unknown, pattern: RegExp): string | null {
  if (!Array.isArray(extracted)) return null;
  for (const field of extracted) {
    if (isRec(field) && typeof field['key'] === 'string' && pattern.test(field['key']) && typeof field['value'] === 'string') {
      return field['value'];
    }
  }
  return null;
}

function inventoryOf(value: unknown): InventoryItem {
  const item = rec(value);
  const kind = str(item['kind']);
  return {
    id: str(item['documentId']),
    titleEn: str(item['titleEn']),
    titleEs: str(item['titleEs']),
    pages: positiveInt(item['pages']),
    documentType: Object.prototype.hasOwnProperty.call(DOCUMENT_TYPE_OF_KIND, kind) ? DOCUMENT_TYPE_OF_KIND[kind]! : null,
    // Read from the paper only when the earlier extraction found them; otherwise the screen says "not read".
    caseNumber: extractedValue(item['extracted'], /case.?(number|no)/i),
    courtName: extractedValue(item['extracted'], /court/i),
  };
}

function missingOf(value: unknown): MissingItem {
  const item = rec(value);
  const kind = str(item['kind']);
  return {
    id: safeId(kind),
    titleEn: str(item['labelEn']),
    titleEs: str(item['labelEs']),
    // The server names what is absent; the screen's own introduction explains what that means.
    explanationEn: '',
    explanationEs: '',
  };
}

function duplicateOf(value: unknown): DuplicateGroup {
  return { documentIds: list(rec(value)['documentIds'], 20).map(str) };
}

function caseOf(value: unknown): CaseReviewData {
  const body = rec(value);
  const overview = rec(body['overview']);
  const caseId = str(body['caseId']);
  if (!CASE_ID.test(caseId)) fail('unavailable');
  return {
    caseId,
    overview: {
      titleEn: str(overview['titleEn']),
      titleEs: str(overview['titleEs']),
      summaryEn: [str(overview['caseNumber']), str(overview['courtName']), str(overview['partyName'])].join(', '),
      summaryEs: [str(overview['caseNumber']), str(overview['courtNameEs']), str(overview['partyNameEs'])].join(', '),
    },
    inventory: list(body['inventory'], 100).map(inventoryOf),
    events: list(body['events']).map(eventOf),
    issues: list(body['issues']).map(issueOf),
    missing: list(body['missing'], 100).map(missingOf),
    duplicates: list(body['duplicates'], 100).map(duplicateOf),
    limitsEn: list(body['limitsEn'], 50).map(str).join(' '),
    limitsEs: list(body['limitsEs'], 50).map(str).join(' '),
  };
}

function previewOf(value: unknown): ReportPreview {
  const body = rec(value);
  const digest = str(body['digest']);
  if (!DIGEST.test(digest)) fail('unavailable');
  return {
    digest,
    sections: list(body['sections'], 50).map((section) => {
      const item = rec(section);
      return { id: str(item['id']), title: str(item['title']), lines: list(item['lines'], 2000).map(str) };
    }),
  };
}

// ---- transport ------------------------------------------------------------

export function createCaseReviewApi(deps: CaseReviewDeps = browserDeps): CaseReviewApi {
  // The session this page started with. Asked for once; a failure is not remembered so the next call can retry.
  let pinnedRef: Promise<string> | null = null;
  const pinReference = (): Promise<string> => {
    if (deps.sessionRef === undefined) return Promise.reject(new CaseReviewError('unavailable'));
    if (pinnedRef === null) {
      const asked = deps.sessionRef().catch((error: unknown) => {
        pinnedRef = null;
        throw error instanceof CaseReviewError ? error : new CaseReviewError('unavailable');
      });
      pinnedRef = asked;
    }
    return pinnedRef;
  };

  async function send(path: string, init: RequestInit & { change?: boolean }): Promise<Response> {
    const { change, ...rest } = init;
    const headers: Record<string, string> = { Accept: 'application/json', ...(rest.headers as Record<string, string> | undefined) };
    const pinnedTo = deps.sessionRef === undefined ? null : await pinReference();
    if (change === true) {
      headers['x-csrf-token'] = await deps.csrf().catch(() => fail('unavailable'));
      if (pinnedTo !== null) headers[SESSION_HEADER] = pinnedTo;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), BUDGET_MS);
    let response: Response;
    try {
      response = await deps.fetch(path, { ...rest, headers, credentials: 'same-origin', cache: 'no-store', signal: controller.signal });
    } catch {
      return fail('unavailable');
    } finally {
      clearTimeout(timer);
    }
    // A reply from a different session than the page started with is never shown or used.
    const replyRef = response.headers.get(SESSION_HEADER);
    if (pinnedTo !== null && replyRef !== null && replyRef !== pinnedTo) return fail('changed');
    if (!response.ok) return fail(codeForStatus(response.status));
    return response;
  }

  async function readJson(response: Response): Promise<unknown> {
    try {
      const text = await response.text();
      if (text.length > MAX_BODY_CHARS) return fail('unavailable');
      return text.length === 0 ? {} : (JSON.parse(text) as unknown);
    } catch (error) {
      if (error instanceof CaseReviewError) throw error;
      return fail('unavailable');
    }
  }

  const caseIdOk = (caseId: string): string => (CASE_ID.test(caseId) ? caseId : fail('not-found'));
  const eventIdOk = (eventId: string): string => (EVENT_ID.test(eventId) ? eventId : fail('not-found'));
  const langOk = (lang: ReportLanguage): ReportLanguage => (lang === 'en' || lang === 'es' ? lang : fail('invalid'));
  const digestOk = (digest: string): string => (DIGEST.test(digest) ? digest : fail('invalid'));
  const json = { 'Content-Type': 'application/json' };

  return {
    async pin() {
      if (deps.sessionRef !== undefined) await pinReference();
    },
    async open() {
      const body = rec(await readJson(await send(`${BASE}/open`, { method: 'POST', change: true })));
      const caseId = str(body['caseId']);
      if (!CASE_ID.test(caseId) || typeof body['created'] !== 'boolean') return fail('unavailable');
      const result: OpenResult = { caseId, created: body['created'] };
      return result;
    },
    async load(caseId) {
      return caseOf(await readJson(await send(`${BASE}/${caseIdOk(caseId)}`, { method: 'GET' })));
    },
    async saveCorrection(caseId, eventId, input: CorrectionInput) {
      const response = await send(`${BASE}/${caseIdOk(caseId)}/events/${eventIdOk(eventId)}`, {
        method: 'PUT',
        change: true,
        headers: json,
        body: JSON.stringify(input),
      });
      return eventOf(await readJson(response));
    },
    async restore(caseId, eventId) {
      await send(`${BASE}/${caseIdOk(caseId)}/events/${eventIdOk(eventId)}/correction`, { method: 'DELETE', change: true });
    },
    async preview(caseId, lang) {
      const response = await send(`${BASE}/${caseIdOk(caseId)}/report/preview?lang=${langOk(lang)}`, { method: 'POST', change: true });
      return previewOf(await readJson(response));
    },
    async approve(caseId, digest) {
      await send(`${BASE}/${caseIdOk(caseId)}/report/approve`, {
        method: 'POST',
        change: true,
        headers: json,
        body: JSON.stringify({ digest: digestOk(digest) }),
      });
    },
    async download(caseId, lang, digest) {
      const response = await send(
        `${BASE}/${caseIdOk(caseId)}/report.pdf?lang=${langOk(lang)}&digest=${digestOk(digest)}`,
        { method: 'GET', headers: { Accept: 'application/pdf' } },
      );
      if (!(response.headers.get('content-type') ?? '').toLowerCase().startsWith('application/pdf')) return fail('unavailable');
      return response.blob();
    },
  };
}

export const caseReviewApi: CaseReviewApi = createCaseReviewApi();
