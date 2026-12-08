import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, LOCAL_ORIGINS } from '../app';
import { createAccountPurge } from '../account/accountPurge';
import { createAuth, type AuthDependencies } from '../auth/auth';
import { AttemptRegistry } from '../avatar/attemptRegistry';
import { loadPrivateKeys } from '../private/crypto';
import {
  createPrivateStore,
  type PrivateStore,
} from '../private/privateStore';
import { createPrivateRouter } from '../private/privateRoutes';
import {
  DEMO_DOCUMENTS,
  demoDocumentById,
  type DemoDocument,
} from './demoDocumentCatalog';
import { createDemoDocumentStore, DEMO_CASE_LABEL, type DemoDocumentStore } from './demoDocumentStore';
import { createDemoDocumentsRouter } from './demoDocumentRoutes';

const HOST = '127.0.0.1:3001';
const ORIGIN = LOCAL_ORIGINS[0];
const PASSWORD = 'correct horse battery staple';
const SECRET = 'test-only-demo-documents-session-secret-32-bytes';

interface Harness {
  readonly root: string;
  readonly app: Express;
  readonly auth: AuthDependencies;
  readonly store: PrivateStore;
  readonly demoStore: DemoDocumentStore;
}

const open: Harness[] = [];

function harness(options: { available?: () => boolean } = {}): Harness {
  const root = mkdtempSync(join(tmpdir(), 'psc-demo-documents-'));
  const auth = createAuth({ databasePath: join(root, 'auth.sqlite'), sessionSecret: SECRET });
  const keys = loadPrivateKeys(join(root, 'keys'), { allowCreate: true });
  const store = createPrivateStore({
    db: auth.accountStore.db,
    keys,
    dataDir: join(root, 'private'),
  });
  const demoStore = createDemoDocumentStore({ db: auth.accountStore.db, privateStore: store });
  const app = createApp({
    hasApiKey: false,
    readApiKey: () => null,
    fetchImpl: (async () => {
      throw new Error('provider must not be called');
    }) as never,
    registry: new AttemptRegistry({ clock: { now: () => Date.now() }, tokenTtlMs: 60_000 }),
    clock: { now: () => Date.now() },
    auth,
    privateDocuments: { router: createPrivateRouter({ auth, store }) },
    demoDocuments: { router: createDemoDocumentsRouter({ auth, store: demoStore, ...options }) },
  });
  const h = { root, app, auth, store, demoStore };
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

function listDocuments(agent: ReturnType<typeof request.agent>) {
  return agent.get('/api/demo-documents').set('Host', HOST);
}

function openDocument(
  agent: ReturnType<typeof request.agent>,
  id: string,
  token: string,
  ref: string,
) {
  return agent
    .post(`/api/demo-documents/${id}/open`)
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .set('X-PSC-Session-Ref', ref);
}

async function openOk(
  agent: ReturnType<typeof request.agent>,
  id: string,
  token: string,
  ref: string,
): Promise<{ caseId: string; documentId: string }> {
  const response = await openDocument(agent, id, token, ref);
  expect(response.status).toBe(200);
  expect(response.headers['cache-control']).toBe('no-store');
  expect(response.headers['x-psc-session-ref']).toBe(ref);
  return response.body as { caseId: string; documentId: string };
}

async function deleteDocument(
  agent: ReturnType<typeof request.agent>,
  token: string,
  caseId: string,
  documentId: string,
): Promise<void> {
  const response = await agent
    .delete(`/api/cases/${caseId}/documents/${documentId}`)
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .send({ confirm: true });
  expect(response.status).toBe(204);
}

async function deleteCase(
  agent: ReturnType<typeof request.agent>,
  token: string,
  caseId: string,
): Promise<void> {
  const response = await agent
    .delete(`/api/cases/${caseId}`)
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .send({ confirm: true });
  expect(response.status).toBe(204);
}

function firstDocument(): DemoDocument {
  const document = demoDocumentById('demo-pre-adverse-notice');
  expect(document).not.toBeNull();
  return document!;
}

describe('bundled demonstration document API', () => {
  it('says what kind of document each one is, so the screen can word itself correctly', async () => {
    const h = harness();
    const { agent } = await registerAndLogin(h, 'demo-kind@example.test');

    const response = await listDocuments(agent);

    const kinds = Object.fromEntries(
      (response.body as { documents: { id: string; kind: string }[] }).documents.map((d) => [d.id, d.kind]),
    );
    expect(kinds).toEqual({
      'demo-pre-adverse-notice': 'employment-notice',
      'demo-court-hearing-notice': 'court-notice',
      'demo-reentry-appointment-notice': 'appointment-notice',
    });
  });

  it('writes the Spanish titles and summaries with their accents', () => {
    const spanish = DEMO_DOCUMENTS.map((d) => `${d.titleEs} ${d.summaryEs}`).join(' ');

    expect(spanish).toMatch(/acción/);
    expect(spanish).not.toMatch(/\b(accion|numero|extraccion|reintegracion)\b/i);
  });

  it('offers and opens nothing while documents cannot be read', async () => {
    const h = harness({ available: () => false });
    const { agent, token, ref } = await registerAndLogin(h, 'demo-off@example.test');

    const list = await listDocuments(agent);
    const opened = await openDocument(agent, firstDocument().id, token, ref);

    expect(list.status).toBe(200);
    expect(list.body).toEqual({ documents: [] });
    expect(opened.status).toBe(404);
    expect(h.store.listCases(h.auth.accountStore.findByEmail('demo-off@example.test')!.id)).toEqual([]);
  });

  it('lists exactly the fixed catalog metadata for a signed-in account with no-store and session provenance', async () => {
    const h = harness();
    const { agent, ref } = await registerAndLogin(h, 'demo-list@example.test');

    const response = await listDocuments(agent);
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['x-psc-session-ref']).toBe(ref);
    expect(response.body).toEqual({
      documents: DEMO_DOCUMENTS.map((document) => ({
        id: document.id,
        kind: document.kind,
        titleEn: document.titleEn,
        titleEs: document.titleEs,
        summaryEn: document.summaryEn,
        summaryEs: document.summaryEs,
      })),
    });
    for (const document of response.body.documents as Array<Record<string, unknown>>) {
      expect(document).not.toHaveProperty('bytes');
      expect(document).not.toHaveProperty('sha256');
      expect(document).not.toHaveProperty('originalName');
    }
  });

  it('opens a catalog document through the encrypted private store in one reserved demonstration case and is idempotent', async () => {
    const h = harness();
    const { agent, token, ref, id: ownerId } = await registerAndLogin(h, 'demo-open@example.test');
    const catalog = firstDocument();

    const first = await openOk(agent, catalog.id, token, ref);
    const downloaded = await agent
      .get(`/api/cases/${first.caseId}/documents/${first.documentId}/download`)
      .set('Host', HOST);
    expect(downloaded.status).toBe(200);
    expect(Buffer.compare(downloaded.body as Buffer, catalog.bytes)).toBe(0);

    const stored = h.store.getDocument(ownerId, first.caseId, first.documentId);
    expect(stored).not.toBeNull();
    expect(stored!.sha256).toBe(catalog.sha256);
    expect(stored!.originalName).toBe(catalog.originalName);
    expect(h.store.getCase(ownerId, first.caseId)!.label).toBe(DEMO_CASE_LABEL);

    const again = await openOk(agent, catalog.id, token, ref);
    expect(again).toEqual(first);

    const secondCatalog = demoDocumentById('demo-court-hearing-notice')!;
    const second = await openOk(agent, secondCatalog.id, token, ref);
    expect(second.caseId).toBe(first.caseId);
    expect(second.documentId).not.toBe(first.documentId);

    const cases = await agent.get('/api/cases').set('Host', HOST);
    expect(cases.status).toBe(200);
    expect(cases.body.cases).toHaveLength(1);
    expect(cases.body.cases[0].id).toBe(first.caseId);
    const documents = await agent
      .get(`/api/cases/${first.caseId}/documents`)
      .set('Host', HOST);
    expect(documents.status).toBe(200);
    expect(documents.body.documents).toHaveLength(2);
  });

  it('re-creates the demonstration document after deletion, and a new reserved case after the case is deleted', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'demo-recreate@example.test');
    const catalog = firstDocument();

    const first = await openOk(agent, catalog.id, token, ref);
    await deleteDocument(agent, token, first.caseId, first.documentId);
    const afterDocumentDelete = await openOk(agent, catalog.id, token, ref);
    expect(afterDocumentDelete.caseId).toBe(first.caseId);
    expect(afterDocumentDelete.documentId).not.toBe(first.documentId);

    await deleteCase(agent, token, first.caseId);
    const afterCaseDelete = await openOk(agent, catalog.id, token, ref);
    expect(afterCaseDelete.caseId).not.toBe(first.caseId);
    expect(afterCaseDelete.documentId).not.toBe(afterDocumentDelete.documentId);
  });

  it('returns the uniform 404 for an unknown demonstration id and refuses an unauthenticated list', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'demo-unknown@example.test');

    const unknown = await openDocument(agent, 'demo-does-not-exist', token, ref);
    expect(unknown.status).toBe(404);
    expect(unknown.body).toEqual({ error: 'not-found' });

    const anonymous = await listDocuments(request.agent(h.app));
    expect(anonymous.status).toBe(401);
    expect(anonymous.body).toEqual({ error: 'unauthenticated' });

    const foreignHost = await request
      .agent(h.app)
      .get('/api/demo-documents')
      .set('Host', '192.0.2.10:3001');
    expect(foreignHost.status).toBe(403);
  });

  it('requires exact Origin, CSRF and a current session reference for open', async () => {
    const h = harness();
    const first = await registerAndLogin(h, 'demo-security-a@example.test');
    const token = first.token;

    const anonymous = await request
      .agent(h.app)
      .post('/api/demo-documents/demo-pre-adverse-notice/open')
      .set('Host', HOST)
      .set('Origin', ORIGIN);
    expect(anonymous.status).toBe(401);

    const badOrigin = await first.agent
      .post('/api/demo-documents/demo-pre-adverse-notice/open')
      .set('Host', HOST)
      .set('Origin', 'http://evil.example')
      .set('x-csrf-token', token)
      .set('X-PSC-Session-Ref', first.ref);
    expect(badOrigin.status).toBe(403);

    const missingCsrf = await first.agent
      .post('/api/demo-documents/demo-pre-adverse-notice/open')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('X-PSC-Session-Ref', first.ref);
    expect(missingCsrf.status).toBe(403);

    const missingReference = await first.agent
      .post('/api/demo-documents/demo-pre-adverse-notice/open')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token);
    expect(missingReference.status).toBe(409);
    expect(missingReference.body).toEqual({ error: 'account-changed' });

    // A second sign-in in the same browser replaces the session; the first
    // page's reference is stale and must be refused before any store write.
    const reloginToken = await csrf(first.agent);
    const secondRegistration = await first.agent
      .post('/api/auth/register')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', reloginToken)
      .send({ email: 'demo-security-b@example.test', password: PASSWORD });
    expect(secondRegistration.status).toBe(201);
    const login = await first.agent
      .post('/api/auth/login')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', reloginToken)
      .send({ email: 'demo-security-b@example.test', password: PASSWORD });
    expect(login.status).toBe(200);
    const freshToken = (login.body as { csrfToken: string }).csrfToken;
    const freshRef = await sessionReferenceOf(first.agent);

    const staleReference = await first.agent
      .post('/api/demo-documents/demo-pre-adverse-notice/open')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', freshToken)
      .set('X-PSC-Session-Ref', first.ref);
    expect(staleReference.status).toBe(409);
    expect(staleReference.body).toEqual({ error: 'account-changed' });

    const current = await openOk(first.agent, 'demo-pre-adverse-notice', freshToken, freshRef);
    expect(current.caseId).toEqual(expect.any(String));
  });

  it('keeps each account demonstration case isolated', async () => {
    const h = harness();
    const alice = await registerAndLogin(h, 'demo-alice@example.test');
    const bob = await registerAndLogin(h, 'demo-bob@example.test');

    const aliceOpen = await openOk(alice.agent, 'demo-pre-adverse-notice', alice.token, alice.ref);
    const bobOpen = await openOk(bob.agent, 'demo-pre-adverse-notice', bob.token, bob.ref);
    expect(bobOpen.caseId).not.toBe(aliceOpen.caseId);
    expect(bobOpen.documentId).not.toBe(aliceOpen.documentId);
    expect(h.store.getCase(bob.id, aliceOpen.caseId)).toBeNull();

    const bobCases = await bob.agent.get('/api/cases').set('Host', HOST);
    expect(bobCases.body.cases).toHaveLength(1);
    expect(bobCases.body.cases[0].id).toBe(bobOpen.caseId);
  });

  it('respects the existing per-case document limit instead of exceeding it', async () => {
    const h = harness();
    const { agent, token, ref, id: ownerId } = await registerAndLogin(h, 'demo-limit@example.test');
    const first = await openOk(agent, 'demo-pre-adverse-notice', token, ref);

    // The store already enforces 50 documents per case. Fill the reserved case
    // to that bound, then require the next catalog open to fail closed.
    for (let index = 0; index < 49; index += 1) {
      const bytes = Buffer.from(`synthetic filler ${index}`, 'utf8');
      h.store.createDocument(ownerId, first.caseId, {
        originalName: `filler-${index}.pdf`,
        mimeType: 'application/pdf',
        bytes,
        sha256: createHash('sha256').update(bytes).digest('hex'),
      });
    }
    expect(h.store.counts(ownerId, first.caseId).case).toBe(50);

    const refused = await openDocument(agent, 'demo-court-hearing-notice', token, ref);
    expect(refused.status).toBe(400);
    expect(refused.body).toEqual({ error: 'invalid-request' });
    expect(h.store.counts(ownerId, first.caseId).case).toBe(50);
  });

  it('respects the existing per-account case limit instead of creating an extra reserved case', async () => {
    const h = harness();
    const { agent, token, ref, id: ownerId } = await registerAndLogin(h, 'demo-case-limit@example.test');
    for (let index = 0; index < 100; index += 1) {
      h.store.createCase(ownerId, { label: `filler case ${index}`, jurisdiction: null });
    }
    expect(h.store.listCases(ownerId)).toHaveLength(100);

    const refused = await openDocument(agent, 'demo-pre-adverse-notice', token, ref);
    expect(refused.status).toBe(400);
    expect(refused.body).toEqual({ error: 'invalid-request' });
    expect(h.store.listCases(ownerId)).toHaveLength(100);
  });

  it('purges the reserved case, its encrypted documents and its demo mapping with the account', async () => {
    const h = harness();
    const { agent, token, ref, id: ownerId } = await registerAndLogin(h, 'demo-purge@example.test');
    const opened = await openOk(agent, 'demo-pre-adverse-notice', token, ref);

    const purge = createAccountPurge({
      privateStore: h.store,
      demoDocuments: h.demoStore,
      accounts: h.auth.accountStore,
    });
    purge.purgeOwnerData(ownerId);

    expect(h.store.listCases(ownerId)).toHaveLength(0);
    expect(h.store.getDocument(ownerId, opened.caseId, opened.documentId)).toBeNull();
    const rows = h.auth.accountStore.db
      .prepare('SELECT COUNT(*) AS n FROM demo_document_opens WHERE owner_id = ?')
      .get(ownerId) as { n: number };
    expect(rows.n).toBe(0);
    const documents = h.auth.accountStore.db
      .prepare('SELECT COUNT(*) AS n FROM private_documents WHERE owner_id = ?')
      .get(ownerId) as { n: number };
    expect(documents.n).toBe(0);
  });

  it('uses the same 405 + Allow shape for unsupported methods', async () => {
    const h = harness();
    const { agent } = await registerAndLogin(h, 'demo-methods@example.test');

    const put = await agent.put('/api/demo-documents').set('Host', HOST);
    expect(put.status).toBe(405);
    expect(put.headers.allow).toBe('GET');

    const getOpen = await agent
      .get('/api/demo-documents/demo-pre-adverse-notice/open')
      .set('Host', HOST);
    expect(getOpen.status).toBe(405);
    expect(getOpen.headers.allow).toBe('POST');
  });
});
