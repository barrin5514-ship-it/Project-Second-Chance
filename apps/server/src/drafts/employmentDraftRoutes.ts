import express, { Router, type Request, type RequestHandler, type Response } from 'express';
import { SESSION_REFERENCE_HEADER, type AuthDependencies } from '../auth/auth';
import { requireSessionReference } from '../auth/sessionBinding';
import { sendTooLarge } from '../security/bodyLimit';
import {
  EmploymentDraftValidationError,
  isValidDraftText,
  type EmploymentDraft,
  type EmploymentDraftStore,
} from './employmentDraftStore';

export const DRAFT_PATH = '/api/drafts/employment-notice';
export const DRAFT_APPROVAL_PATH = '/api/drafts/employment-notice/approval';

const MAX_DRAFT_BODY_BYTES = 64 * 1024;
const MAX_APPROVAL_BODY_BYTES = 1024;

export interface EmploymentDraftRouterOptions {
  readonly auth: AuthDependencies;
  readonly store: EmploymentDraftStore;
}

function ownerOf(req: Request): string | null {
  return typeof req.user?.id === 'string' ? req.user.id : null;
}

function generic(res: Response, status: number, code: string): void {
  res.status(status).json({ error: code });
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value);
  return actual.length === keys.length && keys.every((key) => actual.includes(key));
}

interface DraftSaveRequest {
  readonly text: string;
  readonly expectedVersion: number | null;
}

function readSaveRequest(body: unknown): DraftSaveRequest | null {
  const value = record(body);
  if (value === null || !hasExactKeys(value, ['text', 'expectedVersion'])) return null;
  const text = value['text'];
  if (!isValidDraftText(text)) return null;
  const expectedVersion = value['expectedVersion'];
  if (
    expectedVersion !== null &&
    !(
      typeof expectedVersion === 'number' &&
      Number.isSafeInteger(expectedVersion) &&
      expectedVersion >= 1
    )
  ) {
    return null;
  }
  return { text, expectedVersion };
}

interface DraftApprovalRequest {
  readonly version: number;
  readonly revision: number;
}

function readApprovalRequest(body: unknown): DraftApprovalRequest | null {
  const value = record(body);
  if (value === null || !hasExactKeys(value, ['version', 'revision'])) return null;
  const version = value['version'];
  const revision = value['revision'];
  if (
    typeof version !== 'number' ||
    !Number.isSafeInteger(version) ||
    version < 1 ||
    typeof revision !== 'number' ||
    !Number.isSafeInteger(revision) ||
    revision < 0
  ) {
    return null;
  }
  return { version, revision };
}

function draftPayload(draft: EmploymentDraft): Record<string, unknown> {
  return {
    text: draft.text,
    version: draft.version,
    updatedAt: new Date(draft.updatedAt).toISOString(),
    approval: {
      approved: draft.approval.approved,
      approvedAt:
        draft.approval.approvedAt === null ? null : new Date(draft.approval.approvedAt).toISOString(),
      revision: draft.approval.revision,
    },
  };
}

