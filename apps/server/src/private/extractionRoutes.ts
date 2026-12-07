// MYRA-L2 CP-P4 extraction API routes (capability, extract, read).
// Behavior is implemented incrementally under prospective TDD; every handler
// fails closed until its behavior exists. Route order follows contract §6.1.
import express, { type Request, type RequestHandler, type Response, type Router } from 'express';
import { Router as createRouter } from 'express';
import { SESSION_REFERENCE_HEADER, type AuthDependencies } from '../auth/auth';
import type { PrivateStore } from './privateStore';
import {
  ExtractionStoreError,
  type ClaimResult,
  type ExtractionStore,
  type PendingInvalidation,
  type StoredExtraction,
  type StoredOutcome,
} from './extractionStore';
import type {
  ExtractionReviewStore,
  ExtractionReviews,
  FieldReviewState,
  ReviewAction,
} from './extractionReviewStore';
import type { ManualAssertionStore } from './manualAssertionStore';
import type { EngineInstance, EngineOutcome } from './extractionEngine';
import { ENGINE_LIMITS, EXTRACTOR_VERSION } from './extractionLimits.mjs';
import type { Field } from './extractionCanonical.mjs';
import type { ChildOutcome, Warning } from './extractionCore.mjs';

/** In-memory abort registry for in-flight extraction work, scoped per document. */
export interface ExtractionAbortRegistry {
  register(
    ownerId: string,
    caseId: string,
    documentId: string,
    controller: AbortController,
  ): () => void;
  abortDocument(ownerId: string, caseId: string, documentId: string): void;
  abortCase(ownerId: string, caseId: string): void;
  size(): number;
}

export interface ExtractionRouterOptions {
  auth: AuthDependencies;
  store: PrivateStore;
  extractionStore: ExtractionStore;
  reviewStore: Pick<ExtractionReviewStore, 'readAll' | 'addReview'>;
  engine: Pick<EngineInstance, 'extractDocument' | 'state'>;
  registry: ExtractionAbortRegistry;
  /** Server-side configuration only; defaults to false in production wiring. */
  enabled: boolean;
  platform?: string;
  now?: () => number;
  responseLimitBytes?: number;
  /** F-07 §18: PATCH/manual mutation request budget (60 per 60 s per account). */
  patchRateLimit?: { limit?: number; windowMs?: number };
  /** CP-P6 case-context bounds (defaults 2,000 entries / 1 MiB). */
  contextLimits?: { maxEntries?: number; maxBytes?: number };
  /** CP-P8: scheduler/storage failure degrades extraction starts. */
  retentionDegraded?: () => boolean;
  /** CP-P8: notify the deadline scheduler when pending notices change. */
  onInvalidationChanged?: () => void;
  /** CP-P9: approved manual-assertion path (contract §18 F-09). */
  manualAssertions?: ManualAssertionStore;
  /**
   * Fail-closed document authorization gate. Required so a new wiring must
   * decide which plaintext documents may be extracted; the production value is
   * the bundled demonstration catalog's exact SHA-256 allow-list.
   */
  extractionAllowed: (documentSha256: string) => boolean;
}

export type CapabilityReason = 'disabled' | 'platform-unsupported' | 'degraded';
export interface ExtractionCapability {
  enabled: boolean;
  reason: CapabilityReason | null;
  extractorVersion: string;
  limits: { maxInputBytes: number; maxPages: number; wallTimeoutMs: number };
  synthetic: true;
}

/** Contract §4.2 representation; never includes page text (OD-7). */
export interface PublicField {
  id: string;
  key: string;
  original:
    | {
        state: 'extracted';
        text: string;
        transform: { kind: 'date-iso'; normalized: string } | null;
        source: { page: number; start: number; end: number };
      }
    | {
        state: 'unknown';
        unknownReason: 'not-found' | 'not-found-in-extracted-pages' | 'candidates-withheld';
      };
  review:
    | { state: 'unreviewed' }
    | { state: 'confirmed' | 'marked-unknown'; revision: number; reviewedAt: number }
    | { state: 'corrected'; value: string; revision: number; reviewedAt: number };
  reviewCount: number;
}

export interface PublicExtraction {
  id: string;
  documentId: string;
  caseId: string;
  status: 'ready' | 'unsupported' | 'error';
  completeness: 'complete' | 'partial' | null;
  extractorVersion: string;
  dataVersion: number;
  pageCount: number | null;
  pages: Array<{
    page: number;
    state: 'text' | 'blank' | 'image-only' | 'unsupported' | 'uncertain';
    reason: string | null;
  }>;
  warnings: Warning[];
  failure: { kind: string; reason: string } | null;
  retryable: boolean;
  fields: PublicField[];
  createdAt: number;
  updatedAt: number;
  synthetic: true;
}

const CASE_ID_RE = /^case_[A-Za-z0-9_-]{22}$/;
const DOCUMENT_ID_RE = /^doc_[A-Za-z0-9_-]{22}$/;
const EXTRACTION_ID_RE = /^ext_[A-Za-z0-9_-]{22}$/;
const MANUAL_ASSERTION_ID_RE = /^man_[A-Za-z0-9_-]{22}$/;
const FIELD_ID_RE = /^(?:f-[1-9]\d?-\d{1,6}-\d{1,6}|u)-(?:document-type|pre-adverse-notice-marker|adverse-notice-marker|case-number|court-name|organization-name|stated-date|quoted-passage)$/;
const DEFAULT_RESPONSE_LIMIT_BYTES = 2 * 1024 * 1024;

function publicField(field: Field, reviews: ExtractionReviews | null): PublicField {
  const latest: FieldReviewState | null = reviews?.latest.get(field.id) ?? null;
  const review: PublicField['review'] =
    latest === null || latest.action === 'revert'
      ? { state: 'unreviewed' }
      : latest.action === 'confirm'
        ? { state: 'confirmed', revision: latest.revision, reviewedAt: latest.reviewedAt }
        : latest.action === 'mark-unknown'
          ? { state: 'marked-unknown', revision: latest.revision, reviewedAt: latest.reviewedAt }
          : {
              state: 'corrected',
              value: latest.value ?? '',
              revision: latest.revision,
              reviewedAt: latest.reviewedAt,
            };
  const original: PublicField['original'] =
    field.state === 'extracted'
      ? {
          state: 'extracted',
          text: field.value,
          transform: field.transform,
          source: {
            page: field.source.page,
            start: field.source.start,
            end: field.source.end,
          },
        }
      : { state: 'unknown', unknownReason: field.unknownReason };
  return {
    id: field.id,
    key: field.key,
    original,
    review,
    reviewCount: reviews?.counts.get(field.id) ?? 0,
  };
}

function publicExtraction(
  stored: StoredExtraction,
  reviews: ExtractionReviews | null,
): PublicExtraction {
  const outcome = stored.outcome;
  let completeness: PublicExtraction['completeness'] = null;
  let pageCount: number | null = null;
  let pages: PublicExtraction['pages'] = [];
  let warnings: Warning[] = [];
  let fields: PublicField[] = [];
  if (outcome.status === 'ready' || outcome.status === 'no-usable-text') {
    pageCount = outcome.pageCount;
    pages = outcome.pages.map((page) => ({
      page: page.page,
      state: page.state,
      reason:
        page.state === 'unsupported' || page.state === 'uncertain' ? page.reason : null,
    }));
    warnings = outcome.warnings;
    if (outcome.status === 'ready') {
      completeness = outcome.completeness;
      fields = outcome.fields.map((field) => publicField(field, reviews));
    }
  }
  const status: PublicExtraction['status'] =
    stored.status === 'ready'
      ? 'ready'
      : stored.status === 'no-usable-text'
        ? 'unsupported'
        : outcome.status === 'failed' && outcome.kind === 'unsupported'
          ? 'unsupported'
          : 'error';
  return {
    id: stored.id,
    documentId: stored.documentId,
    caseId: stored.caseId,
    status,
    completeness,
    extractorVersion: stored.extractorVersion,
    dataVersion: stored.dataVersion,
    pageCount,
    pages,
    warnings,
    failure:
      outcome.status === 'failed'
        ? { kind: outcome.kind, reason: outcome.reason }
        : null,
    retryable: stored.retryable,
    fields,
    createdAt: stored.createdAt,
    updatedAt: stored.updatedAt,
    synthetic: true,
  };
}

