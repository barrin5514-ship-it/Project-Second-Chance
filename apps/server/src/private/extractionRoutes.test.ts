import { afterEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import type { Express } from 'express';
import { PDFDocument } from 'pdf-lib';
import { createApp, LOCAL_ORIGINS } from '../app';
import { AttemptRegistry } from '../avatar/attemptRegistry';
import { createAuth, type AuthDependencies } from '../auth/auth';
import { loadPrivateKeys } from './crypto';
import { migrateExtractionSchema } from './extractionMigration';
import { extractPdf, type ChildOutcome } from './extractionCore.mjs';
import { ENGINE_LIMITS, EXTRACTOR_VERSION } from './extractionLimits.mjs';
import { helveticaDoc } from './testFixtures/extractionFixtures';
import { createPrivateStore, type PrivateFileOps, type PrivateStore } from './privateStore';
import {
  createExtractionStore,
  type ExtractionStore,
  type StoredOutcome,
} from './extractionStore';
import { createExtractionReviewStore, type ExtractionReviewStore } from './extractionReviewStore';
import { createPrivateRouter } from './privateRoutes';
import {
  createExtractionAbortRegistry,
  createExtractionRouter,
  type ExtractionAbortRegistry,
} from './extractionRoutes';
import type { EngineState, EngineOutcome } from './extractionEngine';

const HOST = '127.0.0.1:3001';
const ORIGIN = LOCAL_ORIGINS[0];
const PASSWORD = 'correct horse battery staple';
const SECRET = 'test-only-extraction-routes-session-secret-32-bytes';

type EngineInput = { bytes: Buffer; documentSha256: string; signal?: AbortSignal };

interface FakeEngine {
  calls: EngineInput[];
  respond: (input: EngineInput) => EngineOutcome | Promise<EngineOutcome>;
  degraded: boolean;
  extractDocument(input: EngineInput): Promise<EngineOutcome>;
  state(): EngineState;
}

function fakeEngine(): FakeEngine {
  const engine: FakeEngine = {
    calls: [],
    degraded: false,
    respond: () => {
      throw new Error('fake engine response not configured');
    },
    async extractDocument(input: EngineInput): Promise<EngineOutcome> {
      engine.calls.push(input);
      return engine.respond(input);
    },
    state: () => ({
      degraded: engine.degraded,
      inFlight: false,
      settleCalls: 0,
      lateEvents: 0,
    }),
  };
  return engine;
}

interface HarnessOptions {
  enabled?: boolean;
  platform?: string;
  responseLimitBytes?: number;
  extractionRateLimit?: { windowMs?: number; limit?: number };
  fileOps?: Partial<PrivateFileOps>;
}

interface Harness {
  root: string;
  app: Express;
  auth: AuthDependencies;
  store: PrivateStore;
  extractionStore: ExtractionStore;
  reviewStore: ExtractionReviewStore;
  engine: FakeEngine;
  registry: ExtractionAbortRegistry;
}

const open: Harness[] = [];

async function harness(options: HarnessOptions = {}): Promise<Harness> {
  const root = mkdtempSync(join(tmpdir(), 'psc-extraction-routes-'));
  const dbPath = join(root, 'auth.sqlite');
  const dataDir = join(root, 'private');
  const keyDir = join(root, 'keys');
  const auth = createAuth({ databasePath: dbPath, sessionSecret: SECRET });
  const keys = loadPrivateKeys(keyDir, { allowCreate: true });
  let purgeBridge: Pick<ExtractionStore, 'purgeDocument' | 'purgeCase'> | null = null;
  const store = createPrivateStore({
    db: auth.accountStore.db,
    keys,
    dataDir,
    ...(options.fileOps === undefined ? {} : { fileOps: options.fileOps }),
    extractions: {
      purgeDocument: (input) => {
        if (purgeBridge === null) throw new Error('purge bridge unavailable');
        purgeBridge.purgeDocument(input);
      },
      purgeCase: (input) => {
        if (purgeBridge === null) throw new Error('purge bridge unavailable');
        purgeBridge.purgeCase(input);
      },
    },
  });
  migrateExtractionSchema(auth.accountStore.db);
  const extractionStore = createExtractionStore({ db: auth.accountStore.db, keys, privateStore: store });
  purgeBridge = extractionStore;
  const reviewStore = createExtractionReviewStore({
    db: auth.accountStore.db,
    keys,
    privateStore: store,
    extractionStore,
  });
  const engine = fakeEngine();
  const registry = createExtractionAbortRegistry();
  const extractionRouter = createExtractionRouter({
    auth,
    store,
    extractionStore,
    reviewStore,
    engine,
    registry,
    enabled: options.enabled ?? true,
    platform: options.platform ?? 'win32',
    ...(options.responseLimitBytes === undefined
      ? {}
      : { responseLimitBytes: options.responseLimitBytes }),
    ...(options.extractionRateLimit === undefined
      ? {}
      : { extractionRateLimit: options.extractionRateLimit }),
  });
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
      router: createPrivateRouter({
        auth,
        store,
        extractionLifecycle: {
          documentDeleted: (ownerId, caseId, documentId) =>
            registry.abortDocument(ownerId, caseId, documentId),
          caseDeleted: (ownerId, caseId) => registry.abortCase(ownerId, caseId),
        },
      }),
    },
    extraction: { router: extractionRouter },
  });
  const h = { root, app, auth, store, extractionStore, reviewStore, engine, registry };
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
  const res = await agent.get('/api/auth/csrf').set('Host', HOST);
  expect(res.status).toBe(200);
  return (res.body as { csrfToken: string }).csrfToken;
}

