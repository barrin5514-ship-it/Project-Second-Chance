import { createHash } from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { Router } from 'express';
import multer from 'multer';
import type { AuthDependencies } from '../auth/auth';
import {
  MAX_UPLOAD_BYTES,
  PrivateStorageError,
  type PrivateCase,
  type PrivateDocument,
  type PrivateStore,
} from './privateStore';
import { UploadValidationError, validateUpload } from './uploadValidation';

export interface PrivateDependencies {
  router: Router;
}

/** Post-purge hook used to abort in-flight extraction work (Â§9.2). */
export interface PrivateExtractionLifecycle {
  documentDeleted?: (ownerId: string, caseId: string, documentId: string) => void;
  caseDeleted?: (ownerId: string, caseId: string) => void;
}

export const MAX_CONCURRENT_UPLOADS_PER_USER = 2;

interface CaseInput {
  label: string;
  jurisdiction: string | null;
}

function readString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function readCaseInput(body: unknown): CaseInput | null {
  if (typeof body !== 'object' || body === null) return null;
  const record = body as Record<string, unknown>;
  const label = readString(record['label'])?.trim() ?? '';
  const jurisdictionRaw = record['jurisdiction'];
  const jurisdiction =
    jurisdictionRaw === undefined || jurisdictionRaw === null
      ? null
      : readString(jurisdictionRaw)?.trim() ?? null;
  if (
    label.length === 0 ||
    label.length > 120 ||
    /[\u0000-\u001f\u007f]/.test(label) ||
    (jurisdiction !== null && (jurisdiction.length === 0 || jurisdiction.length > 80)) ||
    (jurisdiction !== null && /[\u0000-\u001f\u007f]/.test(jurisdiction))
  ) {
    return null;
  }
  return { label, jurisdiction };
}

