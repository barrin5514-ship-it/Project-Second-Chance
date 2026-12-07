import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, LOCAL_ORIGINS } from '../app';
import { createAuth, type AuthDependencies } from '../auth/auth';
import { AttemptRegistry } from '../avatar/attemptRegistry';
import { loadPrivateKeys } from '../private/crypto';
import { migrateExtractionSchema } from '../private/extractionMigration';
import { extractPdf, type ChildOutcome } from '../private/extractionCore.mjs';
import type { EngineOutcome, EngineState } from '../private/extractionEngine';
import {
  createExtractionStore,
  type ExtractionStore,
} from '../private/extractionStore';
import { createExtractionReviewStore } from '../private/extractionReviewStore';
import { createManualAssertionStore } from '../private/manualAssertionStore';
import { createPrivateRouter } from '../private/privateRoutes';
import { createPrivateStore, type PrivateStore } from '../private/privateStore';
import {
  createExtractionAbortRegistry,
  createExtractionRouter,
  type ExtractionAbortRegistry,
} from '../private/extractionRoutes';
import { helveticaDoc } from '../private/testFixtures/extractionFixtures';
import { DEMO_DOCUMENTS, demoDocumentById } from './demoDocumentCatalog';
import { createDemoDocumentStore, type DemoDocumentStore } from './demoDocumentStore';
import { createDemoDocumentsRouter } from './demoDocumentRoutes';

const HOST = '127.0.0.1:3001';
const ORIGIN = LOCAL_ORIGINS[0];
const PASSWORD = 'correct horse battery staple';
const SECRET = 'test-only-demo-extraction-gate-session-secret-32-bytes';

type EngineInput = { bytes: Buffer; documentSha256: string; signal?: AbortSignal };

interface FakeEngine {
  calls: EngineInput[];
  outcome: ChildOutcome | null;
  extractDocument(input: EngineInput): Promise<EngineOutcome>;
  state(): EngineState;
}

interface Harness {
  readonly root: string;
  readonly app: Express;
  readonly auth: AuthDependencies;
  readonly store: PrivateStore;
  readonly demoStore: DemoDocumentStore;
  readonly extractionStore: ExtractionStore;
  readonly registry: ExtractionAbortRegistry;
  readonly engine: FakeEngine;
}

const open: Harness[] = [];

async function harness(options: { enabled?: boolean } = {}): Promise<Harness> {
  const root = mkdtempSync(join(tmpdir(), 'psc-demo-extraction-gate-'));
  const auth = createAuth({ databasePath: join(root, 'auth.sqlite'), sessionSecret: SECRET });
  const keys = loadPrivateKeys(join(root, 'keys'), { allowCreate: true });
  const store = createPrivateStore({
    db: auth.accountStore.db,
    keys,
    dataDir: join(root, 'private'),
  });
  migrateExtractionSchema(auth.accountStore.db);
  const extractionStore = createExtractionStore({
    db: auth.accountStore.db,
    keys,
    privateStore: store,
  });
  const reviewStore = createExtractionReviewStore({
    db: auth.accountStore.db,
    keys,
    privateStore: store,
    extractionStore,
  });
  const manualAssertions = createManualAssertionStore({
    db: auth.accountStore.db,
    keys,
    privateStore: store,
  });
  const registry = createExtractionAbortRegistry();
  const demoStore = createDemoDocumentStore({ db: auth.accountStore.db, privateStore: store });
  const engine: FakeEngine = {
    calls: [],
    outcome: null,
    async extractDocument(input: EngineInput): Promise<EngineOutcome> {
      engine.calls.push(input);
      if (engine.outcome === null) throw new Error('fake engine outcome not configured');
      return engine.outcome as unknown as EngineOutcome;
    },
    state: () => ({ degraded: false, inFlight: false, settleCalls: 0, lateEvents: 0 }),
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
    privateDocuments: {
      router: createPrivateRouter({ auth, store, pdfValidationTimeoutMs: 30_000 }),
    },
    demoDocuments: { router: createDemoDocumentsRouter({ auth, store: demoStore }) },
    extraction: {
      router: createExtractionRouter({
        auth,
        store,
        extractionStore,
        reviewStore,
        manualAssertions,
        engine,
        registry,
        enabled: options.enabled ?? true,
        platform: 'win32',
        extractionAllowed: (sha256) => DEMO_DOCUMENTS.some((document) => document.sha256 === sha256),
      }),
    },
  });
  const h = { root, app, auth, store, demoStore, extractionStore, registry, engine };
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
  return me.headers['x-psc-session-ref'] as string;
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

