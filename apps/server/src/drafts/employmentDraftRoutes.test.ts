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
import { loadPrivateKeys } from '../private/crypto';
import {
  createEmploymentDraftStore,
  MAX_DRAFT_CHARS,
  type EmploymentDraftStore,
} from './employmentDraftStore';
import { createEmploymentDraftRouter } from './employmentDraftRoutes';

const HOST = '127.0.0.1:3001';
const ORIGIN = LOCAL_ORIGINS[0];
const PASSWORD = 'correct horse battery staple';
const SECRET = 'test-only-save-resume-session-secret-32-bytes';

interface Harness {
  readonly root: string;
  readonly app: ReturnType<typeof createApp>;
  readonly auth: AuthDependencies;
  readonly store: EmploymentDraftStore;
  readonly lifecycle: ReturnType<typeof createAccountLifecycleStore>;
}

const open: Harness[] = [];

function harness(): Harness {
  const root = mkdtempSync(join(tmpdir(), 'psc-draft-routes-'));
  const auth = createAuth({
    databasePath: join(root, 'auth.sqlite'),
    sessionSecret: SECRET,
  });
  const lifecycle = createAccountLifecycleStore(auth.accountStore.db);
  const store = createEmploymentDraftStore({
    db: auth.accountStore.db,
    keys: loadPrivateKeys(join(root, 'keys'), { allowCreate: true }),
  });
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
    employmentDraft: { router: createEmploymentDraftRouter({ auth, store }) },
  });
  const h = { root, app, auth, store, lifecycle };
  open.push(h);
  return h;
}

afterEach(() => {
  vi.restoreAllMocks();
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

async function registerAndLogin(
  h: Harness,
  email: string,
): Promise<{ agent: ReturnType<typeof request.agent>; token: string; id: string }> {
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
    id: account!.id,
  };
}

function getDraft(agent: ReturnType<typeof request.agent>) {
  return agent.get('/api/drafts/employment-notice').set('Host', HOST).set('Origin', ORIGIN);
}

function putDraft(agent: ReturnType<typeof request.agent>, token: string, body: unknown) {
  return agent
    .put('/api/drafts/employment-notice')
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .send(body as object);
}

function approve(agent: ReturnType<typeof request.agent>, token: string, body: unknown) {
  return agent
    .post('/api/drafts/employment-notice/approval')
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .send(body as object);
}

function deleteDraft(agent: ReturnType<typeof request.agent>, token: string) {
  return agent
    .delete('/api/drafts/employment-notice')
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token);
}