async function account(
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
  const found = h.auth.accountStore.findByEmail(email);
  return { agent, token: (login.body as { csrfToken: string }).csrfToken, id: found!.id };
}

async function createCase(
  agent: ReturnType<typeof request.agent>,
  token: string,
  label = 'Fictional extraction case',
): Promise<string> {
  const response = await agent
    .post('/api/cases')
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .send({ label, jurisdiction: 'Georgia' });
  expect(response.status).toBe(201);
  return (response.body as { case: { id: string } }).case.id;
}

async function uploadPdf(
  agent: ReturnType<typeof request.agent>,
  token: string,
  caseId: string,
  bytes: Buffer,
  name = 'fictional.pdf',
): Promise<{ id: string; sha256: string }> {
  const response = await agent
    .post(`/api/cases/${caseId}/documents`)
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .attach('file', bytes, name);
  expect(response.status).toBe(201);
  return (response.body as { document: { id: string; sha256: string } }).document;
}

async function readyFixture(): Promise<{ bytes: Buffer; outcome: ChildOutcome; sha256: string }> {
  const bytes = await helveticaDoc([
    ['Synthetic pre-adverse action notice'],
    ['Date: 2026-06-01'],
  ]);
  const outcome = await extractPdf(new Uint8Array(bytes));
  expect(outcome.status).toBe('ready');
  return {
    bytes,
    outcome,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
}

function expectSafeHeaders(response: request.Response): void {
  expect(response.headers['cache-control']).toBe('no-store');
  expect(response.headers['x-content-type-options']).toBe('nosniff');
  expect(response.headers['content-type']).toMatch(/application\/json/);
}

function storedOutcome(outcome: ChildOutcome, sha256: string): StoredOutcome {
  return {
    status: outcome.status === 'failed' ? 'failed' : outcome.status,
    outcome,
    documentSha256: sha256,
    extractorVersion: EXTRACTOR_VERSION,
    retryable: false,
  };
}

function storeExtraction(
  h: Harness,
  ownerId: string,
  caseId: string,
  documentId: string,
  sha256: string,
  outcome: ChildOutcome,
): string {
  const meta = {
    ownerId,
    caseId,
    documentId,
    documentSha256: sha256,
    extractorVersion: EXTRACTOR_VERSION,
  };
  const claim = h.extractionStore.claim(meta);
  expect(claim.kind).toBe('claimed');
  if (claim.kind !== 'claimed') throw new Error('fixture did not claim');
  const finalize = h.extractionStore.finalize({
    ...meta,
    attemptId: claim.attemptId,
    outcome: storedOutcome(outcome, sha256),
  });
  expect(finalize.status).toBe('stored');
  const stored = h.extractionStore.readLatest({ ownerId, caseId, documentId });
  expect(stored).not.toBeNull();
  return stored!.id;
}

function extractedFieldIds(outcome: ChildOutcome): string[] {
  if (outcome.status === 'failed') return [];
  return (outcome.fields as Array<{ id: string; state: string }>)
    .filter((field) => field.state === 'extracted')
    .map((field) => field.id);
}

function unknownFieldIds(outcome: ChildOutcome): string[] {
  if (outcome.status === 'failed') return [];
  return (outcome.fields as Array<{ id: string; state: string }>)
    .filter((field) => field.state === 'unknown')
    .map((field) => field.id);
}

function extractPath(caseId: string, documentId: string): string {
  return `/api/cases/${caseId}/documents/${documentId}/extractions`;
}

function extractRequest(
  agent: ReturnType<typeof request.agent>,
  token: string,
  caseId: string,
  documentId: string,
  body?: unknown,
): ReturnType<ReturnType<typeof request.agent>['post']> {
  const started = agent
    .post(extractPath(caseId, documentId))
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token);
  if (body === undefined) return started;
  return started.send(body as object);
}

async function until(predicate: () => boolean, timeoutMs = 5_000): Promise<void> {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) throw new Error('condition not reached');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

function countRows(h: Harness, table: string): number {
  const row = h.auth.accountStore.db
    .prepare(`SELECT COUNT(*) AS n FROM ${table}`)
    .get() as { n: number };
  return row.n;
}

async function blankOutcome(): Promise<{ bytes: Buffer; outcome: ChildOutcome }> {
  const document = await PDFDocument.create();
  document.addPage();
  const bytes = Buffer.from(await document.save());
  const outcome = await extractPdf(new Uint8Array(bytes));
  return { bytes, outcome };
}

