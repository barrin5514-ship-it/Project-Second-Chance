import { afterEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, unlinkSync } from 'node:fs';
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
import { createManualAssertionStore, type ManualAssertionStore } from './manualAssertionStore';
import { createPrivateRouter } from './privateRoutes';
import {
  createExtractionAbortRegistry,
  createExtractionRouter,
  createUnavailableExtractionRouter,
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
  startRateLimit?: { windowMs?: number; limit?: number };
  patchRateLimit?: { windowMs?: number; limit?: number };
  contextLimits?: { maxEntries?: number; maxBytes?: number };
  now?: () => number;
  retentionDegraded?: () => boolean;
  onInvalidationChanged?: () => void;
  fileOps?: Partial<PrivateFileOps>;
}

interface Harness {
  root: string;
  app: Express;
  auth: AuthDependencies;
  store: PrivateStore;
  extractionStore: ExtractionStore;
  reviewStore: ExtractionReviewStore;
  manualAssertions: ManualAssertionStore;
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
  const extractionStore = createExtractionStore({
    db: auth.accountStore.db,
    keys,
    privateStore: store,
    ...(options.now === undefined ? {} : { now: options.now }),
    ...(options.startRateLimit === undefined ? {} : { rateLimit: options.startRateLimit }),
  });
  purgeBridge = extractionStore;
  const reviewStore = createExtractionReviewStore({
    db: auth.accountStore.db,
    keys,
    privateStore: store,
    extractionStore,
  });
  const engine = fakeEngine();
  const registry = createExtractionAbortRegistry();
  const manualAssertions = createManualAssertionStore({
    db: auth.accountStore.db,
    keys,
    privateStore: store,
  });
  const extractionRouter = createExtractionRouter({
    auth,
    store,
    extractionStore,
    reviewStore,
    manualAssertions,
    engine,
    registry,
    enabled: options.enabled ?? true,
    platform: options.platform ?? 'win32',
    // These existing route suites exercise extraction mechanics with synthetic
    // fixtures; the catalog allow-list is covered by demoDocumentExtractionGate.
    extractionAllowed: () => true,
    ...(options.responseLimitBytes === undefined
      ? {}
      : { responseLimitBytes: options.responseLimitBytes }),
    ...(options.patchRateLimit === undefined
      ? {}
      : { patchRateLimit: options.patchRateLimit }),
    ...(options.contextLimits === undefined
      ? {}
      : { contextLimits: options.contextLimits }),
    ...(options.retentionDegraded === undefined
      ? {}
      : { retentionDegraded: options.retentionDegraded }),
    ...(options.onInvalidationChanged === undefined
      ? {}
      : { onInvalidationChanged: options.onInvalidationChanged }),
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
  const h = { root, app, auth, store, extractionStore, reviewStore, manualAssertions, engine, registry };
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

function ackPath(caseId: string, documentId: string): string {
  return `/api/cases/${caseId}/documents/${documentId}/extractions/invalidation/ack`;
}

function ackRequest(
  agent: ReturnType<typeof request.agent>,
  token: string,
  caseId: string,
  documentId: string,
  body?: unknown,
): ReturnType<ReturnType<typeof request.agent>['post']> {
  const started = agent
    .post(ackPath(caseId, documentId))
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token);
  if (body === undefined) return started;
  return started.send(body as object);
}

function manualPath(caseId: string, documentId: string, assertionId?: string): string {
  const base = `/api/cases/${caseId}/documents/${documentId}/manual-assertions`;
  return assertionId === undefined ? base : `${base}/${assertionId}`;
}

function manualRequest(
  agent: ReturnType<typeof request.agent>,
  token: string,
  method: 'post' | 'patch',
  caseId: string,
  documentId: string,
  body?: unknown,
  assertionId?: string,
): ReturnType<ReturnType<typeof request.agent>['post']> {
  const started = agent[method](manualPath(caseId, documentId, assertionId))
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token);
  if (body === undefined) return started;
  return started.send(body as object);
}

async function until(predicate: () => boolean, timeoutMs = 5_000): Promise<void> {  const started = Date.now();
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
    const h = await harness({ enabled: true });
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

    // F-11 precedence: Content-Type 415 is decided before the size 413.
    const oversizedWrongType = await alice.agent
      .post(extractPath(caseId, document.id))
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', alice.token)
      .set('Content-Type', 'text/plain')
      .send('x'.repeat(100));
    expect(oversizedWrongType.status).toBe(415);
    expect(oversizedWrongType.body).toEqual({ error: 'unsupported-media-type' });

    // F-06: the mutation path bypasses the global parser, so malformed JSON is
    // rejected only after authentication and is normalized locally.
    const malformed = await alice.agent
      .post(extractPath(caseId, document.id))
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', alice.token)
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(malformed.status).toBe(400);
    expect(malformed.body).toEqual({ error: 'invalid-request' });

    const anonymous = request.agent(h.app);
    const unauthenticatedMalformed = await anonymous
      .post(extractPath(caseId, document.id))
      .set('Host', HOST)
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(unauthenticatedMalformed.status).toBe(401);

    // A trailing-slash/case variant must not reach the global parser before auth.
    const noncanonical = await anonymous
      .post(`/API/CASES/${caseId}/DOCUMENTS/${document.id}/EXTRACTIONS/`)
      .set('Host', HOST)
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(noncanonical.status).toBe(401);

    expect(h.engine.calls).toHaveLength(0);
    expect(countRows(h, 'private_extractions')).toBe(0);
    expect(countRows(h, 'private_extraction_processing')).toBe(0);
    expectSafeHeaders(wrongMediaType);
    expectSafeHeaders(tooLarge);
    expectSafeHeaders(malformed);
  });

  it('maps engine outcomes to the contract status and error matrix', async () => {
    const h = await harness({ enabled: true });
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

  it('counts only actual engine starts against the F-07 budget', async () => {
    const h = await harness({
      enabled: true,
      startRateLimit: { limit: 2, windowMs: 60_000 },
    });
    const alice = await account(h, 'extract-rate@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    h.engine.respond = async () => ({ status: 'failed', kind: 'timeout', reason: 'wall' });

    const first = await extractRequest(alice.agent, alice.token, caseId, document.id);
    expect(first.status).toBe(200);
    expect(first.body.extraction).toMatchObject({ status: 'error', retryable: true });
    expect(h.engine.calls).toHaveLength(1);

    // A replay is served without a start and without consuming the budget.
    const replay = await extractRequest(alice.agent, alice.token, caseId, document.id);
    expect(replay.status).toBe(200);
    expect(replay.body).toMatchObject({ replayed: true });
    expect(h.engine.calls).toHaveLength(1);

    const second = await extractRequest(alice.agent, alice.token, caseId, document.id, {
      retry: true,
    });
    expect(second.status).toBe(200);
    expect(second.body.extraction).toMatchObject({ status: 'error', retryable: true });
    expect(h.engine.calls).toHaveLength(2);

    // Budget exhausted: only an actual start is refused, and a malformed body is
    // still a request-validation error rather than a budget error.
    const limited = await extractRequest(alice.agent, alice.token, caseId, document.id, {
      retry: true,
    });
    expect(limited.status).toBe(429);
    expect(limited.body).toEqual({ error: 'rate-limited' });
    expect(Number(limited.headers['retry-after'])).toBeGreaterThanOrEqual(1);
    expect(h.engine.calls).toHaveLength(2);
    expect(
      (await extractRequest(alice.agent, alice.token, caseId, document.id, { extra: 1 })).status,
    ).toBe(400);
    expect(
      (await alice.agent.get('/api/extraction/capability').set('Host', HOST)).status,
    ).toBe(200);
    expect(
      (await alice.agent
        .get(`/api/cases/${caseId}/documents/${document.id}/extractions/latest`)
        .set('Host', HOST)).status,
    ).toBe(200);
  });

  it('refunds a start reservation when no engine run starts (F-07)', async () => {
    let failOnce = true;
    const h = await harness({
      enabled: true,
      startRateLimit: { limit: 1, windowMs: 60_000 },
      fileOps: {
        readFile: (path) => {
          if (failOnce) {
            failOnce = false;
            throw new Error('blob temporarily unavailable');
          }
          return readFileSync(path);
        },
      },
    });
    const alice = await account(h, 'extract-refund@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    h.engine.respond = async () => fixture.outcome;

    // The first claim cannot read the blob, so no engine starts and the
    // reservation must be refunded exactly once.
    const failedOpen = await extractRequest(alice.agent, alice.token, caseId, document.id);
    expect(failedOpen.status).toBe(503);
    expect(h.engine.calls).toHaveLength(0);
    expect(countRows(h, 'private_extraction_processing')).toBe(0);
    expect(countRows(h, 'private_extraction_reservations')).toBe(0);

    // With a budget of one, the refund makes this start possible.
    const stored = await extractRequest(alice.agent, alice.token, caseId, document.id);
    expect(stored.status).toBe(200);
    expect(stored.body.extraction).toMatchObject({ status: 'ready' });
    expect(h.engine.calls).toHaveLength(1);
  });

  it('refunds engine pre-spawn refusals so busy/degraded requests do not consume budget (F-07)', async () => {
    const h = await harness({
      enabled: true,
      startRateLimit: { limit: 1, windowMs: 60_000 },
    });
    const alice = await account(h, 'extract-prespawn@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);

    h.engine.respond = async () => ({ status: 'failed', kind: 'busy', reason: 'concurrency' });
    const busy = await extractRequest(alice.agent, alice.token, caseId, document.id);
    expect(busy.status).toBe(503);
    expect(busy.body).toEqual({ error: 'extraction-busy' });

    h.engine.respond = async () => ({ status: 'failed', kind: 'unavailable', reason: 'degraded' });
    const degraded = await extractRequest(alice.agent, alice.token, caseId, document.id);
    expect(degraded.status).toBe(503);
    expect(degraded.body).toEqual({ error: 'extraction-unavailable' });

    // With a budget of one, both refusals must have been refunded.
    h.engine.respond = async () => fixture.outcome;
    const stored = await extractRequest(alice.agent, alice.token, caseId, document.id);
    expect(stored.status).toBe(200);
    expect(stored.body.extraction).toMatchObject({ status: 'ready' });
    expect(h.engine.calls).toHaveLength(3);
  });

  it('fails closed and degrades capability when the start marker fails (F-02)', async () => {
    const h = await harness({ enabled: true });
    const alice = await account(h, 'extract-start-marker@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    h.engine.respond = async () => fixture.outcome;
    h.extractionStore.markStarted = () => {
      throw new Error('database unavailable');
    };

    const response = await extractRequest(alice.agent, alice.token, caseId, document.id);
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: 'unavailable' });
    expect(h.engine.calls).toHaveLength(0);
    expect(countRows(h, 'private_extractions')).toBe(0);
    expect(countRows(h, 'private_extraction_processing')).toBe(0);

    const capability = await alice.agent.get('/api/extraction/capability').set('Host', HOST);
    expect(capability.status).toBe(200);
    expect(capability.body).toMatchObject({ enabled: false, reason: 'degraded' });
    const read = await alice.agent
      .get(`/api/cases/${caseId}/documents/${document.id}/extractions/latest`)
      .set('Host', HOST);
    expect(read.status).toBe(503);
    expect(read.body).toEqual({ error: 'extraction-inactive' });
  });

  it('fails closed with Retry-After when the start-counter store fails (F-07)', async () => {
    const h = await harness({ enabled: true });
    const alice = await account(h, 'extract-counter@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    h.engine.respond = async () => fixture.outcome;
    h.auth.accountStore.db.exec('DROP TABLE private_extraction_rate_windows');

    const response = await extractRequest(alice.agent, alice.token, caseId, document.id);
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: 'extraction-unavailable' });
    expect(response.headers['retry-after']).toBe('60');
    expect(h.engine.calls).toHaveLength(0);
    expect(countRows(h, 'private_extractions')).toBe(0);
    expect(countRows(h, 'private_extraction_processing')).toBe(0);
  });

  it('leaves unrelated routes without extraction response headers', async () => {
    const h = await harness({ enabled: true });
    const health = await request(h.app).get('/api/health').set('Host', HOST);
    expect(health.status).toBe(200);
    expect(health.headers['x-content-type-options']).toBeUndefined();
  });

  it('never serves an older extractor generation and deletes it on re-extraction (T-I-7)', async () => {
    const h = await harness({ enabled: true });
    const alice = await account(h, 'extract-upgrade@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    const oldVersion = 'myra-l2-engine/r3+old';
    const oldMeta = {
      ownerId: alice.id,
      caseId,
      documentId: document.id,
      documentSha256: fixture.sha256,
      extractorVersion: oldVersion,
    };
    const claim = h.extractionStore.claim(oldMeta);
    expect(claim.kind).toBe('claimed');
    if (claim.kind !== 'claimed') throw new Error('old claim failed');
    h.extractionStore.markStarted({ attemptId: claim.attemptId, ownerId: alice.id });
    expect(
      h.extractionStore.finalize({
        ...oldMeta,
        attemptId: claim.attemptId,
        outcome: { ...storedOutcome(fixture.outcome, fixture.sha256), extractorVersion: oldVersion },
      }).status,
    ).toBe('stored');

    // The old row is present but is never served by the store or the API.
    expect(
      (h.auth.accountStore.db.prepare('SELECT COUNT(*) AS n FROM private_extractions').get() as { n: number }).n,
    ).toBe(1);
    expect(h.extractionStore.readLatest({ ownerId: alice.id, caseId, documentId: document.id })).toBeNull();
    const oldRead = await alice.agent
      .get(`/api/cases/${caseId}/documents/${document.id}/extractions/latest`)
      .set('Host', HOST);
    expect(oldRead.status).toBe(200);
    expect(oldRead.body.extraction).toBeNull();

    h.engine.respond = async () => fixture.outcome;
    const reextract = await extractRequest(alice.agent, alice.token, caseId, document.id);
    expect(reextract.status).toBe(200);
    expect(reextract.body.extraction).toMatchObject({ status: 'ready' });
    const rows = h.auth.accountStore.db
      .prepare('SELECT extractor_version FROM private_extractions')
      .all() as Array<{ extractor_version: string }>;
    expect(rows).toHaveLength(1);
    expect(rows[0]!.extractor_version).toBe(EXTRACTOR_VERSION);
  });

  it('can retry deletion of a document left in the error state (contract §9.1)', async () => {
    let failOnce = true;
    const h = await harness({
      enabled: true,
      fileOps: {
        unlink: (path) => {
          if (failOnce) {
            failOnce = false;
            throw new Error('sharing violation');
          }
          unlinkSync(path);
        },
      },
    });
    const alice = await account(h, 'delete-retry@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    storeExtraction(h, alice.id, caseId, document.id, fixture.sha256, fixture.outcome);

    const first = await alice.agent
      .delete(`/api/cases/${caseId}/documents/${document.id}`)
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', alice.token)
      .send({ confirm: true });
    expect(first.status).toBe(503);
    expect(countRows(h, 'private_extractions')).toBe(0);
    const errorRow = h.auth.accountStore.db
      .prepare('SELECT status FROM private_documents WHERE id = ?')
      .get(document.id) as { status: string };
    expect(errorRow.status).toBe('error');

    const retry = await alice.agent
      .delete(`/api/cases/${caseId}/documents/${document.id}`)
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', alice.token)
      .send({ confirm: true });
    expect(retry.status).toBe(204);
    const remaining = h.auth.accountStore.db
      .prepare('SELECT COUNT(*) AS n FROM private_documents WHERE id = ?')
      .get(document.id) as { n: number };
    expect(remaining.n).toBe(0);
  });

  it('re-checks authorization after the engine settles and stores nothing', async () => {
    const h = await harness({ enabled: true });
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
    const h = await harness({ enabled: true });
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

describe('extraction review PATCH API (CP-P5)', () => {
  function patchPath(
    caseId: string,
    documentId: string,
    extractionId: string,
    fieldId: string,
  ): string {
    return `/api/cases/${caseId}/documents/${documentId}/extractions/${extractionId}/fields/${fieldId}`;
  }

  function patchRequest(
    agent: ReturnType<typeof request.agent>,
    token: string,
    path: string,
    body: unknown,
  ): ReturnType<ReturnType<typeof request.agent>['patch']> {
    return agent
      .patch(path)
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token)
      .send(body as object);
  }

  interface ReviewFixture {
    h: Harness;
    alice: Awaited<ReturnType<typeof account>>;
    caseId: string;
    document: { id: string; sha256: string };
    extractionId: string;
    extractedField: string;
    unknownField: string;
    outcome: ChildOutcome;
  }

  async function reviewFixture(options: {
    enabled?: boolean;
    patchRateLimit?: { limit?: number; windowMs?: number };
  } = {}): Promise<ReviewFixture> {
    const h = await harness({ enabled: options.enabled ?? true, ...options });
    const alice = await account(h, 'review@example.test');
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
    return {
      h,
      alice,
      caseId,
      document,
      extractionId,
      extractedField: extractedFieldIds(fixture.outcome)[0]!,
      unknownField: unknownFieldIds(fixture.outcome)[0]!,
      outcome: fixture.outcome,
    };
  }

  it('confirms, corrects, marks unknown and reverts with whole-extraction responses', async () => {
    const f = await reviewFixture({ patchRateLimit: { limit: 100 } });
    const { h, alice, caseId, document, extractionId, extractedField, unknownField } = f;
    const rowBefore = h.auth.accountStore.db
      .prepare('SELECT payload FROM private_extractions WHERE id = ?')
      .get(extractionId) as { payload: Buffer };

    const confirm = await patchRequest(
      alice.agent,
      alice.token,
      patchPath(caseId, document.id, extractionId, extractedField),
      { expectedDataVersion: 1, action: 'confirm' },
    );
    expect(confirm.status).toBe(200);
    expectSafeHeaders(confirm);
    expect(confirm.headers['x-psc-session-ref']).toEqual(expect.any(String));
    expect(confirm.body).toMatchObject({
      accountId: alice.id,
      caseId,
      documentId: document.id,
      extraction: { id: extractionId, dataVersion: 2 },
    });
    const confirmedField = (
      confirm.body.extraction.fields as Array<{ id: string; review: unknown; reviewCount: number }>
    ).find((field) => field.id === extractedField)!;
    expect(confirmedField.review).toEqual({
      state: 'confirmed',
      revision: 2,
      reviewedAt: expect.any(Number),
    });
    expect(confirmedField.reviewCount).toBe(1);
    const rowAfter = h.auth.accountStore.db
      .prepare('SELECT payload FROM private_extractions WHERE id = ?')
      .get(extractionId) as { payload: Buffer };
    expect(rowAfter.payload.equals(rowBefore.payload)).toBe(true);

    const correct = await patchRequest(
      alice.agent,
      alice.token,
      patchPath(caseId, document.id, extractionId, extractedField),
      { expectedDataVersion: 2, action: 'correct', value: 'Synthetic corrected value' },
    );
    expect(correct.status).toBe(200);
    expect(correct.body.extraction.dataVersion).toBe(3);
    expect(
      (correct.body.extraction.fields as Array<{ id: string; review: unknown }>).find(
        (field) => field.id === extractedField,
      )!.review,
    ).toMatchObject({ state: 'corrected', value: 'Synthetic corrected value', revision: 3 });

    const notAllowed = await patchRequest(
      alice.agent,
      alice.token,
      patchPath(caseId, document.id, extractionId, unknownField),
      { expectedDataVersion: 3, action: 'confirm' },
    );
    expect(notAllowed.status).toBe(422);
    expect(notAllowed.body).toEqual({ error: 'review-not-allowed' });

    const marked = await patchRequest(
      alice.agent,
      alice.token,
      patchPath(caseId, document.id, extractionId, unknownField),
      { expectedDataVersion: 3, action: 'mark-unknown' },
    );
    expect(marked.status).toBe(200);
    expect(marked.body.extraction.dataVersion).toBe(4);

    const reverted = await patchRequest(
      alice.agent,
      alice.token,
      patchPath(caseId, document.id, extractionId, extractedField),
      { expectedDataVersion: 4, action: 'revert' },
    );
    expect(reverted.status).toBe(200);
    expect(reverted.body.extraction.dataVersion).toBe(5);
    const revertedField = (
      reverted.body.extraction.fields as Array<{ id: string; review: unknown; reviewCount: number }>
    ).find((field) => field.id === extractedField)!;
    expect(revertedField.review).toEqual({ state: 'unreviewed' });
    expect(revertedField.reviewCount).toBe(3);
  });

  it('rejects stale versions and serializes concurrent writes by version', async () => {
    const f = await reviewFixture();
    const path = patchPath(f.caseId, f.document.id, f.extractionId, f.extractedField);
    const first = await patchRequest(f.alice.agent, f.alice.token, path, {
      expectedDataVersion: 1,
      action: 'confirm',
    });
    expect(first.status).toBe(200);
    const stale = await patchRequest(f.alice.agent, f.alice.token, path, {
      expectedDataVersion: 1,
      action: 'correct',
      value: 'Synthetic stale write',
    });
    expect(stale.status).toBe(409);
    expect(stale.body).toEqual({ error: 'version-conflict', dataVersion: 2 });
    expect(countRows(f.h, 'private_extraction_reviews')).toBe(1);

    const [one, two] = await Promise.all([
      patchRequest(f.alice.agent, f.alice.token, path, {
        expectedDataVersion: 2,
        action: 'confirm',
      }),
      patchRequest(f.alice.agent, f.alice.token, path, {
        expectedDataVersion: 2,
        action: 'correct',
        value: 'Synthetic concurrent value',
      }),
    ]);
    expect([one.status, two.status].sort()).toEqual([200, 409]);
    expect(countRows(f.h, 'private_extraction_reviews')).toBe(2);
  });

  it('enforces correction value rules, NFC and the 1,000-unit bound', async () => {
    const f = await reviewFixture();
    const path = patchPath(f.caseId, f.document.id, f.extractionId, f.extractedField);
    const invalidValues = [
      'line\nfeed',
      'x'.repeat(1001),
      'bad\ud800',
      '   ',
      'has\u202econtrol',
    ];
    for (const value of invalidValues) {
      const response = await patchRequest(f.alice.agent, f.alice.token, path, {
        expectedDataVersion: 1,
        action: 'correct',
        value,
      });
      expect(response.status, JSON.stringify(value.slice(0, 20))).toBe(422);
      expect(response.body).toEqual({ error: 'invalid-value' });
    }
    const astral = '😀'.repeat(500);
    expect(astral.length).toBe(1000);
    const astralResponse = await patchRequest(f.alice.agent, f.alice.token, path, {
      expectedDataVersion: 1,
      action: 'correct',
      value: astral,
    });
    expect(astralResponse.status).toBe(200);
    expect(astralResponse.body.extraction.dataVersion).toBe(2);

    const nfc = await patchRequest(f.alice.agent, f.alice.token, path, {
      expectedDataVersion: 2,
      action: 'correct',
      value: 'e\u0301',
    });
    expect(nfc.status).toBe(200);
    expect(
      (nfc.body.extraction.fields as Array<{ id: string; review: unknown }>).find(
        (field) => field.id === f.extractedField,
      )!.review,
    ).toMatchObject({ state: 'corrected', value: '\u00e9' });
  });

  it('enforces the PATCH parser, body allowlist and path semantics', async () => {
    const f = await reviewFixture();
    const bob = await account(f.h, 'review-other@example.test');
    const path = patchPath(f.caseId, f.document.id, f.extractionId, f.extractedField);

    const unknownKey = await patchRequest(f.alice.agent, f.alice.token, path, {
      expectedDataVersion: 1,
      action: 'confirm',
      extra: 1,
    });
    expect(unknownKey.status).toBe(400);
    const missingVersion = await patchRequest(f.alice.agent, f.alice.token, path, {
      action: 'confirm',
    });
    expect(missingVersion.status).toBe(400);
    const wrongVersionType = await patchRequest(f.alice.agent, f.alice.token, path, {
      expectedDataVersion: '1',
      action: 'confirm',
    });
    expect(wrongVersionType.status).toBe(400);

    const wrongMediaType = await f.alice.agent
      .patch(path)
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', f.alice.token)
      .set('Content-Type', 'text/plain')
      .send('x'.repeat(10));
    expect(wrongMediaType.status).toBe(415);

    const oversized = await f.alice.agent
      .patch(path)
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', f.alice.token)
      .set('Content-Type', 'application/json')
      .send(`${JSON.stringify({ expectedDataVersion: 1, action: 'confirm' })}${' '.repeat(8193)}`);
    expect(oversized.status).toBe(413);

    const malformed = await f.alice.agent
      .patch(path)
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', f.alice.token)
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(malformed.status).toBe(400);
    expect(malformed.body).toEqual({ error: 'invalid-request' });

    const anonymous = request.agent(f.h.app);
    const unauthenticated = await anonymous
      .patch(`/API/CASES/${f.caseId}/DOCUMENTS/${f.document.id}/EXTRACTIONS/${f.extractionId}/FIELDS/${f.extractedField}/`)
      .set('Host', HOST)
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(unauthenticated.status).toBe(401);

    for (const badPath of [
      patchPath(f.caseId, f.document.id, 'not-an-extraction', f.extractedField),
      patchPath(f.caseId, f.document.id, f.extractionId, 'bogus'),
      patchPath(f.caseId, f.document.id, f.extractionId, 'f-99-999999-999999-document-type'),
      patchPath(f.caseId, f.document.id, f.extractionId, 'f-1-0-11-personal-notes'),
    ]) {
      const response = await patchRequest(f.alice.agent, f.alice.token, badPath, {
        expectedDataVersion: 1,
        action: 'confirm',
      });
      expect(response.status, badPath).toBe(404);
      expect(response.body).toEqual({ error: 'not-found' });
    }
    const foreign = await patchRequest(bob.agent, bob.token, path, {
      expectedDataVersion: 1,
      action: 'confirm',
    });
    expect(foreign.status).toBe(404);
    expectSafeHeaders(malformed);
  });

  it('refuses review of a failed record and unknown actions or revert-before-review', async () => {
    const f = await reviewFixture();
    const failedFixture = await readyFixture();
    const failedDoc = await uploadPdf(
      f.alice.agent,
      f.alice.token,
      f.caseId,
      failedFixture.bytes,
      'failed.pdf',
    );
    const failedClaim = f.h.extractionStore.claim({
      ownerId: f.alice.id,
      caseId: f.caseId,
      documentId: failedDoc.id,
      documentSha256: failedFixture.sha256,
      extractorVersion: EXTRACTOR_VERSION,
    });
    expect(failedClaim.kind).toBe('claimed');
    if (failedClaim.kind !== 'claimed') throw new Error('claim failed');
    f.h.extractionStore.markStarted({ attemptId: failedClaim.attemptId, ownerId: f.alice.id });
    expect(
      f.h.extractionStore.finalize({
        attemptId: failedClaim.attemptId,
        ownerId: f.alice.id,
        caseId: f.caseId,
        documentId: failedDoc.id,
        documentSha256: failedFixture.sha256,
        extractorVersion: EXTRACTOR_VERSION,
        outcome: {
          status: 'failed',
          outcome: { status: 'failed', kind: 'timeout', reason: 'wall' },
          retryable: true,
          documentSha256: failedFixture.sha256,
          extractorVersion: EXTRACTOR_VERSION,
        },
      }).status,
    ).toBe('stored');
    const failedRow = f.h.extractionStore.readLatest({
      ownerId: f.alice.id,
      caseId: f.caseId,
      documentId: failedDoc.id,
    });
    expect(failedRow).not.toBeNull();
    const failedPatch = await patchRequest(
      f.alice.agent,
      f.alice.token,
      patchPath(f.caseId, failedDoc.id, failedRow!.id, f.extractedField),
      { expectedDataVersion: 1, action: 'confirm' },
    );
    expect(failedPatch.status).toBe(409);
    expect(failedPatch.body).toEqual({ error: 'not-reviewable' });

    const revertBeforeReview = await patchRequest(
      f.alice.agent,
      f.alice.token,
      patchPath(f.caseId, f.document.id, f.extractionId, f.extractedField),
      { expectedDataVersion: 1, action: 'revert' },
    );
    expect(revertBeforeReview.status).toBe(422);
    expect(revertBeforeReview.body).toEqual({ error: 'review-not-allowed' });
  });

  it('rate-limits PATCH requests per account and leaves reads unthrottled (F-07)', async () => {
    const f = await reviewFixture({ patchRateLimit: { limit: 2, windowMs: 60_000 } });
    const path = patchPath(f.caseId, f.document.id, f.extractionId, f.extractedField);
    expect(
      (await patchRequest(f.alice.agent, f.alice.token, path, {
        expectedDataVersion: 1,
        action: 'confirm',
      })).status,
    ).toBe(200);
    expect(
      (await patchRequest(f.alice.agent, f.alice.token, path, {
        expectedDataVersion: 2,
        action: 'confirm',
      })).status,
    ).toBe(200);
    const limited = await patchRequest(f.alice.agent, f.alice.token, path, {
      expectedDataVersion: 3,
      action: 'confirm',
    });
    expect(limited.status).toBe(429);
    expect(limited.body).toEqual({ error: 'rate-limited' });
    expect(Number(limited.headers['retry-after'])).toBeGreaterThanOrEqual(1);
    expect(
      (await f.alice.agent
        .get(`/api/cases/${f.caseId}/documents/${f.document.id}/extractions/latest`)
        .set('Host', HOST)).status,
    ).toBe(200);
  });

  it('rejects PATCH while inactive and normalizes unknown methods', async () => {
    const f = await reviewFixture({ enabled: false });
    const path = patchPath(f.caseId, f.document.id, f.extractionId, f.extractedField);
    const inactive = await patchRequest(f.alice.agent, f.alice.token, path, {
      expectedDataVersion: 1,
      action: 'confirm',
    });
    expect(inactive.status).toBe(503);
    expect(inactive.body).toEqual({ error: 'extraction-inactive' });
    const wrongMethod = await f.alice.agent.get(path).set('Host', HOST);
    expect(wrongMethod.status).toBe(405);
    expect(wrongMethod.headers.allow).toBe('PATCH');
    expectSafeHeaders(wrongMethod);
  });

  it('refuses to send data when the session reference is unavailable', async () => {
    const f = await reviewFixture();
    f.h.auth.sessionReference = () => null;
    const response = await patchRequest(
      f.alice.agent,
      f.alice.token,
      patchPath(f.caseId, f.document.id, f.extractionId, f.extractedField),
      { expectedDataVersion: 1, action: 'confirm' },
    );
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: 'unavailable' });
  });

  it('returns 404 for a well-formed but absent field even when the correction value is invalid', async () => {
    const f = await reviewFixture();
    const absentField = 'f-9-0-5-case-number';
    const response = await patchRequest(
      f.alice.agent,
      f.alice.token,
      patchPath(f.caseId, f.document.id, f.extractionId, absentField),
      { expectedDataVersion: 1, action: 'correct', value: '   ' },
    );
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'not-found' });
  });

  it('returns 503 unavailable for a plaintext status/payload mismatch', async () => {
    const f = await reviewFixture();
    f.h.auth.accountStore.db
      .prepare("UPDATE private_extractions SET status = 'failed' WHERE id = ?")
      .run(f.extractionId);
    const response = await patchRequest(
      f.alice.agent,
      f.alice.token,
      patchPath(f.caseId, f.document.id, f.extractionId, f.extractedField),
      { expectedDataVersion: 1, action: 'confirm' },
    );
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: 'unavailable' });
  });

  it('fails closed through the internal-error boundary on an unexpected exception', async () => {
    const f = await reviewFixture();
    const original = f.h.extractionStore.readLatest;
    f.h.extractionStore.readLatest = () => {
      throw new Error('unexpected internal fault');
    };
    const response = await patchRequest(
      f.alice.agent,
      f.alice.token,
      patchPath(f.caseId, f.document.id, f.extractionId, f.extractedField),
      { expectedDataVersion: 1, action: 'confirm' },
    );
    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: 'internal' });
    f.h.extractionStore.readLatest = original;
  });

  it('enforces PATCH CSRF/Origin, response bound and integrity fail-closed paths', async () => {
    const f = await reviewFixture();
    const path = patchPath(f.caseId, f.document.id, f.extractionId, f.extractedField);

    const badOrigin = await f.alice.agent
      .patch(path)
      .set('Host', HOST)
      .set('Origin', 'https://evil.example')
      .set('x-csrf-token', f.alice.token)
      .send({ expectedDataVersion: 1, action: 'confirm' });
    expect(badOrigin.status).toBe(403);

    const noCsrf = await f.alice.agent
      .patch(path)
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .send({ expectedDataVersion: 1, action: 'confirm' });
    expect(noCsrf.status).toBe(403);

    const bounded = await harness({ enabled: true, responseLimitBytes: 32 });
    const boundedAlice = await account(bounded, 'review-bound@example.test');
    const boundedCase = await createCase(boundedAlice.agent, boundedAlice.token);
    const boundedFixture = await readyFixture();
    const boundedDoc = await uploadPdf(
      boundedAlice.agent,
      boundedAlice.token,
      boundedCase,
      boundedFixture.bytes,
    );
    const boundedExtraction = storeExtraction(
      bounded,
      boundedAlice.id,
      boundedCase,
      boundedDoc.id,
      boundedFixture.sha256,
      boundedFixture.outcome,
    );
    const boundedPath = patchPath(
      boundedCase,
      boundedDoc.id,
      boundedExtraction,
      extractedFieldIds(boundedFixture.outcome)[0]!,
    );
    const boundResponse = await patchRequest(boundedAlice.agent, boundedAlice.token, boundedPath, {
      expectedDataVersion: 1,
      action: 'confirm',
    });
    expect(boundResponse.status).toBe(503);
    expect(boundResponse.body).toEqual({ error: 'unavailable' });

    const oldVersion = 'myra-l2-engine/r3+old';
    const oldFixture = await readyFixture();
    const oldDoc = await uploadPdf(
      f.alice.agent,
      f.alice.token,
      f.caseId,
      oldFixture.bytes,
      'old-generation.pdf',
    );
    const oldMeta = {
      ownerId: f.alice.id,
      caseId: f.caseId,
      documentId: oldDoc.id,
      documentSha256: oldFixture.sha256,
      extractorVersion: oldVersion,
    };
    const oldClaim = f.h.extractionStore.claim(oldMeta);
    expect(oldClaim.kind).toBe('claimed');
    if (oldClaim.kind !== 'claimed') throw new Error('old claim failed');
    f.h.extractionStore.markStarted({ attemptId: oldClaim.attemptId, ownerId: f.alice.id });
    expect(
      f.h.extractionStore.finalize({
        ...oldMeta,
        attemptId: oldClaim.attemptId,
        outcome: {
          ...storedOutcome(oldFixture.outcome, oldFixture.sha256),
          extractorVersion: oldVersion,
        },
      }).status,
    ).toBe('stored');
    const oldRow = f.h.auth.accountStore.db
      .prepare('SELECT id FROM private_extractions WHERE document_id = ? AND extractor_version = ?')
      .get(oldDoc.id, oldVersion) as { id: string } | undefined;
    // The old generation row is never served: a PATCH addressing it is a 404.
    const nonCurrent = await patchRequest(
      f.alice.agent,
      f.alice.token,
      patchPath(f.caseId, oldDoc.id, oldRow?.id ?? f.extractionId, f.extractedField),
      { expectedDataVersion: 1, action: 'confirm' },
    );
    expect(nonCurrent.status).toBe(404);
    expect(nonCurrent.body).toEqual({ error: 'not-found' });

    const tamper = f.h.auth.accountStore.db
      .prepare('SELECT payload FROM private_extractions WHERE id = ?')
      .get(f.extractionId) as { payload: Buffer };
    const payload = Buffer.from(tamper.payload);
    payload[payload.length - 1] = (payload[payload.length - 1] ?? 0) ^ 1;
    f.h.auth.accountStore.db
      .prepare('UPDATE private_extractions SET payload = ? WHERE id = ?')
      .run(payload, f.extractionId);
    const tampered = await patchRequest(
      f.alice.agent,
      f.alice.token,
      path,
      { expectedDataVersion: 1, action: 'confirm' },
    );
    expect(tampered.status).toBe(503);
    expect(tampered.body).toEqual({ error: 'unavailable' });
  });

  it('fails closed with Retry-After when the PATCH counter store fails', async () => {
    const f = await reviewFixture();
    f.h.auth.accountStore.db.exec('DROP TABLE private_extraction_rate_windows');
    const response = await patchRequest(
      f.alice.agent,
      f.alice.token,
      patchPath(f.caseId, f.document.id, f.extractionId, f.extractedField),
      { expectedDataVersion: 1, action: 'confirm' },
    );
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: 'extraction-unavailable' });
    expect(response.headers['retry-after']).toBe('60');
  });

  it('enforces the 50-revision per-field review limit', async () => {
    const f = await reviewFixture({ patchRateLimit: { limit: 100, windowMs: 60_000 } });
    const path = patchPath(f.caseId, f.document.id, f.extractionId, f.extractedField);
    for (let revision = 1; revision <= 50; revision += 1) {
      const response = await patchRequest(f.alice.agent, f.alice.token, path, {
        expectedDataVersion: revision,
        action: 'confirm',
      });
      expect(response.status, `revision ${revision}`).toBe(200);
    }
    const overLimit = await patchRequest(f.alice.agent, f.alice.token, path, {
      expectedDataVersion: 51,
      action: 'confirm',
    });
    expect(overLimit.status).toBe(422);
    expect(overLimit.body).toEqual({ error: 'review-limit' });
  }, 60_000);
});