export function createExtractionAbortRegistry(): ExtractionAbortRegistry {
  interface Entry {
    ownerId: string;
    caseId: string;
    documentId: string;
    controller: AbortController;
  }
  const entries = new Map<string, Entry>();
  const keyOf = (ownerId: string, caseId: string, documentId: string): string =>
    [ownerId, caseId, documentId].join('\u0000');
  const abort = (entry: Entry): void => {
    try {
      entry.controller.abort();
    } catch {
      // An abort listener failure cannot reopen the finalized-write guard.
    }
  };
  return {
    register(ownerId, caseId, documentId, controller) {
      const key = keyOf(ownerId, caseId, documentId);
      entries.set(key, { ownerId, caseId, documentId, controller });
      return () => {
        if (entries.get(key)?.controller === controller) entries.delete(key);
      };
    },
    abortDocument(ownerId, caseId, documentId) {
      const entry = entries.get(keyOf(ownerId, caseId, documentId));
      if (entry !== undefined) abort(entry);
    },
    abortCase(ownerId, caseId) {
      for (const entry of entries.values()) {
        if (entry.ownerId === ownerId && entry.caseId === caseId) abort(entry);
      }
    },
    size: () => entries.size,
  };
}

const headers: RequestHandler = (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
};

function methodNotAllowed(allow: string): RequestHandler {
  return (_req, res) => {
    res.setHeader('Allow', allow);
    res.status(405).json({ error: 'method-not-allowed' });
  };
}

export function createUnavailableExtractionRouter(auth: AuthDependencies): Router {
  const router = createRouter();
  const headers: RequestHandler = (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  };
  const readAuth: RequestHandler[] = [auth.requireLoopbackHost, auth.requireAuth];
  const degradedCapability: ExtractionCapability = {
    enabled: false,
    reason: 'degraded',
    extractorVersion: EXTRACTOR_VERSION,
    limits: {
      maxInputBytes: ENGINE_LIMITS.maxInputBytes,
      maxPages: ENGINE_LIMITS.maxPages,
      wallTimeoutMs: ENGINE_LIMITS.wallTimeoutMs,
    },
    synthetic: true,
  };
  const unavailable: RequestHandler = (_req, res) => {
    res.setHeader('Retry-After', '60');
    res.status(503).json({ error: 'extraction-unavailable' });
  };
  router.get('/api/extraction/capability', headers, ...readAuth, (_req, res) => {
    res.status(200).json(degradedCapability);
  });
  const patterns = [
    '/api/cases/:caseId/documents/:documentId/extractions',
    '/api/cases/:caseId/documents/:documentId/extractions/latest',
    '/api/cases/:caseId/documents/:documentId/extractions/:extractionId/fields/:fieldId',
    '/api/cases/:caseId/documents/:documentId/extractions/invalidation/ack',
    '/api/cases/:caseId/context',
  ];
  for (const pattern of patterns) router.all(pattern, headers, ...readAuth, unavailable);
  return router;
}

