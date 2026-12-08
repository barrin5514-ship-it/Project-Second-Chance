import express, { Router, type Request, type RequestHandler, type Response } from 'express';
import { SESSION_REFERENCE_HEADER, type AuthDependencies } from '../auth/auth';
import { requireSessionReference } from '../auth/sessionBinding';
import { sendTooLarge } from '../security/bodyLimit';
import { AUTHORITATIVE_LEGAL_SOURCES, type AuthoritativeSource } from '../legal/authoritativeCorpus';
import { SUPPORT_DIRECTORY, type SupportDirectoryEntry } from '../legal/supportDirectory';
import { TOPIC_DIRECTORY, type TopicDirectoryEntry } from '../legal/topicDirectory';
import type { SavedResourceRecord, SavedResourceStore } from './savedResourceStore';

export const SAVED_RESOURCES_PATH = '/api/resources/saved';
const MAX_SOURCE_ID = 100;
const MAX_BODY_BYTES = 1024;

export interface SavedResourcesRouterOptions {
  readonly auth: AuthDependencies;
  readonly store: SavedResourceStore;
}

function responseHeaders(
  auth: Pick<AuthDependencies, 'sessionReference'>,
): RequestHandler {
  return (req: Request, res: Response, next: () => void): void => {
    res.setHeader('Cache-Control', 'no-store');
    const reference = auth.sessionReference(req);
    if (reference !== null) res.setHeader(SESSION_REFERENCE_HEADER, reference);
    next();
  };
}

function ownerOf(req: Request): string | null {
  return typeof req.user?.id === 'string' ? req.user.id : null;
}

function generic(res: Response, status: number, code: string): void {
  res.status(status).json({ error: code });
}

/**
 * Catalog identity is the only input the client can supply. Stored rows are
 * re-resolved here so metadata never comes from request text and a catalog
 * removal makes stale rows inert. The retrieval corpus, the Legal Support
 * Center directory and the topic referral directory are separate catalogs; all
 * are accepted here.
 */
type CatalogSource = AuthoritativeSource | SupportDirectoryEntry | TopicDirectoryEntry;

function catalogSource(sourceId: string): CatalogSource | null {
  return (
    AUTHORITATIVE_LEGAL_SOURCES.find((source) => source.sourceId === sourceId) ??
    SUPPORT_DIRECTORY.find((source) => source.sourceId === sourceId) ??
    TOPIC_DIRECTORY.find((source) => source.sourceId === sourceId) ??
    null
  );
}

function resourcePayload(source: CatalogSource, savedAt: number): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    sourceId: source.sourceId,
    authority: source.authority,
    title: source.title,
    officialUrl: source.officialUrl,
    jurisdiction: source.jurisdiction,
  };
  // `scenarios` belongs to the retrieval corpus only; directory entries do not
  // acquire invented retrieval keys.
  if ('scenarios' in source) payload['scenarios'] = source.scenarios;
  payload['summaryEn'] = source.summaryEn;
  payload['summaryEs'] = source.summaryEs;
  payload['limitationsEn'] = source.limitationsEn;
  payload['limitationsEs'] = source.limitationsEs;
  if ('bestForEn' in source) {
    payload['bestForEn'] = source.bestForEn;
    payload['bestForEs'] = source.bestForEs;
    payload['titleEs'] = source.titleEs;
    if (source.officialUrlEs !== undefined) payload['officialUrlEs'] = source.officialUrlEs;
  }
  payload['savedAt'] = new Date(savedAt).toISOString();
  payload['origin'] = 'authoritative';
  payload['synthetic'] = false;
  return payload;
}

function readSourceId(body: unknown): string | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const record = body as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length !== 1 || keys[0] !== 'sourceId') return null;
  const value = record['sourceId'];
  if (typeof value !== 'string' || value.length < 1 || value.length > MAX_SOURCE_ID) return null;
  if (/[\u0000-\u001f\u007f]/.test(value)) return null;
  return value;
}

