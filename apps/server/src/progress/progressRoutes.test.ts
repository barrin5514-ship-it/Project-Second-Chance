import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RequestHandler } from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, LOCAL_ORIGINS } from '../app';
import { AttemptRegistry } from '../avatar/attemptRegistry';
import { createAuth, type AuthDependencies } from '../auth/auth';
import { createAccountLifecycleStore } from '../account/accountLifecycleStore';
import { createProgressStore, PROGRESS_STEP_IDS, type ProgressStore } from './progressStore';
import { createProgressRouter } from './progressRoutes';
import type { ProgressActivityFacts } from './progressActivity';

const HOST = '127.0.0.1:3001';
const ORIGIN = LOCAL_ORIGINS[0];
const PASSWORD = 'correct horse battery staple';
const SECRET = 'test-only-save-resume-session-secret-32-bytes';

interface Harness {
  readonly root: string;
  readonly app: ReturnType<typeof createApp>;
  readonly auth: AuthDependencies;
  readonly store: ProgressStore;
  readonly lifecycle: ReturnType<typeof createAccountLifecycleStore>;
}

const open: Harness[] = [];

function harness(options: { activity?: ProgressActivityFacts } = {}): Harness {
  const root = mkdtempSync(join(tmpdir(), 'psc-progress-'));
  const auth = createAuth({
    databasePath: join(root, 'auth.sqlite'),
    sessionSecret: SECRET,
  });
  const lifecycle = createAccountLifecycleStore(auth.accountStore.db);
  const store = createProgressStore(auth.accountStore.db);
  const activeGuard: RequestHandler = (req, res, next) => {
    const ownerId = typeof req.user?.id === 'string' ? req.user.id : null;
    if (ownerId === null) {
      next();
      return;
    }
    if (lifecycle.get(ownerId).state === 'active') {
      next();
      return;
    }
    auth.rejectUnauthorized(req, res);
  };
  const app = createApp({
    hasApiKey: false,
    readApiKey: () => null,
    fetchImpl: (async () => {
      throw new Error('provider must not be called');
    }) as never,
    registry: new AttemptRegistry({ clock: { now: () => Date.now() }, tokenTtlMs: 60_000 }),
    clock: { now: () => Date.now() },
    auth,
    accountLifecycle: { activeGuard },
    progress: {
      router: createProgressRouter({
        auth,
        store,
        ...(options.activity === undefined ? {} : { activity: options.activity }),
      }),
    },
  });
  const h = { root, app, auth, store, lifecycle };
  open.push(h);
  return h;
}

afterEach(() => {
  for (const h of open.splice(0)) {
    try {
      h.auth.close();
    } catch {
      // already closed
    }
    rmSync(h.root, { recursive: true, force: true });
  }
});

async function csrf(agent: ReturnType<typeof request.agent>): Promise<string> {
  const response = await agent.get('/api/auth/csrf').set('Host', HOST);
  expect(response.status).toBe(200);
  return (response.body as { csrfToken: string }).csrfToken;
}

async function sessionReferenceOf(agent: ReturnType<typeof request.agent>): Promise<string> {
  const me = await agent.get('/api/auth/me').set('Host', HOST);
  expect(me.status).toBe(200);
  const reference = me.headers['x-psc-session-ref'];
  expect(typeof reference).toBe('string');
  return reference as string;
}

async function registerAndLogin(
  h: Harness,
  email: string,
): Promise<{ agent: ReturnType<typeof request.agent>; token: string; ref: string; id: string }> {
  const agent = request.agent(h.app);
  const token = await csrf(agent);
  const register = await agent
    .post('/api/auth/register')
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .send({ email, password: PASSWORD });
  expect(register.status).toBe(201);
  const login = await agent
    .post('/api/auth/login')
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .send({ email, password: PASSWORD });
  expect(login.status).toBe(200);
  const account = h.auth.accountStore.findByEmail(email);
  return {
    agent,
    token: (login.body as { csrfToken: string }).csrfToken,
    ref: await sessionReferenceOf(agent),
    id: account!.id,
  };
}

function read(agent: ReturnType<typeof request.agent>) {
  return agent.get('/api/progress').set('Host', HOST).set('Origin', ORIGIN);
}

function put(
  agent: ReturnType<typeof request.agent>,
  token: string,
  ref: string,
  body: unknown,
) {
  return agent
    .put('/api/progress')
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .set('X-PSC-Session-Ref', ref)
    .send(body as object);
}

function planRead(agent: ReturnType<typeof request.agent>, subject: string) {
  return agent
    .get(`/api/progress/plan/${encodeURIComponent(subject)}`)
    .set('Host', HOST)
    .set('Origin', ORIGIN);
}

function planPut(
  agent: ReturnType<typeof request.agent>,
  token: string,
  ref: string,
  subject: string,
  body: unknown,
) {
  return agent
    .put(`/api/progress/plan/${encodeURIComponent(subject)}`)
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .set('X-PSC-Session-Ref', ref)
    .send(body as object);
}

