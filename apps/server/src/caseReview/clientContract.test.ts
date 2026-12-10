/**
 * Case Review API-to-client contract. The production web client runs against the actual application
 * (real auth, real sessions, real encrypted private store, real routes and report builder); nothing is
 * mocked between them. It exists because the two halves were built apart from one written contract, so
 * the only proof they fit is running one against the other.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createCaseReviewApi, readSessionRef, type CaseReviewDeps } from '../../../web/src/caseReview/caseReviewApi';
import { createApp, LOCAL_ORIGINS } from '../app';
import { createAuth, type AuthDependencies } from '../auth/auth';
import { AttemptRegistry } from '../avatar/attemptRegistry';
import { loadPrivateKeys } from '../private/crypto';
import { createPrivateRouter } from '../private/privateRoutes';
import { createPrivateStore } from '../private/privateStore';
import { createCaseReviewRouter } from './routes';
import { createCaseReviewStore } from './store';

const HOST = '127.0.0.1:3001';
const ORIGIN = LOCAL_ORIGINS[0]!;
const PASSWORD = 'correct horse battery staple';
const SECRET = 'test-only-case-review-contract-secret-32-bytes';

type Agent = ReturnType<typeof request.agent>;

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
});

function makeApp() {
  const root = mkdtempSync(join(tmpdir(), 'psc-case-review-contract-'));
  const auth: AuthDependencies = createAuth({ databasePath: join(root, 'auth.sqlite'), sessionSecret: SECRET });
  const keys = loadPrivateKeys(join(root, 'keys'), { allowCreate: true });
  const privateStore = createPrivateStore({ db: auth.accountStore.db, keys, dataDir: join(root, 'private') });
  const service = createCaseReviewStore({ db: auth.accountStore.db, keys, privateStore, now: () => 1_700_000_000_000 });
  cleanups.push(() => {
    try {
      auth.close();
    } catch {
      // already closed
    }
    rmSync(root, { recursive: true, force: true });
  });
  return createApp({
    hasApiKey: false,
    readApiKey: () => null,
    fetchImpl: (async () => {
      throw new Error('no provider may be called');
    }) as never,
    registry: new AttemptRegistry({ clock: { now: () => Date.now() }, tokenTtlMs: 60_000 }),
    clock: { now: () => Date.now() },
    auth,
    privateDocuments: { router: createPrivateRouter({ auth, store: privateStore, pdfValidationTimeoutMs: 30_000 }) },
    caseReview: { router: createCaseReviewRouter({ auth, service: () => service }) },
  });
}

async function signedInDeps(): Promise<CaseReviewDeps> {
  const agent: Agent = request.agent(makeApp());
  const csrf = async (): Promise<string> =>
    ((await agent.get('/api/auth/csrf').set('Host', HOST)).body as { csrfToken: string }).csrfToken;
  const token = await csrf();
  for (const path of ['/api/auth/register', '/api/auth/login']) {
    await agent
      .post(path)
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token)
      .send({ email: 'contract@example.test', password: PASSWORD });
  }
  // The browser's fetch, relayed byte for byte to the real app: same-origin, with the cookie jar.
  const relay: typeof fetch = async (input, init = {}) => {
    const path = String(input);
    const method = (init.method ?? 'GET').toLowerCase() as 'get' | 'post' | 'put' | 'delete';
    let req = agent[method](path).set('Host', HOST);
    if (method !== 'get') req = req.set('Origin', ORIGIN);
    for (const [name, value] of Object.entries((init.headers ?? {}) as Record<string, string>)) req = req.set(name, value);
    const res = await (typeof init.body === 'string' ? req.send(JSON.parse(init.body)) : req.buffer(true).parse(binaryParser));
    const headers = new Headers();
    for (const [name, value] of Object.entries(res.headers)) if (typeof value === 'string') headers.set(name, value);
    const body = Buffer.isBuffer(res.body) ? new Uint8Array(res.body) : res.text;
    return new Response([204, 304].includes(res.status) ? null : body, { status: res.status, headers });
  };
  return { fetch: relay, csrf, sessionRef: () => readSessionRef(relay) };
}

function binaryParser(res: request.Response, callback: (error: Error | null, body: Buffer) => void): void {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
}

describe('Case Review API-to-client contract', { timeout: 60_000 }, () => {
  it('opens the fictional case, loads it, corrects and restores an event, and approves and downloads the report', async () => {
    const api = createCaseReviewApi(await signedInDeps());

    const opened = await api.open();
    expect(opened.created).toBe(true);
    expect((await api.open()).created).toBe(false);

    const view = await api.load(opened.caseId);
    expect(view.events.length).toBeGreaterThanOrEqual(10);
    expect(view.issues.length).toBeGreaterThanOrEqual(4);
    for (const issue of view.issues) {
      expect(issue.evidence.length).toBeGreaterThan(0);
      if (issue.citations.length === 0) expect(issue.citationStatus).toBe('none-available');
    }

    const target = view.events[0]!;
    const corrected = await api.saveCorrection(opened.caseId, target.id, { note: 'Fictional note for the contract test.' });
    expect(corrected.id).toBe(target.id);
    expect(corrected.corrected).not.toBeNull();
    await api.restore(opened.caseId, target.id);
    expect((await api.load(opened.caseId)).events.find((event) => event.id === target.id)!.corrected).toBeNull();

    const preview = await api.preview(opened.caseId, 'en');
    expect(preview.digest).toMatch(/^[0-9a-f]{64}$/);
    expect(preview.sections.length).toBeGreaterThan(3);
    await expect(api.download(opened.caseId, 'en', preview.digest)).rejects.toMatchObject({ code: 'changed' });
    await api.approve(opened.caseId, preview.digest);
    const pdf = await api.download(opened.caseId, 'en', preview.digest);
    expect(pdf.type).toBe('application/pdf');
    expect(pdf.size).toBeGreaterThan(1500);
  });

  it('saves a note with line breaks that the screen accepts, and needs approval again after any correction change (CR-02, CR-03)', async () => {
    const api = createCaseReviewApi(await signedInDeps());
    const { caseId } = await api.open();
    const view = await api.load(caseId);
    const eventId = view.events[0]!.id;

    const first = await api.preview(caseId, 'en');
    await api.approve(caseId, first.digest);
    await api.download(caseId, 'en', first.digest);

    const saved = await api.saveCorrection(caseId, eventId, { note: 'First line.\nSecond line.' });
    expect(saved.corrected?.note).toBe('First line. Second line.');
    await api.restore(caseId, eventId);

    const again = await api.preview(caseId, 'en');
    expect(again.digest).toBe(first.digest);
    await expect(api.download(caseId, 'en', first.digest)).rejects.toMatchObject({ code: 'changed' });
    await api.approve(caseId, first.digest);
    await expect(api.download(caseId, 'en', first.digest)).resolves.toBeInstanceOf(Blob);
  });

  it('refuses compact and spaced ID-number-like text the same way the screen does (CR-04)', async () => {
    const api = createCaseReviewApi(await signedInDeps());
    const { caseId } = await api.open();
    const eventId = (await api.load(caseId)).events[0]!.id;
    for (const note of ['id 123456789', 'id 123 45 6789']) {
      await expect(api.saveCorrection(caseId, eventId, { note })).rejects.toMatchObject({ code: 'invalid' });
    }
  });

  it('shows Spanish text from the real server for the same case', async () => {
    const api = createCaseReviewApi(await signedInDeps());
    const { caseId } = await api.open();
    const preview = await api.preview(caseId, 'es');
    expect(preview.sections.length).toBeGreaterThan(3);
    expect(JSON.stringify(preview.sections)).toMatch(/abogado|caso/i);
  });
});