export function createEmploymentDraftRouter(
  options: EmploymentDraftRouterOptions,
): Router {
  const { auth } = options;
  const router = Router();

  const headers: RequestHandler = (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    const reference = auth.sessionReference(req);
    if (reference !== null) res.setHeader(SESSION_REFERENCE_HEADER, reference);
    next();
  };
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
  const limitLength = (max: number): RequestHandler => (req, res, next) => {
    const length = Number(req.headers['content-length']);
    if (Number.isFinite(length) && length > max) {
      sendTooLarge(req, res);
      return;
    }
    next();
  };

  const readChecks: RequestHandler[] = [headers, auth.requireLoopbackHost, auth.requireAuth];
  const sessionChecks: RequestHandler[] = [
    headers,
    auth.requireLoopbackHost,
    auth.requireAuth,
    auth.requireExactOrigin,
    auth.csrfProtection,
  ];
  // Content-type and declared length are rejected before the session label is
  // compared, so those contract responses stay exact; no body has been parsed
  // and no store has been touched at either point.
  const mutationChecks = (parser: RequestHandler, max: number): RequestHandler[] => [
    ...sessionChecks,
    requireJson,
    limitLength(max),
    requireSessionReference(auth),
    parser,
  ];
  const deleteChecks: RequestHandler[] = [...sessionChecks, requireSessionReference(auth)];
  const draftParser = express.json({ limit: '64kb', type: 'application/json', strict: true });
  const approvalParser = express.json({ limit: '1kb', type: 'application/json', strict: true });

  router.get(DRAFT_PATH, ...readChecks, (req: Request, res: Response) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) {
      generic(res, 401, 'unauthenticated');
      return;
    }
    try {
      const draft = options.store.read(ownerId);
      res.status(200).json({ draft: draft === null ? null : draftPayload(draft) });
    } catch {
      generic(res, 503, 'unavailable');
    }
  });

  router.put(
    DRAFT_PATH,
    ...mutationChecks(draftParser, MAX_DRAFT_BODY_BYTES),
    (req: Request, res: Response) => {
      const ownerId = ownerOf(req);
      if (ownerId === null) {
        generic(res, 401, 'unauthenticated');
        return;
      }
      const request = readSaveRequest(req.body);
      if (request === null) {
        generic(res, 400, 'invalid-request');
        return;
      }
      try {
        const result = options.store.saveIfVersion(
          ownerId,
          request.text,
          request.expectedVersion,
        );
        if (result.kind === 'conflict') {
          generic(res, 409, 'conflict');
          return;
        }
        res.status(200).json({ draft: draftPayload(result.draft) });
      } catch (error) {
        if (error instanceof EmploymentDraftValidationError) {
          generic(res, 400, 'invalid-request');
          return;
        }
        generic(res, 503, 'unavailable');
      }
    },
  );

  router.post(
    DRAFT_APPROVAL_PATH,
    ...mutationChecks(approvalParser, MAX_APPROVAL_BODY_BYTES),
    (req: Request, res: Response) => {
      const ownerId = ownerOf(req);
      if (ownerId === null) {
        generic(res, 401, 'unauthenticated');
        return;
      }
      const request = readApprovalRequest(req.body);
      if (request === null) {
        generic(res, 400, 'invalid-request');
        return;
      }
      try {
        const result = options.store.approve(ownerId, request.version, request.revision);
        if (result.kind === 'not-found') {
          generic(res, 404, 'not-found');
          return;
        }
        if (result.kind === 'conflict') {
          generic(res, 409, 'conflict');
          return;
        }
        res.status(200).json({ draft: draftPayload(result.draft) });
      } catch (error) {
        if (error instanceof EmploymentDraftValidationError) {
          generic(res, 400, 'invalid-request');
          return;
        }
        generic(res, 503, 'unavailable');
      }
    },
  );

  router.delete(DRAFT_APPROVAL_PATH, ...deleteChecks, (req: Request, res: Response) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) {
      generic(res, 401, 'unauthenticated');
      return;
    }
    try {
      const result = options.store.withdrawApproval(ownerId);
      if (result.kind === 'not-found') {
        generic(res, 404, 'not-found');
        return;
      }
      res.status(200).json({ draft: draftPayload(result.draft) });
    } catch (error) {
      if (error instanceof EmploymentDraftValidationError) {
        generic(res, 400, 'invalid-request');
        return;
      }
      generic(res, 503, 'unavailable');
    }
  });

  router.delete(DRAFT_PATH, ...deleteChecks, (req: Request, res: Response) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) {
      generic(res, 401, 'unauthenticated');
      return;
    }
    try {
      if (!options.store.remove(ownerId)) {
        generic(res, 404, 'not-found');
        return;
      }
      res.status(204).end();
    } catch {
      generic(res, 503, 'unavailable');
    }
  });

  router.all(DRAFT_PATH, (_req: Request, res: Response) => {
    res.setHeader('Allow', 'GET, PUT, DELETE');
    res.setHeader('Cache-Control', 'no-store');
    generic(res, 405, 'method-not-allowed');
  });
  router.all(DRAFT_APPROVAL_PATH, (_req: Request, res: Response) => {
    res.setHeader('Allow', 'POST, DELETE');
    res.setHeader('Cache-Control', 'no-store');
    generic(res, 405, 'method-not-allowed');
  });

  router.use((error: unknown, _req: Request, res: Response, next: () => void) => {
    if (res.headersSent) {
      next();
      return;
    }
    if (error instanceof EmploymentDraftValidationError) {
      generic(res, 400, 'invalid-request');
      return;
    }
    const value = error as { type?: unknown; status?: unknown } | null;
    if (value?.type === 'entity.too.large') {
      generic(res, 413, 'request-too-large');
      return;
    }
    if (typeof value?.status === 'number' && value.status >= 400 && value.status < 500) {
      generic(
        res,
        value.status,
        value.status === 401
          ? 'unauthenticated'
          : value.status === 403
            ? 'forbidden'
            : value.status === 415
              ? 'unsupported-media-type'
              : 'invalid-request',
      );
      return;
    }
    generic(res, 503, 'unavailable');
  });

  return router;
}