function statesOf(body: unknown): Record<string, string> {
  const steps = (body as { progress: { steps: Array<{ stepId: string; state: string }> } }).progress.steps;
  return Object.fromEntries(steps.map((step) => [step.stepId, step.state]));
}

function sourcesOf(body: unknown): Record<string, string | null> {
  const steps = (
    body as { progress: { steps: Array<{ stepId: string; source: string | null }> } }
  ).progress.steps;
  return Object.fromEntries(steps.map((step) => [step.stepId, step.source]));
}

function stepOf(body: unknown, stepId: string): { stepId: string; state: string; source: string | null } {
  const steps = (
    body as { progress: { steps: Array<{ stepId: string; state: string; source: string | null }> } }
  ).progress.steps;
  const step = steps.find((candidate) => candidate.stepId === stepId);
  if (step === undefined) throw new Error(`missing step ${stepId}`);
  return step;
}

/**
 * Route tests use an explicit fact stub, while the fact computation itself is
 * covered in progressActivity.test.ts. Every method defaults to false so an
 * omitted fact never accidentally completes a step.
 */
function activityFacts(
  overrides: Partial<ProgressActivityFacts> = {},
): ProgressActivityFacts {
  const no = () => false;
  return {
    documentOpened: no,
    reviewComplete: no,
    reviewCompleteAnyOpened: no,
    draftApproved: no,
    resourceSaved: no,
    planTickDone: no,
    openedEmploymentDocument: no,
    ...overrides,
  };
}

