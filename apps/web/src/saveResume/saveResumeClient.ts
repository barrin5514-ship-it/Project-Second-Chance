/**
 * Account save-and-resume. Contract:
 * docs/process/API-CONTRACT-SAVE-RESUME-2026-12-07.md. Every write names the
 * sign-in that read the data, so a stale page cannot write into another account.
 * Nothing is kept in browser storage.
 */
export class SignedOut extends Error {}
export class AccountChanged extends Error {}
export class Conflict extends Error {}

const DRAFT = '/api/drafts/employment-notice';
const PROGRESS = '/api/progress';
const SESSION_HEADER = 'X-PSC-Session-Ref';
const TIME_LIMIT_MS = 10_000;

export interface SavedDraft {
  readonly text: string;
  readonly version: number;
  readonly approved: boolean;
}

export const STEP_IDS = ['get-started', 'review-documents', 'build-plan', 'address-records', 'next-steps'] as const;
export type StepId = (typeof STEP_IDS)[number];
export type StepState = 'not-started' | 'in-progress' | 'completed';

export interface Progress {
  readonly states: Record<StepId, StepState>;
  readonly resumeStep: number | null;
  /** Completed steps the server verified from activity, not from the person's answer. */
  readonly fromActivity: ReadonlySet<StepId>;
}

async function call(url: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(url, {
    credentials: 'same-origin',
    cache: 'no-store',
    signal: AbortSignal.timeout(TIME_LIMIT_MS),
    ...init,
  });
  if (response.status === 401) throw new SignedOut();
  return response;
}

async function json(response: Response): Promise<Record<string, unknown>> {
  const body: unknown = await response.json();
  if (typeof body !== 'object' || body === null) throw new Error('invalid-response');
  return body as Record<string, unknown>;
}

function sessionOf(response: Response): string {
  const reference = response.headers.get(SESSION_HEADER);
  if (reference === null || reference.length === 0) throw new Error('missing-session');
  return reference;
}

async function csrfToken(): Promise<string> {
  const csrf = (await json(await call('/api/auth/csrf')))['csrfToken'];
  if (typeof csrf !== 'string' || csrf.length === 0) throw new Error('csrf');
  return csrf;
}

function writeHeaders(csrf: string, sessionRef: string): Record<string, string> {
  return { Accept: 'application/json', 'x-csrf-token': csrf, [SESSION_HEADER]: sessionRef };
}

async function write(url: string, method: string, sessionRef: string, body?: unknown): Promise<Response> {
  return send(url, method, sessionRef, await csrfToken(), body);
}

