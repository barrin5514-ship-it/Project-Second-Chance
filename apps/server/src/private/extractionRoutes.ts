// MYRA-L2 CP-P4 extraction API routes (capability, extract, read).
// Behavior is implemented incrementally under prospective TDD; every handler
// fails closed until its behavior exists. Route order follows contract §6.1.
import type { Request, RequestHandler, Response, Router } from 'express';
import { Router as createRouter } from 'express';
import { SESSION_REFERENCE_HEADER, type AuthDependencies } from '../auth/auth';
import { AccountRateLimiter } from '../legal/rateLimiter';
import type { PrivateStore } from './privateStore';
import {
  ExtractionStoreError,
  type ClaimResult,
  type ExtractionStore,
  type StoredExtraction,
  type StoredOutcome,
} from './extractionStore';
import type { ExtractionReviewStore, ExtractionReviews, FieldReviewState } from './extractionReviewStore';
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
  reviewStore: Pick<ExtractionReviewStore, 'readAll'>;
  engine: Pick<EngineInstance, 'extractDocument' | 'state'>;
  registry: ExtractionAbortRegistry;
  /** Server-side configuration only; defaults to false in production wiring. */
  enabled: boolean;
  platform?: string;
  now?: () => number;
  responseLimitBytes?: number;
  extractionRateLimit?: { windowMs?: number; limit?: number };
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

export function createExtractionRouter(options: ExtractionRouterOptions): Router {
  const { auth } = options;
  const platform = options.platform ?? process.platform;

  const capabilityState = (): ExtractionCapability => {
    const degraded = options.engine.state().degraded;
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
  const requireActive: RequestHandler = (_req, res, next) => {
    if (!capabilityState().enabled) {
      res.status(503).json({ error: 'extraction-inactive' });
      return;
    }
    next();
  };
  const responseLimitBytes = options.responseLimitBytes ?? DEFAULT_RESPONSE_LIMIT_BYTES;

  function notFound(res: Response): void {
    res.status(404).json({ error: 'not-found' });
  }

  function unavailable(res: Response): void {
    res.status(503).json({ error: 'unavailable' });
  }

  function withinResponseBound(body: unknown): boolean {
    return Buffer.byteLength(JSON.stringify(body), 'utf8') <= responseLimitBytes;
  }

  function ownerOf(req: Request): string | null {
    return typeof req.user?.id === 'string' ? req.user.id : null;
  }

  /** Ownership and readiness gate; malformed/foreign/non-ready all look identical. */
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
    return document;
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

  const extractionLimiter = new AccountRateLimiter({
    windowMs: options.extractionRateLimit?.windowMs ?? 10 * 60_000,
    limit: options.extractionRateLimit?.limit ?? 10,
  });

  /** Contract §6.1: extract bodies are `{}` or `{"retry":true}`, bounded to 64 bytes. */
  const extractRequestBound: RequestHandler = (req, res, next) => {
    const raw = req.headers['content-length'];
    const length = typeof raw === 'string' ? Number(raw) : 0;
    if (Number.isFinite(length) && length > 64) {
      res.status(413).json({ error: 'payload-too-large' });
      return;
    }
    if (length > 0 && !req.is('application/json')) {
      res.status(415).json({ error: 'unsupported-media-type' });
      return;
    }
    next();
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
  router.use(headers);

  router.get('/api/extraction/capability', ...readAuth, (req, res) => {
    sendSuccess(req, res, capabilityState());
  });
  router.all('/api/extraction/capability', methodNotAllowed('GET'));

  router.post(
    '/api/cases/:caseId/documents/:documentId/extractions',
    ...mutateAuth,
    requireActive,
    extractionLimiter.middleware,
    extractRequestBound,
    async (req, res) => {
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
          return unavailable(res);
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
        const discard = (): void => {
          try {
            options.extractionStore.discard({ attemptId, ownerId });
          } catch {
            // Claim cleanup is best effort; finalization CAS remains the guard.
          }
        };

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
        if (!res.headersSent && !res.destroyed) {
          res.status(503).json({ error: 'unavailable' });
        }
      }
    },
  );
  router.all(
    '/api/cases/:caseId/documents/:documentId/extractions',
    methodNotAllowed('POST'),
  );

  router.get(
    '/api/cases/:caseId/documents/:documentId/extractions/latest',
    ...readAuth,
    requireActive,
    (req, res) => {
      const ownerId = ownerOf(req);
      if (ownerId === null) return notFound(res);
      const caseId = req.params['caseId'] ?? '';
      const documentId = req.params['documentId'] ?? '';
      if (ownedResource(ownerId, caseId, documentId) === null) return notFound(res);

      let stored: StoredExtraction | null;
      let inProgress = false;
      try {
        stored = options.extractionStore.readLatest({ ownerId, caseId, documentId });
        if (stored === null) {
          inProgress = options.extractionStore.inProgress({ ownerId, caseId, documentId });
        }
      } catch (error) {
        if (error instanceof ExtractionStoreError && error.reason === 'not-found') {
          return notFound(res);
        }
        return unavailable(res);
      }

      if (stored === null) {
        sendSuccess(req, res, {
          accountId: ownerId,
          caseId,
          documentId,
          extraction: null,
          ...(inProgress ? { inProgress: true } : {}),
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
      };
      if (!withinResponseBound(body)) return unavailable(res);
      sendSuccess(req, res, body);
    },
  );
  router.all(
    '/api/cases/:caseId/documents/:documentId/extractions/latest',
    methodNotAllowed('GET'),
  );

  return router;
}