describe('extraction capability API (CP-P4)', () => {
  it('defaults to disabled and cannot be enabled through a request', async () => {
    const h = await harness({ enabled: false });
    const alice = await account(h, 'capability-disabled@example.test');
    const base = '/api/extraction/capability';

    for (const path of [base, `${base}?enabled=true`, `${base}?platform=win32`]) {
      const response = await alice.agent
        .get(path)
        .set('Host', HOST)
        .set('x-psc-enable-extraction', 'true');
      expect(response.status).toBe(200);
      expectSafeHeaders(response);
      expect(response.headers['x-psc-session-ref']).toEqual(expect.any(String));
      expect(response.body).toEqual({
        enabled: false,
        reason: 'disabled',
        extractorVersion: EXTRACTOR_VERSION,
        limits: {
          maxInputBytes: ENGINE_LIMITS.maxInputBytes,
          maxPages: ENGINE_LIMITS.maxPages,
          wallTimeoutMs: ENGINE_LIMITS.wallTimeoutMs,
        },
        synthetic: true,
      });
    }
  });

  it('enables only on win32 while configured and not degraded', async () => {
    const linux = await harness({ enabled: true, platform: 'linux' });
    const alice = await account(linux, 'capability-linux@example.test');
    const unsupported = await alice.agent.get('/api/extraction/capability').set('Host', HOST);
    expect(unsupported.status).toBe(200);
    expect(unsupported.body).toMatchObject({
      enabled: false,
      reason: 'platform-unsupported',
      synthetic: true,
    });

    const win = await harness({ enabled: true, platform: 'win32' });
    const bob = await account(win, 'capability-win@example.test');
    const enabled = await bob.agent.get('/api/extraction/capability').set('Host', HOST);
    expect(enabled.status).toBe(200);
    expect(enabled.body).toMatchObject({ enabled: true, reason: null });

    win.engine.degraded = true;
    const degraded = await bob.agent.get('/api/extraction/capability').set('Host', HOST);
    expect(degraded.status).toBe(200);
    expect(degraded.body).toMatchObject({ enabled: false, reason: 'degraded' });
  });

  it('requires authentication, loopback host and a valid session reference', async () => {
    const h = await harness({ enabled: true });
    const anonymous = request.agent(h.app);
    expect(
      (await anonymous.get('/api/extraction/capability').set('Host', HOST)).status,
    ).toBe(401);

    const alice = await account(h, 'capability-auth@example.test');
    expect(
      (await alice.agent
        .get('/api/extraction/capability')
        .set('Host', 'evil.example')).status,
    ).toBe(403);

    const original = h.auth.sessionReference;
    h.auth.sessionReference = () => null;
    const noReference = await alice.agent
      .get('/api/extraction/capability')
      .set('Host', HOST);
    expect(noReference.status).toBe(503);
    expect(noReference.body).toEqual({ error: 'unavailable' });
    h.auth.sessionReference = original;
  });

  it('rejects unknown methods with 405 and an Allow header', async () => {
    const h = await harness({ enabled: true });
    const alice = await account(h, 'capability-method@example.test');
    const response = await alice.agent
      .post('/api/extraction/capability')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', alice.token)
      .send({});
    expect(response.status).toBe(405);
    expect(response.headers.allow).toBe('GET');
    expectSafeHeaders(response);
    expect(response.body).toEqual({ error: 'method-not-allowed' });
  });
});