async function send(url: string, method: string, sessionRef: string, csrf: string, body?: unknown): Promise<Response> {
  const response = await call(url, {
    method,
    headers: {
      ...writeHeaders(csrf, sessionRef),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (response.status === 409) {
    if ((await json(response))['error'] === 'account-changed') throw new AccountChanged();
    throw new Conflict();
  }
  if (!response.ok) throw new Error('write-failed');
  if (response.status !== 204 && sessionOf(response) !== sessionRef) throw new AccountChanged();
  return response;
}

function draftFrom(value: unknown): SavedDraft | null {
  if (value === null) return null;
  const draft = value as { text?: unknown; version?: unknown; approval?: { approved?: unknown } };
  if (typeof draft?.text !== 'string' || typeof draft.version !== 'number') throw new Error('invalid-draft');
  return { text: draft.text, version: draft.version, approved: draft.approval?.approved === true };
}

async function savedFrom(response: Response): Promise<SavedDraft> {
  const draft = draftFrom((await json(response))['draft']);
  if (draft === null) throw new Error('invalid-draft');
  return draft;
}

export async function readDraft(): Promise<{ draft: SavedDraft | null; sessionRef: string }> {
  const response = await call(DRAFT);
  if (!response.ok) throw new Error('read-failed');
  return { draft: draftFrom((await json(response))['draft']), sessionRef: sessionOf(response) };
}

export async function saveDraft(text: string, expectedVersion: number | null, sessionRef: string): Promise<SavedDraft> {
  return savedFrom(await write(DRAFT, 'PUT', sessionRef, { text, expectedVersion }));
}

const APPROVAL = `${DRAFT}/approval`;

type ReviewedDraft = Pick<SavedDraft, 'text' | 'version'>;

/**
 * The revision to approve against, but only while the account still holds the
 * very words the person read. A deleted and rewritten draft starts again at the
 * same version numbers, so the version alone cannot say that.
 */
async function approvalRevision(reviewed: ReviewedDraft, sessionRef: string): Promise<number> {
  const response = await call(DRAFT);
  if (!response.ok) throw new Error('read-failed');
  if (sessionOf(response) !== sessionRef) throw new AccountChanged();
  const draft = (await json(response))['draft'] as
    | { text?: unknown; version?: unknown; approval?: { revision?: unknown } }
    | null;
  if (draft === null || draft.version !== reviewed.version || draft.text !== reviewed.text) throw new Conflict();
  const revision = draft.approval?.revision;
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0) throw new Error('invalid-draft');
  return revision;
}

export async function withdrawDraftApproval(sessionRef: string): Promise<SavedDraft> {
  return savedFrom(await write(APPROVAL, 'DELETE', sessionRef));
}

/**
 * Approves one saved version. If consent is gone by the time the request is
 * ready, nothing is sent and the answer is null. `onSent` receives a way to take
 * the approval back at once: that request needs nothing further from the server
 * first and is marked to leave even if the page is closed or reloaded.
 *
 * The approval names the revision read just before it is sent. Every withdrawal
 * and deletion advances the revision, so the server refuses an approval that
 * arrives after the change meant to cancel it.
 */
export async function approveDraft(
  reviewed: ReviewedDraft,
  sessionRef: string,
  stillWanted: () => boolean,
  onSent: (takeBack: () => void) => void,
): Promise<SavedDraft | null> {
  const csrf = await csrfToken();
  const revision = await approvalRevision(reviewed, sessionRef);
  if (!stillWanted()) return null;
  const answer = send(APPROVAL, 'POST', sessionRef, csrf, { version: reviewed.version, revision });
  onSent(() => {
    void fetch(APPROVAL, {
      method: 'DELETE',
      credentials: 'same-origin',
      cache: 'no-store',
      keepalive: true,
      headers: writeHeaders(csrf, sessionRef),
    }).catch(() => undefined);
  });
  return savedFrom(await answer);
}

export async function deleteDraft(sessionRef: string): Promise<void> {
  await write(DRAFT, 'DELETE', sessionRef);
}

async function progressFrom(response: Response): Promise<Progress> {
  const progress = (await json(response))['progress'] as
    | { steps?: { stepId?: unknown; state?: unknown; source?: unknown }[]; resume?: { step?: unknown } | null }
    | undefined;
  const states = {} as Record<StepId, StepState>;
  const fromActivity = new Set<StepId>();
  for (const id of STEP_IDS) {
    const state = progress?.steps?.find((item) => item.stepId === id)?.state;
    if (state !== 'not-started' && state !== 'in-progress' && state !== 'completed') throw new Error('invalid-progress');
    states[id] = state;
    if (state === 'completed' && progress?.steps?.find((item) => item.stepId === id)?.source === 'activity') {
      fromActivity.add(id);
    }
  }
  const step = progress?.resume?.step;
  return { states, fromActivity, resumeStep: typeof step === 'number' ? step : null };
}

export async function readProgress(): Promise<{ progress: Progress; sessionRef: string }> {
  const response = await call(PROGRESS);
  if (!response.ok) throw new Error('read-failed');
  const sessionRef = sessionOf(response);
  return { progress: await progressFrom(response), sessionRef };
}

export async function setStepState(stepId: StepId, state: StepState, sessionRef: string): Promise<Progress> {
  return progressFrom(await write(PROGRESS, 'PUT', sessionRef, { stepId, state }));
}

export async function setResumeStep(step: number, sessionRef: string): Promise<Progress> {
  return progressFrom(
    await write(PROGRESS, 'PUT', sessionRef, {
      resume: { walkthrough: 'employment-notice', step, documentId: 'fictional-notice-001' },
    }),
  );
}

const planUrl = (subject: string): string => `${PROGRESS}/plan/${encodeURIComponent(subject)}`;

/** Only these may be believed to be done without the person saying so. */
const FROM_ACTIVITY: ReadonlySet<string> = new Set(['check-details', 'prepare-reply', 'save-resource']);

export async function readPlanTicks(
  subject: string,
): Promise<{ done: string[]; activity: string[]; sessionRef: string }> {
  const response = await call(planUrl(subject));
  if (!response.ok) throw new Error('read-failed');
  const sessionRef = sessionOf(response);
  const body = await json(response);
  const ids = (value: unknown): string[] => {
    if (!Array.isArray(value) || !value.every((id): id is string => typeof id === 'string')) throw new Error('invalid-plan');
    return value;
  };
  const activity = body['activity'] === undefined ? [] : ids(body['activity']);
  return { done: ids(body['done']), activity: activity.filter((id) => FROM_ACTIVITY.has(id)), sessionRef };
}

export async function setPlanTick(subject: string, stepId: string, done: boolean, sessionRef: string): Promise<void> {
  await write(planUrl(subject), 'PUT', sessionRef, { stepId, done });
}