describe('employment notice draft API', () => {
  it('rejects unauthenticated read, save, approval and delete', async () => {
    const h = harness();
    const agent = request.agent(h.app);

    expect((await getDraft(agent)).status).toBe(401);
    expect(
      (
        await agent
          .put('/api/drafts/employment-notice')
          .set('Host', HOST)
          .set('Origin', ORIGIN)
          .send({ text: 'unsigned' })
      ).status,
    ).toBe(401);
    expect(
      (
        await agent
          .post('/api/drafts/employment-notice/approval')
          .set('Host', HOST)
          .set('Origin', ORIGIN)
          .send({ version: 1 })
      ).status,
    ).toBe(401);
    expect(
      (
        await agent
          .delete('/api/drafts/employment-notice')
          .set('Host', HOST)
          .set('Origin', ORIGIN)
      ).status,
    ).toBe(401);
  });

  it('reads null, then saves and reloads the draft with server version and approval state', async () => {
    const h = harness();
    const { agent, token } = await registerAndLogin(h, 'draft-save@example.test');

    const empty = await getDraft(agent);
    expect(empty.status).toBe(200);
    expect(empty.headers['cache-control']).toBe('no-store');
    expect(typeof empty.headers['x-psc-session-ref']).toBe('string');
    expect(empty.body).toEqual({ draft: null });

    const saved = await putDraft(agent, token, {
      text: 'Dear Example Widgets Co. (fictional), I am writing about the notice I received.',
    });
    expect(saved.status).toBe(200);
    expect(saved.body.draft).toMatchObject({
      text: 'Dear Example Widgets Co. (fictional), I am writing about the notice I received.',
      version: 1,
      approval: { approved: false, approvedAt: null },
    });
    expect(typeof saved.body.draft.updatedAt).toBe('string');

    const reloaded = await getDraft(agent);
    expect(reloaded.body.draft).toEqual(saved.body.draft);

    const updated = await putDraft(agent, token, { text: 'A revised fictional response.' });
    expect(updated.body.draft.version).toBe(2);
    expect(updated.body.draft.text).toBe('A revised fictional response.');
  });

  it('binds approval to the exact saved content and rejects a stale version', async () => {
    const h = harness();
    const { agent, token } = await registerAndLogin(h, 'draft-approve@example.test');

    await putDraft(agent, token, { text: 'Reviewed fictional text.' });
    const approved = await approve(agent, token, { version: 1 });
    expect(approved.status).toBe(200);
    expect(approved.body.draft.approval.approved).toBe(true);
    expect(typeof approved.body.draft.approval.approvedAt).toBe('string');

    const changed = await putDraft(agent, token, { text: 'Edited after approval.' });
    expect(changed.body.draft.version).toBe(2);
    expect(changed.body.draft.approval).toEqual({ approved: false, approvedAt: null });

    const stale = await approve(agent, token, { version: 1 });
    expect(stale.status).toBe(409);
    expect(stale.body).toEqual({ error: 'conflict' });
    expect((await getDraft(agent)).body.draft.approval.approved).toBe(false);

    const current = await approve(agent, token, { version: 2 });
    expect(current.status).toBe(200);
    expect(current.body.draft.approval.approved).toBe(true);
  });

  it('deletes only the signed-in account draft and treats another account as empty', async () => {
    const h = harness();
    const first = await registerAndLogin(h, 'draft-first@example.test');
    const second = await registerAndLogin(h, 'draft-second@example.test');

    expect((await putDraft(first.agent, first.token, { text: 'First account draft.' })).status).toBe(200);
    expect((await putDraft(second.agent, second.token, { text: 'Second account draft.' })).status).toBe(200);

    const firstView = await getDraft(first.agent);
    expect(firstView.body.draft.text).toBe('First account draft.');
    const secondView = await getDraft(second.agent);
    expect(secondView.body.draft.text).toBe('Second account draft.');

    expect((await deleteDraft(first.agent, first.token)).status).toBe(204);
    expect((await getDraft(first.agent)).body).toEqual({ draft: null });
    expect((await getDraft(second.agent)).body.draft.text).toBe('Second account draft.');

    expect((await deleteDraft(first.agent, first.token)).status).toBe(404);
    expect((await deleteDraft(second.agent, second.token)).status).toBe(204);
  });

  it('rejects unknown fields, empty or oversized text and invalid approval bodies without writing', async () => {
    const h = harness();
    const { agent, token } = await registerAndLogin(h, 'draft-invalid@example.test');

    const putBodies: unknown[] = [
      {},
      { text: '' },
      { text: 42 },
      { text: 'valid', approved: true },
      { text: 'line one\u0000line two' },
      { text: `bad ${String.fromCharCode(0xd800)} surrogate` },
      { text: 'x'.repeat(MAX_DRAFT_CHARS + 1) },
      { text: '€'.repeat(6000) },
      [],
    ];
    for (const body of putBodies) {
      const response = await putDraft(agent, token, body);
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'invalid-request' });
    }
    expect((await getDraft(agent)).body).toEqual({ draft: null });

    await putDraft(agent, token, { text: 'Valid draft.' });
    const approvalBodies: unknown[] = [
      {},
      { version: 0 },
      { version: 1.5 },
      { version: '1' },
      { version: 1, extra: true },
      [],
    ];
    for (const body of approvalBodies) {
      const response = await approve(agent, token, body);
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'invalid-request' });
    }
    expect((await getDraft(agent)).body.draft.approval.approved).toBe(false);
  });

  it('enforces exact Origin, CSRF, media type and body limits', async () => {
    const h = harness();
    const { agent, token } = await registerAndLogin(h, 'draft-security@example.test');

    const missingCsrf = await agent
      .put('/api/drafts/employment-notice')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .send({ text: 'no csrf' });
    expect(missingCsrf.status).toBe(403);

    const missingApprovalCsrf = await agent
      .post('/api/drafts/employment-notice/approval')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .send({ version: 1 });
    expect(missingApprovalCsrf.status).toBe(403);

    const missingDeleteCsrf = await agent
      .delete('/api/drafts/employment-notice')
      .set('Host', HOST)
      .set('Origin', ORIGIN);
    expect(missingDeleteCsrf.status).toBe(403);

    const foreignOrigin = await agent
      .put('/api/drafts/employment-notice')
      .set('Host', HOST)
      .set('Origin', 'http://evil.example')
      .set('x-csrf-token', token)
      .send({ text: 'foreign origin' });
    expect(foreignOrigin.status).toBe(403);

    const foreignHost = await getDraft(agent).set('Host', '192.0.2.10:3001');
    expect(foreignHost.status).toBe(403);

    const wrongMedia = await agent
      .put('/api/drafts/employment-notice')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token)
      .set('Content-Type', 'text/plain')
      .send('{"text":"plain"}');
    expect(wrongMedia.status).toBe(415);

    const prefixMedia = await agent
      .put('/api/drafts/employment-notice')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token)
      .set('Content-Type', 'application/json-patch+json')
      .send('{"text":"prefix media"}');
    expect(prefixMedia.status).toBe(415);
    expect(prefixMedia.body).toEqual({ error: 'unsupported-media-type' });

    const oversized = await putDraft(agent, token, {
      text: 'x',
      padding: 'y'.repeat(66_000),
    });
    expect(oversized.status).toBe(413);
    expect(oversized.body).toEqual({ error: 'request-too-large' });

    const oversizedApproval = await approve(agent, token, {
      version: 1,
      padding: 'y'.repeat(2_048),
    });
    expect(oversizedApproval.status).toBe(413);

    expect((await getDraft(agent)).body).toEqual({ draft: null });
  });

  it('rejects disabled, deleting and already-deleted accounts', async () => {
    const h = harness();
    const { agent, token, id } = await registerAndLogin(h, 'draft-lifecycle@example.test');
    await putDraft(agent, token, { text: 'Lifecycle draft.' });

    expect(h.auth.accountStore.disable(id)).toBe(true);
    expect((await getDraft(agent)).status).toBe(401);
    expect((await putDraft(agent, token, { text: 'disabled' })).status).toBe(401);

    const deleting = await registerAndLogin(h, 'draft-deleting@example.test');
    const lifecycle = h.lifecycle.beginDeletion({
      ownerId: deleting.id,
      deletionRequestId: 'deletion-test-draft',
      mode: 'immediate',
    });
    expect(lifecycle?.state).toBe('deleting');
    expect((await getDraft(deleting.agent)).status).toBe(401);
    expect((await putDraft(deleting.agent, deleting.token, { text: 'deleting' })).status).toBe(401);
    expect((await approve(deleting.agent, deleting.token, { version: 1 })).status).toBe(401);
    expect((await deleteDraft(deleting.agent, deleting.token)).status).toBe(401);

    h.auth.accountStore.deleteById(deleting.id);
    expect((await getDraft(deleting.agent)).status).toBe(401);
  });

  it('fails closed on tampered stored data and lets the owner discard the row safely', async () => {
    const h = harness();
    const { agent, token, id } = await registerAndLogin(h, 'draft-tamper@example.test');
    await putDraft(agent, token, { text: 'Tamper canary draft.' });

    h.auth.accountStore.db
      .prepare(
        "UPDATE employment_notice_drafts SET envelope = X'00' || envelope WHERE owner_id = ?",
      )
      .run(id);

    const read = await getDraft(agent);
    expect(read.status).toBe(503);
    expect(read.body).toEqual({ error: 'unavailable' });

    const write = await putDraft(agent, token, { text: 'replacement' });
    expect(write.status).toBe(503);
    expect(write.body).toEqual({ error: 'unavailable' });

    const approval = await approve(agent, token, { version: 1 });
    expect(approval.status).toBe(503);

    expect((await deleteDraft(agent, token)).status).toBe(204);
    expect((await getDraft(agent)).body).toEqual({ draft: null });
  });

  it('never writes the plaintext draft to logs', async () => {
    const h = harness();
    const { agent, token } = await registerAndLogin(h, 'draft-logs@example.test');
    const spies = [
      vi.spyOn(console, 'log'),
      vi.spyOn(console, 'info'),
      vi.spyOn(console, 'warn'),
      vi.spyOn(console, 'error'),
    ];
    const canary = 'LOG-CANARY-9d2f4b-private-draft';

    expect((await putDraft(agent, token, { text: `Dear fictional employer, ${canary}.` })).status).toBe(200);
    expect((await getDraft(agent)).status).toBe(200);

    for (const spy of spies) {
      for (const call of spy.mock.calls) {
        expect(JSON.stringify(call)).not.toContain(canary);
      }
    }
  });

  it('has no send, file or export route', async () => {
    const h = harness();
    const { agent, token } = await registerAndLogin(h, 'draft-send@example.test');
    await putDraft(agent, token, { text: 'Do not send this.' });

    for (const path of [
      '/api/drafts/employment-notice/send',
      '/api/drafts/employment-notice/file',
      '/api/drafts/employment-notice/export',
    ]) {
      const response = await agent
        .post(path)
        .set('Host', HOST)
        .set('Origin', ORIGIN)
        .set('x-csrf-token', token)
        .send({});
      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: 'not-found' });
    }
  });

  it('rejects unsupported methods with 405 and an Allow header', async () => {
    const h = harness();
    const { agent, token } = await registerAndLogin(h, 'draft-methods@example.test');

    const post = await agent
      .post('/api/drafts/employment-notice')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token)
      .send({});
    expect(post.status).toBe(405);
    expect(post.headers.allow).toBe('GET, PUT, DELETE');
    expect(post.body).toEqual({ error: 'method-not-allowed' });

    const get = await agent
      .get('/api/drafts/employment-notice/approval')
      .set('Host', HOST)
      .set('Origin', ORIGIN);
    expect(get.status).toBe(405);
    expect(get.headers.allow).toBe('POST');
  });
});