describe('extraction read API (CP-P4)', () => {
  it('returns null for an owned ready document without an extraction and marks a processing claim', async () => {
    const h = await harness({ enabled: true });
    const alice = await account(h, 'read-null@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    const path = `/api/cases/${caseId}/documents/${document.id}/extractions/latest`;

    const empty = await alice.agent.get(path).set('Host', HOST);
    expect(empty.status).toBe(200);
    expectSafeHeaders(empty);
    expect(empty.headers['x-psc-session-ref']).toEqual(expect.any(String));
    expect(empty.body).toEqual({
      accountId: alice.id,
      caseId,
      documentId: document.id,
      extraction: null,
    });
    expect(empty.body).not.toHaveProperty('inProgress');

    const claim = h.extractionStore.claim({
      ownerId: alice.id,
      caseId,
      documentId: document.id,
      documentSha256: fixture.sha256,
      extractorVersion: EXTRACTOR_VERSION,
    });
    expect(claim.kind).toBe('claimed');
    const processing = await alice.agent.get(path).set('Host', HOST);
    expect(processing.status).toBe(200);
    expect(processing.body).toMatchObject({
      accountId: alice.id,
      caseId,
      documentId: document.id,
      extraction: null,
      inProgress: true,
    });
  });

  it('returns the public extraction with authenticated review state', async () => {
    const h = await harness({ enabled: true });
    const alice = await account(h, 'read-ready@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    if (fixture.outcome.status !== 'ready') throw new Error('fixture is not ready');
    const outcome = fixture.outcome;
    const extractionId = storeExtraction(
      h,
      alice.id,
      caseId,
      document.id,
      fixture.sha256,
      outcome,
    );

    const confirmedField = extractedFieldIds(outcome)[0]!;
    const unknownField = unknownFieldIds(outcome)[0]!;
    expect(
      h.reviewStore.addReview({
        ownerId: alice.id,
        caseId,
        documentId: document.id,
        extractionId,
        fieldId: confirmedField,
        action: 'confirm',
        expectedDataVersion: 1,
      }).status,
    ).toBe('stored');
    expect(
      h.reviewStore.addReview({
        ownerId: alice.id,
        caseId,
        documentId: document.id,
        extractionId,
        fieldId: unknownField,
        action: 'correct',
        value: 'Synthetic corrected value',
        expectedDataVersion: 2,
      }).status,
    ).toBe('stored');

    const response = await alice.agent
      .get(`/api/cases/${caseId}/documents/${document.id}/extractions/latest`)
      .set('Host', HOST);
    expect(response.status).toBe(200);
    expectSafeHeaders(response);
    const extraction = response.body.extraction as Record<string, unknown> & {
      fields: Array<Record<string, unknown> & { id: string; original: Record<string, unknown>; review: Record<string, unknown>; reviewCount: number }>;
      pages: Array<{ page: number; state: string; reason: string | null }>;
      warnings: unknown[];
    };
    expect(extraction).toMatchObject({
      id: extractionId,
      documentId: document.id,
      caseId,
      status: 'ready',
      extractorVersion: EXTRACTOR_VERSION,
      dataVersion: 3,
      retryable: false,
      failure: null,
      synthetic: true,
      pageCount: outcome.pageCount,
    });
    expect(['complete', 'partial']).toContain(extraction.completeness);
    expect(extraction.createdAt).toEqual(expect.any(Number));
    expect(extraction.updatedAt).toEqual(expect.any(Number));

    expect(extraction.pages).toHaveLength(outcome.pageCount);
    outcome.pages.forEach((page, index) => {
      expect(extraction.pages[index]).toMatchObject({ page: index + 1, state: page.state });
      if (page.state === 'unsupported' || page.state === 'uncertain') {
        expect(extraction.pages[index]!.reason).toBe(page.reason);
      } else {
        expect(extraction.pages[index]!.reason).toBeNull();
      }
    });
    expect(extraction.warnings).toEqual(outcome.warnings);

    const confirmed = extraction.fields.find((field) => field.id === confirmedField)!;
    expect(confirmed.original).toMatchObject({
      state: 'extracted',
      transform: null,
    });
    const engineField = outcome.fields.find((field) => field.id === confirmedField)!;
    if (engineField.state !== 'extracted') throw new Error('fixture field changed');
    expect(confirmed.original.text).toBe(engineField.value);
    expect(confirmed.original.source).toEqual({
      page: engineField.source.page,
      start: engineField.source.start,
      end: engineField.source.end,
    });
    expect(confirmed.review).toEqual({
      state: 'confirmed',
      revision: 2,
      reviewedAt: expect.any(Number),
    });
    expect(confirmed.reviewCount).toBe(1);

    const corrected = extraction.fields.find((field) => field.id === unknownField)!;
    expect(corrected.original.state).toBe('unknown');
    expect(corrected.review).toMatchObject({
      state: 'corrected',
      value: 'Synthetic corrected value',
      revision: 3,
    });
    expect(corrected.reviewCount).toBe(1);

    for (const field of extraction.fields) {
      if (field.id === confirmedField || field.id === unknownField) continue;
      expect(field.review).toEqual({ state: 'unreviewed' });
      expect(field.reviewCount).toBe(0);
    }
    expect(response.body.accountId).toBe(alice.id);
    expect(JSON.stringify(response.body)).not.toContain('Synthetic pre-adverse action notice');
  });

  it('returns the identical 404 for malformed, unknown, foreign and non-ready resources', async () => {
    const h = await harness({ enabled: true });
    const alice = await account(h, 'read-isolation@example.test');
    const bob = await account(h, 'read-isolation-other@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    storeExtraction(h, alice.id, caseId, document.id, fixture.sha256, fixture.outcome);

    const bobCase = await createCase(bob.agent, bob.token);
    const bobDocument = await uploadPdf(bob.agent, bob.token, bobCase, fixture.bytes);
    storeExtraction(h, bob.id, bobCase, bobDocument.id, fixture.sha256, fixture.outcome);
    const secondAliceCase = await createCase(alice.agent, alice.token, 'Another fictional case');

    const latest = (casePath: string, documentPath: string): string =>
      `/api/cases/${casePath}/documents/${documentPath}/extractions/latest`;
    const paths = [
      latest('not-a-case', document.id),
      latest(caseId, 'not-a-document'),
      latest(`case_${'a'.repeat(22)}`, document.id),
      latest(bobCase, bobDocument.id),
      latest(secondAliceCase, document.id),
    ];
    const bodies: string[] = [];
    for (const path of paths) {
      const response = await alice.agent.get(path).set('Host', HOST);
      expect(response.status, path).toBe(404);
      expect(response.body).toEqual({ error: 'not-found' });
      expectSafeHeaders(response);
      bodies.push(JSON.stringify(response.body));
    }
    expect(new Set(bodies).size).toBe(1);

    h.auth.accountStore.db
      .prepare("UPDATE private_documents SET status = 'error' WHERE id = ?")
      .run(document.id);
    expect(
      (await alice.agent.get(latest(caseId, document.id)).set('Host', HOST)).status,
    ).toBe(404);
    h.auth.accountStore.db
      .prepare("UPDATE private_documents SET status = 'ready' WHERE id = ?")
      .run(document.id);
    h.auth.accountStore.db
      .prepare("UPDATE private_cases SET status = 'deleting' WHERE id = ?")
      .run(caseId);
    expect(
      (await alice.agent.get(latest(caseId, document.id)).set('Host', HOST)).status,
    ).toBe(404);

    const anonymous = request.agent(h.app);
    expect(
      (await anonymous.get(latest('not-a-case', 'not-a-document')).set('Host', HOST)).status,
    ).toBe(401);
  });

  it('refuses reads while extraction is inactive, after authentication', async () => {
    const h = await harness({ enabled: false });
    const alice = await account(h, 'read-inactive@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    const path = `/api/cases/${caseId}/documents/${document.id}/extractions/latest`;

    const inactive = await alice.agent.get(path).set('Host', HOST);
    expect(inactive.status).toBe(503);
    expect(inactive.body).toEqual({ error: 'extraction-inactive' });
    expectSafeHeaders(inactive);

    const anonymous = request.agent(h.app);
    expect((await anonymous.get(path).set('Host', HOST)).status).toBe(401);
  });

  it('fails closed on a tampered payload without partial data', async () => {
    const h = await harness({ enabled: true });
    const alice = await account(h, 'read-tamper@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    const extractionId = storeExtraction(
      h,
      alice.id,
      caseId,
      document.id,
      fixture.sha256,
      fixture.outcome,
    );
    const row = h.auth.accountStore.db
      .prepare('SELECT payload FROM private_extractions WHERE id = ?')
      .get(extractionId) as { payload: Buffer };
    const payload = Buffer.from(row.payload);
    payload[payload.length - 1] = (payload[payload.length - 1] ?? 0) ^ 1;
    h.auth.accountStore.db
      .prepare('UPDATE private_extractions SET payload = ? WHERE id = ?')
      .run(payload, extractionId);

    const response = await alice.agent
      .get(`/api/cases/${caseId}/documents/${document.id}/extractions/latest`)
      .set('Host', HOST);
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: 'unavailable' });
    expectSafeHeaders(response);
    expect(JSON.stringify(response.body)).not.toContain('Synthetic');
  });

  it('refuses to send an oversized serialization instead of truncating', async () => {
    const h = await harness({ enabled: true, responseLimitBytes: 32 });
    const alice = await account(h, 'read-bound@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    storeExtraction(h, alice.id, caseId, document.id, fixture.sha256, fixture.outcome);

    const response = await alice.agent
      .get(`/api/cases/${caseId}/documents/${document.id}/extractions/latest`)
      .set('Host', HOST);
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: 'unavailable' });
  });

  it('rejects unknown methods with 405 and an Allow header', async () => {
    const h = await harness({ enabled: true });
    const alice = await account(h, 'read-method@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    const response = await alice.agent
      .post(`/api/cases/${caseId}/documents/${document.id}/extractions/latest`)
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', alice.token)
      .send({});
    expect(response.status).toBe(405);
    expect(response.headers.allow).toBe('GET');
    expectSafeHeaders(response);
  });
});

describe('extraction API (CP-P4)', () => {
  it('runs the engine once, persists a ready extraction and replays it', async () => {
    const h = await harness({ enabled: true });
    const alice = await account(h, 'extract-ready@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    if (fixture.outcome.status !== 'ready') throw new Error('fixture is not ready');
    h.engine.respond = async () => fixture.outcome;

    const first = await extractRequest(alice.agent, alice.token, caseId, document.id);
    expect(first.status).toBe(200);
    expectSafeHeaders(first);
    expect(first.headers['x-psc-session-ref']).toEqual(expect.any(String));
    expect(first.body).toMatchObject({
      accountId: alice.id,
      caseId,
      documentId: document.id,
      replayed: false,
    });
    expect(first.body.extraction).toMatchObject({
      status: 'ready',
      completeness: fixture.outcome.completeness,
      extractorVersion: EXTRACTOR_VERSION,
      dataVersion: 1,
      retryable: false,
      failure: null,
      synthetic: true,
      pageCount: fixture.outcome.pageCount,
    });
    expect(first.body.extraction.fields).toHaveLength(fixture.outcome.fields.length);
    expect(h.engine.calls).toHaveLength(1);
    expect(h.engine.calls[0]!.documentSha256).toBe(fixture.sha256);
    expect(h.engine.calls[0]!.bytes.equals(fixture.bytes)).toBe(true);
    expect(countRows(h, 'private_extractions')).toBe(1);

    const second = await extractRequest(alice.agent, alice.token, caseId, document.id, {});
    expect(second.status).toBe(200);
    expect(second.body).toMatchObject({
      accountId: alice.id,
      replayed: true,
      extraction: { id: first.body.extraction.id },
    });
    expect(h.engine.calls).toHaveLength(1);

    const read = await alice.agent
      .get(`/api/cases/${caseId}/documents/${document.id}/extractions/latest`)
      .set('Host', HOST);
    expect(read.status).toBe(200);
    expect(read.body.extraction.id).toBe(first.body.extraction.id);
  });

  it('enforces the extract body allowlist, media type and request bound before lookup', async () => {
    const h = await harness({ enabled: true, extractionRateLimit: { limit: 100 } });
    const alice = await account(h, 'extract-body@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    h.engine.respond = async () => fixture.outcome;

    const unknownKey = await extractRequest(
      alice.agent,
      alice.token,
      caseId,
      document.id,
      { retry: true, extra: 1 },
    );
    expect(unknownKey.status).toBe(400);
    expect(unknownKey.body).toEqual({ error: 'invalid-request' });

    const wrongRetryType = await extractRequest(
      alice.agent,
      alice.token,
      caseId,
      document.id,
      { retry: 'yes' },
    );
    expect(wrongRetryType.status).toBe(400);

    const wrongMediaType = await alice.agent
      .post(extractPath(caseId, document.id))
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', alice.token)
      .set('Content-Type', 'text/plain')
      .send('retry');
    expect(wrongMediaType.status).toBe(415);
    expect(wrongMediaType.body).toEqual({ error: 'unsupported-media-type' });

    const tooLarge = await alice.agent
      .post(extractPath(caseId, document.id))
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', alice.token)
      .set('Content-Type', 'application/json')
      .send(`${JSON.stringify({ retry: true })}${' '.repeat(80)}`);
    expect(tooLarge.status).toBe(413);
    expect(tooLarge.body).toEqual({ error: 'payload-too-large' });

    expect(h.engine.calls).toHaveLength(0);
    expect(countRows(h, 'private_extractions')).toBe(0);
    expect(countRows(h, 'private_extraction_processing')).toBe(0);
    expectSafeHeaders(wrongMediaType);
    expectSafeHeaders(tooLarge);
  });

  it('maps engine outcomes to the contract status and error matrix', async () => {
    const h = await harness({ enabled: true, extractionRateLimit: { limit: 100 } });
    const alice = await account(h, 'extract-mapping@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const blank = await blankOutcome();
    if (blank.outcome.status !== 'no-usable-text') {
      throw new Error(`blank fixture unexpectedly returned ${blank.outcome.status}`);
    }

    interface MappingCase {
      outcome: EngineOutcome;
      status: number;
      error?: string;
      retryAfter?: string;
      extraction?: Record<string, unknown>;
    }
    const cases: MappingCase[] = [
      {
        outcome: { status: 'failed', kind: 'unsupported', reason: 'encrypted' },
        status: 200,
        extraction: {
          status: 'unsupported',
          completeness: null,
          pageCount: null,
          fields: [],
          retryable: false,
          failure: { kind: 'unsupported', reason: 'encrypted' },
        },
      },
      {
        outcome: { status: 'failed', kind: 'invalid', reason: 'malformed' },
        status: 200,
        extraction: {
          status: 'error',
          retryable: false,
          failure: { kind: 'invalid', reason: 'malformed' },
        },
      },
      {
        outcome: { status: 'failed', kind: 'too-large', reason: 'pages' },
        status: 200,
        extraction: {
          status: 'error',
          retryable: false,
          failure: { kind: 'too-large', reason: 'pages' },
        },
      },
      {
        outcome: { status: 'failed', kind: 'timeout', reason: 'wall' },
        status: 200,
        extraction: {
          status: 'error',
          retryable: true,
          failure: { kind: 'timeout', reason: 'wall' },
        },
      },
      {
        outcome: { status: 'failed', kind: 'invalid', reason: 'input-type' },
        status: 503,
        error: 'unavailable',
      },
      {
        outcome: { status: 'failed', kind: 'busy', reason: 'concurrency' },
        status: 503,
        error: 'extraction-busy',
        retryAfter: '5',
      },
      {
        outcome: { status: 'failed', kind: 'unavailable', reason: 'degraded' },
        status: 503,
        error: 'extraction-unavailable',
      },
      {
        outcome: { status: 'failed', kind: 'cancelled', reason: 'caller-abort' },
        status: 404,
        error: 'not-found',
      },
    ];

    for (const [index, item] of cases.entries()) {
      const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
      h.engine.respond = async () => item.outcome;
      const response = await extractRequest(alice.agent, alice.token, caseId, document.id);
      expect(response.status, `case ${index}`).toBe(item.status);
      if (item.error !== undefined) {
        expect(response.body).toEqual({ error: item.error });
        if (item.retryAfter !== undefined) {
          expect(response.headers['retry-after']).toBe(item.retryAfter);
        }
      } else {
        expect(response.body.extraction).toMatchObject(item.extraction!);
      }
      const rows = h.auth.accountStore.db
        .prepare('SELECT COUNT(*) AS n FROM private_extractions WHERE document_id = ?')
        .get(document.id) as { n: number };
      expect(rows.n, `case ${index} persistence`).toBe(item.status === 200 ? 1 : 0);
    }

    const blankDocument = await uploadPdf(
      alice.agent,
      alice.token,
      caseId,
      blank.bytes,
      'blank-fictional.pdf',
    );
    h.engine.respond = async () => blank.outcome;
    const noText = await extractRequest(alice.agent, alice.token, caseId, blankDocument.id);
    expect(noText.status).toBe(200);
    expect(noText.body.extraction).toMatchObject({
      status: 'unsupported',
      completeness: null,
      pageCount: blank.outcome.pageCount,
      fields: [],
      retryable: false,
      failure: null,
    });
    expect(noText.body.extraction.pages).toHaveLength(blank.outcome.pageCount);
    expect(noText.body.extraction.warnings).toContainEqual({ code: 'no-usable-text' });

    const rejectedDocument = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    h.engine.respond = async () => {
      throw new Error('engine contract violation');
    };
    const rejected = await extractRequest(
      alice.agent,
      alice.token,
      caseId,
      rejectedDocument.id,
    );
    expect(rejected.status).toBe(503);
    expect(rejected.body).toEqual({ error: 'extraction-unavailable' });
    const rejectedRows = h.auth.accountStore.db
      .prepare('SELECT COUNT(*) AS n FROM private_extractions WHERE document_id = ?')
      .get(rejectedDocument.id) as { n: number };
    expect(rejectedRows.n).toBe(0);
    expect(countRows(h, 'private_extraction_processing')).toBe(0);
  }, 60_000);

  it('allows retry only for a persisted retryable timeout', async () => {
    const h = await harness({ enabled: true });
    const alice = await account(h, 'extract-retry@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);

    h.engine.respond = async () => ({ status: 'failed', kind: 'timeout', reason: 'wall' });
    const timeout = await extractRequest(alice.agent, alice.token, caseId, document.id);
    expect(timeout.status).toBe(200);
    expect(timeout.body.extraction).toMatchObject({
      status: 'error',
      retryable: true,
      failure: { kind: 'timeout', reason: 'wall' },
    });
    expect(h.engine.calls).toHaveLength(1);

    const replay = await extractRequest(alice.agent, alice.token, caseId, document.id);
    expect(replay.status).toBe(200);
    expect(replay.body).toMatchObject({ replayed: true });
    expect(h.engine.calls).toHaveLength(1);

    h.engine.respond = async () => fixture.outcome;
    const retried = await extractRequest(alice.agent, alice.token, caseId, document.id, {
      retry: true,
    });
    expect(retried.status).toBe(200);
    expect(retried.body).toMatchObject({ replayed: false });
    expect(retried.body.extraction).toMatchObject({ status: 'ready', dataVersion: 1 });
    expect(h.engine.calls).toHaveLength(2);

    const refused = await extractRequest(alice.agent, alice.token, caseId, document.id, {
      retry: true,
    });
    expect(refused.status).toBe(409);
    expect(refused.body).toEqual({ error: 'retry-not-allowed' });

    const freshDocument = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    const freshRetry = await extractRequest(
      alice.agent,
      alice.token,
      caseId,
      freshDocument.id,
      { retry: true },
    );
    expect(freshRetry.status).toBe(409);
    expect(freshRetry.body).toEqual({ error: 'retry-not-allowed' });
    expect(h.engine.calls).toHaveLength(2);
  });

  it('refuses a second concurrent extraction without running the engine', async () => {
    const h = await harness({ enabled: true });
    const alice = await account(h, 'extract-busy@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    const claim = h.extractionStore.claim({
      ownerId: alice.id,
      caseId,
      documentId: document.id,
      documentSha256: fixture.sha256,
      extractorVersion: EXTRACTOR_VERSION,
    });
    expect(claim.kind).toBe('claimed');

    const response = await extractRequest(alice.agent, alice.token, caseId, document.id);
    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: 'extraction-in-progress' });
    expect(response.headers['retry-after']).toBe('5');
    expect(h.engine.calls).toHaveLength(0);
    expect(countRows(h, 'private_extractions')).toBe(0);
  });

  it('rate-limits starts per account (OD-5)', async () => {
    const h = await harness({
      enabled: true,
      extractionRateLimit: { limit: 2, windowMs: 60_000 },
    });
    const alice = await account(h, 'extract-rate@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    h.engine.respond = async () => fixture.outcome;

    expect((await extractRequest(alice.agent, alice.token, caseId, document.id)).status).toBe(200);
    expect((await extractRequest(alice.agent, alice.token, caseId, document.id)).status).toBe(200);
    const limited = await extractRequest(alice.agent, alice.token, caseId, document.id);
    expect(limited.status).toBe(429);
    expect(limited.body).toEqual({ error: 'rate-limited' });
    expect(Number(limited.headers['retry-after'])).toBeGreaterThanOrEqual(1);
    expect(
      (await alice.agent.get('/api/extraction/capability').set('Host', HOST)).status,
    ).toBe(200);
    expect(
      (await alice.agent
        .get(`/api/cases/${caseId}/documents/${document.id}/extractions/latest`)
        .set('Host', HOST)).status,
    ).toBe(200);
  });

  it('re-checks authorization after the engine settles and stores nothing', async () => {
    const h = await harness({ enabled: true, extractionRateLimit: { limit: 100 } });
    const alice = await account(h, 'extract-revoked@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    let resolveRun!: (outcome: EngineOutcome) => void;
    h.engine.respond = () =>
      new Promise<EngineOutcome>((resolve) => {
        resolveRun = resolve;
      });

    const pending = extractRequest(alice.agent, alice.token, caseId, document.id).then(
      (response) => response,
    );
    await until(() => h.engine.calls.length === 1);
    h.auth.accountStore.disable(alice.id);
    resolveRun(fixture.outcome);
    const response = await pending;
    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: 'unauthenticated' });
    expect(countRows(h, 'private_extractions')).toBe(0);
    expect(countRows(h, 'private_extraction_processing')).toBe(0);
  });

  it('rejects extract while inactive, after authentication', async () => {
    const h = await harness({ enabled: false });
    const alice = await account(h, 'extract-inactive@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);

    const inactive = await extractRequest(alice.agent, alice.token, caseId, document.id);
    expect(inactive.status).toBe(503);
    expect(inactive.body).toEqual({ error: 'extraction-inactive' });
    expectSafeHeaders(inactive);

    const anonymous = request.agent(h.app);
    const unauthenticated = await anonymous
      .post(extractPath(caseId, document.id))
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .send({});
    expect(unauthenticated.status).toBe(401);
  });

  it('refuses to send data when the session reference is unavailable', async () => {
    const h = await harness({ enabled: true });
    const alice = await account(h, 'extract-no-reference@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    h.engine.respond = async () => fixture.outcome;
    h.auth.sessionReference = () => null;

    const response = await extractRequest(alice.agent, alice.token, caseId, document.id);
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: 'unavailable' });
    expect(response.body).not.toHaveProperty('extraction');
  });
});

describe('extraction deletion lifecycle (CP-P4)', () => {
  it('purges extraction and review rows in the document-deletion transaction', async () => {
    const h = await harness({ enabled: true });
    const alice = await account(h, 'delete-purge@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    if (fixture.outcome.status !== 'ready') throw new Error('fixture is not ready');
    const extractionId = storeExtraction(
      h,
      alice.id,
      caseId,
      document.id,
      fixture.sha256,
      fixture.outcome,
    );
    expect(
      h.reviewStore.addReview({
        ownerId: alice.id,
        caseId,
        documentId: document.id,
        extractionId,
        fieldId: extractedFieldIds(fixture.outcome)[0]!,
        action: 'confirm',
        expectedDataVersion: 1,
      }).status,
    ).toBe('stored');
    expect(countRows(h, 'private_extractions')).toBe(1);
    expect(countRows(h, 'private_extraction_reviews')).toBe(1);

    const deletion = await alice.agent
      .delete(`/api/cases/${caseId}/documents/${document.id}`)
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', alice.token)
      .send({ confirm: true });
    expect(deletion.status).toBe(204);
    expect(countRows(h, 'private_extractions')).toBe(0);
    expect(countRows(h, 'private_extraction_reviews')).toBe(0);
    expect(countRows(h, 'private_extraction_processing')).toBe(0);

    const read = await alice.agent
      .get(`/api/cases/${caseId}/documents/${document.id}/extractions/latest`)
      .set('Host', HOST);
    expect(read.status).toBe(404);
  });

  it('leaves no extraction rows when blob removal fails and the document becomes error', async () => {
    const h = await harness({
      enabled: true,
      fileOps: {
        unlink: () => {
          throw new Error('sharing violation');
        },
      },
    });
    const alice = await account(h, 'delete-fault@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    storeExtraction(h, alice.id, caseId, document.id, fixture.sha256, fixture.outcome);
    expect(countRows(h, 'private_extractions')).toBe(1);

    const deletion = await alice.agent
      .delete(`/api/cases/${caseId}/documents/${document.id}`)
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', alice.token)
      .send({ confirm: true });
    expect(deletion.status).toBe(503);
    expect(countRows(h, 'private_extractions')).toBe(0);
    expect(countRows(h, 'private_extraction_reviews')).toBe(0);
    const row = h.auth.accountStore.db
      .prepare('SELECT status FROM private_documents WHERE id = ?')
      .get(document.id) as { status: string };
    expect(row.status).toBe('error');

    const read = await alice.agent
      .get(`/api/cases/${caseId}/documents/${document.id}/extractions/latest`)
      .set('Host', HOST);
    expect(read.status).toBe(404);
  });

  it('purges every extraction in the case when the case is deleted', async () => {
    const h = await harness({ enabled: true });
    const alice = await account(h, 'delete-case@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const first = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes, 'one.pdf');
    const second = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes, 'two.pdf');
    storeExtraction(h, alice.id, caseId, first.id, fixture.sha256, fixture.outcome);
    storeExtraction(h, alice.id, caseId, second.id, fixture.sha256, fixture.outcome);
    expect(countRows(h, 'private_extractions')).toBe(2);

    const deletion = await alice.agent
      .delete(`/api/cases/${caseId}`)
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', alice.token)
      .send({ confirm: true });
    expect(deletion.status).toBe(204);
    expect(countRows(h, 'private_extractions')).toBe(0);
    expect(countRows(h, 'private_extraction_reviews')).toBe(0);
    expect(countRows(h, 'private_extraction_processing')).toBe(0);
  });

  it('aborts an in-flight extraction on document deletion and persists nothing', async () => {
    const h = await harness({ enabled: true, extractionRateLimit: { limit: 100 } });
    const alice = await account(h, 'delete-in-flight@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    let resolveRun!: (outcome: EngineOutcome) => void;
    h.engine.respond = () =>
      new Promise<EngineOutcome>((resolve) => {
        resolveRun = resolve;
      });

    const pending = extractRequest(alice.agent, alice.token, caseId, document.id).then(
      (response) => response,
    );
    await until(() => h.engine.calls.length === 1);
    expect(h.registry.size()).toBe(1);

    const deletion = await alice.agent
      .delete(`/api/cases/${caseId}/documents/${document.id}`)
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', alice.token)
      .send({ confirm: true });
    expect(deletion.status).toBe(204);
    await until(() => h.engine.calls[0]!.signal?.aborted === true);
    expect(countRows(h, 'private_extractions')).toBe(0);
    expect(countRows(h, 'private_extraction_processing')).toBe(0);

    resolveRun(fixture.outcome);
    const response = await pending;
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'not-found' });
    expect(countRows(h, 'private_extractions')).toBe(0);
    expect(h.registry.size()).toBe(0);
  }, 30_000);
});
