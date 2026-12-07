import express, { Router, type Request, type RequestHandler, type Response } from 'express';
import { SESSION_REFERENCE_HEADER, type AuthDependencies } from '../auth/auth';
import { requireSessionReference } from '../auth/sessionBinding';
import { sendTooLarge } from '../security/bodyLimit';
import {
  isPlanStepId,
  isPlanSubject,
  isProgressState,
  isProgressStepId,
  isResumeDocumentId,
  isResumeStep,
  PlanProgressLimitError,
  RESUME_WALKTHROUGH,
  type PlanStepId,
  type ProgressSnapshot,
  type ProgressState,
  type ProgressStepId,
  type ProgressStore,
  type ResumePosition,
} from './progressStore';

export const PROGRESS_PATH = '/api/progress';
export const PLAN_PROGRESS_PATH = '/api/progress/plan/:subject';
const MAX_BODY_BYTES = 1024;

export interface ProgressRouterOptions {
  readonly auth: AuthDependencies;
  readonly store: ProgressStore;
}

type ProgressUpdate =
  | { readonly kind: 'step'; readonly stepId: ProgressStepId; readonly state: ProgressState }
  | { readonly kind: 'resume'; readonly resume: ResumePosition };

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

/** Exactly one operation per request: either a step update or a resume update. */
function readUpdate(body: unknown): ProgressUpdate | null {
  const value = record(body);
  if (value === null) return null;

  if (Object.prototype.hasOwnProperty.call(value, 'resume')) {
    if (!hasExactKeys(value, ['resume'])) return null;
    const resume = record(value['resume']);
    if (resume === null || !hasExactKeys(resume, ['walkthrough', 'step', 'documentId'])) return null;
    if (resume['walkthrough'] !== RESUME_WALKTHROUGH) return null;
    if (!isResumeStep(resume['step'])) return null;
    if (!isResumeDocumentId(resume['documentId'])) return null;
    return {
      kind: 'resume',
      resume: {
        walkthrough: RESUME_WALKTHROUGH,
        step: resume['step'],
        documentId: resume['documentId'],
      },
    };
  }

  if (!hasExactKeys(value, ['stepId', 'state'])) return null;
  if (!isProgressStepId(value['stepId']) || !isProgressState(value['state'])) return null;
  return { kind: 'step', stepId: value['stepId'], state: value['state'] };
}

interface PlanUpdate {
  readonly stepId: PlanStepId;
  readonly done: boolean;
}

function readPlanUpdate(body: unknown): PlanUpdate | null {
  const value = record(body);
  if (value === null || !hasExactKeys(value, ['stepId', 'done'])) return null;
  if (!isPlanStepId(value['stepId']) || typeof value['done'] !== 'boolean') return null;
  return { stepId: value['stepId'], done: value['done'] };
}

function snapshotBody(snapshot: ProgressSnapshot): { progress: ProgressSnapshot } {
  return { progress: snapshot };
}

export function createProgressRouter(options: ProgressRouterOptions): Router {
  const { auth } = options;
  const router = Router();

  const headers: RequestHandler = (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    const reference = auth.sessionReference(req);
    if (reference !== null) res.setHeader(SESSION_REFERENCE_HEADER, reference);
    next();
  };
  const parser = express.json({ limit: '1kb', type: 'application/json', strict: true });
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

  const requirePlanSubject: RequestHandler = (req, res, next) => {
    if (!isPlanSubject(req.params['subject'])) {
      generic(res, 404, 'not-found');
      return;
    }
    next();
  };
  const readChecks: RequestHandler[] = [headers, auth.requireLoopbackHost, auth.requireAuth];
  const mutationBase: RequestHandler[] = [
    headers,
    auth.requireLoopbackHost,
    auth.requireAuth,
    auth.requireExactOrigin,
    auth.csrfProtection,
    requireJson,
    limitLength,
    requireSessionReference(auth),
  ];
  const mutationChecks: RequestHandler[] = [...mutationBase, parser];
  // The subject is validated after every protection and the session binding but
  // before the bounded body is parsed. An invalid subject is a uniform 404.
  const planMutationChecks: RequestHandler[] = [...mutationBase, requirePlanSubject, parser];

  router.get(PROGRESS_PATH, ...readChecks, (req: Request, res: Response) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) {
      generic(res, 401, 'unauthenticated');
      return;
    }
    try {
      res.status(200).json(snapshotBody(options.store.read(ownerId)));
    } catch {
      generic(res, 503, 'unavailable');
    }
  });

  router.put(PROGRESS_PATH, ...mutationChecks, (req: Request, res: Response) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) {
      generic(res, 401, 'unauthenticated');
      return;
    }
    const update = readUpdate(req.body);
    if (update === null) {
      generic(res, 400, 'invalid-request');
      return;
    }
    try {
      const snapshot =
        update.kind === 'step'
          ? options.store.setStep(ownerId, update.stepId, update.state)
          : options.store.setResume(ownerId, update.resume);
      res.status(200).json(snapshotBody(snapshot));
    } catch {
      generic(res, 503, 'unavailable');
    }
  });

  const planReadChecks: RequestHandler[] = [...readChecks, requirePlanSubject];

  router.get(PLAN_PROGRESS_PATH, ...planReadChecks, (req: Request, res: Response) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) {
      generic(res, 401, 'unauthenticated');
      return;
    }
    try {
      res.status(200).json({ done: options.store.readPlan(ownerId, req.params['subject']!) });
    } catch {
      generic(res, 503, 'unavailable');
    }
  });

  router.put(PLAN_PROGRESS_PATH, ...planMutationChecks, (req: Request, res: Response) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) {
      generic(res, 401, 'unauthenticated');
      return;
    }
    const update = readPlanUpdate(req.body);
    if (update === null) {
      generic(res, 400, 'invalid-request');
      return;
    }
    try {
      res.status(200).json({
        done: options.store.setPlanStep(
          ownerId,
          req.params['subject']!,
          update.stepId,
          update.done,
        ),
      });
    } catch (error) {
      if (error instanceof PlanProgressLimitError) {
        generic(res, 400, 'limit-reached');
        return;
      }
      generic(res, 503, 'unavailable');
    }
  });

  router.all(PROGRESS_PATH, (_req: Request, res: Response) => {
    res.setHeader('Allow', 'GET, PUT');
    res.setHeader('Cache-Control', 'no-store');
    generic(res, 405, 'method-not-allowed');
  });

  router.all(PLAN_PROGRESS_PATH, (_req: Request, res: Response) => {
    res.setHeader('Allow', 'GET, PUT');
    res.setHeader('Cache-Control', 'no-store');
    generic(res, 405, 'method-not-allowed');
  });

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