export function createSavedResourcesRouter(options: SavedResourcesRouterOptions): Router {
  const { auth } = options;
  const router = Router();
  const parser = express.json({ limit: '1kb', type: 'application/json', strict: true });
  const headers = responseHeaders(auth);
  const readChecks: RequestHandler[] = [headers, auth.requireLoopbackHost, auth.requireAuth];
  const requireJson: RequestHandler = (req, res, next) => {
    const mediaType = String(req.headers['content-type'] ?? '')
      .split(';', 1)[0]
      ?.trim()
      .toLowerCase();
    if (mediaType !== 'application/json') {
      generic(res, 415, 'unsupported-media-type');
      return;
    }
    next();
  };
  const limitLength: RequestHandler = (req, res, next) => {
    const length = Number(req.headers['content-length']);
    if (Number.isFinite(length) && length > MAX_BODY_BYTES) {
      sendTooLarge(req, res);
      return;
    }
    next();
  };
  const sessionChecks: RequestHandler[] = [
    headers,
    auth.requireLoopbackHost,
    auth.requireAuth,
    auth.requireExactOrigin,
    auth.csrfProtection,
  ];
  const mutationChecks: RequestHandler[] = [
    ...sessionChecks,
    requireJson,
    limitLength,
    requireSessionReference(auth),
    parser,
  ];
  const deleteChecks: RequestHandler[] = [...sessionChecks, requireSessionReference(auth)];

  router.get(SAVED_RESOURCES_PATH, ...readChecks, (req: Request, res: Response) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) {
      generic(res, 401, 'unauthenticated');
      return;
    }
    let rows: SavedResourceRecord[];
    try {
      rows = options.store.list(ownerId);
    } catch {
      generic(res, 503, 'unavailable');
      return;
    }
    const resources: Record<string, unknown>[] = [];
    for (const row of rows) {
      const source = catalogSource(row.sourceId);
      if (source !== null) resources.push(resourcePayload(source, row.savedAt));
    }
    res.status(200).json({ resources, count: resources.length });
  });

  router.post(SAVED_RESOURCES_PATH, ...mutationChecks, (req: Request, res: Response) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) {
      generic(res, 401, 'unauthenticated');
      return;
    }
    const sourceId = readSourceId(req.body);
    const source = sourceId === null ? null : catalogSource(sourceId);
    if (source === null) {
      generic(res, 400, 'invalid-request');
      return;
    }
    let created: boolean;
    try {
      created = options.store.save(ownerId, source.sourceId);
    } catch {
      generic(res, 503, 'unavailable');
      return;
    }
    const record = options.store.get(ownerId, source.sourceId);
    if (record === null) {
      generic(res, 503, 'unavailable');
      return;
    }
    res.status(created ? 201 : 200).json({
      resource: resourcePayload(source, record.savedAt),
      created,
    });
  });

  router.delete(`${SAVED_RESOURCES_PATH}/:sourceId`, ...deleteChecks, (req: Request, res: Response) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) {
      generic(res, 401, 'unauthenticated');
      return;
    }
    const raw = req.params['sourceId'];
    const source = typeof raw === 'string' ? catalogSource(raw) : null;
    if (source === null) {
      generic(res, 400, 'invalid-request');
      return;
    }
    let removed: boolean;
    try {
      removed = options.store.remove(ownerId, source.sourceId);
    } catch {
      generic(res, 503, 'unavailable');
      return;
    }
    if (!removed) {
      generic(res, 404, 'not-found');
      return;
    }
    res.status(204).end();
  });

  const methodNotAllowed = (allow: string): RequestHandler => (_req, res) => {
    res.setHeader('Allow', allow);
    res.setHeader('Cache-Control', 'no-store');
    generic(res, 405, 'method-not-allowed');
  };
  router.all(SAVED_RESOURCES_PATH, methodNotAllowed('GET, POST'));
  router.all(`${SAVED_RESOURCES_PATH}/:sourceId`, methodNotAllowed('DELETE'));

  router.use((error: unknown, _req: Request, res: Response, next: () => void) => {
    if (res.headersSent) {
      next();
      return;
    }
    const value = error as { type?: unknown; status?: unknown } | null;
    if (value?.type === 'entity.too.large') {
      generic(res, 413, 'request-too-large');
      return;
    }
    if (typeof value?.status === 'number' && value.status >= 400 && value.status < 500) {
      generic(res, value.status, value.status === 401 ? 'unauthenticated' : value.status === 403 ? 'forbidden' : 'invalid-request');
      return;
    }
    generic(res, 503, 'unavailable');
  });

  return router;
}