describe('dashboard progress API', () => {
  it('rejects an unauthenticated read and update', async () => {
    const h = harness();
    const anonymous = request.agent(h.app);
    const response = await read(anonymous);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: 'unauthenticated' });

    const update = await anonymous
      .put('/api/progress')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .send({ stepId: 'get-started', state: 'completed' });
    expect(update.status).toBe(401);
    expect(update.body).toEqual({ error: 'unauthenticated' });
  });

  it('returns the five fixed steps not-started with no resume for a new account', async () => {
    const h = harness();
    const { agent } = await registerAndLogin(h, 'progress-new@example.test');

    const response = await read(agent);

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(typeof response.headers['x-psc-session-ref']).toBe('string');
    expect(response.body.progress.steps).toEqual(
      PROGRESS_STEP_IDS.map((stepId) => ({ stepId, state: 'not-started', source: null })),
    );
    expect(response.body.progress.resume).toBeNull();
  });

  it('updates only the explicitly named step and never completes another step', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'progress-step@example.test');

    const response = await put(agent, token, ref, { stepId: 'review-documents', state: 'completed' });

    expect(response.status).toBe(200);
    expect(response.headers['x-psc-session-ref']).toBe(ref);
    expect(statesOf(response.body)).toMatchObject({
      'get-started': 'not-started',
      'review-documents': 'completed',
      'build-plan': 'not-started',
      'address-records': 'not-started',
      'next-steps': 'not-started',
    });
    expect(response.body.progress.resume).toBeNull();

    const later = await put(agent, token, ref, { stepId: 'build-plan', state: 'in-progress' });
    expect(statesOf(later.body)['review-documents']).toBe('completed');
    expect(statesOf(later.body)['build-plan']).toBe('in-progress');
    expect(statesOf(later.body)['next-steps']).toBe('not-started');

    const persisted = await read(agent);
    expect(statesOf(persisted.body)).toMatchObject({
      'review-documents': 'completed',
      'build-plan': 'in-progress',
    });
  });

  it('saves the fixed resume position without completing any step', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'progress-resume@example.test');

    const response = await put(agent, token, ref, {
      resume: { walkthrough: 'employment-notice', step: 5, documentId: 'fictional-notice-001' },
    });

    expect(response.status).toBe(200);
    expect(response.body.progress.resume).toEqual({
      walkthrough: 'employment-notice',
      step: 5,
      documentId: 'fictional-notice-001',
    });
    expect(statesOf(response.body)).toEqual(
      Object.fromEntries(PROGRESS_STEP_IDS.map((stepId) => [stepId, 'not-started'])),
    );

    const persisted = await read(agent);
    expect(persisted.body.progress.resume).toEqual({
      walkthrough: 'employment-notice',
      step: 5,
      documentId: 'fictional-notice-001',
    });
    expect(statesOf(persisted.body)['get-started']).toBe('not-started');
  });

  it('rejects unknown enums, mixed shapes, extra keys and out-of-range resume values without writing', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'progress-invalid@example.test');

    const bodies: unknown[] = [
      { stepId: 'made-up', state: 'completed' },
      { stepId: 'get-started', state: 'done' },
      { stepId: 'get-started', state: 'completed', note: 'free text' },
      { stepId: 'get-started' },
      { state: 'completed' },
      {
        stepId: 'get-started',
        state: 'completed',
        resume: { walkthrough: 'employment-notice', step: 1, documentId: 'fictional-notice-001' },
      },
      { resume: null },
      { resume: { walkthrough: 'employment-notice', step: 0, documentId: 'fictional-notice-001' } },
      { resume: { walkthrough: 'employment-notice', step: 6, documentId: 'fictional-notice-001' } },
      { resume: { walkthrough: 'employment-notice', step: '3', documentId: 'fictional-notice-001' } },
      { resume: { walkthrough: 'employment-notice', step: 3.5, documentId: 'fictional-notice-001' } },
      { resume: { walkthrough: 'other', step: 3, documentId: 'fictional-notice-001' } },
      { resume: { walkthrough: 'employment-notice', step: 3, documentId: 'invented-document' } },
      {
        resume: {
          walkthrough: 'employment-notice',
          step: 3,
          documentId: 'fictional-notice-001',
          note: 'free text',
        },
      },
      [],
    ];

    for (const body of bodies) {
      const response = await put(agent, token, ref, body);
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'invalid-request' });
    }

    const persisted = await read(agent);
    expect(statesOf(persisted.body)).toEqual(
      Object.fromEntries(PROGRESS_STEP_IDS.map((stepId) => [stepId, 'not-started'])),
    );
    expect(persisted.body.progress.resume).toBeNull();
  });

  it('requires exact Origin and CSRF for every update', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'progress-csrf@example.test');

    const missingCsrf = await agent
      .put('/api/progress')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .send({ stepId: 'get-started', state: 'completed' });
    expect(missingCsrf.status).toBe(403);

    const foreignOrigin = await agent
      .put('/api/progress')
      .set('Host', HOST)
      .set('Origin', 'http://evil.example')
      .set('x-csrf-token', token)
      .send({ stepId: 'get-started', state: 'completed' });
    expect(foreignOrigin.status).toBe(403);

    const foreignHost = await read(agent).set('Host', '192.0.2.10:3001');
    expect(foreignHost.status).toBe(403);

    const wrongMedia = await agent
      .put('/api/progress')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token)
      .set('Content-Type', 'text/plain')
      .send('{"stepId":"get-started","state":"completed"}');
    expect(wrongMedia.status).toBe(415);

    const prefixMedia = await agent
      .put('/api/progress')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token)
      .set('Content-Type', 'application/json-patch+json')
      .send('{"stepId":"get-started","state":"completed"}');
    expect(prefixMedia.status).toBe(415);
    expect(prefixMedia.body).toEqual({ error: 'unsupported-media-type' });

    const oversized = await put(agent, token, ref, {
      stepId: 'get-started',
      state: 'completed',
      padding: 'x'.repeat(2048),
    });
    expect(oversized.status).toBe(413);
    expect(oversized.body).toEqual({ error: 'request-too-large' });

    // The length guard runs before the session label is compared.
    const staleOversized = await put(agent, token, `${ref}-stale`, {
      stepId: 'get-started',
      state: 'completed',
      padding: 'x'.repeat(2048),
    });
    expect(staleOversized.status).toBe(413);
    expect(staleOversized.body).toEqual({ error: 'request-too-large' });

    expect(statesOf((await read(agent)).body)['get-started']).toBe('not-started');
  });

  it('rejects a missing or stale session reference before parsing the body and writes nothing', async () => {
    const h = harness();
    const first = await registerAndLogin(h, 'progress-stale-a@example.test');
    expect(
      (await put(first.agent, first.token, first.ref, { stepId: 'get-started', state: 'completed' }))
        .status,
    ).toBe(200);

    const storeRead = vi.spyOn(h.store, 'read');
    const storeSetStep = vi.spyOn(h.store, 'setStep');
    const storeSetResume = vi.spyOn(h.store, 'setResume');

    const missing = await first.agent
      .put('/api/progress')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', first.token)
      .send({ stepId: 'next-steps', state: 'completed' });
    expect(missing.status).toBe(409);
    expect(missing.body).toEqual({ error: 'account-changed' });

    // A second account signs in on the same browser (same cookie jar), which
    // regenerates the session and invalidates the page's old reference.
    const second = await registerAndLogin(h, 'progress-stale-b@example.test');
    const tokenBeforeRelogin = await csrf(first.agent);
    const relogin = await first.agent
      .post('/api/auth/login')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', tokenBeforeRelogin)
      .send({ email: 'progress-stale-b@example.test', password: PASSWORD });
    expect(relogin.status).toBe(200);
    const secondToken = (relogin.body as { csrfToken: string }).csrfToken;
    const secondRef = await sessionReferenceOf(first.agent);
    expect(secondRef).not.toBe(first.ref);
    expect(secondRef).not.toBe(second.ref);

    const stale = await first.agent
      .put('/api/progress')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', secondToken)
      .set('X-PSC-Session-Ref', first.ref)
      .send({ stepId: 'next-steps', state: 'completed' });
    expect(stale.status).toBe(409);
    expect(stale.body).toEqual({ error: 'account-changed' });

    // The check runs before the JSON body is parsed.
    const malformed = await first.agent
      .put('/api/progress')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', secondToken)
      .set('X-PSC-Session-Ref', first.ref)
      .set('Content-Type', 'application/json')
      .send('{"stepId":');
    expect(malformed.status).toBe(409);
    expect(malformed.body).toEqual({ error: 'account-changed' });

    expect(storeRead).not.toHaveBeenCalled();
    expect(storeSetStep).not.toHaveBeenCalled();
    expect(storeSetResume).not.toHaveBeenCalled();

    const secondView = await read(first.agent);
    expect(statesOf(secondView.body)['next-steps']).toBe('not-started');
  });

  it('keeps progress isolated between accounts', async () => {
    const h = harness();
    const first = await registerAndLogin(h, 'progress-a@example.test');
    const second = await registerAndLogin(h, 'progress-b@example.test');

    await put(first.agent, first.token, first.ref, { stepId: 'get-started', state: 'completed' });
    await put(second.agent, second.token, second.ref, { stepId: 'next-steps', state: 'in-progress' });
    await put(second.agent, second.token, second.ref, {
      resume: { walkthrough: 'employment-notice', step: 2, documentId: 'fictional-notice-001' },
    });

    const firstView = await read(first.agent);
    expect(statesOf(firstView.body)['get-started']).toBe('completed');
    expect(statesOf(firstView.body)['next-steps']).toBe('not-started');
    expect(firstView.body.progress.resume).toBeNull();

    const secondView = await read(second.agent);
    expect(statesOf(secondView.body)['get-started']).toBe('not-started');
    expect(statesOf(secondView.body)['next-steps']).toBe('in-progress');
    expect(secondView.body.progress.resume).toEqual({
      walkthrough: 'employment-notice',
      step: 2,
      documentId: 'fictional-notice-001',
    });
  });

  it('rejects disabled, deleting and already-deleted accounts', async () => {
    const h = harness();
    const { agent, id } = await registerAndLogin(h, 'progress-lifecycle@example.test');

    expect(h.auth.accountStore.disable(id)).toBe(true);
    expect((await read(agent)).status).toBe(401);

    const deleting = await registerAndLogin(h, 'progress-deleting@example.test');
    const lifecycle = h.lifecycle.beginDeletion({
      ownerId: deleting.id,
      deletionRequestId: 'deletion-test-progress',
      mode: 'immediate',
    });
    expect(lifecycle?.state).toBe('deleting');
    expect((await read(deleting.agent)).status).toBe(401);
    expect(
      (
        await put(deleting.agent, deleting.token, deleting.ref, {
          stepId: 'get-started',
          state: 'completed',
        })
      ).status,
    ).toBe(401);

    h.auth.accountStore.deleteById(deleting.id);
    expect((await read(deleting.agent)).status).toBe(401);
  });

  it('fails closed with 503 when stored progress is tampered', async () => {
    const h = harness();
    const { agent, token, ref, id } = await registerAndLogin(h, 'progress-tamper@example.test');

    expect((await put(agent, token, ref, { stepId: 'get-started', state: 'completed' })).status).toBe(200);
    h.auth.accountStore.db
      .prepare("UPDATE dashboard_progress SET state = 'done' WHERE owner_id = ?")
      .run(id);

    const response = await read(agent);
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: 'unavailable' });
  });

  it('derives activity at read time, adds source, and writes no progress rows', async () => {
    const h = harness({
      activity: activityFacts({
        documentOpened: () => true,
        reviewCompleteAnyOpened: () => true,
        planTickDone: () => true,
        draftApproved: () => false,
        resourceSaved: () => true,
      }),
    });
    const { agent, id } = await registerAndLogin(h, 'progress-activity@example.test');

    const response = await read(agent);

    expect(response.status).toBe(200);
    expect(response.body.progress.steps).toEqual([
      { stepId: 'get-started', state: 'completed', source: 'activity' },
      { stepId: 'review-documents', state: 'completed', source: 'activity' },
      { stepId: 'build-plan', state: 'completed', source: 'activity' },
      { stepId: 'address-records', state: 'not-started', source: null },
      { stepId: 'next-steps', state: 'not-started', source: null },
    ]);
    expect(
      h.auth.accountStore.db
        .prepare('SELECT COUNT(*) AS n FROM dashboard_progress WHERE owner_id = ?')
        .get(id),
    ).toEqual({ n: 0 });
    expect(
      h.auth.accountStore.db
        .prepare('SELECT COUNT(*) AS n FROM dashboard_plan_progress WHERE owner_id = ?')
        .get(id),
    ).toEqual({ n: 0 });
  });

  it('lets an explicit state win, keeps in-progress from blocking activity, and never derives outside steps', async () => {
    const h = harness({
      activity: activityFacts({
        documentOpened: () => true,
        reviewCompleteAnyOpened: () => true,
        planTickDone: () => true,
      }),
    });
    const { agent, token, ref } = await registerAndLogin(h, 'progress-precedence@example.test');

    const explicitDone = await put(agent, token, ref, {
      stepId: 'get-started',
      state: 'completed',
    });
    expect(stepOf(explicitDone.body, 'get-started')).toEqual({
      stepId: 'get-started',
      state: 'completed',
      source: 'you',
    });

    // The person's explicit not-started correction beats a verifying activity.
    const corrected = await put(agent, token, ref, {
      stepId: 'review-documents',
      state: 'not-started',
    });
    expect(stepOf(corrected.body, 'review-documents')).toEqual({
      stepId: 'review-documents',
      state: 'not-started',
      source: 'you',
    });

    // An app-written in-progress does not block the activity rule.
    const inProgress = await put(agent, token, ref, {
      stepId: 'build-plan',
      state: 'in-progress',
    });
    expect(stepOf(inProgress.body, 'build-plan')).toEqual({
      stepId: 'build-plan',
      state: 'completed',
      source: 'activity',
    });

    // Outside activities are never inferred, but the person may still set them.
    const outside = await put(agent, token, ref, {
      stepId: 'address-records',
      state: 'completed',
    });
    expect(stepOf(outside.body, 'address-records')).toEqual({
      stepId: 'address-records',
      state: 'completed',
      source: 'you',
    });

    const storedInProgress = await put(agent, token, ref, {
      stepId: 'next-steps',
      state: 'in-progress',
    });
    expect(stepOf(storedInProgress.body, 'next-steps')).toEqual({
      stepId: 'next-steps',
      state: 'in-progress',
      source: null,
    });
  });

  it('fails closed without failing the request when an activity fact throws', async () => {
    const throwFact = () => {
      throw new Error('activity-store-down');
    };
    const h = harness({
      activity: activityFacts({
        documentOpened: throwFact,
        reviewCompleteAnyOpened: throwFact,
        planTickDone: throwFact,
        draftApproved: throwFact,
        resourceSaved: throwFact,
        reviewComplete: throwFact,
        openedEmploymentDocument: throwFact,
      }),
    });
    const { agent } = await registerAndLogin(h, 'progress-activity-down@example.test');

    const response = await read(agent);

    expect(response.status).toBe(200);
    expect(response.body.progress.steps).toEqual(
      PROGRESS_STEP_IDS.map((stepId) => ({ stepId, state: 'not-started', source: null })),
    );
  });

  it('keeps build-plan verified by a valid draft approval when the plan-tick fact fails', async () => {
    const h = harness({
      activity: activityFacts({
        planTickDone: () => {
          throw new Error('plan-store-down');
        },
        draftApproved: () => true,
      }),
    });
    const { agent } = await registerAndLogin(h, 'progress-build-plan-fallback@example.test');

    const response = await read(agent);

    expect(response.status).toBe(200);
    expect(stepOf(response.body, 'build-plan')).toEqual({
      stepId: 'build-plan',
      state: 'completed',
      source: 'activity',
    });
  });

  it('computes activity only for the signed-in account', async () => {
    let firstId = '';
    const h = harness({
      activity: activityFacts({
        documentOpened: (ownerId) => ownerId === firstId,
        reviewCompleteAnyOpened: (ownerId) => ownerId === firstId,
      }),
    });
    const first = await registerAndLogin(h, 'progress-activity-owner-a@example.test');
    firstId = first.id;
    const second = await registerAndLogin(h, 'progress-activity-owner-b@example.test');

    const firstView = await read(first.agent);
    expect(stepOf(firstView.body, 'get-started').source).toBe('activity');
    expect(stepOf(firstView.body, 'review-documents').source).toBe('activity');

    const secondView = await read(second.agent);
    expect(stepOf(secondView.body, 'get-started')).toEqual({
      stepId: 'get-started',
      state: 'not-started',
      source: null,
    });
    expect(stepOf(secondView.body, 'review-documents')).toEqual({
      stepId: 'review-documents',
      state: 'not-started',
      source: null,
    });
  });

  it('rejects unsupported methods with 405 and an Allow header', async () => {
    const h = harness();
    const { agent, token } = await registerAndLogin(h, 'progress-methods@example.test');

    const post = await agent
      .post('/api/progress')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token)
      .send({ stepId: 'get-started', state: 'completed' });

    expect(post.status).toBe(405);
    expect(post.headers.allow).toBe('GET, PUT');
    expect(post.body).toEqual({ error: 'method-not-allowed' });
  });
});

