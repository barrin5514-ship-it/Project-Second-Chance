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

function getDraft(agent: ReturnType<typeof request.agent>) {
  return agent.get('/api/drafts/employment-notice').set('Host', HOST).set('Origin', ORIGIN);
}

function putDraft(
  agent: ReturnType<typeof request.agent>,
  token: string,
  ref: string,
  body: unknown,
) {
  return agent
    .put('/api/drafts/employment-notice')
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .set('X-PSC-Session-Ref', ref)
    .send(body as object);
}

function approve(
  agent: ReturnType<typeof request.agent>,
  token: string,
  ref: string,
  body: unknown,
) {
  return agent
    .post('/api/drafts/employment-notice/approval')
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .set('X-PSC-Session-Ref', ref)
    .send(body as object);
}

function deleteDraft(agent: ReturnType<typeof request.agent>, token: string, ref: string) {
  return agent
    .delete('/api/drafts/employment-notice')
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .set('X-PSC-Session-Ref', ref);
}

function withdrawApproval(agent: ReturnType<typeof request.agent>, token: string, ref: string) {
  return agent
    .delete('/api/drafts/employment-notice/approval')
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .set('X-PSC-Session-Ref', ref);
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
          .send({ version: 1, revision: 0 })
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
    const { agent, token, ref } = await registerAndLogin(h, 'draft-save@example.test');

    const empty = await getDraft(agent);
    expect(empty.status).toBe(200);
    expect(empty.headers['cache-control']).toBe('no-store');
    expect(typeof empty.headers['x-psc-session-ref']).toBe('string');
    expect(empty.body).toEqual({ draft: null });

    const saved = await putDraft(agent, token, ref, {
      text: 'Dear Example Widgets Co. (fictional), I am writing about the notice I received.',
      expectedVersion: null,
    });
    expect(saved.status).toBe(200);
    expect(saved.headers['x-psc-session-ref']).toBe(ref);
    expect(saved.body.draft).toMatchObject({
      text: 'Dear Example Widgets Co. (fictional), I am writing about the notice I received.',
      version: 1,
      approval: { approved: false, approvedAt: null },
    });
    expect(Number.isSafeInteger(saved.body.draft.approval.revision)).toBe(true);
    expect(saved.body.draft.approval.revision).toBeGreaterThanOrEqual(0);
    expect(typeof saved.body.draft.updatedAt).toBe('string');

    const reloaded = await getDraft(agent);
    expect(reloaded.body.draft).toEqual(saved.body.draft);

    const updated = await putDraft(agent, token, ref, {
      text: 'A revised fictional response.',
      expectedVersion: 1,
    });
    expect(updated.headers['x-psc-session-ref']).toBe(ref);
    expect(updated.body.draft.version).toBe(2);
    expect(updated.body.draft.text).toBe('A revised fictional response.');
  });

  it('saves only at the expected draft version and rejects stale, missing or premature creations', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'draft-version@example.test');

    const created = await putDraft(agent, token, ref, { text: 'Version one.', expectedVersion: null });
    expect(created.status).toBe(200);
    expect(created.body.draft).toMatchObject({ text: 'Version one.', version: 1 });
    const createdRevision = created.body.draft.approval.revision;

    const premature = await putDraft(agent, token, ref, { text: 'Overwrite.', expectedVersion: null });
    expect(premature.status).toBe(409);
    expect(premature.body).toEqual({ error: 'conflict' });
    expect((await getDraft(agent)).body.draft).toMatchObject({ text: 'Version one.', version: 1 });

    const stale = await putDraft(agent, token, ref, { text: 'Stale overwrite.', expectedVersion: 4 });
    expect(stale.status).toBe(409);
    expect(stale.body).toEqual({ error: 'conflict' });
    expect((await getDraft(agent)).body.draft).toMatchObject({ text: 'Version one.', version: 1 });

    const updated = await putDraft(agent, token, ref, { text: 'Version two.', expectedVersion: 1 });
    expect(updated.status).toBe(200);
    expect(updated.body.draft).toMatchObject({ text: 'Version two.', version: 2 });

    expect((await deleteDraft(agent, token, ref)).status).toBe(204);
    const missing = await putDraft(agent, token, ref, { text: 'Recreate at old version.', expectedVersion: 2 });
    expect(missing.status).toBe(409);
    expect(missing.body).toEqual({ error: 'conflict' });
    expect((await getDraft(agent)).body).toEqual({ draft: null });

    const recreated = await putDraft(agent, token, ref, { text: 'Fresh version one.', expectedVersion: null });
    expect(recreated.status).toBe(200);
    expect(recreated.body.draft).toMatchObject({ text: 'Fresh version one.', version: 1 });
    expect(recreated.body.draft.approval.revision).toBeGreaterThan(createdRevision);
  });

  it('binds approval to the exact saved content and rejects a stale version or revision', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'draft-approve@example.test');

    const saved = await putDraft(agent, token, ref, {
      text: 'Reviewed fictional text.',
      expectedVersion: null,
    });
    const revision = saved.body.draft.approval.revision;

    const wrongRevision = await approve(agent, token, ref, { version: 1, revision: revision + 1 });
    expect(wrongRevision.status).toBe(409);
    expect(wrongRevision.body).toEqual({ error: 'conflict' });
    expect((await getDraft(agent)).body.draft.approval.approved).toBe(false);

    const approved = await approve(agent, token, ref, { version: 1, revision });
    expect(approved.status).toBe(200);
    expect(approved.headers['x-psc-session-ref']).toBe(ref);
    expect(approved.body.draft.approval.approved).toBe(true);
    expect(approved.body.draft.approval.revision).toBe(revision);
    expect(typeof approved.body.draft.approval.approvedAt).toBe('string');

    const changed = await putDraft(agent, token, ref, {
      text: 'Edited after approval.',
      expectedVersion: 1,
    });
    expect(changed.body.draft.version).toBe(2);
    expect(changed.body.draft.approval).toEqual({ approved: false, approvedAt: null, revision });
    const changedRevision = changed.body.draft.approval.revision;

    const stale = await approve(agent, token, ref, { version: 1, revision });
    expect(stale.status).toBe(409);
    expect(stale.body).toEqual({ error: 'conflict' });
    expect((await getDraft(agent)).body.draft.approval.approved).toBe(false);

    const current = await approve(agent, token, ref, { version: 2, revision: changedRevision });
    expect(current.status).toBe(200);
    expect(current.body.draft.approval.approved).toBe(true);
  });

  it('withdraws approval without changing content and reports a missing draft', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'draft-withdraw@example.test');

    const missingReference = await agent
      .delete('/api/drafts/employment-notice/approval')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token);
    expect(missingReference.status).toBe(409);
    expect(missingReference.body).toEqual({ error: 'account-changed' });

    const noDraft = await withdrawApproval(agent, token, ref);
    expect(noDraft.status).toBe(404);
    expect(noDraft.body).toEqual({ error: 'not-found' });

    const saved = await putDraft(agent, token, ref, {
      text: 'Approved then withdrawn.',
      expectedVersion: null,
    });
    const revision = saved.body.draft.approval.revision;
    expect((await approve(agent, token, ref, { version: 1, revision })).status).toBe(200);
    expect((await getDraft(agent)).body.draft.approval.approved).toBe(true);

    const wrongReference = await agent
      .delete('/api/drafts/employment-notice/approval')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token)
      .set('X-PSC-Session-Ref', `${ref}-other`);
    expect(wrongReference.status).toBe(409);
    expect(wrongReference.body).toEqual({ error: 'account-changed' });
    expect((await getDraft(agent)).body.draft.approval.approved).toBe(true);

    const withdrawn = await withdrawApproval(agent, token, ref);
    expect(withdrawn.status).toBe(200);
    expect(withdrawn.headers['x-psc-session-ref']).toBe(ref);
    expect(withdrawn.body.draft).toMatchObject({
      text: 'Approved then withdrawn.',
      version: 1,
      approval: { approved: false, approvedAt: null, revision: revision + 1 },
    });
    expect((await getDraft(agent)).body.draft.approval).toEqual({
      approved: false,
      approvedAt: null,
      revision: revision + 1,
    });

    const again = await withdrawApproval(agent, token, ref);
    expect(again.status).toBe(200);
    expect(again.body.draft.approval).toEqual({
      approved: false,
      approvedAt: null,
      revision: revision + 2,
    });
    expect(again.body.draft.version).toBe(1);

    expect((await deleteDraft(agent, token, ref)).status).toBe(204);
    expect((await withdrawApproval(agent, token, ref)).status).toBe(404);
  });

  it('rejects an approval that arrives after the withdrawal it was racing', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'draft-race@example.test');

    const saved = await putDraft(agent, token, ref, {
      text: 'Approved, then withdrawn while the approval request was in flight.',
      expectedVersion: null,
    });
    const revision = saved.body.draft.approval.revision;
    expect((await approve(agent, token, ref, { version: 1, revision })).status).toBe(200);

    // The DELETE is processed first; the older POST arrives afterwards.
    const withdrawn = await withdrawApproval(agent, token, ref);
    expect(withdrawn.status).toBe(200);
    expect(withdrawn.body.draft.approval).toEqual({
      approved: false,
      approvedAt: null,
      revision: revision + 1,
    });

    const stale = await approve(agent, token, ref, { version: 1, revision });
    expect(stale.status).toBe(409);
    expect(stale.body).toEqual({ error: 'conflict' });

    const reloaded = await getDraft(agent);
    expect(reloaded.status).toBe(200);
    expect(reloaded.body.draft).toMatchObject({
      version: 1,
      approval: { approved: false, approvedAt: null, revision: revision + 1 },
    });
  });

  it('advances the approval revision when withdrawing an unapproved draft', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'draft-withdraw-unapproved@example.test');
    const saved = await putDraft(agent, token, ref, {
      text: 'Never approved.',
      expectedVersion: null,
    });
    const revision = saved.body.draft.approval.revision;
    expect(saved.body.draft.approval).toEqual({
      approved: false,
      approvedAt: null,
      revision,
    });

    const first = await withdrawApproval(agent, token, ref);
    expect(first.status).toBe(200);
    expect(first.body.draft.approval).toEqual({
      approved: false,
      approvedAt: null,
      revision: revision + 1,
    });

    const second = await withdrawApproval(agent, token, ref);
    expect(second.status).toBe(200);
    expect(second.body.draft.approval).toEqual({
      approved: false,
      approvedAt: null,
      revision: revision + 2,
    });
    expect(second.body.draft.version).toBe(1);
  });

  it('does not let a queued approval for a deleted draft approve its replacement', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'draft-recreate@example.test');

    const old = await putDraft(agent, token, ref, { text: 'Old draft.', expectedVersion: null });
    const oldRevision = old.body.draft.approval.revision;
    expect((await approve(agent, token, ref, { version: 1, revision: oldRevision })).status).toBe(200);
    expect((await deleteDraft(agent, token, ref)).status).toBe(204);

    const recreated = await putDraft(agent, token, ref, {
      text: 'Replacement draft.',
      expectedVersion: null,
    });
    expect(recreated.status).toBe(200);
    expect(recreated.body.draft.version).toBe(1);
    expect(recreated.body.draft.approval.revision).toBeGreaterThan(oldRevision);

    const stale = await approve(agent, token, ref, { version: 1, revision: oldRevision });
    expect(stale.status).toBe(409);
    expect(stale.body).toEqual({ error: 'conflict' });

    const reloaded = await getDraft(agent);
    expect(reloaded.body.draft.approval).toEqual({
      approved: false,
      approvedAt: null,
      revision: recreated.body.draft.approval.revision,
    });
  });

  it('rejects a missing or stale session reference on save, approval and delete before parsing', async () => {
    const h = harness();
    const first = await registerAndLogin(h, 'draft-stale-a@example.test');
    await putDraft(first.agent, first.token, first.ref, {
      text: 'Account A draft.',
      expectedVersion: null,
    });

    const storeRead = vi.spyOn(h.store, 'read');
    const storeSave = vi.spyOn(h.store, 'saveIfVersion');
    const storeApprove = vi.spyOn(h.store, 'approve');
    const storeWithdraw = vi.spyOn(h.store, 'withdrawApproval');
    const storeRemove = vi.spyOn(h.store, 'remove');

    const missing = await first.agent
      .put('/api/drafts/employment-notice')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', first.token)
      .send({ text: 'no reference', expectedVersion: null });
    expect(missing.status).toBe(409);
    expect(missing.body).toEqual({ error: 'account-changed' });

    // A second account signs in on the same browser (same cookie jar).
    const second = await registerAndLogin(h, 'draft-stale-b@example.test');
    const tokenBeforeRelogin = await csrf(first.agent);
    const relogin = await first.agent
      .post('/api/auth/login')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', tokenBeforeRelogin)
      .send({ email: 'draft-stale-b@example.test', password: PASSWORD });
    expect(relogin.status).toBe(200);
    const secondToken = (relogin.body as { csrfToken: string }).csrfToken;
    const secondRef = await sessionReferenceOf(first.agent);
    expect(secondRef).not.toBe(first.ref);
    expect(secondRef).not.toBe(second.ref);

    const staleSave = await first.agent
      .put('/api/drafts/employment-notice')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', secondToken)
      .set('X-PSC-Session-Ref', first.ref)
      .send({ text: 'stale write', expectedVersion: null });
    expect(staleSave.status).toBe(409);
    expect(staleSave.body).toEqual({ error: 'account-changed' });

    const staleApproval = await first.agent
      .post('/api/drafts/employment-notice/approval')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', secondToken)
      .set('X-PSC-Session-Ref', first.ref)
      .send({ version: 1, revision: 0 });
    expect(staleApproval.status).toBe(409);
    expect(staleApproval.body).toEqual({ error: 'account-changed' });

    const staleDelete = await first.agent
      .delete('/api/drafts/employment-notice')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', secondToken)
      .set('X-PSC-Session-Ref', first.ref);
    expect(staleDelete.status).toBe(409);
    expect(staleDelete.body).toEqual({ error: 'account-changed' });

    // The check runs before the JSON body is parsed.
    const malformed = await first.agent
      .put('/api/drafts/employment-notice')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', secondToken)
      .set('X-PSC-Session-Ref', first.ref)
      .set('Content-Type', 'application/json')
      .send('{"text":');
    expect(malformed.status).toBe(409);
    expect(malformed.body).toEqual({ error: 'account-changed' });

    expect(storeRead).not.toHaveBeenCalled();
    expect(storeSave).not.toHaveBeenCalled();
    expect(storeApprove).not.toHaveBeenCalled();
    expect(storeWithdraw).not.toHaveBeenCalled();
    expect(storeRemove).not.toHaveBeenCalled();
    expect((await getDraft(first.agent)).body).toEqual({ draft: null });
  });

  it('deletes only the signed-in account draft and treats another account as empty', async () => {
    const h = harness();
    const first = await registerAndLogin(h, 'draft-first@example.test');
    const second = await registerAndLogin(h, 'draft-second@example.test');

    expect(
      (
        await putDraft(first.agent, first.token, first.ref, {
          text: 'First account draft.',
          expectedVersion: null,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await putDraft(second.agent, second.token, second.ref, {
          text: 'Second account draft.',
          expectedVersion: null,
        })
      ).status,
    ).toBe(200);

    const firstView = await getDraft(first.agent);
    expect(firstView.body.draft.text).toBe('First account draft.');
    const secondView = await getDraft(second.agent);
    expect(secondView.body.draft.text).toBe('Second account draft.');

    const removed = await deleteDraft(first.agent, first.token, first.ref);
    expect(removed.status).toBe(204);
    expect(removed.headers['x-psc-session-ref']).toBe(first.ref);
    expect((await getDraft(first.agent)).body).toEqual({ draft: null });
    expect((await getDraft(second.agent)).body.draft.text).toBe('Second account draft.');

    expect((await deleteDraft(first.agent, first.token, first.ref)).status).toBe(404);
    expect((await deleteDraft(second.agent, second.token, second.ref)).status).toBe(204);
  });

  it('rejects unknown fields, empty or oversized text and invalid approval bodies without writing', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'draft-invalid@example.test');

    const putBodies: unknown[] = [
      {},
      { text: '' },
      { text: 42 },
      { text: 'valid', approved: true },
      { text: 'line one\u0000line two' },
      { text: `bad ${String.fromCharCode(0xd800)} surrogate` },
      { text: 'x'.repeat(MAX_DRAFT_CHARS + 1) },
      { text: '€'.repeat(6000) },
      { text: 'valid' },
      { text: 'valid', expectedVersion: 0 },
      { text: 'valid', expectedVersion: -1 },
      { text: 'valid', expectedVersion: 1.5 },
      { text: 'valid', expectedVersion: '1' },
      { text: 'valid', expectedVersion: true },
      { text: 'valid', expectedVersion: 1, extra: true },
      { text: '', expectedVersion: null },
      { text: 42, expectedVersion: null },
      { text: 'valid', expectedVersion: null, approved: true },
      { text: 'line one\u0000line two', expectedVersion: null },
      { text: `bad ${String.fromCharCode(0xd800)} surrogate`, expectedVersion: null },
      { text: 'x'.repeat(MAX_DRAFT_CHARS + 1), expectedVersion: null },
      { text: '€'.repeat(6000), expectedVersion: null },
      [],
    ];
    for (const body of putBodies) {
      const response = await putDraft(agent, token, ref, body);
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'invalid-request' });
    }
    expect((await getDraft(agent)).body).toEqual({ draft: null });

    const saved = await putDraft(agent, token, ref, { text: 'Valid draft.', expectedVersion: null });
    const revision = saved.body.draft.approval.revision;
    const approvalBodies: unknown[] = [
      {},
      { version: 0, revision: 0 },
      { version: 1.5, revision: 0 },
      { version: '1', revision: 0 },
      { version: 1 },
      { revision: 0 },
      { version: 1, revision: -1 },
      { version: 1, revision: 1.5 },
      { version: 1, revision: '0' },
      { version: 1, revision: null },
      { version: 1, revision: true },
      { version: 1, revision: Number.MAX_SAFE_INTEGER + 1 },
      { version: 1, revision: 0, extra: true },
      [],
    ];
    for (const body of approvalBodies) {
      const response = await approve(agent, token, ref, body);
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'invalid-request' });
    }
    expect((await getDraft(agent)).body.draft.approval).toEqual({
      approved: false,
      approvedAt: null,
      revision,
    });
  });

  it('enforces exact Origin, CSRF, media type and body limits', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'draft-security@example.test');

    const missingCsrf = await agent
      .put('/api/drafts/employment-notice')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .send({ text: 'no csrf', expectedVersion: null });
    expect(missingCsrf.status).toBe(403);

    const missingApprovalCsrf = await agent
      .post('/api/drafts/employment-notice/approval')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .send({ version: 1, revision: 0 });
    expect(missingApprovalCsrf.status).toBe(403);

    const missingDeleteCsrf = await agent
      .delete('/api/drafts/employment-notice')
      .set('Host', HOST)
      .set('Origin', ORIGIN);
    expect(missingDeleteCsrf.status).toBe(403);

    const missingApprovalDeleteCsrf = await agent
      .delete('/api/drafts/employment-notice/approval')
      .set('Host', HOST)
      .set('Origin', ORIGIN);
    expect(missingApprovalDeleteCsrf.status).toBe(403);

    const foreignOrigin = await agent
      .put('/api/drafts/employment-notice')
      .set('Host', HOST)
      .set('Origin', 'http://evil.example')
      .set('x-csrf-token', token)
      .send({ text: 'foreign origin', expectedVersion: null });
    expect(foreignOrigin.status).toBe(403);

    const foreignHost = await getDraft(agent).set('Host', '192.0.2.10:3001');
    expect(foreignHost.status).toBe(403);

    const wrongMedia = await agent
      .put('/api/drafts/employment-notice')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token)
      .set('Content-Type', 'text/plain')
      .send('{"text":"plain","expectedVersion":null}');
    expect(wrongMedia.status).toBe(415);

    const prefixMedia = await agent
      .put('/api/drafts/employment-notice')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token)
      .set('Content-Type', 'application/json-patch+json')
      .send('{"text":"prefix media","expectedVersion":null}');
    expect(prefixMedia.status).toBe(415);
    expect(prefixMedia.body).toEqual({ error: 'unsupported-media-type' });

    const oversized = await putDraft(agent, token, ref, {
      text: 'x',
      expectedVersion: null,
      padding: 'y'.repeat(66_000),
    });
    expect(oversized.status).toBe(413);
    expect(oversized.body).toEqual({ error: 'request-too-large' });

    // The declared-length guard runs before the session label is compared,
    // so an oversized stale request is still a 413 and never reaches a store.
    const staleOversized = await putDraft(agent, token, `${ref}-stale`, {
      text: 'x',
      expectedVersion: null,
      padding: 'y'.repeat(66_000),
    });
    expect(staleOversized.status).toBe(413);
    expect(staleOversized.body).toEqual({ error: 'request-too-large' });

    const oversizedApproval = await approve(agent, token, ref, {
      version: 1,
      revision: 0,
      padding: 'y'.repeat(2_048),
    });
    expect(oversizedApproval.status).toBe(413);

    expect((await getDraft(agent)).body).toEqual({ draft: null });
  });

  it('rejects disabled, deleting and already-deleted accounts', async () => {
    const h = harness();
    const { agent, token, ref, id } = await registerAndLogin(h, 'draft-lifecycle@example.test');
    await putDraft(agent, token, ref, { text: 'Lifecycle draft.', expectedVersion: null });

    expect(h.auth.accountStore.disable(id)).toBe(true);
    expect((await getDraft(agent)).status).toBe(401);
    expect((await putDraft(agent, token, ref, { text: 'disabled', expectedVersion: 1 })).status).toBe(401);

    const deleting = await registerAndLogin(h, 'draft-deleting@example.test');
    const lifecycle = h.lifecycle.beginDeletion({
      ownerId: deleting.id,
      deletionRequestId: 'deletion-test-draft',
      mode: 'immediate',
    });
    expect(lifecycle?.state).toBe('deleting');
    expect((await getDraft(deleting.agent)).status).toBe(401);
    expect(
      (
        await putDraft(deleting.agent, deleting.token, deleting.ref, {
          text: 'deleting',
          expectedVersion: null,
        })
      ).status,
    ).toBe(401);
    expect((await approve(deleting.agent, deleting.token, deleting.ref, { version: 1, revision: 0 })).status).toBe(401);
    expect((await deleteDraft(deleting.agent, deleting.token, deleting.ref)).status).toBe(401);

    h.auth.accountStore.deleteById(deleting.id);
    expect((await getDraft(deleting.agent)).status).toBe(401);
  });

  it('fails closed on tampered stored data and lets the owner discard the row safely', async () => {
    const h = harness();
    const { agent, token, ref, id } = await registerAndLogin(h, 'draft-tamper@example.test');
    await putDraft(agent, token, ref, { text: 'Tamper canary draft.', expectedVersion: null });

    h.auth.accountStore.db
      .prepare(
        "UPDATE employment_notice_drafts SET envelope = X'00' || envelope WHERE owner_id = ?",
      )
      .run(id);

    const read = await getDraft(agent);
    expect(read.status).toBe(503);
    expect(read.body).toEqual({ error: 'unavailable' });

    const write = await putDraft(agent, token, ref, { text: 'replacement', expectedVersion: 1 });
    expect(write.status).toBe(503);
    expect(write.body).toEqual({ error: 'unavailable' });

    const create = await putDraft(agent, token, ref, {
      text: 'recreate',
      expectedVersion: null,
    });
    expect(create.status).toBe(503);
    expect(create.body).toEqual({ error: 'unavailable' });

    const approval = await approve(agent, token, ref, { version: 1, revision: 0 });
    expect(approval.status).toBe(503);

    const withdrawal = await withdrawApproval(agent, token, ref);
    expect(withdrawal.status).toBe(503);
    expect(withdrawal.body).toEqual({ error: 'unavailable' });

    expect((await deleteDraft(agent, token, ref)).status).toBe(204);
    expect((await getDraft(agent)).body).toEqual({ draft: null });
  });

  it('never writes the plaintext draft to logs', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'draft-logs@example.test');
    const spies = [
      vi.spyOn(console, 'log'),
      vi.spyOn(console, 'info'),
      vi.spyOn(console, 'warn'),
      vi.spyOn(console, 'error'),
    ];
    const canary = 'LOG-CANARY-9d2f4b-private-draft';

    expect(
      (
        await putDraft(agent, token, ref, {
          text: `Dear fictional employer, ${canary}.`,
          expectedVersion: null,
        })
      ).status,
    ).toBe(200);
    expect((await getDraft(agent)).status).toBe(200);

    for (const spy of spies) {
      for (const call of spy.mock.calls) {
        expect(JSON.stringify(call)).not.toContain(canary);
      }
    }
  });

  it('has no send, file or export route', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'draft-send@example.test');
    await putDraft(agent, token, ref, { text: 'Do not send this.', expectedVersion: null });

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
    const { agent, token, ref } = await registerAndLogin(h, 'draft-methods@example.test');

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
    expect(get.headers.allow).toBe('POST, DELETE');
  });
});
