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
  PLAN_SAMPLE_SUBJECT,
  PLAN_STEP_IDS,
  PlanProgressLimitError,
  RESUME_WALKTHROUGH,
  type PlanProgressLists,
  type PlanStepId,
  type ProgressSnapshot,
  type ProgressState,
  type ProgressStepId,
  type ProgressStore,
  type ResumePosition,
} from './progressStore';
import type { ProgressActivityFacts } from './progressActivity';

export const PROGRESS_PATH = '/api/progress';
export const PLAN_PROGRESS_PATH = '/api/progress/plan/:subject';
const MAX_BODY_BYTES = 1024;

export type ProgressStepSource = 'you' | 'activity' | null;

export interface DashboardStep {
  readonly stepId: ProgressStepId;
  readonly state: ProgressState;
  readonly source: ProgressStepSource;
}

export interface DashboardSnapshot {
  readonly steps: DashboardStep[];
  readonly resume: ResumePosition | null;
}

export interface PlanProgressResponse {
  readonly done: PlanStepId[];
  readonly notDone: PlanStepId[];
  readonly activity: PlanStepId[];
}

export interface ProgressRouterOptions {
  readonly auth: AuthDependencies;
  readonly store: ProgressStore;
  /** Activity facts are derived at read time; missing dependencies are false. */
  readonly activity?: ProgressActivityFacts;
}

const noFact = (): boolean => false;

/** Used only when no activity sources are wired; every fact is false. */
const NO_ACTIVITY: ProgressActivityFacts = {
  documentOpened: noFact,
  reviewComplete: noFact,
  reviewCompleteAnyOpened: noFact,
  draftApproved: noFact,
  resourceSaved: noFact,
  planTickDone: noFact,
  openedEmploymentDocument: noFact,
};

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

/** A throwing activity read is false; it never turns a GET into a 503. */
function fact(read: () => boolean): boolean {
  try {
    return read() === true;
  } catch {
    return false;
  }
}

function dashboardActivity(
  ownerId: string,
  activity: ProgressActivityFacts,
): Record<ProgressStepId, boolean> {
  return {
    'get-started': fact(() => activity.documentOpened(ownerId)),
    'review-documents': fact(() => activity.reviewCompleteAnyOpened(ownerId)),
    'build-plan': fact(() => activity.planTickDone(ownerId)) || fact(() => activity.draftApproved(ownerId)),
    // Court assistance is not implemented, and preparing/saving something is
    // not the same as sending a reply or attending court.
    'address-records': false,
    'next-steps': false,
  };
}

/**
 * Effective dashboard state:
 * 1. an explicit completed/not-started write wins (source "you");
 * 2. otherwise verified activity completes the step (source "activity");
 * 3. otherwise the stored in-progress/not-started state is returned (source null).
 * A stored app-written in-progress never blocks rule 2.
 */
function dashboardSnapshot(
  snapshot: ProgressSnapshot,
  explicitStepIds: readonly ProgressStepId[],
  ownerId: string,
  activity: ProgressActivityFacts,
): DashboardSnapshot {
  const explicit = new Set(explicitStepIds);
  const verified = dashboardActivity(ownerId, activity);
  return {
    steps: snapshot.steps.map((step) => {
      if (
        explicit.has(step.stepId) &&
        (step.state === 'completed' || step.state === 'not-started')
      ) {
        return { stepId: step.stepId, state: step.state, source: 'you' };
      }
      if (verified[step.stepId]) {
        return { stepId: step.stepId, state: 'completed', source: 'activity' };
      }
      return { stepId: step.stepId, state: step.state, source: null };
    }),
    resume: snapshot.resume,
  };
}

function readDashboard(
  ownerId: string,
  store: ProgressStore,
  activity: ProgressActivityFacts,
): DashboardSnapshot {
  return dashboardSnapshot(
    store.read(ownerId),
    store.explicitStepIds(ownerId),
    ownerId,
    activity,
  );
}

function snapshotBody(snapshot: DashboardSnapshot): { progress: DashboardSnapshot } {
  return { progress: snapshot };
}

/**
 * Only these three ids may ever be inferred from activity. `send-reply` and
 * `attend-court` are outside the application and remain person-only. An
 * explicit not-done correction removes its step from the activity list so the
 * correction cannot be mistaken for a completion.
 */
function planActivity(
  ownerId: string,
  subject: string,
  notDone: readonly PlanStepId[],
  activity: ProgressActivityFacts,
): PlanStepId[] {
  const verified = new Set<PlanStepId>();
  if (subject !== PLAN_SAMPLE_SUBJECT && fact(() => activity.reviewComplete(ownerId, subject))) {
    verified.add('check-details');
  }
  if (
    fact(() => activity.draftApproved(ownerId)) &&
    (subject === PLAN_SAMPLE_SUBJECT ||
      fact(() => activity.openedEmploymentDocument(ownerId, subject)))
  ) {
    verified.add('prepare-reply');
  }
  if (fact(() => activity.resourceSaved(ownerId))) verified.add('save-resource');

  const corrected = new Set(notDone);
  return PLAN_STEP_IDS.filter((stepId) => verified.has(stepId) && !corrected.has(stepId));
}

function planBody(
  lists: PlanProgressLists,
  ownerId: string,
  subject: string,
  activity: ProgressActivityFacts,
): PlanProgressResponse {
  return {
    done: lists.done,
    notDone: lists.notDone,
    activity: planActivity(ownerId, subject, lists.notDone, activity),
  };
}

export function createProgressRouter(options: ProgressRouterOptions): Router {
  const { auth } = options;
  const activity = options.activity ?? NO_ACTIVITY;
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
      res.status(200).json(snapshotBody(readDashboard(ownerId, options.store, activity)));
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
      if (update.kind === 'step') {
        options.store.setStep(ownerId, update.stepId, update.state);
      } else {
        options.store.setResume(ownerId, update.resume);
      }
      res.status(200).json(snapshotBody(readDashboard(ownerId, options.store, activity)));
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
    const subject = req.params['subject']!;
    try {
      res.status(200).json(
        planBody(options.store.readPlanProgress(ownerId, subject), ownerId, subject, activity),
      );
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
    const subject = req.params['subject']!;
    try {
      options.store.setPlanStep(ownerId, subject, update.stepId, update.done);
      res.status(200).json(
        planBody(options.store.readPlanProgress(ownerId, subject), ownerId, subject, activity),
      );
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