describe('personalized action-plan progress API', () => {
  it('reads and saves plan ticks for the signed-in account and subject', async () => {
    const h = harness();
    const first = await registerAndLogin(h, 'plan-progress-a@example.test');
    const second = await registerAndLogin(h, 'plan-progress-b@example.test');
    const documentSubject = `doc_${'a'.repeat(22)}`;

    const empty = await planRead(first.agent, 'sample');
    expect(empty.status).toBe(200);
    expect(empty.headers['cache-control']).toBe('no-store');
    expect(empty.headers['x-psc-session-ref']).toBe(first.ref);
    expect(empty.body).toEqual({ done: [], notDone: [], activity: [] });

    const saved = await planPut(first.agent, first.token, first.ref, 'sample', {
      stepId: 'keep-original',
      done: true,
    });
    expect(saved.status).toBe(200);
    expect(saved.headers['cache-control']).toBe('no-store');
    expect(saved.headers['x-psc-session-ref']).toBe(first.ref);
    expect(saved.body).toEqual({ done: ['keep-original'], notDone: [], activity: [] });

    expect((await planRead(first.agent, 'sample')).body).toEqual({
      done: ['keep-original'],
      notDone: [],
      activity: [],
    });
    expect((await planRead(first.agent, documentSubject)).body).toEqual({
      done: [],
      notDone: [],
      activity: [],
    });
    expect((await planRead(second.agent, 'sample')).body).toEqual({
      done: [],
      notDone: [],
      activity: [],
    });

    const cleared = await planPut(first.agent, first.token, first.ref, 'sample', {
      stepId: 'keep-original',
      done: false,
    });
    expect(cleared.status).toBe(200);
    expect(cleared.body).toEqual({
      done: [],
      notDone: ['keep-original'],
      activity: [],
    });
  });

  it('returns one shape of 404 for every invalid subject and 400 for every invalid step or body', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'plan-progress-invalid@example.test');
    const documentSubject = `doc_${'b'.repeat(22)}`;
    const invalidSubjects = [
      '',
      'Sample',
      'sample2',
      'nope',
      `doc_${'a'.repeat(21)}`,
      `doc_${'a'.repeat(23)}`,
      `doc_${'!'.repeat(22)}`,
    ];

    for (const subject of invalidSubjects) {
      const read = await planRead(agent, subject);
      expect(read.status).toBe(404);
      expect(read.headers['cache-control']).toBe('no-store');
      expect(read.body).toEqual({ error: 'not-found' });

      const write = await planPut(agent, token, ref, subject, {
        stepId: 'keep-original',
        done: true,
      });
      expect(write.status).toBe(404);
      expect(write.headers['cache-control']).toBe('no-store');
      expect(write.body).toEqual({ error: 'not-found' });
    }
    expect((await planRead(agent, 'sample')).body).toEqual({
      done: [],
      notDone: [],
      activity: [],
    });

    const validDocument = await planPut(agent, token, ref, documentSubject, {
      stepId: 'find-case-number',
      done: true,
    });
    expect(validDocument.status).toBe(200);
    expect(validDocument.body).toEqual({
      done: ['find-case-number'],
      notDone: [],
      activity: [],
    });

    const invalidBodies: unknown[] = [
      { stepId: 'made-up', done: true },
      { stepId: 'find-made-up', done: true },
      { stepId: 'keep-original', done: 'true' },
      { stepId: 'keep-original', done: 1 },
      { stepId: 'keep-original' },
      { done: true },
      { stepId: 'keep-original', done: true, note: 'free text' },
      {
        stepId: 'keep-original',
        done: true,
        resume: { walkthrough: 'employment-notice', step: 1, documentId: 'fictional-notice-001' },
      },
      {},
      [],
    ];
    for (const body of invalidBodies) {
      const response = await planPut(agent, token, ref, 'sample', body);
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'invalid-request' });
    }

    expect((await planRead(agent, 'sample')).body).toEqual({
      done: [],
      notDone: [],
      activity: [],
    });
    expect((await planRead(agent, documentSubject)).body).toEqual({
      done: ['find-case-number'],
      notDone: [],
      activity: [],
    });
  });

  it('refuses a twenty-first plan subject with limit-reached without writing it', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'plan-progress-limit@example.test');
    const subject = (index: number): string => `doc_${index.toString(36).padStart(22, 'c')}`;

    for (let index = 0; index < 20; index += 1) {
      const response = await planPut(agent, token, ref, subject(index), {
        stepId: 'keep-original',
        done: true,
      });
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        done: ['keep-original'],
        notDone: [],
        activity: [],
      });
    }

    const refused = await planPut(agent, token, ref, subject(20), {
      stepId: 'keep-original',
      done: true,
    });
    expect(refused.status).toBe(400);
    expect(refused.body).toEqual({ error: 'limit-reached' });
    expect((await planRead(agent, subject(20))).body).toEqual({
      done: [],
      notDone: [],
      activity: [],
    });

    const clearNonExistent = await planPut(agent, token, ref, subject(20), {
      stepId: 'keep-original',
      done: false,
    });
    // A remembered not-done correction is a stored subject, so it cannot create
    // the twenty-first subject either. This replaces the old delete-on-false
    // no-op that could not preserve the person's correction.
    expect(clearNonExistent.status).toBe(400);
    expect(clearNonExistent.body).toEqual({ error: 'limit-reached' });

    const existingSubject = await planPut(agent, token, ref, subject(0), {
      stepId: 'court-records',
      done: true,
    });
    expect(existingSubject.status).toBe(200);
    expect(existingSubject.body).toEqual({
      done: ['keep-original', 'court-records'],
      notDone: [],
      activity: [],
    });

    const otherAccount = await registerAndLogin(h, 'plan-progress-limit-other@example.test');
    const otherWrite = await planPut(otherAccount.agent, otherAccount.token, otherAccount.ref, subject(20), {
      stepId: 'keep-original',
      done: true,
    });
    expect(otherWrite.status).toBe(200);
  });

  it('reports only activity-capable plan steps and never outside activities', async () => {
    const employmentSubject = `doc_${'e'.repeat(22)}`;
    const courtSubject = `doc_${'f'.repeat(22)}`;
    const h = harness({
      activity: activityFacts({
        reviewComplete: (_ownerId, documentId) =>
          documentId === employmentSubject || documentId === courtSubject,
        openedEmploymentDocument: (_ownerId, documentId) => documentId === employmentSubject,
        draftApproved: () => true,
        resourceSaved: () => true,
      }),
    });
    const { agent, id } = await registerAndLogin(h, 'plan-progress-activity@example.test');

    // check-details is never inferred for the fictional sample.
    expect((await planRead(agent, 'sample')).body).toEqual({
      done: [],
      notDone: [],
      activity: ['prepare-reply', 'save-resource'],
    });

    expect((await planRead(agent, employmentSubject)).body).toEqual({
      done: [],
      notDone: [],
      activity: ['check-details', 'prepare-reply', 'save-resource'],
    });

    // A reviewed court notice does not make the employment reply prepared.
    expect((await planRead(agent, courtSubject)).body).toEqual({
      done: [],
      notDone: [],
      activity: ['check-details', 'save-resource'],
    });

    // Outside activities are never listed by activity.
    const all = [
      ...(await planRead(agent, 'sample')).body.activity,
      ...(await planRead(agent, employmentSubject)).body.activity,
      ...(await planRead(agent, courtSubject)).body.activity,
    ];
    expect(all).not.toContain('send-reply');
    expect(all).not.toContain('attend-court');

    // Derived activity never writes a plan tick or correction row.
    expect(
      h.auth.accountStore.db
        .prepare('SELECT COUNT(*) AS n FROM dashboard_plan_progress WHERE owner_id = ?')
        .get(id),
    ).toEqual({ n: 0 });
  });

  it('remembers an explicit not-done correction so it beats activity and returns the same three lists', async () => {
    const employmentSubject = `doc_${'g'.repeat(22)}`;
    const h = harness({
      activity: activityFacts({
        reviewComplete: (_ownerId, documentId) => documentId === employmentSubject,
        openedEmploymentDocument: (_ownerId, documentId) => documentId === employmentSubject,
        draftApproved: () => true,
        resourceSaved: () => true,
      }),
    });
    const { agent, token, ref } = await registerAndLogin(
      h,
      'plan-progress-activity-correction@example.test',
    );

    const correctedResource = await planPut(agent, token, ref, employmentSubject, {
      stepId: 'save-resource',
      done: false,
    });
    expect(correctedResource.status).toBe(200);
    expect(correctedResource.body).toEqual({
      done: [],
      notDone: ['save-resource'],
      activity: ['check-details', 'prepare-reply'],
    });

    const correctedReply = await planPut(agent, token, ref, employmentSubject, {
      stepId: 'prepare-reply',
      done: false,
    });
    expect(correctedReply.body).toEqual({
      done: [],
      notDone: ['prepare-reply', 'save-resource'],
      activity: ['check-details'],
    });

    const correctedDetails = await planPut(agent, token, ref, employmentSubject, {
      stepId: 'check-details',
      done: false,
    });
    expect(correctedDetails.body).toEqual({
      done: [],
      notDone: ['check-details', 'prepare-reply', 'save-resource'],
      activity: [],
    });

    // Ticking the reply again overrides only its own correction.
    const reticked = await planPut(agent, token, ref, employmentSubject, {
      stepId: 'prepare-reply',
      done: true,
    });
    expect(reticked.body).toEqual({
      done: ['prepare-reply'],
      notDone: ['check-details', 'save-resource'],
      activity: ['prepare-reply'],
    });

    expect((await planRead(agent, employmentSubject)).body).toEqual(reticked.body);
  });

  it('applies the existing progress protections to plan reads and writes', async () => {
    const h = harness();
    const { agent, token, ref, id } = await registerAndLogin(h, 'plan-progress-guards@example.test');
    const anonymous = request.agent(h.app);
    const validBody = { stepId: 'keep-original', done: true };

    expect((await planRead(anonymous, 'sample')).status).toBe(401);
    expect((await planPut(anonymous, token, ref, 'sample', validBody)).status).toBe(401);

    const foreignHost = await planRead(agent, 'sample').set('Host', '192.0.2.10:3001');
    expect(foreignHost.status).toBe(403);

    const foreignOrigin = await agent
      .put('/api/progress/plan/sample')
      .set('Host', HOST)
      .set('Origin', 'http://evil.example')
      .set('x-csrf-token', token)
      .set('X-PSC-Session-Ref', ref)
      .send(validBody);
    expect(foreignOrigin.status).toBe(403);

    const missingCsrf = await agent
      .put('/api/progress/plan/sample')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('X-PSC-Session-Ref', ref)
      .send(validBody);
    expect(missingCsrf.status).toBe(403);

    const wrongMedia = await agent
      .put('/api/progress/plan/sample')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token)
      .set('X-PSC-Session-Ref', ref)
      .set('Content-Type', 'text/plain')
      .send('{"stepId":"keep-original","done":true}');
    expect(wrongMedia.status).toBe(415);
    expect(wrongMedia.body).toEqual({ error: 'unsupported-media-type' });

    const prefixMedia = await agent
      .put('/api/progress/plan/sample')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token)
      .set('X-PSC-Session-Ref', ref)
      .set('Content-Type', 'application/json-patch+json')
      .send('{"stepId":"keep-original","done":true}');
    expect(prefixMedia.status).toBe(415);
    expect(prefixMedia.body).toEqual({ error: 'unsupported-media-type' });

    const oversized = await planPut(agent, token, ref, 'sample', {
      stepId: 'keep-original',
      done: true,
      padding: 'x'.repeat(2048),
    });
    expect(oversized.status).toBe(413);
    expect(oversized.body).toEqual({ error: 'request-too-large' });

    const staleOversized = await planPut(agent, token, `${ref}-stale`, 'sample', {
      stepId: 'keep-original',
      done: true,
      padding: 'x'.repeat(2048),
    });
    expect(staleOversized.status).toBe(413);
    expect(staleOversized.body).toEqual({ error: 'request-too-large' });

    const missingRef = await agent
      .put('/api/progress/plan/sample')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token)
      .send(validBody);
    expect(missingRef.status).toBe(409);
    expect(missingRef.body).toEqual({ error: 'account-changed' });

    const staleRef = await planPut(agent, token, `${ref}-stale`, 'sample', validBody);
    expect(staleRef.status).toBe(409);
    expect(staleRef.body).toEqual({ error: 'account-changed' });

    expect((await planRead(agent, 'sample')).body).toEqual({
      done: [],
      notDone: [],
      activity: [],
    });

    h.auth.accountStore.disable(id);
    expect((await planRead(agent, 'sample')).status).toBe(401);
    expect((await planPut(agent, token, ref, 'sample', validBody)).status).toBe(401);
  });

  it('fails closed without writing when a stored plan step id is tampered', async () => {
    const h = harness();
    const { agent, token, ref, id } = await registerAndLogin(h, 'plan-progress-tamper@example.test');
    expect(
      (
        await planPut(agent, token, ref, 'sample', {
          stepId: 'keep-original',
          done: true,
        })
      ).status,
    ).toBe(200);

    h.auth.accountStore.db
      .prepare("UPDATE dashboard_plan_progress SET step_id = 'invented-step' WHERE owner_id = ?")
      .run(id);

    expect((await planRead(agent, 'sample')).status).toBe(503);
    const write = await planPut(agent, token, ref, 'sample', {
      stepId: 'court-records',
      done: true,
    });
    expect(write.status).toBe(503);
    expect(write.body).toEqual({ error: 'unavailable' });
    const stored = h.auth.accountStore.db
      .prepare('SELECT step_id FROM dashboard_plan_progress WHERE owner_id = ? ORDER BY step_id')
      .all(id);
    expect(stored).toEqual([{ step_id: 'invented-step' }]);
  });

  it('rejects unsupported plan methods with 405 and an Allow header', async () => {
    const h = harness();
    const { agent, token } = await registerAndLogin(h, 'plan-progress-methods@example.test');

    for (const method of ['post', 'delete', 'patch'] as const) {
      const response = await agent[method]('/api/progress/plan/sample')
        .set('Host', HOST)
        .set('Origin', ORIGIN)
        .set('x-csrf-token', token)
        .send({ stepId: 'keep-original', done: true });
      expect(response.status).toBe(405);
      expect(response.headers.allow).toBe('GET, PUT');
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.body).toEqual({ error: 'method-not-allowed' });
    }
  });

  it('keeps case and trailing-slash plan variants behind auth and the session binding before parsing', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'plan-progress-parser@example.test');
    const anonymous = request.agent(h.app);

    const unsigned = await anonymous
      .put('/API/PROGRESS/PLAN/SAMPLE/')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'application/json')
      .send('{"stepId":');
    expect(unsigned.status).toBe(401);
    expect(unsigned.body).toEqual({ error: 'unauthenticated' });

    const setPlanStep = vi.spyOn(h.store, 'setPlanStep');
    const readPlan = vi.spyOn(h.store, 'readPlan');
    const stale = await agent
      .put('/API/PROGRESS/PLAN/SAMPLE/')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token)
      .set('X-PSC-Session-Ref', `${ref}-stale`)
      .set('Content-Type', 'application/json')
      .send('{"stepId":');
    expect(stale.status).toBe(409);
    expect(stale.body).toEqual({ error: 'account-changed' });
    expect(setPlanStep).not.toHaveBeenCalled();
    expect(readPlan).not.toHaveBeenCalled();
  });
});
