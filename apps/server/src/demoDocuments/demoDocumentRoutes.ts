import { Router, type Request, type RequestHandler, type Response, type Router as ExpressRouter } from 'express';
import { SESSION_REFERENCE_HEADER, type AuthDependencies } from '../auth/auth';
import { requireSessionReference } from '../auth/sessionBinding';
import { PrivateStorageError } from '../private/privateStore';
import {
  DEMO_DOCUMENTS,
  demoDocumentById,
  demoDocumentMetadata,
} from './demoDocumentCatalog';
import type { DemoDocumentStore } from './demoDocumentStore';

export const DEMO_DOCUMENTS_PATH = '/api/demo-documents';

export interface DemoDocumentRouterOptions {
  readonly auth: AuthDependencies;
  readonly store: DemoDocumentStore;
  /** False while documents cannot be read; then none is offered or stored. */
  readonly available?: () => boolean;
}

function ownerOf(req: Request): string | null {
  return typeof req.user?.id === 'string' ? req.user.id : null;
}

function generic(res: Response, status: number, code: string): void {
  res.status(status).json({ error: code });
}

function storageError(res: Response, error: unknown): void {
  if (error instanceof PrivateStorageError) {
    if (error.code === 'not-found') return generic(res, 404, 'not-found');
    if (error.code === 'invalid') return generic(res, 400, 'invalid-request');
    return generic(res, 503, 'unavailable');
  }
  generic(res, 503, 'unavailable');
}

export function createDemoDocumentsRouter(options: DemoDocumentRouterOptions): ExpressRouter {
  const { auth } = options;
  const available = options.available ?? (() => true);
  const router = Router();

  const headers: RequestHandler = (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  };
  const readChecks: RequestHandler[] = [headers, auth.requireLoopbackHost, auth.requireAuth];
  const mutateChecks: RequestHandler[] = [
    headers,
    auth.requireLoopbackHost,
    auth.requireAuth,
    auth.requireExactOrigin,
    auth.csrfProtection,
    requireSessionReference(auth),
  ];

  const sendSuccess = (req: Request, res: Response, status: number, body: unknown): void => {
    if (!auth.isAuthorized(req)) {
      auth.rejectUnauthorized(req, res);
      return;
    }
    const reference = auth.sessionReference(req);
    if (reference === null) {
      generic(res, 503, 'unavailable');
      return;
    }
    res.setHeader(SESSION_REFERENCE_HEADER, reference);
    res.status(status).json(body);
  };

  router.get(DEMO_DOCUMENTS_PATH, ...readChecks, (req: Request, res: Response) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) return generic(res, 401, 'unauthenticated');
    sendSuccess(req, res, 200, {
      documents: available() ? DEMO_DOCUMENTS.map((document) => demoDocumentMetadata(document)) : [],
    });
  });

  router.post(`${DEMO_DOCUMENTS_PATH}/:id/open`, ...mutateChecks, (req: Request, res: Response) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) return generic(res, 401, 'unauthenticated');
    const document = demoDocumentById(req.params['id'] ?? '');
    // Unknown and unavailable catalog ids look identical to every other
    // private-resource miss.
    if (document === null || !available()) return generic(res, 404, 'not-found');
    try {
      const result = options.store.open(ownerId, document);
      if (!auth.isAuthorized(req)) {
        auth.rejectUnauthorized(req, res);
        return;
      }
      sendSuccess(req, res, 200, result);
    } catch (error) {
      storageError(res, error);
    }
  });

  const methodNotAllowed = (allow: string): RequestHandler => (_req, res) => {
    res.setHeader('Allow', allow);
    generic(res, 405, 'method-not-allowed');
  };
  router.all(DEMO_DOCUMENTS_PATH, methodNotAllowed('GET'));
  router.all(`${DEMO_DOCUMENTS_PATH}/:id/open`, methodNotAllowed('POST'));

  return router;
}