async function openCatalog(
  agent: ReturnType<typeof request.agent>,
  token: string,
  ref: string,
): Promise<{ caseId: string; documentId: string }> {
  const response = await agent
    .post('/api/demo-documents/demo-pre-adverse-notice/open')
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .set('X-PSC-Session-Ref', ref);
  expect(response.status).toBe(200);
  return response.body as { caseId: string; documentId: string };
}

async function createCase(
  agent: ReturnType<typeof request.agent>,
  token: string,
): Promise<string> {
  const response = await agent
    .post('/api/cases')
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .send({ label: 'Fictional upload case', jurisdiction: 'Georgia' });
  expect(response.status).toBe(201);
  return (response.body as { case: { id: string } }).case.id;
}

async function uploadPdf(
  agent: ReturnType<typeof request.agent>,
  token: string,
  caseId: string,
  bytes: Buffer,
): Promise<{ id: string; sha256: string }> {
  const response = await agent
    .post(`/api/cases/${caseId}/documents`)
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .attach('file', bytes, 'person-own-upload.pdf');
  expect(response.status).toBe(201);
  return (response.body as { document: { id: string; sha256: string } }).document;
}

function startExtraction(
  agent: ReturnType<typeof request.agent>,
  token: string,
  caseId: string,
  documentId: string,
) {
  return agent
    .post(`/api/cases/${caseId}/documents/${documentId}/extractions`)
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token);
}

function latestExtraction(
  agent: ReturnType<typeof request.agent>,
  caseId: string,
  documentId: string,
) {
  return agent
    .get(`/api/cases/${caseId}/documents/${documentId}/extractions/latest`)
    .set('Host', HOST);
}

async function catalogOutcome(): Promise<ChildOutcome> {
  const document = demoDocumentById('demo-pre-adverse-notice');
  expect(document).not.toBeNull();
  const outcome = await extractPdf(new Uint8Array(document!.bytes));
  expect(outcome.status).toBe('ready');
  return outcome;
}