export function createExtractionRouter(options: ExtractionRouterOptions): Router {
  const { auth } = options;
  const platform = options.platform ?? process.platform;
  // F-02: a cleanup failure leaves readiness fail-closed until a restart repairs it.
  let cleanupDegraded = false;
  // §19.8: a failed physical retention sweep is disclosed as degraded storage;
  // current-generation reads may continue, new starts fail closed.
  let sweepDegraded = false;

  const capabilityState = (): ExtractionCapability => {
    const degraded =
      options.engine.state().degraded ||
      cleanupDegraded ||
      sweepDegraded ||
      (options.retentionDegraded?.() ?? false);
    const enabled = options.enabled && platform === 'win32' && !degraded;
    const reason: CapabilityReason | null = enabled
      ? null
      : !options.enabled
        ? 'disabled'
        : platform !== 'win32'
          ? 'platform-unsupported'
          : 'degraded';
    return {
      enabled,
      reason,
      extractorVersion: EXTRACTOR_VERSION,
      limits: {
        maxInputBytes: ENGINE_LIMITS.maxInputBytes,
        maxPages: ENGINE_LIMITS.maxPages,
        wallTimeoutMs: ENGINE_LIMITS.wallTimeoutMs,
      },
      synthetic: true,
    };
  };

  /** Authenticated 2xx with provenance; never sends a response for a revoked session. */
  function sendSuccess(req: Request, res: Response, body: unknown): void {
    if (!auth.isAuthorized(req)) {
      auth.rejectUnauthorized(req, res);
      return;
    }
    const reference = auth.sessionReference(req);
    if (reference === null) {
      res.status(503).json({ error: 'unavailable' });
      return;
    }
    res.setHeader(SESSION_REFERENCE_HEADER, reference);
    res.status(200).json(body);
  }

  const readAuth: RequestHandler[] = [auth.requireLoopbackHost, auth.requireAuth];
  const storageDegraded = (): boolean =>
    options.enabled && ((options.retentionDegraded?.() ?? false) || sweepDegraded);
  const requireActive: RequestHandler = (_req, res, next) => {
    if (capabilityState().enabled) {
      next();
      return;
    }
    // Contract §19.8: a retention-storage failure refuses new starts as
    // unavailable (fail closed), not as an unconfigured feature.
    if (storageDegraded()) {
      res.setHeader('Retry-After', '60');
      res.status(503).json({ error: 'extraction-unavailable' });
      return;
    }
    res.status(503).json({ error: 'extraction-inactive' });
  };
  // Reads/context may continue serving only current-generation rows while the
  // retention deadline scheduler reports a storage failure; engine/cleanup
  // degradation keeps the previous fail-closed inactive behavior.
  const requireReadable: RequestHandler = (_req, res, next) => {
    if (capabilityState().enabled) {
      next();
      return;
    }
    if (storageDegraded() && !options.engine.state().degraded && !cleanupDegraded) {
      next();
      return;
    }
    res.status(503).json({ error: 'extraction-inactive' });
  };
  const responseLimitBytes = options.responseLimitBytes ?? DEFAULT_RESPONSE_LIMIT_BYTES;

  function notFound(res: Response): void {
    res.status(404).json({ error: 'not-found' });
  }

  function upgradePayload(pending: PendingInvalidation): {
    oldExtractorVersions: string[];
    newExtractorVersion: string;
    reviewLoss: boolean;
    deletionAt: number;
    deletionAtIso: string;
  } {
    return {
      oldExtractorVersions: pending.oldExtractorVersions,
      newExtractorVersion: pending.newExtractorVersion,
      reviewLoss: pending.reviewLoss,
      deletionAt: pending.deletionAt,
      deletionAtIso: new Date(pending.deletionAt).toISOString(),
    };
  }

  function unavailable(res: Response): void {
    res.status(503).json({ error: 'unavailable' });
  }

  /** Crypto/store integrity failures from authenticated reads are fail-closed 503s. */
  function isIntegrityError(error: unknown): boolean {
    return (
      (error instanceof ExtractionStoreError &&
        (error.reason === 'integrity' || error.reason === 'invalid')) ||
      (error instanceof Error && error.message === 'private-data-integrity-failure')
    );
  }

  function withinResponseBound(body: unknown): boolean {
    return Buffer.byteLength(JSON.stringify(body), 'utf8') <= responseLimitBytes;
  }

  function ownerOf(req: Request): string | null {
    return typeof req.user?.id === 'string' ? req.user.id : null;
  }

  /**
   * Ownership, readiness and extraction-eligibility gate. Malformed, foreign,
   * non-ready and non-catalog documents are indistinguishable: a person's own
   * upload is stored and readable, but extraction sees it as if it did not
   * exist. The catalog allow-list is the only source of extraction permission.
   */
  function ownedResource(
    ownerId: string,
    caseId: string,
    documentId: string,
  ): { sha256: string } | null {
    if (!CASE_ID_RE.test(caseId) || !DOCUMENT_ID_RE.test(documentId)) return null;
    const foundCase = options.store.getCase(ownerId, caseId);
    if (foundCase === null || foundCase.status !== 'ready') return null;
    const document = options.store.getDocument(ownerId, caseId, documentId);
    if (document === null || document.status !== 'ready') return null;
    let allowed = false;
    try {
      allowed = options.extractionAllowed(document.sha256);
    } catch {
      // A throwing/unknown gate fails closed.
      allowed = false;
    }
    return allowed ? document : null;
  }

  /** Whether a listed document may contribute extracted data to case context. */
  function extractionEligible(documentSha256: string): boolean {
    try {
      return options.extractionAllowed(documentSha256);
    } catch {
      return false;
    }
  }

  function readReviews(
    ownerId: string,
    caseId: string,
    documentId: string,
    extractionId: string,
  ): ExtractionReviews | null {
    try {
      return options.reviewStore.readAll({ ownerId, caseId, documentId, extractionId });
    } catch {
      return null;
    }
  }

  function sendExtraction(
    req: Request,
    res: Response,
    ownerId: string,
    caseId: string,
    documentId: string,
    stored: StoredExtraction,
    replayed: boolean,
  ): void {
    // Reviews exist only for `ready` records (§8.1); failure rows have no fields.
    let reviews: ExtractionReviews | null = null;
    if (stored.status === 'ready') {
      reviews = readReviews(ownerId, caseId, documentId, stored.id);
      if (reviews === null) return unavailable(res);
    }
    const body = {
      accountId: ownerId,
      caseId,
      documentId,
      replayed,
      extraction: publicExtraction(stored, reviews),
    };
    if (!withinResponseBound(body)) return unavailable(res);
    sendSuccess(req, res, body);
  }

  /** F-06/F-11: parse the bounded extract body locally, after auth/Origin/CSRF/activation. */
  const extractBodyParser = express.json({ limit: '64b', strict: true, type: 'application/json' });
  const hasRequestBody = (req: Request): boolean => {
    const length = req.headers['content-length'];
    if (typeof length === 'string' && Number(length) > 0) return true;
    return req.headers['transfer-encoding'] !== undefined;
  };
  /** Contract §18 F-11 order: Content-Type 415, then decoded-size 413, then local parsing. */
  const extractRequestBound: RequestHandler = (req, res, next) => {
    if (hasRequestBody(req) && !req.is('application/json')) {
      res.status(415).json({ error: 'unsupported-media-type' });
      return;
    }
    const raw = req.headers['content-length'];
    const length = typeof raw === 'string' ? Number(raw) : 0;
    if (Number.isFinite(length) && length > 64) {
      res.status(413).json({ error: 'payload-too-large' });
      return;
    }
    const timer = setTimeout(() => {
      if (!res.headersSent && !res.destroyed) res.status(400).json({ error: 'invalid-request' });
    }, 5_000);
    const clear = (): void => clearTimeout(timer);
    res.once('finish', clear);
    res.once('close', clear);
    extractBodyParser(req, res, (error?: unknown) => {
      clear();
      if (res.headersSent || res.destroyed) return;
      if (error === undefined || error === null) {
        next();
        return;
      }
      const status = (error as { status?: unknown }).status;
      if (status === 413) {
        res.status(413).json({ error: 'payload-too-large' });
        return;
      }
      // Normalize parser failures to the closed error contract (F-06/F-11).
      res.status(400).json({ error: 'invalid-request' });
    });
  };

  function retryBody(value: unknown): { ok: true; retry: boolean } | { ok: false } {
    if (value === undefined || value === null) return { ok: true, retry: false };
    if (typeof value !== 'object' || Array.isArray(value)) return { ok: false };
    const keys = Object.keys(value);
    if (keys.length === 0) return { ok: true, retry: false };
    if (
      keys.length === 1 &&
      keys[0] === 'retry' &&
      (value as Record<string, unknown>)['retry'] === true
    ) {
      return { ok: true, retry: true };
    }
    return { ok: false };
  }

  // ---- CP-P8: acknowledgement route (contract §19.9) ----
  const ackBodyParser = express.json({ limit: '64b', strict: true, type: 'application/json' });
  const ackRequestBound: RequestHandler = (req, res, next) => {
    if (hasRequestBody(req) && !req.is('application/json')) {
      res.status(415).json({ error: 'unsupported-media-type' });
      return;
    }
    const raw = req.headers['content-length'];
    const length = typeof raw === 'string' ? Number(raw) : 0;
    if (Number.isFinite(length) && length > 64) {
      res.status(413).json({ error: 'payload-too-large' });
      return;
    }
    const timer = setTimeout(() => {
      if (!res.headersSent && !res.destroyed) res.status(400).json({ error: 'invalid-request' });
    }, 5_000);
    const clear = (): void => clearTimeout(timer);
    res.once('finish', clear);
    res.once('close', clear);
    ackBodyParser(req, res, (error?: unknown) => {
      clear();
      if (res.headersSent || res.destroyed) return;
      if (error === undefined || error === null) {
        next();
        return;
      }
      if ((error as { status?: unknown }).status === 413) {
        res.status(413).json({ error: 'payload-too-large' });
        return;
      }
      res.status(400).json({ error: 'invalid-request' });
    });
  };

  const ackPathSyntax: RequestHandler = (req, res, next) => {
    const caseId = req.params['caseId'] ?? '';
    const documentId = req.params['documentId'] ?? '';
    if (!CASE_ID_RE.test(caseId) || !DOCUMENT_ID_RE.test(documentId)) {
      return notFound(res);
    }
    next();
  };

  function ackBody(value: unknown): boolean {
    if (value === undefined || value === null) return true;
    if (typeof value !== 'object' || Array.isArray(value)) return false;
    return Object.keys(value).length === 0;
  }

  // ---- CP-P5: PATCH review route (contract §6.6, §8, §18 F-06/F-07/F-11) ----
  const patchBodyParser = express.json({ limit: '8192b', strict: true, type: 'application/json' });
  const patchRequestBound: RequestHandler = (req, res, next) => {
    if (hasRequestBody(req) && !req.is('application/json')) {
      res.status(415).json({ error: 'unsupported-media-type' });
      return;
    }
    const raw = req.headers['content-length'];
    const length = typeof raw === 'string' ? Number(raw) : 0;
    if (Number.isFinite(length) && length > 8192) {
      res.status(413).json({ error: 'payload-too-large' });
      return;
    }
    const timer = setTimeout(() => {
      if (!res.headersSent && !res.destroyed) res.status(400).json({ error: 'invalid-request' });
    }, 5_000);
    const clear = (): void => clearTimeout(timer);
    res.once('finish', clear);
    res.once('close', clear);
    patchBodyParser(req, res, (error?: unknown) => {
      clear();
      if (res.headersSent || res.destroyed) return;
      if (error === undefined || error === null) {
        next();
        return;
      }
      const status = (error as { status?: unknown }).status;
      if (status === 413) {
        res.status(413).json({ error: 'payload-too-large' });
        return;
      }
      res.status(400).json({ error: 'invalid-request' });
    });
  };

  interface PatchInput {
    action: ReviewAction;
    expectedDataVersion: number;
    value?: string;
  }

  function patchBody(value: unknown): { ok: true; input: PatchInput } | { ok: false } {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return { ok: false };
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record);
    const action = record['action'];
    if (
      action !== 'confirm' &&
      action !== 'correct' &&
      action !== 'mark-unknown' &&
      action !== 'revert'
    ) {
      return { ok: false };
    }
    const expectedDataVersion = record['expectedDataVersion'];
    if (
      typeof expectedDataVersion !== 'number' ||
      !Number.isSafeInteger(expectedDataVersion) ||
      expectedDataVersion < 1
    ) {
      return { ok: false };
    }
    if (action === 'correct') {
      if (keys.length !== 3 || typeof record['value'] !== 'string') return { ok: false };
      const allowed = ['action', 'expectedDataVersion', 'value'].sort();
      const actual = [...keys].sort();
      if (!allowed.every((key, index) => key === actual[index])) return { ok: false };
      return { ok: true, input: { action, expectedDataVersion, value: record['value'] } };
    }
    if (keys.length !== 2) return { ok: false };
    const allowed = ['action', 'expectedDataVersion'].sort();
    const actual = [...keys].sort();
    if (!allowed.every((key, index) => key === actual[index])) return { ok: false };
    return { ok: true, input: { action, expectedDataVersion } };
  }

  function sendUpdatedExtraction(
    req: Request,
    res: Response,
    ownerId: string,
    caseId: string,
    documentId: string,
    stored: StoredExtraction,
  ): void {
    let reviews: ExtractionReviews | null = null;
    if (stored.status === 'ready') {
      reviews = readReviews(ownerId, caseId, documentId, stored.id);
      if (reviews === null) return unavailable(res);
    }
    const body = {
      accountId: ownerId,
      caseId,
      documentId,
      extraction: publicExtraction(stored, reviews),
    };
    if (!withinResponseBound(body)) return unavailable(res);
    sendSuccess(req, res, body);
  }

  type Settled =
    | { kind: 'persist'; outcome: StoredOutcome }
    | { kind: 'busy' }
    | { kind: 'cancelled' }
    | { kind: 'integrity-fault' }
    | { kind: 'unavailable' };

  // Child failure kinds/reasons a stored record may hold (contract §4.1).
  const PERSISTABLE_TOO_LARGE = new Set([
    'pages',
    'objects',
    'stream-decoded',
    'aggregate-decoded',
    'operator-work',
    'operators',
    'text-items',
    'output-chars',
    'fields',
  ]);

  // F-07: outcomes the engine returns before it spawns a child process. These
  // must not consume a start, even though the route reserved and marked one.
  const PRE_SPAWN_REFUSALS = new Set([
    'busy/concurrency',
    'unavailable/degraded',
    'unavailable/launcher-unavailable',
    'unavailable/spawn-failed',
    'unavailable/containment-unsupported-platform',
    'unavailable/containment-setup',
    'invalid/input-type',
    'invalid/checksum-mismatch',
    'too-large/input-bytes',
  ]);

  function isPreSpawnRefusal(outcome: EngineOutcome): boolean {
    if (outcome.status !== 'failed') return false;
    return PRE_SPAWN_REFUSALS.has(`${outcome.kind}/${outcome.reason}`);
  }

  function classifyOutcome(outcome: EngineOutcome, documentSha256: string): Settled {
    const base = { documentSha256, extractorVersion: EXTRACTOR_VERSION };
    if (outcome.status === 'ready' || outcome.status === 'no-usable-text') {
      return {
        kind: 'persist',
        outcome: {
          status: outcome.status,
          outcome: outcome as unknown as ChildOutcome,
          retryable: false,
          ...base,
        },
      };
    }
    if (outcome.status !== 'failed') return { kind: 'unavailable' };
    const failed = (retryable: boolean): Settled => ({
      kind: 'persist',
      outcome: {
        status: 'failed',
        outcome: outcome as unknown as ChildOutcome,
        retryable,
        ...base,
      },
    });
    switch (outcome.kind) {
      case 'unsupported':
        return failed(false);
      case 'invalid':
        if (outcome.reason === 'input-type' || outcome.reason === 'checksum-mismatch') {
          return { kind: 'integrity-fault' };
        }
        return ['malformed', 'parser-disagreement', 'page-text'].includes(outcome.reason)
          ? failed(false)
          : { kind: 'unavailable' };
      case 'too-large':
        return PERSISTABLE_TOO_LARGE.has(outcome.reason)
          ? failed(false)
          : { kind: 'unavailable' };
      case 'timeout':
        return outcome.reason === 'wall'
          ? {
              kind: 'persist',
              outcome: {
                status: 'failed',
                outcome: { status: 'failed', kind: 'timeout', reason: 'wall' },
                retryable: true,
                ...base,
              },
            }
          : { kind: 'unavailable' };
      case 'busy':
        return outcome.reason === 'concurrency' ? { kind: 'busy' } : { kind: 'unavailable' };
      case 'cancelled':
        return { kind: 'cancelled' };
      case 'unavailable':
        return { kind: 'unavailable' };
      default:
        return { kind: 'unavailable' };
    }
  }

  const mutateAuth: RequestHandler[] = [
    auth.requireLoopbackHost,
    auth.requireAuth,
    auth.requireExactOrigin,
    auth.csrfProtection,
  ];

  const router = createRouter();

  router.get('/api/extraction/capability', headers, ...readAuth, (req, res) => {
    sendSuccess(req, res, capabilityState());
  });
  router.all('/api/extraction/capability', headers, methodNotAllowed('GET'));

  router.post(
    '/api/cases/:caseId/documents/:documentId/extractions',
    headers,
    ...mutateAuth,
    requireActive,
    extractRequestBound,
    async (req, res) => {
      let ownedAttempt: { attemptId: string; ownerId: string } | null = null;
      // F-02: attempt-owned cleanup on every non-final exit. A cleanup failure
      // leaves readiness fail-closed until restart reconciliation repairs it.
      const abandonAttempt = (): void => {
        const attempt = ownedAttempt;
        ownedAttempt = null;
        if (attempt === null) return;
        try {
          options.extractionStore.discard(attempt);
        } catch {
          cleanupDegraded = true;
        }
      };
      try {
        const ownerId = ownerOf(req);
        if (ownerId === null) return notFound(res);
        const caseId = req.params['caseId'] ?? '';
        const documentId = req.params['documentId'] ?? '';
        const parsed = retryBody(req.body);
        if (!parsed.ok) {
          res.status(400).json({ error: 'invalid-request' });
          return;
        }
        const document = ownedResource(ownerId, caseId, documentId);
        if (document === null) return notFound(res);
        const meta = {
          ownerId,
          caseId,
          documentId,
          documentSha256: document.sha256,
          extractorVersion: EXTRACTOR_VERSION,
        };

        // §19: complete overdue deletion and enforce warning-before-destruction
        // before any claim, reservation, engine call or deletion can occur.
        let pending: PendingInvalidation | null;
        try {
          options.extractionStore.sweepExpired();
          sweepDegraded = false;
          pending = options.extractionStore.pendingInvalidation({ ownerId, documentId });
        } catch {
          sweepDegraded = true;
          res.setHeader('Retry-After', '60');
          res.status(503).json({ error: 'extraction-unavailable' });
          return;
        }
        if (pending !== null) {
          res.status(409).json({
            error: 'upgrade-acknowledgement-required',
            upgrade: upgradePayload(pending),
          });
          return;
        }

        // §5.4: an explicit retry is accepted only for a persisted retryable timeout.
        if (parsed.retry) {
          let current: StoredExtraction | null;
          try {
            current = options.extractionStore.readLatest({ ownerId, caseId, documentId });
          } catch (error) {
            if (error instanceof ExtractionStoreError && error.reason === 'not-found') {
              return notFound(res);
            }
            return unavailable(res);
          }
          if (current === null || current.status !== 'failed' || !current.retryable) {
            res.status(409).json({ error: 'retry-not-allowed' });
            return;
          }
        }

        let claim: ClaimResult;
        try {
          claim = options.extractionStore.claim({
            ...meta,
            ...(parsed.retry ? { retry: true } : {}),
          });
        } catch (error) {
          if (error instanceof ExtractionStoreError && error.reason === 'not-found') {
            return notFound(res);
          }
          if (error instanceof ExtractionStoreError && error.reason === 'rate') {
            // F-07: counter/database failure fails closed, never unlimited.
            res.setHeader('Retry-After', '60');
            res.status(503).json({ error: 'extraction-unavailable' });
            return;
          }
          return unavailable(res);
        }

        if (claim.kind === 'rate-limited') {
          res.setHeader('Retry-After', String(claim.retryAfterSeconds));
          res.status(429).json({ error: 'rate-limited' });
          return;
        }
        if (claim.kind === 'busy') {
          res.setHeader('Retry-After', '5');
          res.status(409).json({ error: 'extraction-in-progress' });
          return;
        }
        if (claim.kind === 'replay') {
          if (parsed.retry) {
            res.status(409).json({ error: 'retry-not-allowed' });
            return;
          }
          sendExtraction(req, res, ownerId, caseId, documentId, claim.record, true);
          return;
        }

        const attemptId = claim.attemptId;
        ownedAttempt = { attemptId, ownerId };
        const discard = (): void => abandonAttempt();

        let bytes: Buffer;
        try {
          bytes = options.store.openDocument(ownerId, caseId, documentId).bytes;
        } catch {
          discard();
          const stillThere = options.store.getDocument(ownerId, caseId, documentId);
          return stillThere === null || stillThere.status !== 'ready'
            ? notFound(res)
            : unavailable(res);
        }

        const controller = new AbortController();
        const unregister = options.registry.register(
          ownerId,
          caseId,
          documentId,
          controller,
        );
        // F-07: the reserved start is consumed only now that an engine run is
        // actually about to happen; earlier failures refund it via discard().
        let startMarked = false;
        try {
          startMarked = options.extractionStore.markStarted({ attemptId, ownerId });
        } catch {
          cleanupDegraded = true;
        }
        if (!startMarked) {
          unregister();
          discard();
          res.status(503).json({ error: 'unavailable' });
          return;
        }
        let outcome: EngineOutcome;
        try {
          outcome = await options.engine.extractDocument({
            bytes,
            documentSha256: document.sha256,
            signal: controller.signal,
          });
        } catch {
          unregister();
          discard();
          // A thrown/rejected engine promise is a contract violation (§4.1).
          res.status(503).json({ error: 'extraction-unavailable' });
          return;
        }
        unregister();
        if (isPreSpawnRefusal(outcome)) {
          // Engine-side busy/degraded/launcher refusals never started a run.
          try {
            options.extractionStore.refundStart({ attemptId, ownerId });
          } catch {
            cleanupDegraded = true;
          }
        }

        // §7.1(a): nothing is persisted for a session revoked during the run.
        if (!auth.isAuthorized(req)) {
          discard();
          auth.rejectUnauthorized(req, res);
          return;
        }

        const settled = classifyOutcome(outcome, document.sha256);
        if (settled.kind === 'busy') {
          discard();
          res.setHeader('Retry-After', '5');
          res.status(503).json({ error: 'extraction-busy' });
          return;
        }
        if (settled.kind === 'cancelled') {
          discard();
          return notFound(res);
        }
        if (settled.kind === 'integrity-fault') {
          discard();
          res.status(503).json({ error: 'unavailable' });
          return;
        }
        if (settled.kind === 'unavailable') {
          discard();
          res.status(503).json({ error: 'extraction-unavailable' });
          return;
        }

        let finalized: { status: 'stored' | 'not-claimed' };
        try {
          finalized = options.extractionStore.finalize({
            ...meta,
            attemptId,
            outcome: settled.outcome,
          });
        } catch {
          discard();
          return unavailable(res);
        }
        if (finalized.status !== 'stored') {
          if (!auth.isAuthorized(req)) {
            auth.rejectUnauthorized(req, res);
            return;
          }
          const stillThere = options.store.getDocument(ownerId, caseId, documentId);
          return stillThere === null || stillThere.status !== 'ready'
            ? notFound(res)
            : unavailable(res);
        }

        // §7.1(b): re-check immediately before sending the stored response.
        ownedAttempt = null;
        if (!auth.isAuthorized(req)) {
          auth.rejectUnauthorized(req, res);
          return;
        }
        let stored: StoredExtraction | null;
        try {
          stored = options.extractionStore.readLatest({ ownerId, caseId, documentId });
        } catch {
          return unavailable(res);
        }
        if (stored === null) return unavailable(res);
        sendExtraction(req, res, ownerId, caseId, documentId, stored, false);
      } catch {
        abandonAttempt();
        if (!res.headersSent && !res.destroyed) {
          res.status(503).json({ error: 'unavailable' });
        }
      }
    },
  );
  router.all(
    '/api/cases/:caseId/documents/:documentId/extractions',
    headers,
    methodNotAllowed('POST'),
  );

  // ---- PATCH review route (contract §6.6, §8, §18) ----
  const patchPathSyntax: RequestHandler = (req, res, next) => {
    const caseId = req.params['caseId'] ?? '';
    const documentId = req.params['documentId'] ?? '';
    const extractionId = req.params['extractionId'] ?? '';
    const fieldId = req.params['fieldId'] ?? '';
    // Resource-independent path syntax: malformed ids are a uniform 404.
    if (
      !CASE_ID_RE.test(caseId) ||
      !DOCUMENT_ID_RE.test(documentId) ||
      !EXTRACTION_ID_RE.test(extractionId) ||
      !FIELD_ID_RE.test(fieldId)
    ) {
      return notFound(res);
    }
    next();
  };

  router.patch(
    '/api/cases/:caseId/documents/:documentId/extractions/:extractionId/fields/:fieldId',
    headers,
    ...mutateAuth,
    requireActive,
    patchPathSyntax,
    patchRequestBound,
    (req, res) => {
      try {
        const ownerId = ownerOf(req);
        if (ownerId === null) return notFound(res);
        const caseId = req.params['caseId'] ?? '';
        const documentId = req.params['documentId'] ?? '';
        const extractionId = req.params['extractionId'] ?? '';
        const fieldId = req.params['fieldId'] ?? '';
        const parsed = patchBody(req.body);
        if (!parsed.ok) {
          res.status(400).json({ error: 'invalid-request' });
          return;
        }
        // F-07 §18: the PATCH limiter counts accepted mutation requests after
        // auth and route-local parsing; it is replenished by fixed window.
        let reservation: { ok: true } | { ok: false; retryAfterSeconds: number };
        try {
          reservation = options.extractionStore.reserveMutation({
            ownerId,
            ...(options.patchRateLimit?.limit === undefined
              ? {}
              : { limit: options.patchRateLimit.limit }),
            ...(options.patchRateLimit?.windowMs === undefined
              ? {}
              : { windowMs: options.patchRateLimit.windowMs }),
          });
        } catch {
          res.setHeader('Retry-After', '60');
          res.status(503).json({ error: 'extraction-unavailable' });
          return;
        }
        if (!reservation.ok) {
          res.setHeader('Retry-After', String(reservation.retryAfterSeconds));
          res.status(429).json({ error: 'rate-limited' });
          return;
        }
        if (ownedResource(ownerId, caseId, documentId) === null) return notFound(res);

        let current: StoredExtraction | null;
        try {
          current = options.extractionStore.readLatest({ ownerId, caseId, documentId });
        } catch (error) {
          if (error instanceof ExtractionStoreError) {
            if (error.reason === 'not-found') return notFound(res);
            return unavailable(res);
          }
          if (isIntegrityError(error)) return unavailable(res);
          throw error;
        }
        if (current === null) return notFound(res);
        // §6.2: an extraction id that is not the current version is a 404.
        if (current.id !== extractionId) return notFound(res);
        if (current.status !== 'ready') {
          res.status(409).json({ error: 'not-reviewable' });
          return;
        }

        let result;
        try {
          result = options.reviewStore.addReview({
            ownerId,
            caseId,
            documentId,
            extractionId,
            fieldId,
            action: parsed.input.action,
            expectedDataVersion: parsed.input.expectedDataVersion,
            ...(parsed.input.value === undefined ? {} : { value: parsed.input.value }),
          });
        } catch {
          return unavailable(res);
        }
        switch (result.status) {
          case 'stored':
            break;
          case 'version-conflict':
            res.status(409).json({ error: 'version-conflict', dataVersion: result.dataVersion });
            return;
          case 'invalid-value':
            res.status(422).json({ error: 'invalid-value' });
            return;
          case 'review-not-allowed':
            res.status(422).json({ error: 'review-not-allowed' });
            return;
          case 'review-limit':
            res.status(422).json({ error: 'review-limit' });
            return;
          case 'not-reviewable':
            res.status(409).json({ error: 'not-reviewable' });
            return;
          case 'not-found':
            return notFound(res);
          case 'unavailable':
            return unavailable(res);
          default:
            return unavailable(res);
        }

        let stored: StoredExtraction | null;
        try {
          stored = options.extractionStore.readLatest({ ownerId, caseId, documentId });
        } catch (error) {
          if (error instanceof ExtractionStoreError) return unavailable(res);
          if (isIntegrityError(error)) return unavailable(res);
          throw error;
        }
        if (stored === null) return unavailable(res);
        sendUpdatedExtraction(req, res, ownerId, caseId, documentId, stored);
      } catch (error) {
        if (res.headersSent || res.destroyed) return;
        // Unexpected exceptions follow the private-router boundary semantics:
        // re-check authorization (401) and otherwise return 500 `internal`.
        if (!auth.isAuthorized(req)) {
          auth.rejectUnauthorized(req, res);
          return;
        }
        res.status(500).json({ error: 'internal' });
      }
    },
  );
  router.all(
    '/api/cases/:caseId/documents/:documentId/extractions/:extractionId/fields/:fieldId',
    headers,
    methodNotAllowed('PATCH'),
  );

  router.get(
    '/api/cases/:caseId/documents/:documentId/extractions/latest',
    headers,
    ...readAuth,
    requireReadable,
    (req, res) => {
      const ownerId = ownerOf(req);
      if (ownerId === null) return notFound(res);
      const caseId = req.params['caseId'] ?? '';
      const documentId = req.params['documentId'] ?? '';
      if (ownedResource(ownerId, caseId, documentId) === null) return notFound(res);

      let stored: StoredExtraction | null;
      let inProgress = false;
      let pending: PendingInvalidation | null = null;
      try {
        // §19: deadline cleanup/pre-filtering happens before serving a warning.
        // If physical cleanup fails, safe current-generation reads continue;
        // mutations stay fail-closed through the capability gate.
        options.extractionStore.sweepExpired();
        sweepDegraded = false;
      } catch {
        sweepDegraded = true;
      }
      try {
        stored = options.extractionStore.readLatest({ ownerId, caseId, documentId });
        if (stored === null) {
          inProgress = options.extractionStore.inProgress({ ownerId, caseId, documentId });
        }
        pending = options.extractionStore.pendingInvalidation({ ownerId, documentId });
      } catch (error) {
        if (error instanceof ExtractionStoreError && error.reason === 'not-found') {
          return notFound(res);
        }
        return unavailable(res);
      }
      const upgrade = pending === null ? {} : { upgrade: upgradePayload(pending) };

      if (stored === null) {
        sendSuccess(req, res, {
          accountId: ownerId,
          caseId,
          documentId,
          extraction: null,
          ...(inProgress ? { inProgress: true } : {}),
          ...upgrade,
        });
        return;
      }

      const reviews = stored.status === 'ready'
        ? readReviews(ownerId, caseId, documentId, stored.id)
        : null;
      if (stored.status === 'ready' && reviews === null) return unavailable(res);
      const body = {
        accountId: ownerId,
        caseId,
        documentId,
        extraction: publicExtraction(stored, reviews),
        ...upgrade,
      };
      if (!withinResponseBound(body)) return unavailable(res);
      sendSuccess(req, res, body);
    },
  );
  router.all(
    '/api/cases/:caseId/documents/:documentId/extractions/latest',
    headers,
    methodNotAllowed('GET'),
  );

  // ---- CP-P8: acknowledgement route (contract §19.9) ----
  router.post(
    '/api/cases/:caseId/documents/:documentId/extractions/invalidation/ack',
    headers,
    ...mutateAuth,
    requireActive,
    ackPathSyntax,
    ackRequestBound,
    (req, res) => {
      try {
        const ownerId = ownerOf(req);
        if (ownerId === null) return notFound(res);
        const caseId = req.params['caseId'] ?? '';
        const documentId = req.params['documentId'] ?? '';
        if (!ackBody(req.body)) {
          res.status(400).json({ error: 'invalid-request' });
          return;
        }
        // F-07/§19.9: limiter counts accepted mutations after local parsing.
        let reservation: { ok: true } | { ok: false; retryAfterSeconds: number };
        try {
          reservation = options.extractionStore.reserveMutation({
            ownerId,
            ...(options.patchRateLimit?.limit === undefined ? {} : { limit: options.patchRateLimit.limit }),
            ...(options.patchRateLimit?.windowMs === undefined ? {} : { windowMs: options.patchRateLimit.windowMs }),
          });
        } catch {
          res.setHeader('Retry-After', '60');
          res.status(503).json({ error: 'extraction-unavailable' });
          return;
        }
        if (!reservation.ok) {
          res.setHeader('Retry-After', String(reservation.retryAfterSeconds));
          res.status(429).json({ error: 'rate-limited' });
          return;
        }
        if (ownedResource(ownerId, caseId, documentId) === null) return notFound(res);
        let result: ReturnType<ExtractionStore['acknowledgeInvalidation']>;
        try {
          options.extractionStore.sweepExpired();
          result = options.extractionStore.acknowledgeInvalidation({ ownerId, caseId, documentId });
        } catch {
          sweepDegraded = true;
          res.setHeader('Retry-After', '60');
          res.status(503).json({ error: 'unavailable' });
          return;
        }
        if (result === null) return notFound(res);
        options.onInvalidationChanged?.();
        const body = {
          accountId: ownerId,
          caseId,
          documentId,
          acknowledged: true,
          deletionAt: result.deletionAt,
        };
        if (!withinResponseBound(body)) return unavailable(res);
        sendSuccess(req, res, body);
      } catch {
        return unavailable(res);
      }
    },
  );
  router.all(
    '/api/cases/:caseId/documents/:documentId/extractions/invalidation/ack',
    headers,
    methodNotAllowed('POST'),
  );

  function sendCreated(req: Request, res: Response, body: unknown): void {
    if (!auth.isAuthorized(req)) {
      auth.rejectUnauthorized(req, res);
      return;
    }
    const reference = auth.sessionReference(req);
    if (reference === null) {
      res.status(503).json({ error: 'unavailable' });
      return;
    }
    res.setHeader(SESSION_REFERENCE_HEADER, reference);
    res.status(201).json(body);
  }

  // ---- CP-P9: approved manual-assertion path (contract §18 F-09) ----
  const manualBodyParser = express.json({ limit: '8192b', strict: true, type: 'application/json' });
  const manualRequestBound: RequestHandler = (req, res, next) => {
    if (hasRequestBody(req) && !req.is('application/json')) {
      res.status(415).json({ error: 'unsupported-media-type' });
      return;
    }
    const raw = req.headers['content-length'];
    const length = typeof raw === 'string' ? Number(raw) : 0;
    if (Number.isFinite(length) && length > 8192) {
      res.status(413).json({ error: 'payload-too-large' });
      return;
    }
    const timer = setTimeout(() => {
      if (!res.headersSent && !res.destroyed) res.status(400).json({ error: 'invalid-request' });
    }, 5_000);
    const clear = (): void => clearTimeout(timer);
    res.once('finish', clear);
    res.once('close', clear);
    manualBodyParser(req, res, (error?: unknown) => {
      clear();
      if (res.headersSent || res.destroyed) return;
      if (error === undefined || error === null) {
        next();
        return;
      }
      if ((error as { status?: unknown }).status === 413) {
        res.status(413).json({ error: 'payload-too-large' });
        return;
      }
      res.status(400).json({ error: 'invalid-request' });
    });
  };

  const manualPathSyntax: RequestHandler = (req, res, next) => {
    const caseId = req.params['caseId'] ?? '';
    const documentId = req.params['documentId'] ?? '';
    const assertionId = req.params['assertionId'];
    if (!CASE_ID_RE.test(caseId) || !DOCUMENT_ID_RE.test(documentId)) return notFound(res);
    if (assertionId !== undefined && !MANUAL_ASSERTION_ID_RE.test(assertionId)) return notFound(res);
    next();
  };

  function createManualBody(value: unknown):
    | { ok: true; fieldId: string; page: number; value: string }
    | { ok: false } {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return { ok: false };
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    if (keys.length !== 3 || keys[0] !== 'fieldId' || keys[1] !== 'page' || keys[2] !== 'value') {
      return { ok: false };
    }
    if (typeof record['fieldId'] !== 'string' || typeof record['value'] !== 'string') return { ok: false };
    if (typeof record['page'] !== 'number' || !Number.isSafeInteger(record['page'])) return { ok: false };
    return { ok: true, fieldId: record['fieldId'], page: record['page'], value: record['value'] };
  }

  function updateManualBody(value: unknown):
    | { ok: true; action: 'confirm' | 'edit' | 'revoke' | 'delete'; expectedDataVersion: number; value?: string; page?: number }
    | { ok: false } {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return { ok: false };
    const record = value as Record<string, unknown>;
    const action = record['action'];
    if (action !== 'confirm' && action !== 'edit' && action !== 'revoke' && action !== 'delete') return { ok: false };
    const expectedDataVersion = record['expectedDataVersion'];
    if (typeof expectedDataVersion !== 'number' || !Number.isSafeInteger(expectedDataVersion) || expectedDataVersion < 1) {
      return { ok: false };
    }
    const keys = Object.keys(record);
    if (action !== 'edit') {
      if (keys.length !== 2) return { ok: false };
      return { ok: true, action, expectedDataVersion };
    }
    const allowed = new Set(['action', 'expectedDataVersion', 'value', 'page']);
    if (!keys.every((key) => allowed.has(key))) return { ok: false };
    if (record['value'] === undefined && record['page'] === undefined) return { ok: false };
    if (record['value'] !== undefined && typeof record['value'] !== 'string') return { ok: false };
    if (record['page'] !== undefined && (typeof record['page'] !== 'number' || !Number.isSafeInteger(record['page']))) {
      return { ok: false };
    }
    return {
      ok: true,
      action: 'edit',
      expectedDataVersion,
      ...(record['value'] === undefined ? {} : { value: record['value'] as string }),
      ...(record['page'] === undefined ? {} : { page: record['page'] as number }),
    };
  }

  const manualUnavailable = (res: Response): void => {
    res.setHeader('Retry-After', '60');
    res.status(503).json({ error: 'extraction-unavailable' });
  };

  router.post(
    '/api/cases/:caseId/documents/:documentId/manual-assertions',
    headers,
    ...mutateAuth,
    manualPathSyntax,
    manualRequestBound,
    (req, res) => {
      const store = options.manualAssertions;
      if (store === undefined) return notFound(res);
      try {
        const ownerId = ownerOf(req);
        if (ownerId === null) return notFound(res);
        const caseId = req.params['caseId'] ?? '';
        const documentId = req.params['documentId'] ?? '';
        const parsed = createManualBody(req.body);
        if (!parsed.ok) {
          res.status(400).json({ error: 'invalid-request' });
          return;
        }
        const reservation = options.extractionStore.reserveMutation({
          ownerId,
          ...(options.patchRateLimit?.limit === undefined ? {} : { limit: options.patchRateLimit.limit }),
          ...(options.patchRateLimit?.windowMs === undefined ? {} : { windowMs: options.patchRateLimit.windowMs }),
        });
        if (!reservation.ok) {
          res.setHeader('Retry-After', String(reservation.retryAfterSeconds));
          res.status(429).json({ error: 'rate-limited' });
          return;
        }
        if (ownedResource(ownerId, caseId, documentId) === null) return notFound(res);
        if (!auth.isAuthorized(req)) return auth.rejectUnauthorized(req, res);
        const result = store.create({
          ownerId,
          caseId,
          documentId,
          fieldId: parsed.fieldId,
          page: parsed.page,
          value: parsed.value,
        });
        switch (result.status) {
          case 'stored': {
            sendCreated(req, res, {
              accountId: ownerId,
              caseId,
              documentId,
              assertion: result.assertion,
            });
            return;
          }
          case 'invalid-value':
            res.status(422).json({ error: 'invalid-value' });
            return;
          case 'not-found':
            return notFound(res);
          case 'manual-limit':
            res.status(422).json({ error: 'manual-limit' });
            return;
          default:
            return manualUnavailable(res);
        }
      } catch {
        return manualUnavailable(res);
      }
    },
  );
  router.get(
    '/api/cases/:caseId/documents/:documentId/manual-assertions',
    headers,
    ...readAuth,
    manualPathSyntax,
    (req, res) => {
      const store = options.manualAssertions;
      if (store === undefined) return notFound(res);
      try {
        const ownerId = ownerOf(req);
        if (ownerId === null) return notFound(res);
        const caseId = req.params['caseId'] ?? '';
        const documentId = req.params['documentId'] ?? '';
        if (ownedResource(ownerId, caseId, documentId) === null) return notFound(res);
        const assertions = store.listConfirmed({ ownerId, caseId, documentId });
        const body = { accountId: ownerId, caseId, documentId, assertions };
        if (!withinResponseBound(body)) return unavailable(res);
        sendSuccess(req, res, body);
      } catch {
        return unavailable(res);
      }
    },
  );
  router.all(
    '/api/cases/:caseId/documents/:documentId/manual-assertions',
    headers,
    methodNotAllowed('GET, POST'),
  );
  router.patch(
    '/api/cases/:caseId/documents/:documentId/manual-assertions/:assertionId',
    headers,
    ...mutateAuth,
    manualPathSyntax,
    manualRequestBound,
    (req, res) => {
      const store = options.manualAssertions;
      if (store === undefined) return notFound(res);
      try {
        const ownerId = ownerOf(req);
        if (ownerId === null) return notFound(res);
        const caseId = req.params['caseId'] ?? '';
        const documentId = req.params['documentId'] ?? '';
        const assertionId = req.params['assertionId'] ?? '';
        const parsed = updateManualBody(req.body);
        if (!parsed.ok) {
          res.status(400).json({ error: 'invalid-request' });
          return;
        }
        const reservation = options.extractionStore.reserveMutation({
          ownerId,
          ...(options.patchRateLimit?.limit === undefined ? {} : { limit: options.patchRateLimit.limit }),
          ...(options.patchRateLimit?.windowMs === undefined ? {} : { windowMs: options.patchRateLimit.windowMs }),
        });
        if (!reservation.ok) {
          res.setHeader('Retry-After', String(reservation.retryAfterSeconds));
          res.status(429).json({ error: 'rate-limited' });
          return;
        }
        if (ownedResource(ownerId, caseId, documentId) === null) return notFound(res);
        if (!auth.isAuthorized(req)) return auth.rejectUnauthorized(req, res);
        const result = store.update({
          ownerId,
          caseId,
          documentId,
          assertionId,
          action: parsed.action,
          expectedDataVersion: parsed.expectedDataVersion,
          ...(parsed.value === undefined ? {} : { value: parsed.value }),
          ...(parsed.page === undefined ? {} : { page: parsed.page }),
        });
        switch (result.status) {
          case 'stored':
            sendSuccess(req, res, { accountId: ownerId, caseId, documentId, assertion: result.assertion });
            return;
          case 'deleted':
            sendSuccess(req, res, { accountId: ownerId, caseId, documentId, deleted: true });
            return;
          case 'version-conflict':
            res.status(409).json({ error: 'version-conflict', dataVersion: result.dataVersion });
            return;
          case 'invalid-value':
            res.status(422).json({ error: 'invalid-value' });
            return;
          case 'manual-limit':
            res.status(422).json({ error: 'manual-limit' });
            return;
          case 'not-found':
            return notFound(res);
          default:
            return manualUnavailable(res);
        }
      } catch {
        return manualUnavailable(res);
      }
    },
  );
  router.all(
    '/api/cases/:caseId/documents/:documentId/manual-assertions/:assertionId',
    headers,
    methodNotAllowed('PATCH'),
  );

  // ---- CP-P6 case context: reviewed/confirmed information only (contract §6.7) ----
  const contextLimits = {
    maxEntries: options.contextLimits?.maxEntries ?? 2000,
    maxBytes: options.contextLimits?.maxBytes ?? 1024 * 1024,
  };

  router.get('/api/cases/:caseId/context', headers, ...readAuth, requireReadable, (req, res) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) return notFound(res);
    const caseId = req.params['caseId'] ?? '';
    if (!CASE_ID_RE.test(caseId)) return notFound(res);
    const foundCase = options.store.getCase(ownerId, caseId);
    if (foundCase === null || foundCase.status !== 'ready') return notFound(res);
    try {
      // §19: overdue deletion is completed before context is served; if
      // physical cleanup fails, current-generation reads continue while
      // mutations remain fail-closed through the capability gate.
      options.extractionStore.sweepExpired();
      sweepDegraded = false;
    } catch {
      sweepDegraded = true;
    }

    const documents = options.store
      .listDocuments(ownerId, caseId)
      .filter(
        (document) =>
          document.status === 'ready' && extractionEligible(document.sha256),
      )
      .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));

    const entries: Array<Record<string, unknown>> = [];
    let incomplete = false;
    // Incremental bound accounting: never re-serialize the whole cumulative body.
    let entriesBytes = Buffer.byteLength(
      JSON.stringify({
        accountId: ownerId,
        caseId,
        synthetic: true,
        contentIsData: true,
        incomplete: true,
        entries: [],
      }),
      'utf8',
    );
    try {
      outer: for (const document of documents) {
        const extraction = options.extractionStore.readLatest({
          ownerId,
          caseId,
          documentId: document.id,
        });
        if (extraction !== null && extraction.status === 'ready') {
          const reviews = readReviews(ownerId, caseId, document.id, extraction.id);
          if (reviews === null) return unavailable(res);
          const outcome = extraction.outcome;
          if (outcome.status === 'ready') {
            for (const field of outcome.fields) {
              const latest = reviews.latest.get(field.id);
              if (latest === undefined || latest.action === 'revert') continue;
              const basis =
                latest.action === 'confirm'
                  ? 'user-confirmed'
                  : latest.action === 'correct'
                    ? 'user-corrected'
                    : 'user-marked-unknown';
              const value =
                latest.action === 'confirm'
                  ? field.state === 'extracted'
                    ? field.value
                    : null
                  : latest.action === 'correct'
                    ? latest.value
                    : null;
              const original =
                field.state === 'extracted'
                  ? {
                      state: 'extracted',
                      text: field.value,
                      source: {
                        page: field.source.page,
                        start: field.source.start,
                        end: field.source.end,
                      },
                      unknownReason: null,
                    }
                  : {
                      state: 'unknown',
                      text: null,
                      source: null,
                      unknownReason: field.unknownReason,
                    };
              const entry = {
                documentId: document.id,
                extractionId: extraction.id,
                fieldId: field.id,
                key: field.key,
                basis,
                value,
                original,
                extractorVersion: extraction.extractorVersion,
                reviewedAt: latest.reviewedAt,
                revision: latest.revision,
              };
              if (entries.length >= contextLimits.maxEntries) {
                incomplete = true;
                break outer;
              }
              const entryBytes = Buffer.byteLength(JSON.stringify(entry), 'utf8') + 1;
              if (entriesBytes + entryBytes > contextLimits.maxBytes) {
                incomplete = true;
                break outer;
              }
              entries.push(entry);
              entriesBytes += entryBytes;
            }
          }
        }

        // CP-P9: only confirmed manual assertions enter context, explicitly
        // labelled manual and not independently verified.
        const manual = options.manualAssertions?.listConfirmed({
          ownerId,
          caseId,
          documentId: document.id,
        }) ?? [];
        for (const assertion of manual) {
          const entry = {
            documentId: document.id,
            assertionId: assertion.id,
            fieldId: assertion.fieldId,
            key: assertion.fieldId,
            page: assertion.page,
            basis: 'manual-assertion',
            source: 'manual_assertion',
            value: assertion.value,
            original: null,
            notIndependentlyVerified: true,
            revision: assertion.revision,
            updatedAt: assertion.updatedAt,
          };
          if (entries.length >= contextLimits.maxEntries) {
            incomplete = true;
            break outer;
          }
          const entryBytes = Buffer.byteLength(JSON.stringify(entry), 'utf8') + 1;
          if (entriesBytes + entryBytes > contextLimits.maxBytes) {
            incomplete = true;
            break outer;
          }
          entries.push(entry);
          entriesBytes += entryBytes;
        }
      }
    } catch (error) {
      if (error instanceof ExtractionStoreError && error.reason === 'not-found') {
        return notFound(res);
      }
      return unavailable(res);
    }

    const body = {
      accountId: ownerId,
      caseId,
      synthetic: true,
      contentIsData: true,
      incomplete,
      entries,
    };
    if (!withinResponseBound(body)) return unavailable(res);
    sendSuccess(req, res, body);
  });
  router.all('/api/cases/:caseId/context', headers, methodNotAllowed('GET'));

  return router;
}