function publicCase(value: PrivateCase): Record<string, unknown> {
  return {
    id: value.id,
    label: value.label,
    jurisdiction: value.jurisdiction,
    status: value.status,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}

function publicDocument(value: PrivateDocument): Record<string, unknown> {
  return {
    id: value.id,
    caseId: value.caseId,
    originalName: value.originalName,
    mimeType: value.mimeType,
    size: value.size,
    sha256: value.sha256,
    status: value.status,
    createdAt: value.createdAt,
  };
}

function notFound(res: Response): void {
  res.status(404).json({ error: 'not-found' });
}

function invalid(res: Response): void {
  res.status(400).json({ error: 'invalid-request' });
}

function unavailable(res: Response): void {
  res.status(503).json({ error: 'unavailable' });
}

/** Map upload validation outcomes without confusing parser capacity with a bad file. */
function sendUploadValidationError(res: Response, error: UploadValidationError): void {
  if (error.code === 'too-large') {
    res.status(413).json({ error: 'payload-too-large' });
    return;
  }
  if (error.code === 'busy') {
    res.setHeader('Cache-Control', 'no-store');
    res.status(503).json({ error: 'validation-busy' });
    return;
  }
  res.status(400).json({ error: 'invalid-upload' });
}

function ownerOf(req: Request): string | null {
  return typeof req.user?.id === 'string' ? req.user.id : null;
}

function releaseUpload(res: Response): void {
  const locals = res.locals as Record<string, unknown>;
  const release = locals['uploadRelease'];
  if (typeof release === 'function') {
    delete locals['uploadRelease'];
    release();
  }
}

function confirmed(body: unknown): boolean {
  return typeof body === 'object' && body !== null && (body as { confirm?: unknown }).confirm === true;
}

function disposition(name: string): string {
  const fallback = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

export function createUnavailablePrivateRouter(auth: AuthDependencies): Router {
  const router = Router();
  router.use(
    '/api/cases',
    auth.requireLoopbackHost,
    auth.requireAuth,
    (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.status(503).json({ error: 'unavailable' });
    },
  );
  return router;
}

export function createPrivateRouter(options: {
  auth: AuthDependencies;
  store: PrivateStore;
  extractionLifecycle?: PrivateExtractionLifecycle;
  /** Test-only override for the PDF parse deadline; omitted in production. */
  pdfValidationTimeoutMs?: number;
}): Router {
  const { auth, store, extractionLifecycle, pdfValidationTimeoutMs } = options;
  const router = Router();
  const upload = multer({
    storage: multer.memoryStorage(),
    preservePath: true,
    // Browsers send filenames as UTF-8; the library default (latin1) garbles them.
    defParamCharset: 'utf8',
    limits: {
      fileSize: MAX_UPLOAD_BYTES,
      files: 1,
      fields: 4,
      parts: 6,
      fieldNameSize: 64,
      fieldSize: 1024,
      headerPairs: 100,
    },
  });

  const readAuth: RequestHandler[] = [auth.requireLoopbackHost, auth.requireAuth];
  const mutateAuth: RequestHandler[] = [
    auth.requireLoopbackHost,
    auth.requireAuth,
    auth.requireExactOrigin,
    auth.csrfProtection,
  ];
  const activeUploads = new Map<string, number>();

  const limitConcurrentUploads: RequestHandler = (req, res, next) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) return notFound(res);
    const active = activeUploads.get(ownerId) ?? 0;
    if (active >= MAX_CONCURRENT_UPLOADS_PER_USER) {
      res.setHeader('Retry-After', '1');
      res.setHeader('Cache-Control', 'no-store');
      res.status(429).json({ error: 'too-many-uploads' });
      return;
    }
    activeUploads.set(ownerId, active + 1);
    let released = false;
    const release = (): void => {
      if (released) return;
      released = true;
      const remaining = (activeUploads.get(ownerId) ?? 1) - 1;
      if (remaining <= 0) activeUploads.delete(ownerId);
      else activeUploads.set(ownerId, remaining);
    };
    // The slot represents actual parsing/validation work, not merely an open
    // response. A 408 or disconnect does not release it; the route/error path does.
    (res.locals as Record<string, unknown>)['uploadRelease'] = release;
    next();
  };

  const uploadTimeout: RequestHandler = (req, res, next) => {
    const timer = setTimeout(() => {
      if (res.headersSent) return;
      if (!auth.isAuthorized(req)) {
        auth.rejectUnauthorized(req, res);
        return;
      }
      res.status(408).json({ error: 'invalid-upload' });
    }, 30_000);
    res.once('finish', () => clearTimeout(timer));
    res.once('close', () => clearTimeout(timer));
    next();
  };

  // Reject unknown and foreign cases before reading or parsing any upload body.
  const requireOwnedCase: RequestHandler = (req, res, next) => {
    const ownerId = ownerOf(req);
    const found = ownerId === null ? null : store.getCase(ownerId, req.params['caseId'] ?? '');
    if (found === null || found.status !== 'ready') return notFound(res);
    next();
  };

  // Parser failures that are not limit errors (truncated or malformed multipart)
  // are still bad input, not a server fault.
  const singleFile = upload.single('file');
  const parseUpload: RequestHandler = (req, res, next) => {
    singleFile(req, res, (error?: unknown) => {
      if (error === undefined || error === null) return next();
      next(error instanceof multer.MulterError ? error : new UploadValidationError('invalid'));
    });
  };

  router.use('/api/cases', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  router.get('/api/cases', ...readAuth, (req, res) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) return notFound(res);
    res.status(200).json({
      // Authenticated response provenance: lets a client reject a delayed list
      // produced by an intermediate session.
      accountId: ownerId,
      cases: store.listCases(ownerId).map(publicCase),
    });
  });

  router.post('/api/cases', ...mutateAuth, (req, res) => {
    const ownerId = ownerOf(req);
    const input = readCaseInput(req.body);
    if (ownerId === null || input === null) return invalid(res);
    const created = store.createCase(ownerId, input);
    res.status(201).json({ case: publicCase(created) });
  });

  router.get('/api/cases/:caseId', ...readAuth, (req, res) => {
    const ownerId = ownerOf(req);
    const found = ownerId === null ? null : store.getCase(ownerId, req.params.caseId ?? '');
    if (found === null) return notFound(res);
    res.status(200).json({ case: publicCase(found) });
  });

  router.patch('/api/cases/:caseId', ...mutateAuth, (req, res) => {
    const ownerId = ownerOf(req);
    const input = readCaseInput(req.body);
    if (ownerId === null || input === null) return invalid(res);
    try {
      const updated = store.updateCase(ownerId, req.params.caseId ?? '', input);
      res.status(200).json({ case: publicCase(updated) });
    } catch (error) {
      if (error instanceof PrivateStorageError && error.code === 'not-found') return notFound(res);
      throw error;
    }
  });

  router.delete('/api/cases/:caseId', ...mutateAuth, (req, res) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) return notFound(res);
    if (!confirmed(req.body)) return invalid(res);
    const caseId = req.params.caseId ?? '';
    try {
      if (!store.deleteCase(ownerId, caseId)) return notFound(res);
      res.status(204).end();
    } catch (error) {
      if (error instanceof PrivateStorageError) return unavailable(res);
      throw error;
    } finally {
      extractionLifecycle?.caseDeleted?.(ownerId, caseId);
    }
  });

  router.post(
    '/api/cases/:caseId/documents',
    ...mutateAuth,
    requireOwnedCase,
    limitConcurrentUploads,
    uploadTimeout,
    parseUpload,
    async (req, res, next) => {
      try {
        const ownerId = ownerOf(req);
        if (ownerId === null) return notFound(res);
        if (res.headersSent || res.destroyed) return;
        if (req.file === undefined) {
          if (!auth.isAuthorized(req)) return auth.rejectUnauthorized(req, res);
          return invalid(res);
        }
        let validated;
        try {
          validated = await validateUpload({
            buffer: req.file.buffer,
            originalName: req.file.originalname,
            ...(pdfValidationTimeoutMs === undefined
              ? {}
              : { pdfTimeoutMs: pdfValidationTimeoutMs }),
          });
        } catch (error) {
          // A 408/disconnect may already have ended the response. Never attempt
          // a second terminal response or let its error reach Express's default
          // stack-printing handler.
          if (res.headersSent || res.destroyed) return;
          if (error instanceof UploadValidationError) {
            if (!auth.isAuthorized(req)) {
              auth.rejectUnauthorized(req, res);
              return;
            }
            return sendUploadValidationError(res, error);
          }
          // Unexpected validator/storage exceptions are still late responses:
          // suppress a stale session cookie and recheck stored authorization.
          if (!auth.isAuthorized(req)) return auth.rejectUnauthorized(req, res);
          return invalid(res);
        }
        // The window already answered 408, or the client went away: publishing
        // now would save a document the caller was told did not upload.
        if (res.headersSent || res.destroyed) return;
        if (!auth.isAuthorized(req)) {
          auth.rejectUnauthorized(req, res);
          return;
        }
        const sha256 = createHash('sha256').update(req.file.buffer).digest('hex');
        const created = store.createDocument(ownerId, req.params.caseId ?? '', {
          originalName: req.file.originalname,
          mimeType: validated.mimeType,
          bytes: req.file.buffer,
          sha256,
        });
        res.status(201).json({ document: publicDocument(created) });
      } catch (error) {
        if (error instanceof PrivateStorageError) {
          if (error.code === 'not-found') return notFound(res);
          if (error.code === 'invalid') return invalid(res);
          return unavailable(res);
        }
        next(error);
      } finally {
        releaseUpload(res);
      }
    },
  );

  router.get('/api/cases/:caseId/documents', ...readAuth, (req, res) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) return notFound(res);
    try {
      res.status(200).json({
        documents: store.listDocuments(ownerId, req.params.caseId ?? '').map(publicDocument),
      });
    } catch (error) {
      if (error instanceof PrivateStorageError) return notFound(res);
      throw error;
    }
  });

  router.get('/api/cases/:caseId/documents/:documentId', ...readAuth, (req, res) => {
    const ownerId = ownerOf(req);
    const found =
      ownerId === null
        ? null
        : store.getDocument(ownerId, req.params.caseId ?? '', req.params.documentId ?? '');
    if (found === null) return notFound(res);
    res.status(200).json({ document: publicDocument(found) });
  });

  router.get('/api/cases/:caseId/documents/:documentId/download', ...readAuth, (req, res) => {
    const ownerId = ownerOf(req);
    if (ownerId === null || !auth.isAuthorized(req)) return notFound(res);
    try {
      const opened = store.openDocument(
        ownerId,
        req.params.caseId ?? '',
        req.params.documentId ?? '',
      );
      res.setHeader('Content-Type', opened.document.mimeType);
      res.setHeader('Content-Length', String(opened.bytes.length));
      res.setHeader('Content-Disposition', disposition(opened.document.originalName));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).send(opened.bytes);
    } catch (error) {
      if (error instanceof PrivateStorageError) {
        return error.code === 'not-found' ? notFound(res) : unavailable(res);
      }
      return unavailable(res);
    }
  });

  router.delete(
    '/api/cases/:caseId/documents/:documentId',
    ...mutateAuth,
    (req, res) => {
      const ownerId = ownerOf(req);
      if (ownerId === null) return notFound(res);
      if (!confirmed(req.body)) return invalid(res);
      const caseId = req.params.caseId ?? '';
      const documentId = req.params.documentId ?? '';
      try {
        if (!store.deleteDocument(ownerId, caseId, documentId)) {
          return notFound(res);
        }
        res.status(204).end();
      } catch (error) {
        if (error instanceof PrivateStorageError) return unavailable(res);
        throw error;
      } finally {
        // Â§9.2: abort in-flight work after the purge commit. Correctness does
        // not depend on the abort; the finalization CAS and ready check do.
        extractionLifecycle?.documentDeleted?.(ownerId, caseId, documentId);
      }
    },
  );

  router.use(
    (error: unknown, req: Request, res: Response, next: NextFunction) => {
      releaseUpload(res);
      if (res.headersSent || res.destroyed) {
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      if (!auth.isAuthorized(req)) {
        auth.rejectUnauthorized(req, res);
        return;
      }
      if (error instanceof multer.MulterError) {
        const tooLarge = error.code === 'LIMIT_FILE_SIZE';
        res.status(tooLarge ? 413 : 400).json({
          error: tooLarge ? 'payload-too-large' : 'invalid-upload',
        });
        return;
      }
      if (error instanceof UploadValidationError) {
        sendUploadValidationError(res, error);
        return;
      }
      if (error instanceof PrivateStorageError) {
        res.status(error.code === 'not-found' ? 404 : error.code === 'invalid' ? 400 : 503).json({
          error:
            error.code === 'not-found'
              ? 'not-found'
              : error.code === 'invalid'
                ? 'invalid-request'
                : 'unavailable',
        });
        return;
      }
      const status =
        typeof error === 'object' && error !== null
          ? (error as { status?: unknown }).status
          : undefined;
      if (status === 403) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      if (status === 413) {
        res.status(413).json({ error: 'payload-too-large' });
        return;
      }
      if (status === 400) {
        res.status(400).json({ error: 'bad-request' });
        return;
      }
      res.status(500).json({ error: 'internal' });
    },
  );

  return router;
}