describe('demonstration-document extraction gate', () => {
  it('extracts the bundled catalog document and refuses a person\'s own upload with the uniform private 404', async () => {
    const h = await harness();
    h.engine.outcome = await catalogOutcome();
    const { agent, token, ref } = await registerAndLogin(h, 'gate-upload@example.test');

    const opened = await openCatalog(agent, token, ref);
    const extracted = await startExtraction(agent, token, opened.caseId, opened.documentId);
    expect(extracted.status).toBe(200);
    expect(extracted.headers['cache-control']).toBe('no-store');
    const extraction = extracted.body.extraction as {
      status: string;
      fields: Array<{ key: string; original: { state: string; text?: string } }>;
    };
    expect(extraction.status).toBe('ready');
    expect(
      extraction.fields.some(
        (field) => field.key === 'organization-name' && field.original.text === 'Northstar Fictional Logistics, Inc.',
      ),
    ).toBe(true);
    expect(h.engine.calls).toHaveLength(1);
    expect(h.engine.calls[0]!.documentSha256).toBe(demoDocumentById('demo-pre-adverse-notice')!.sha256);

    const ownCase = await createCase(agent, token);
    const ownBytes = await helveticaDoc([
      ['Synthetic upload by the signed-in person'],
      ['Date: 2026-08-01'],
    ]);
    const ownDocument = await uploadPdf(agent, token, ownCase, ownBytes);
    expect(ownDocument.sha256).toBe(createHash('sha256').update(ownBytes).digest('hex'));

    const refusedStart = await startExtraction(agent, token, ownCase, ownDocument.id);
    expect(refusedStart.status).toBe(404);
    expect(refusedStart.body).toEqual({ error: 'not-found' });
    const refusedRead = await latestExtraction(agent, ownCase, ownDocument.id);
    expect(refusedRead.status).toBe(404);
    expect(refusedRead.body).toEqual({ error: 'not-found' });
    // Refusal happens before any claim, engine call or persisted extraction.
    expect(h.engine.calls).toHaveLength(1);
    expect(
      h.extractionStore.readLatest({
        ownerId: h.auth.accountStore.findByEmail('gate-upload@example.test')!.id,
        caseId: ownCase,
        documentId: ownDocument.id,
      }),
    ).toBeNull();

    // The upload itself remains stored and readable as before.
    const readDocument = await agent
      .get(`/api/cases/${ownCase}/documents/${ownDocument.id}`)
      .set('Host', HOST);
    expect(readDocument.status).toBe(200);
    expect(readDocument.body.document.sha256).toBe(ownDocument.sha256);

    // Every extraction-derived surface applies the same fail-closed miss.
    const patch = await agent
      .patch(
        `/api/cases/${ownCase}/documents/${ownDocument.id}/extractions/ext_AAAAAAAAAAAAAAAAAAAAAA/fields/f-1-0-10-organization-name`,
      )
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token)
      .send({ action: 'confirm', expectedDataVersion: 1 });
    expect(patch.status).toBe(404);
    expect(patch.body).toEqual({ error: 'not-found' });

    const ack = await agent
      .post(`/api/cases/${ownCase}/documents/${ownDocument.id}/extractions/invalidation/ack`)
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token)
      .send({});
    expect(ack.status).toBe(404);
    expect(ack.body).toEqual({ error: 'not-found' });

    const manualRead = await agent
      .get(`/api/cases/${ownCase}/documents/${ownDocument.id}/manual-assertions`)
      .set('Host', HOST);
    expect(manualRead.status).toBe(404);
    expect(manualRead.body).toEqual({ error: 'not-found' });

    const manualWrite = await agent
      .post(`/api/cases/${ownCase}/documents/${ownDocument.id}/manual-assertions`)
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token)
      .send({ fieldId: 'organization-name', page: 1, value: 'Synthetic correction' });
    expect(manualWrite.status).toBe(404);
    expect(manualWrite.body).toEqual({ error: 'not-found' });

    const context = await agent.get(`/api/cases/${ownCase}/context`).set('Host', HOST);
    expect(context.status).toBe(200);
    expect(context.body.entries).toEqual([]);
  });

  it('refuses another account\'s catalog ids without revealing them', async () => {
    const h = await harness();
    h.engine.outcome = await catalogOutcome();
    const alice = await registerAndLogin(h, 'gate-alice@example.test');
    const bob = await registerAndLogin(h, 'gate-bob@example.test');
    const aliceOpen = await openCatalog(alice.agent, alice.token, alice.ref);

    const start = await startExtraction(bob.agent, bob.token, aliceOpen.caseId, aliceOpen.documentId);
    expect(start.status).toBe(404);
    expect(start.body).toEqual({ error: 'not-found' });
    const read = await latestExtraction(bob.agent, aliceOpen.caseId, aliceOpen.documentId);
    expect(read.status).toBe(404);
    expect(read.body).toEqual({ error: 'not-found' });
    expect(h.engine.calls).toHaveLength(0);
  });

  it('enforces sign-in, exact Origin and CSRF before the catalog gate', async () => {
    const h = await harness();
    h.engine.outcome = await catalogOutcome();
    const { agent, token, ref } = await registerAndLogin(h, 'gate-security@example.test');
    const opened = await openCatalog(agent, token, ref);

    const anonymous = await request
      .agent(h.app)
      .post(`/api/cases/${opened.caseId}/documents/${opened.documentId}/extractions`)
      .set('Host', HOST)
      .set('Origin', ORIGIN);
    expect(anonymous.status).toBe(401);

    const badOrigin = await agent
      .post(`/api/cases/${opened.caseId}/documents/${opened.documentId}/extractions`)
      .set('Host', HOST)
      .set('Origin', 'http://evil.example')
      .set('x-csrf-token', token);
    expect(badOrigin.status).toBe(403);

    const missingCsrf = await agent
      .post(`/api/cases/${opened.caseId}/documents/${opened.documentId}/extractions`)
      .set('Host', HOST)
      .set('Origin', ORIGIN);
    expect(missingCsrf.status).toBe(403);
    expect(h.engine.calls).toHaveLength(0);
  });

  it('keeps PSC_EXTRACTION_ENABLED=0 fail-closed for catalog documents too', async () => {
    const h = await harness({ enabled: false });
    h.engine.outcome = await catalogOutcome();
    const { agent, token, ref } = await registerAndLogin(h, 'gate-disabled@example.test');
    const opened = await openCatalog(agent, token, ref);

    const start = await startExtraction(agent, token, opened.caseId, opened.documentId);
    expect(start.status).toBe(503);
    expect(start.body).toEqual({ error: 'extraction-inactive' });
    const read = await latestExtraction(agent, opened.caseId, opened.documentId);
    expect(read.status).toBe(503);
    expect(read.body).toEqual({ error: 'extraction-inactive' });
    expect(h.engine.calls).toHaveLength(0);
  });
});