describe('CP-P9 manual assertions', () => {
  async function manualFixture(): Promise<{
    h: Harness;
    alice: { agent: ReturnType<typeof request.agent>; token: string; id: string };
    caseId: string;
    document: { id: string; sha256: string };
  }> {
    const h = await harness({ enabled: true });
    const alice = await account(h, 'manual@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    return { h, alice, caseId, document };
  }

  it('creates, confirms, exposes in context only when confirmed, edits and revokes', async () => {
    const { h, alice, caseId, document } = await manualFixture();
    const created = await manualRequest(alice.agent, alice.token, 'post', caseId, document.id, {
      fieldId: 'document-type',
      page: 1,
      value: 'Synthetic manual notice',
    });
    expect(created.status).toBe(201);
    expect(created.body.assertion).toMatchObject({
      fieldId: 'document-type',
      page: 1,
      value: 'Synthetic manual notice',
      confirmationState: 'pending',
      source: 'manual_assertion',
      notIndependentlyVerified: true,
      revision: 1,
    });
    expectSafeHeaders(created);
    expect(created.headers['x-psc-session-ref']).toBeTruthy();
    const assertionId = (created.body.assertion as { id: string }).id;
    const payload = h.auth.accountStore.db
      .prepare('SELECT payload FROM private_manual_assertions WHERE id = ?')
      .get(assertionId) as { payload: Buffer };
    expect(payload.payload.includes(Buffer.from('Synthetic manual notice'))).toBe(false);
    expect(countRows(h, 'private_extractions')).toBe(0);
    expect(h.engine.calls).toHaveLength(0);

    const pendingList = await alice.agent
      .get(manualPath(caseId, document.id))
      .set('Host', HOST);
    expect(pendingList.status).toBe(200);
    expect(pendingList.body.assertions).toEqual([]);

    const confirmed = await manualRequest(
      alice.agent,
      alice.token,
      'patch',
      caseId,
      document.id,
      { action: 'confirm', expectedDataVersion: 1 },
      assertionId,
    );
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.assertion).toMatchObject({ confirmationState: 'confirmed', revision: 2 });
    const confirmedList = await alice.agent
      .get(manualPath(caseId, document.id))
      .set('Host', HOST);
    expect(confirmedList.body.assertions).toHaveLength(1);
    expect(confirmedList.body.assertions[0]).toMatchObject({
      value: 'Synthetic manual notice',
      notIndependentlyVerified: true,
    });
    const context = await alice.agent.get(`/api/cases/${caseId}/context`).set('Host', HOST);
    expect(context.status).toBe(200);
    expect(context.body.entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          assertionId,
          basis: 'manual-assertion',
          source: 'manual_assertion',
          value: 'Synthetic manual notice',
          notIndependentlyVerified: true,
        }),
      ]),
    );

    const edited = await manualRequest(
      alice.agent,
      alice.token,
      'patch',
      caseId,
      document.id,
      { action: 'edit', expectedDataVersion: 2, value: 'Synthetic edited manual', page: 2 },
      assertionId,
    );
    expect(edited.status).toBe(200);
    expect(edited.body.assertion).toMatchObject({ confirmationState: 'pending', revision: 3, page: 2 });
    const afterEditList = await alice.agent
      .get(manualPath(caseId, document.id))
      .set('Host', HOST);
    expect(afterEditList.body.assertions).toEqual([]);
    const reconfirmed = await manualRequest(
      alice.agent,
      alice.token,
      'patch',
      caseId,
      document.id,
      { action: 'confirm', expectedDataVersion: 3 },
      assertionId,
    );
    expect(reconfirmed.status).toBe(200);
    const revoked = await manualRequest(
      alice.agent,
      alice.token,
      'patch',
      caseId,
      document.id,
      { action: 'revoke', expectedDataVersion: 4 },
      assertionId,
    );
    expect(revoked.status).toBe(200);
    expect(revoked.body.assertion).toMatchObject({ confirmationState: 'revoked' });
    const afterRevoke = await alice.agent
      .get(manualPath(caseId, document.id))
      .set('Host', HOST);
    expect(afterRevoke.body.assertions).toEqual([]);
    const contextAfterRevoke = await alice.agent.get(`/api/cases/${caseId}/context`).set('Host', HOST);
    expect(contextAfterRevoke.body.entries).toEqual([]);
  });

  it('rejects invalid bodies/values, foreign owners, stale versions and preserves 404 semantics', async () => {
    const { h, alice, caseId, document } = await manualFixture();
    const bob = await account(h, 'manual-foreign@example.test');
    const foreign = await manualRequest(bob.agent, bob.token, 'post', caseId, document.id, {
      fieldId: 'document-type',
      page: 1,
      value: 'Synthetic foreign',
    });
    expect(foreign.status).toBe(404);
    const invalidField = await manualRequest(alice.agent, alice.token, 'post', caseId, document.id, {
      fieldId: 'not-a-field',
      page: 1,
      value: 'Synthetic manual',
    });
    expect(invalidField.status).toBe(422);
    const invalidValue = await manualRequest(alice.agent, alice.token, 'post', caseId, document.id, {
      fieldId: 'document-type',
      page: 1,
      value: '   ',
    });
    expect(invalidValue.status).toBe(422);
    const malformed = await manualRequest(alice.agent, alice.token, 'post', caseId, document.id, {
      fieldId: 'document-type',
      page: 1,
    });
    expect(malformed.status).toBe(400);
    const created = await manualRequest(alice.agent, alice.token, 'post', caseId, document.id, {
      fieldId: 'document-type',
      page: 1,
      value: 'Synthetic manual',
    });
    expect(created.status).toBe(201);
    const assertionId = (created.body.assertion as { id: string }).id;
    const conflict = await manualRequest(
      alice.agent,
      alice.token,
      'patch',
      caseId,
      document.id,
      { action: 'confirm', expectedDataVersion: 9 },
      assertionId,
    );
    expect(conflict.status).toBe(409);
    expect(conflict.body).toMatchObject({ error: 'version-conflict', dataVersion: 1 });

    // F-06: manual-assertion mutations parse locally after auth; malformed
    // bodies are 401 for anonymous callers rather than global-parser errors.
    const anonymous = request.agent(h.app);
    const unauthenticatedMalformed = await anonymous
      .post(manualPath(caseId, document.id))
      .set('Host', HOST)
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(unauthenticatedMalformed.status).toBe(401);
  });

  it('cascades manual assertions with document deletion and does not mutate extraction rows', async () => {
    const { h, alice, caseId, document } = await manualFixture();
    const created = await manualRequest(alice.agent, alice.token, 'post', caseId, document.id, {
      fieldId: 'document-type',
      page: 1,
      value: 'Synthetic manual deletion',
    });
    expect(created.status).toBe(201);
    const assertionId = (created.body.assertion as { id: string }).id;
    await manualRequest(
      alice.agent,
      alice.token,
      'patch',
      caseId,
      document.id,
      { action: 'confirm', expectedDataVersion: 1 },
      assertionId,
    );
    expect(countRows(h, 'private_extractions')).toBe(0);
    const deletion = await alice.agent
      .delete(`/api/cases/${caseId}/documents/${document.id}`)
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', alice.token)
      .send({ confirm: true });
    expect(deletion.status).toBe(204);
    expect(countRows(h, 'private_manual_assertions')).toBe(0);
    expect(countRows(h, 'private_manual_assertion_revisions')).toBe(0);
    expect(countRows(h, 'private_extractions')).toBe(0);
  });
});

