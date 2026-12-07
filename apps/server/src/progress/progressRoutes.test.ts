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

function harness(): Harness {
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
    progress: { router: createProgressRouter({ auth, store }) },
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

function statesOf(body: unknown): Record<string, string> {
  const steps = (body as { progress: { steps: Array<{ stepId: string; state: string }> } }).progress.steps;
  return Object.fromEntries(steps.map((step) => [step.stepId, step.state]));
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
      PROGRESS_STEP_IDS.map((stepId) => ({ stepId, state: 'not-started' })),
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