describe('case context and upgrade warning (CP-P6)', () => {
  it('mounts a degraded capability and fail-closed extraction routes when wiring is unavailable', async () => {
    const h = await harness({ enabled: true });
    const router = createUnavailableExtractionRouter(h.auth);
    const degradedApp = createApp({
      hasApiKey: false,
      readApiKey: () => null,
      fetchImpl: (async () => {
        throw new Error('provider must not be called');
      }) as never,
      registry: new AttemptRegistry({ clock: { now: () => Date.now() }, tokenTtlMs: 60_000 }),
      clock: { now: () => Date.now() },
      auth: h.auth,
      extraction: { router },
    });
    const alice = await account({ ...h, app: degradedApp }, 'degraded-router@example.test');
    const capability = await alice.agent.get('/api/extraction/capability').set('Host', HOST);
    expect(capability.status).toBe(200);
    expect(capability.body).toMatchObject({ enabled: false, reason: 'degraded' });
    const context = await alice.agent
      .get('/api/cases/case_aaaaaaaaaaaaaaaaaaaaaa/context')
      .set('Host', HOST);
    expect(context.status).toBe(503);
    expect(context.body).toEqual({ error: 'extraction-unavailable' });
    expect(context.headers['retry-after']).toBe('60');
  });

  async function reviewedFixture(contextLimits?: { maxEntries?: number; maxBytes?: number }) {
    const h = await harness({ enabled: true, ...(contextLimits === undefined ? {} : { contextLimits }) });
    const alice = await account(h, 'context@example.test');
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
    return { h, alice, caseId, fixture, document, extractionId };
  }

  function storeOldGeneration(
    h: Harness,
    alice: { id: string },
    caseId: string,
    document: { id: string },
    fixture: { sha256: string; outcome: ChildOutcome },
    oldVersion: string,
  ): void {
    const oldMeta = {
      ownerId: alice.id,
      caseId,
      documentId: document.id,
      documentSha256: fixture.sha256,
      extractorVersion: oldVersion,
    };
    const claim = h.extractionStore.claim(oldMeta);
    expect(claim.kind).toBe('claimed');
    if (claim.kind !== 'claimed') throw new Error('old claim failed');
    h.extractionStore.markStarted({ attemptId: claim.attemptId, ownerId: alice.id });
    expect(
      h.extractionStore.finalize({
        ...oldMeta,
        attemptId: claim.attemptId,
        outcome: { ...storedOutcome(fixture.outcome, fixture.sha256), extractorVersion: oldVersion },
      }).status,
    ).toBe('stored');
    expect(h.extractionStore.readLatest({ ownerId: alice.id, caseId, documentId: document.id })).toBeNull();
    h.extractionStore.reconcile();
  }

  async function upgradeFixture(): Promise<{
    h: Harness;
    alice: { agent: ReturnType<typeof request.agent>; token: string; id: string };
    caseId: string;
    fixture: { bytes: Buffer; outcome: ChildOutcome; sha256: string };
    document: { id: string; sha256: string };
    oldVersion: string;
  }> {
    const h = await harness({ enabled: true });
    const alice = await account(h, 'upgrade@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    const oldVersion = 'myra-l2-engine/r3+old';
    storeOldGeneration(h, alice, caseId, document, fixture, oldVersion);
    return { h, alice, caseId, fixture, document, oldVersion };
  }

  it('warns with §19 deadline shape and blocks re-extraction until acknowledgement', async () => {
    const { h, alice, caseId, fixture, document, oldVersion } = await upgradeFixture();
    const warning = await alice.agent
      .get(`/api/cases/${caseId}/documents/${document.id}/extractions/latest`)
      .set('Host', HOST);
    expect(warning.status).toBe(200);
    expect(warning.body).toMatchObject({
      extraction: null,
      upgrade: {
        oldExtractorVersions: [oldVersion],
        newExtractorVersion: EXTRACTOR_VERSION,
        reviewLoss: false,
      },
    });
    const upgrade = warning.body.upgrade as { deletionAt: number; deletionAtIso: string };
    expect(Number.isSafeInteger(upgrade.deletionAt)).toBe(true);
    expect(upgrade.deletionAtIso).toBe(new Date(upgrade.deletionAt).toISOString());

    const blocked = await extractRequest(alice.agent, alice.token, caseId, document.id);
    expect(blocked.status).toBe(409);
    expect(blocked.body).toMatchObject({
      error: 'upgrade-acknowledgement-required',
      upgrade: { oldExtractorVersions: [oldVersion], reviewLoss: false },
    });
    expect(h.engine.calls).toHaveLength(0);
    expect(countRows(h, 'private_extractions')).toBe(1);
    expect(countRows(h, 'private_extraction_invalidation')).toBe(1);

    const ack = await ackRequest(alice.agent, alice.token, caseId, document.id);
    expect(ack.status).toBe(200);
    expect(ack.body).toMatchObject({ accountId: alice.id, caseId, documentId: document.id, acknowledged: true });
    expect(ack.body.deletionAt).toBe(upgrade.deletionAt);
    expectSafeHeaders(ack);
    expect(ack.headers['x-psc-session-ref']).toBeTruthy();
    expect(countRows(h, 'private_extractions')).toBe(0);
    expect(countRows(h, 'private_extraction_invalidation')).toBe(0);

    const afterAck = await alice.agent
      .get(`/api/cases/${caseId}/documents/${document.id}/extractions/latest`)
      .set('Host', HOST);
    expect(afterAck.status).toBe(200);
    expect(afterAck.body.extraction).toBeNull();
    expect(afterAck.body).not.toHaveProperty('upgrade');

    h.engine.respond = async () => fixture.outcome;
    const extracted = await extractRequest(alice.agent, alice.token, caseId, document.id);
    expect(extracted.status).toBe(200);
    expect(extracted.body.extraction).toMatchObject({ status: 'ready' });
    expect(h.engine.calls).toHaveLength(1);
  });

  it('serializes concurrent acknowledgements to exactly one destructive winner', async () => {
    const { h, alice, caseId, document } = await upgradeFixture();
    const [first, second] = await Promise.all([
      ackRequest(alice.agent, alice.token, caseId, document.id),
      ackRequest(alice.agent, alice.token, caseId, document.id),
    ]);
    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([200, 404]);
    expect(countRows(h, 'private_extractions')).toBe(0);
    expect(countRows(h, 'private_extraction_invalidation')).toBe(0);
  });

  it('returns uniform 404 for foreign acknowledgement and enforces the shared mutation budget', async () => {
    const { h, alice, caseId, document } = await upgradeFixture();
    const bob = await account(h, 'ack-foreign@example.test');
    const foreign = await ackRequest(bob.agent, bob.token, caseId, document.id);
    expect(foreign.status).toBe(404);
    expect(foreign.body).toEqual({ error: 'not-found' });

    const limited = await harness({
      enabled: true,
      patchRateLimit: { limit: 1, windowMs: 60_000 },
    });
    const carol = await account(limited, 'ack-budget@example.test');
    const limitedCase = await createCase(carol.agent, carol.token);
    const fixture = await readyFixture();
    const limitedDocument = await uploadPdf(carol.agent, carol.token, limitedCase, fixture.bytes);
    storeOldGeneration(limited, carol, limitedCase, limitedDocument, fixture, 'myra-l2-engine/r3+old');
    const accepted = await ackRequest(carol.agent, carol.token, limitedCase, limitedDocument.id);
    expect(accepted.status).toBe(200);
    // Create a second outdated generation after acknowledgement; the shared
    // 60/minute mutation budget has already been consumed by the accepted ack.
    const secondOld = 'myra-l2-engine/r2+older';
    const claim = limited.extractionStore.claim({
      ownerId: carol.id,
      caseId: limitedCase,
      documentId: limitedDocument.id,
      documentSha256: fixture.sha256,
      extractorVersion: secondOld,
    });
    expect(claim.kind).toBe('claimed');
    if (claim.kind !== 'claimed') throw new Error('second old claim failed');
    limited.extractionStore.markStarted({ attemptId: claim.attemptId, ownerId: carol.id });
    expect(
      limited.extractionStore.finalize({
        attemptId: claim.attemptId,
        ownerId: carol.id,
        caseId: limitedCase,
        documentId: limitedDocument.id,
        documentSha256: fixture.sha256,
        extractorVersion: secondOld,
        outcome: { ...storedOutcome(fixture.outcome, fixture.sha256), extractorVersion: secondOld },
      }).status,
    ).toBe('stored');
    limited.extractionStore.reconcile();
    const overBudget = await ackRequest(carol.agent, carol.token, limitedCase, limitedDocument.id);
    expect(overBudget.status).toBe(429);
    expect(overBudget.body).toEqual({ error: 'rate-limited' });
    expect(overBudget.headers['retry-after']).toBeDefined();
  });

  it('does not let retry:true bypass the pending-notice 409 or consume a reservation', async () => {
    const { h, alice, caseId, document } = await upgradeFixture();
    expect(countRows(h, 'private_extraction_reservations')).toBe(0);
    const blocked = await extractRequest(alice.agent, alice.token, caseId, document.id, { retry: true });
    expect(blocked.status).toBe(409);
    expect(blocked.body).toMatchObject({ error: 'upgrade-acknowledgement-required' });
    expect(countRows(h, 'private_extraction_reservations')).toBe(0);
    expect(countRows(h, 'private_extraction_processing')).toBe(0);
    expect(h.engine.calls).toHaveLength(0);
  });

  it('returns the pending-notice 409 instead of replaying a current row', async () => {
    const { h, alice, caseId, fixture, document } = await upgradeFixture();
    const meta = {
      ownerId: alice.id,
      caseId,
      documentId: document.id,
      documentSha256: fixture.sha256,
      extractorVersion: EXTRACTOR_VERSION,
    };
    const claim = h.extractionStore.claim(meta);
    expect(claim.kind).toBe('claimed');
    if (claim.kind !== 'claimed') throw new Error('current claim failed');
    h.extractionStore.markStarted({ attemptId: claim.attemptId, ownerId: alice.id });
    expect(
      h.extractionStore.finalize({
        ...meta,
        attemptId: claim.attemptId,
        outcome: storedOutcome(fixture.outcome, fixture.sha256),
      }).status,
    ).toBe('stored');
    const latest = await alice.agent
      .get(`/api/cases/${caseId}/documents/${document.id}/extractions/latest`)
      .set('Host', HOST);
    expect(latest.status).toBe(200);
    expect(latest.body.extraction).toMatchObject({ status: 'ready' });
    expect(latest.body).toHaveProperty('upgrade');
    const blocked = await extractRequest(alice.agent, alice.token, caseId, document.id);
    expect(blocked.status).toBe(409);
    expect(blocked.body).toMatchObject({ error: 'upgrade-acknowledgement-required' });
    expect(h.engine.calls).toHaveLength(0);
  });

  it('acknowledges multiple outdated generations through one HTTP request', async () => {
    const { h, alice, caseId, fixture, document, oldVersion } = await upgradeFixture();
    const secondOld = 'myra-l2-engine/r2+older';
    const claim = h.extractionStore.claim({
      ownerId: alice.id,
      caseId,
      documentId: document.id,
      documentSha256: fixture.sha256,
      extractorVersion: secondOld,
    });
    expect(claim.kind).toBe('claimed');
    if (claim.kind !== 'claimed') throw new Error('second old claim failed');
    h.extractionStore.markStarted({ attemptId: claim.attemptId, ownerId: alice.id });
    expect(
      h.extractionStore.finalize({
        attemptId: claim.attemptId,
        ownerId: alice.id,
        caseId,
        documentId: document.id,
        documentSha256: fixture.sha256,
        extractorVersion: secondOld,
        outcome: { ...storedOutcome(fixture.outcome, fixture.sha256), extractorVersion: secondOld },
      }).status,
    ).toBe('stored');
    h.extractionStore.reconcile();
    const warning = await alice.agent
      .get(`/api/cases/${caseId}/documents/${document.id}/extractions/latest`)
      .set('Host', HOST);
    expect(warning.body.upgrade.oldExtractorVersions).toEqual(
      [secondOld, oldVersion].sort(),
    );
    const ack = await ackRequest(alice.agent, alice.token, caseId, document.id);
    expect(ack.status).toBe(200);
    expect(countRows(h, 'private_extractions')).toBe(0);
    expect(countRows(h, 'private_extraction_invalidation')).toBe(0);
  });

  it('returns uniform 404 for acknowledgement after expiry has swept the notice', async () => {
    const clock = { now: Date.now() };
    const h = await harness({ enabled: true, now: () => clock.now });
    const alice = await account(h, 'ack-expired@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    storeOldGeneration(h, alice, caseId, document, fixture, 'myra-l2-engine/r3+old');
    clock.now += 30 * 24 * 60 * 60 * 1000;
    const ack = await ackRequest(alice.agent, alice.token, caseId, document.id);
    expect(ack.status).toBe(404);
    expect(ack.body).toEqual({ error: 'not-found' });
    expect(countRows(h, 'private_extractions')).toBe(0);
    expect(countRows(h, 'private_extraction_invalidation')).toBe(0);
  });

  it('keeps current reads available while retention storage is degraded and refuses new starts', async () => {
    let degraded = false;
    const h = await harness({ enabled: true, retentionDegraded: () => degraded });
    const alice = await account(h, 'retention-degraded@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    storeExtraction(h, alice.id, caseId, document.id, fixture.sha256, fixture.outcome);
    degraded = true;
    const capability = await alice.agent.get('/api/extraction/capability').set('Host', HOST);
    expect(capability.status).toBe(200);
    expect(capability.body).toMatchObject({ enabled: false, reason: 'degraded' });
    const latest = await alice.agent
      .get(`/api/cases/${caseId}/documents/${document.id}/extractions/latest`)
      .set('Host', HOST);
    expect(latest.status).toBe(200);
    expect(latest.body.extraction).toMatchObject({ status: 'ready' });
    const context = await alice.agent.get(`/api/cases/${caseId}/context`).set('Host', HOST);
    expect(context.status).toBe(200);
    h.engine.respond = async () => fixture.outcome;
    const refused = await extractRequest(alice.agent, alice.token, caseId, document.id);
    expect(refused.status).toBe(503);
    expect(refused.body).toEqual({ error: 'extraction-unavailable' });
    expect(refused.headers['retry-after']).toBe('60');
  });

  it('continues current-generation reads when degraded cleanup itself fails', async () => {
    let degraded = false;
    const h = await harness({ enabled: true, retentionDegraded: () => degraded });
    const alice = await account(h, 'retention-cleanup-fail@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    storeExtraction(h, alice.id, caseId, document.id, fixture.sha256, fixture.outcome);
    degraded = true;
    h.extractionStore.sweepExpired = () => {
      throw new Error('storage-write-failure');
    };
    const latest = await alice.agent
      .get(`/api/cases/${caseId}/documents/${document.id}/extractions/latest`)
      .set('Host', HOST);
    expect(latest.status).toBe(200);
    expect(latest.body.extraction).toMatchObject({ status: 'ready' });
    const context = await alice.agent.get(`/api/cases/${caseId}/context`).set('Host', HOST);
    expect(context.status).toBe(200);
  });

  it('isolates sweep-only degradation, fails new starts, and recovers after a successful sweep', async () => {
    const h = await harness({ enabled: true });
    const alice = await account(h, 'sweep-degraded@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    storeExtraction(h, alice.id, caseId, document.id, fixture.sha256, fixture.outcome);
    const originalSweep = h.extractionStore.sweepExpired.bind(h.extractionStore);
    h.extractionStore.sweepExpired = () => {
      throw new Error('storage-write-failure');
    };
    const failedRead = await alice.agent
      .get(`/api/cases/${caseId}/documents/${document.id}/extractions/latest`)
      .set('Host', HOST);
    expect(failedRead.status).toBe(200);
    const degradedCapability = await alice.agent.get('/api/extraction/capability').set('Host', HOST);
    expect(degradedCapability.body).toMatchObject({ enabled: false, reason: 'degraded' });
    h.engine.respond = async () => fixture.outcome;
    const refused = await extractRequest(alice.agent, alice.token, caseId, document.id);
    expect(refused.status).toBe(503);
    expect(refused.body).toEqual({ error: 'extraction-unavailable' });
    expect(refused.headers['retry-after']).toBe('60');
    expect(countRows(h, 'private_extraction_reservations')).toBe(0);
    h.extractionStore.sweepExpired = originalSweep;
    const recoveredRead = await alice.agent
      .get(`/api/cases/${caseId}/documents/${document.id}/extractions/latest`)
      .set('Host', HOST);
    expect(recoveredRead.status).toBe(200);
    const recoveredCapability = await alice.agent.get('/api/extraction/capability').set('Host', HOST);
    expect(recoveredCapability.body).toMatchObject({ enabled: true, reason: null });
  });

  it('refuses acknowledgement while extraction is inactive and fails closed on storage errors', async () => {
    const inactive = await harness({ enabled: false });
    const inactiveAlice = await account(inactive, 'ack-inactive@example.test');
    const inactiveCase = await createCase(inactiveAlice.agent, inactiveAlice.token);
    const inactiveFixture = await readyFixture();
    const inactiveDocument = await uploadPdf(
      inactiveAlice.agent,
      inactiveAlice.token,
      inactiveCase,
      inactiveFixture.bytes,
    );
    const refused = await ackRequest(
      inactiveAlice.agent,
      inactiveAlice.token,
      inactiveCase,
      inactiveDocument.id,
    );
    expect(refused.status).toBe(503);
    expect(refused.body).toEqual({ error: 'extraction-inactive' });

    const { h, alice, caseId, document } = await upgradeFixture();
    h.auth.accountStore.db.exec('DROP TABLE private_extraction_invalidation');
    const latest = await alice.agent
      .get(`/api/cases/${caseId}/documents/${document.id}/extractions/latest`)
      .set('Host', HOST);
    expect(latest.status).toBe(503);
    expect(latest.body).toEqual({ error: 'unavailable' });
    const ack = await ackRequest(alice.agent, alice.token, caseId, document.id);
    expect(ack.status).toBe(503);
    // A mutation after a failed retention sweep is refused as degraded storage,
    // not as an unconfigured feature.
    expect(ack.body).toEqual({ error: 'extraction-unavailable' });
    expect(ack.headers['retry-after']).toBe('60');
  });

  it('acknowledgement fails closed on missing notices and malformed input', async () => {
    const h = await harness({ enabled: true });
    const alice = await account(h, 'ack-inputs@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    const noNotice = await ackRequest(alice.agent, alice.token, caseId, document.id);
    expect(noNotice.status).toBe(404);
    expect(noNotice.body).toEqual({ error: 'not-found' });
    const badBody = await ackRequest(alice.agent, alice.token, caseId, document.id, { x: 1 });
    expect(badBody.status).toBe(400);
    expect(badBody.body).toEqual({ error: 'invalid-request' });
    const oversized = await ackRequest(
      alice.agent,
      alice.token,
      caseId,
      document.id,
      { x: 'a'.repeat(100) },
    );
    expect(oversized.status).toBe(413);
    expect(oversized.body).toEqual({ error: 'payload-too-large' });
    const badMedia = await alice.agent
      .post(ackPath(caseId, document.id))
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', alice.token)
      .set('Content-Type', 'text/plain')
      .send('{}');
    expect(badMedia.status).toBe(415);
    expect(badMedia.body).toEqual({ error: 'unsupported-media-type' });
    const badOrigin = await alice.agent
      .post(ackPath(caseId, document.id))
      .set('Host', HOST)
      .set('Origin', 'http://127.0.0.1:9999')
      .set('x-csrf-token', alice.token);
    expect(badOrigin.status).toBe(403);

    // F-06 bypass: malformed ack bodies are rejected by the local parser only
    // after authentication; a trailing-slash variant also cannot reach the
    // global parser before auth.
    const malformed = await alice.agent
      .post(ackPath(caseId, document.id))
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', alice.token)
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(malformed.status).toBe(400);
    expect(malformed.body).toEqual({ error: 'invalid-request' });
    const anonymous = request.agent(h.app);
    const unauthenticatedMalformed = await anonymous
      .post(ackPath(caseId, document.id))
      .set('Host', HOST)
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(unauthenticatedMalformed.status).toBe(401);
    const noncanonical = await anonymous
      .post(`/API/CASES/${caseId}/DOCUMENTS/${document.id}/EXTRACTIONS/INVALIDATION/ACK/`)
      .set('Host', HOST)
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(noncanonical.status).toBe(401);
  });

  it('filters expired warnings and deletes overdue data before serving reads', async () => {
    const clock = { now: Date.now() };
    const h = await harness({ enabled: true, now: () => clock.now });
    const alice = await account(h, 'expiry@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    storeOldGeneration(h, alice, caseId, document, fixture, 'myra-l2-engine/r3+old');
    expect(countRows(h, 'private_extraction_invalidation')).toBe(1);
    clock.now += 30 * 24 * 60 * 60 * 1000;
    const latest = await alice.agent
      .get(`/api/cases/${caseId}/documents/${document.id}/extractions/latest`)
      .set('Host', HOST);
    expect(latest.status).toBe(200);
    expect(latest.body.extraction).toBeNull();
    expect(latest.body).not.toHaveProperty('upgrade');
    expect(countRows(h, 'private_extractions')).toBe(0);
    expect(countRows(h, 'private_extraction_invalidation')).toBe(0);
  });

  it('purges an outstanding upgrade notice with document/case deletion (F-08)', async () => {
    const h = await harness({ enabled: true });
    const alice = await account(h, 'upgrade-delete@example.test');
    const caseId = await createCase(alice.agent, alice.token);
    const fixture = await readyFixture();
    const document = await uploadPdf(alice.agent, alice.token, caseId, fixture.bytes);
    const oldVersion = 'myra-l2-engine/r3+old';
    const oldMeta = {
      ownerId: alice.id,
      caseId,
      documentId: document.id,
      documentSha256: fixture.sha256,
      extractorVersion: oldVersion,
    };
    const claim = h.extractionStore.claim(oldMeta);
    expect(claim.kind).toBe('claimed');
    if (claim.kind !== 'claimed') throw new Error('old claim failed');
    h.extractionStore.markStarted({ attemptId: claim.attemptId, ownerId: alice.id });
    expect(
      h.extractionStore.finalize({
        ...oldMeta,
        attemptId: claim.attemptId,
        outcome: { ...storedOutcome(fixture.outcome, fixture.sha256), extractorVersion: oldVersion },
      }).status,
    ).toBe('stored');
    h.extractionStore.reconcile();
    expect(
      (h.auth.accountStore.db.prepare('SELECT COUNT(*) AS n FROM private_extraction_invalidation').get() as { n: number }).n,
    ).toBe(1);
    const deletion = await alice.agent
      .delete(`/api/cases/${caseId}/documents/${document.id}`)
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', alice.token)
      .send({ confirm: true });
    expect(deletion.status).toBe(204);
    expect(
      (h.auth.accountStore.db.prepare('SELECT COUNT(*) AS n FROM private_extraction_invalidation').get() as { n: number }).n,
    ).toBe(0);
    const read = await alice.agent
      .get(`/api/cases/${caseId}/documents/${document.id}/extractions/latest`)
      .set('Host', HOST);
    expect(read.status).toBe(404);
  });

  it('returns only reviewed entries with trust labels and excludes unreviewed/other cases', async () => {
    const { h, alice, caseId, fixture, document, extractionId } = await reviewedFixture();
    const extracted = extractedFieldIds(fixture.outcome);
    const unknown = unknownFieldIds(fixture.outcome);
    expect(extracted.length).toBeGreaterThanOrEqual(2);
    expect(unknown.length).toBeGreaterThanOrEqual(1);
    const first = extracted[0]!;
    const second = extracted[1]!;
    const third = unknown[0]!;
    const reviews = [
      { fieldId: first, action: 'confirm' as const, expectedDataVersion: 1 },
      { fieldId: second, action: 'confirm' as const, expectedDataVersion: 2 },
      { fieldId: third, action: 'mark-unknown' as const, expectedDataVersion: 3 },
    ];
    for (const review of reviews) {
      expect(
        h.reviewStore.addReview({
          ownerId: alice.id,
          caseId,
          documentId: document.id,
          extractionId,
          fieldId: review.fieldId,
          action: review.action,
          expectedDataVersion: review.expectedDataVersion,
        }).status,
      ).toBe('stored');
    }

    // Unreviewed extraction in the same case must be excluded.
    const unreviewedFixture = await readyFixture();
    const unreviewedDoc = await uploadPdf(
      alice.agent,
      alice.token,
      caseId,
      unreviewedFixture.bytes,
      'unreviewed.pdf',
    );
    storeExtraction(h, alice.id, caseId, unreviewedDoc.id, unreviewedFixture.sha256, unreviewedFixture.outcome);

    // A foreign account's reviewed case must not appear.
    const bob = await account(h, 'context-other@example.test');
    const bobCase = await createCase(bob.agent, bob.token, 'Other fictional case');
    const bobDoc = await uploadPdf(bob.agent, bob.token, bobCase, fixture.bytes);
    const bobExtraction = storeExtraction(h, bob.id, bobCase, bobDoc.id, fixture.sha256, fixture.outcome);
    expect(
      h.reviewStore.addReview({
        ownerId: bob.id,
        caseId: bobCase,
        documentId: bobDoc.id,
        extractionId: bobExtraction,
        fieldId: first,
        action: 'confirm',
        expectedDataVersion: 1,
      }).status,
    ).toBe('stored');

    const response = await alice.agent.get(`/api/cases/${caseId}/context`).set('Host', HOST);
    expect(response.status).toBe(200);
    expectSafeHeaders(response);
    expect(response.headers['x-psc-session-ref']).toEqual(expect.any(String));
    expect(response.body).toMatchObject({
      accountId: alice.id,
      caseId,
      synthetic: true,
      contentIsData: true,
      incomplete: false,
    });
    const entries = response.body.entries as Array<Record<string, unknown>>;
    expect(entries).toHaveLength(3);
    const outcome = fixture.outcome;
    if (outcome.status !== 'ready') throw new Error('fixture not ready');
    const expectedIds = outcome.fields
      .map((field) => field.id)
      .filter((id) => [first, second, third].includes(id));
    expect(entries.map((entry) => entry.fieldId)).toEqual(expectedIds);
    expect(entries[0]).toMatchObject({
      documentId: document.id,
      extractionId,
      fieldId: first,
      basis: 'user-confirmed',
      extractorVersion: EXTRACTOR_VERSION,
      revision: 2,
      original: { state: 'extracted' },
    });
    expect(entries[1]).toMatchObject({ fieldId: second, basis: 'user-confirmed', revision: 3 });
    expect(entries[2]).toMatchObject({
      fieldId: third,
      basis: 'user-marked-unknown',
      value: null,
      revision: 4,
      original: { state: 'unknown' },
    });
    expect(entries[0]!.value).toEqual(expect.any(String));
    expect(entries[1]!.value).toEqual(expect.any(String));
    expect(response.body).not.toHaveProperty('pageText');
    expect(h.engine.calls).toHaveLength(0);
  });

  it('reports incomplete at the context entry bound and keeps context reads unthrottled', async () => {
    const { h, alice, caseId, fixture, document, extractionId } = await reviewedFixture({ maxEntries: 2 });
    const extracted = extractedFieldIds(fixture.outcome);
    const unknown = unknownFieldIds(fixture.outcome);
    expect(extracted.length).toBeGreaterThanOrEqual(2);
    const reviews = [
      { fieldId: extracted[0]!, action: 'confirm' as const, expectedDataVersion: 1 },
      { fieldId: extracted[1]!, action: 'confirm' as const, expectedDataVersion: 2 },
      { fieldId: unknown[0]!, action: 'mark-unknown' as const, expectedDataVersion: 3 },
    ];
    for (const review of reviews) {
      expect(
        h.reviewStore.addReview({
          ownerId: alice.id,
          caseId,
          documentId: document.id,
          extractionId,
          fieldId: review.fieldId,
          action: review.action,
          expectedDataVersion: review.expectedDataVersion,
        }).status,
      ).toBe('stored');
    }
    const response = await alice.agent.get(`/api/cases/${caseId}/context`).set('Host', HOST);
    expect(response.status).toBe(200);
    expect(response.body.entries).toHaveLength(2);
    expect(response.body.incomplete).toBe(true);
  });

  it('reports incomplete at the byte bound without returning partial entries', async () => {
    const { h, alice, caseId, fixture, document, extractionId } = await reviewedFixture({
      maxBytes: 1,
    });
    const extracted = extractedFieldIds(fixture.outcome);
    expect(
      h.reviewStore.addReview({
        ownerId: alice.id,
        caseId,
        documentId: document.id,
        extractionId,
        fieldId: extracted[0]!,
        action: 'confirm',
        expectedDataVersion: 1,
      }).status,
    ).toBe('stored');
    const bounded = await alice.agent.get(`/api/cases/${caseId}/context`).set('Host', HOST);
    expect(bounded.status).toBe(200);
    expect(bounded.body.incomplete).toBe(true);
    expect(bounded.body.entries).toEqual([]);
  });

  it('excludes reverted fields, reports user-corrected values and fails closed on tamper', async () => {
    const { h, alice, caseId, fixture, document, extractionId } = await reviewedFixture();
    const extracted = extractedFieldIds(fixture.outcome);
    const unknown = unknownFieldIds(fixture.outcome);
    expect(extracted.length).toBeGreaterThanOrEqual(2);
    const reviews = [
      { fieldId: extracted[0]!, action: 'confirm' as const, expectedDataVersion: 1 },
      {
        fieldId: extracted[1]!,
        action: 'correct' as const,
        expectedDataVersion: 2,
        value: 'Synthetic corrected value',
      },
      { fieldId: unknown[0]!, action: 'mark-unknown' as const, expectedDataVersion: 3 },
    ];
    for (const review of reviews) {
      expect(
        h.reviewStore.addReview({
          ownerId: alice.id,
          caseId,
          documentId: document.id,
          extractionId,
          fieldId: review.fieldId,
          action: review.action,
          expectedDataVersion: review.expectedDataVersion,
          ...('value' in review ? { value: review.value } : {}),
        }).status,
      ).toBe('stored');
    }
    expect(
      h.reviewStore.addReview({
        ownerId: alice.id,
        caseId,
        documentId: document.id,
        extractionId,
        fieldId: extracted[0]!,
        action: 'revert',
        expectedDataVersion: 4,
      }).status,
    ).toBe('stored');

    const response = await alice.agent.get(`/api/cases/${caseId}/context`).set('Host', HOST);
    expect(response.status).toBe(200);
    const entries = response.body.entries as Array<Record<string, unknown>>;
    expect(entries.map((entry) => entry.fieldId)).not.toContain(extracted[0]);
    expect(entries.find((entry) => entry.fieldId === extracted[1])).toMatchObject({
      basis: 'user-corrected',
      value: 'Synthetic corrected value',
    });
    expect(entries.find((entry) => entry.fieldId === unknown[0])).toMatchObject({
      basis: 'user-marked-unknown',
      value: null,
    });

    const tamper = h.auth.accountStore.db
      .prepare('SELECT payload FROM private_extractions WHERE id = ?')
      .get(extractionId) as { payload: Buffer };
    const payload = Buffer.from(tamper.payload);
    payload[payload.length - 1] = (payload[payload.length - 1] ?? 0) ^ 1;
    h.auth.accountStore.db
      .prepare('UPDATE private_extractions SET payload = ? WHERE id = ?')
      .run(payload, extractionId);
    const tampered = await alice.agent.get(`/api/cases/${caseId}/context`).set('Host', HOST);
    expect(tampered.status).toBe(503);
    expect(tampered.body).toEqual({ error: 'unavailable' });
    expect(tampered.body).not.toHaveProperty('entries');
  });

  it('returns uniform 404/401/405 and hidden inactive errors for context', async () => {
    const { h, alice, caseId } = await reviewedFixture();
    const bob = await account(h, 'context-foreign@example.test');
    for (const path of [
      `/api/cases/${caseId}/context`,
      `/api/cases/case_${'a'.repeat(22)}/context`,
      `/api/cases/not-a-case/context`,
    ]) {
      const response = path === `/api/cases/${caseId}/context`
        ? await bob.agent.get(path).set('Host', HOST)
        : await alice.agent.get(path).set('Host', HOST);
      expect(response.status, path).toBe(404);
      expect(response.body).toEqual({ error: 'not-found' });
    }
    const anonymous = request.agent(h.app);
    expect((await anonymous.get(`/api/cases/${caseId}/context`).set('Host', HOST)).status).toBe(401);
    const wrongMethod = await alice.agent.post(`/api/cases/${caseId}/context`).set('Host', HOST);
    expect(wrongMethod.status).toBe(405);
    expect(wrongMethod.headers.allow).toBe('GET');

    const inactiveHarness = await harness({ enabled: false });
    const inactiveAlice = await account(inactiveHarness, 'context-inactive@example.test');
    const inactiveCase = await createCase(inactiveAlice.agent, inactiveAlice.token);
    const inactive = await inactiveAlice.agent
      .get(`/api/cases/${inactiveCase}/context`)
      .set('Host', HOST);
    expect(inactive.status).toBe(503);
    expect(inactive.body).toEqual({ error: 'extraction-inactive' });
    expect(referencedCaseExists(inactiveHarness, inactiveAlice.id, inactiveCase)).toBe(true);
  });
});

function referencedCaseExists(h: Harness, ownerId: string, caseId: string): boolean {
  return h.store.getCase(ownerId, caseId) !== null;
}
