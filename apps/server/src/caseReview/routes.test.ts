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
import { createPrivateRouter } from '../private/privateRoutes';
import { createPrivateStore, type PrivateStore } from '../private/privateStore';
import { extractPdf } from '../private/extractionCore.mjs';
import { CASE_REVIEW_COPY } from './copy';
import { FORBIDDEN_CASE_LANGUAGE } from './forbiddenLanguage.testutil';
import { createCaseReviewRouter } from './routes';
import { CASE_REVIEW_RULE_INPUT, evaluateIssues } from './rules';
import { createCaseReviewStore, type CaseReviewStore } from './store';

const HOST = '127.0.0.1:3001';
const ORIGIN = LOCAL_ORIGINS[0]!;
const PASSWORD = 'correct horse battery staple';
const SECRET = 'test-only-case-review-session-secret-32-bytes';
const FORBIDDEN = FORBIDDEN_CASE_LANGUAGE;

interface Harness {
  readonly root: string;
  readonly app: Express;
  readonly auth: AuthDependencies;
  readonly privateStore: PrivateStore;
  readonly service: CaseReviewStore;
}

const open: Harness[] = [];

function harness(): Harness {
  const root = mkdtempSync(join(tmpdir(), 'psc-case-review-routes-'));
  const auth = createAuth({ databasePath: join(root, 'auth.sqlite'), sessionSecret: SECRET });
  const keys = loadPrivateKeys(join(root, 'keys'), { allowCreate: true });
  const privateStore = createPrivateStore({
    db: auth.accountStore.db,
    keys,
    dataDir: join(root, 'private'),
  });
  const service = createCaseReviewStore({
    db: auth.accountStore.db,
    keys,
    privateStore,
    now: () => 1_700_000_000_000,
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
      router: createPrivateRouter({ auth, store: privateStore, pdfValidationTimeoutMs: 30_000 }),
    },
    caseReview: {
      router: createCaseReviewRouter({ auth, service: () => service }),
    },
  });
  const h = { root, app, auth, privateStore, service };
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
  const me = await agent.get('/api/auth/me').set('Host', HOST);
  expect(me.status).toBe(200);
  const account = h.auth.accountStore.findByEmail(email);
  expect(account).not.toBeNull();
  return {
    agent,
    token: (login.body as { csrfToken: string }).csrfToken,
    ref: me.headers['x-psc-session-ref'] as string,
    id: account!.id,
  };
}

function mutation(
  agent: ReturnType<typeof request.agent>,
  method: 'post' | 'put' | 'delete',
  path: string,
  token: string,
  ref: string,
) {
  return agent[method](path)
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .set('X-PSC-Session-Ref', ref);
}

function read(agent: ReturnType<typeof request.agent>, path: string) {
  return agent.get(path).set('Host', HOST);
}

async function openCase(
  agent: ReturnType<typeof request.agent>,
  token: string,
  ref: string,
): Promise<{ caseId: string; created: boolean }> {
  const response = await mutation(agent, 'post', '/api/case-review/open', token, ref);
  expect(response.status).toBe(200);
  return response.body as { caseId: string; created: boolean };
}

describe('Case Review routes', () => {
  it('requires sign-in, exact Origin, CSRF and the page session reference', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'case-review-security@example.test');

    const anonymousPack = await request.agent(h.app).get('/api/case-review/pack').set('Host', HOST);
    expect(anonymousPack.status).toBe(401);

    const anonymousOpen = await request
      .agent(h.app)
      .post('/api/case-review/open')
      .set('Host', HOST)
      .set('Origin', ORIGIN);
    expect(anonymousOpen.status).toBe(401);

    const missingCsrf = await agent
      .post('/api/case-review/open')
      .set('Host', HOST)
      .set('Origin', ORIGIN);
    expect(missingCsrf.status).toBe(403);

    const badOrigin = await agent
      .post('/api/case-review/open')
      .set('Host', HOST)
      .set('Origin', 'http://evil.example')
      .set('x-csrf-token', token);
    expect(badOrigin.status).toBe(403);

    const missingSessionRef = await agent
      .post('/api/case-review/open')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token);
    expect(missingSessionRef.status).toBe(409);

    const pack = await read(agent, '/api/case-review/pack');
    expect(pack.status).toBe(200);
    expect(pack.headers['cache-control']).toBe('no-store');
  });

  it('returns the signed-in fictional pack metadata only', async () => {
    const h = harness();
    const { agent } = await registerAndLogin(h, 'case-review-pack@example.test');
    const response = await read(agent, '/api/case-review/pack');
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    const body = response.body as {
      title: string;
      documents: Array<{ id: string; kind: string; titleEn: string; titleEs: string; pages: number }>;
    };
    expect(body.title).toBe('State v. Casey Ortiz (fictional)');
    expect(body.documents).toHaveLength(7);
    for (const document of body.documents) {
      expect(document.id.length).toBeGreaterThan(0);
      expect(document.kind.length).toBeGreaterThan(0);
      expect(document.titleEn.length).toBeGreaterThan(0);
      expect(document.titleEs.length).toBeGreaterThan(0);
      expect(document.pages).toBeGreaterThanOrEqual(1);
      expect(document.pages).toBeLessThanOrEqual(3);
    }
  });

  it('opens the case idempotently for the account and returns the reviewed view', async () => {
    const h = harness();
    const { agent, token, ref, id } = await registerAndLogin(
      h,
      'case-review-open@example.test',
    );

    const first = await openCase(agent, token, ref);
    expect(first.created).toBe(true);
    expect(first.caseId).toMatch(/^case_/);
    expect(h.privateStore.listDocuments(id, first.caseId)).toHaveLength(7);

    const second = await openCase(agent, token, ref);
    expect(second).toEqual({ caseId: first.caseId, created: false });
    expect(h.privateStore.listDocuments(id, first.caseId)).toHaveLength(7);

    const view = await read(agent, `/api/case-review/${first.caseId}`);
    expect(view.status).toBe(200);
    expect(view.headers['cache-control']).toBe('no-store');
    const body = view.body as {
      caseId: string;
      overview: Record<string, unknown>;
      inventory: unknown[];
      events: unknown[];
      issues: unknown[];
      missing: unknown[];
      duplicates: unknown[];
      limitsEn: string[];
      limitsEs: string[];
    };
    expect(body.caseId).toBe(first.caseId);
    expect(body.inventory).toHaveLength(7);
    expect(body.events).toHaveLength(14);
    expect(body.issues).toHaveLength(6);
    expect(body.missing).toHaveLength(2);
    expect(body.duplicates).toHaveLength(1);
    expect(body.limitsEn.length).toBeGreaterThan(0);
    expect(body.limitsEs.length).toBeGreaterThan(0);
    expect(body.overview).toMatchObject({
      caseNumber: 'FICT-CR-2027-0412',
      documentCount: 7,
      eventCount: 14,
      issueCount: 6,
      missingCount: 2,
      duplicateCount: 1,
    });
  });

  it('never reveals another account case and returns 404 for unknown ids', async () => {
    const h = harness();
    const alice = await registerAndLogin(h, 'case-review-alice@example.test');
    const bob = await registerAndLogin(h, 'case-review-bob@example.test');
    const opened = await openCase(alice.agent, alice.token, alice.ref);

    const foreign = await read(bob.agent, `/api/case-review/${opened.caseId}`);
    expect(foreign.status).toBe(404);
    expect(foreign.body).toEqual({ error: 'not-found' });

    const unknown = await read(alice.agent, '/api/case-review/case_does-not-exist');
    expect(unknown.status).toBe(404);
    expect(unknown.body).toEqual({ error: 'not-found' });
  });

  it('corrects an event explicitly, restores the indexed value and keeps accounts isolated', async () => {
    const h = harness();
    const alice = await registerAndLogin(h, 'case-review-correct-alice@example.test');
    const bob = await registerAndLogin(h, 'case-review-correct-bob@example.test');
    const opened = await openCase(alice.agent, alice.token, alice.ref);

    const corrected = await mutation(
      alice.agent,
      'put',
      `/api/case-review/${opened.caseId}/events/ev-notice-hearing-date`,
      alice.token,
      alice.ref,
    )
      .set('Content-Type', 'application/json')
      .send({
        date: '2027-03-13',
        label: 'Hearing date corrected by the person',
        note: 'Synthetic note for the demonstration.',
      });
    expect(corrected.status).toBe(200);
    expect(corrected.headers['cache-control']).toBe('no-store');
    expect(corrected.body).toMatchObject({
      id: 'ev-notice-hearing-date',
      date: '2027-03-13',
      labelEn: 'Hearing date corrected by the person',
      labelEs: 'Hearing date corrected by the person',
      corrected: {
        date: '2027-03-13',
        label: 'Hearing date corrected by the person',
        note: 'Synthetic note for the demonstration.',
        correctedByYou: true,
      },
    });

    const view = await read(alice.agent, `/api/case-review/${opened.caseId}`);
    const event = (view.body.events as Array<Record<string, unknown>>).find(
      (item) => item['id'] === 'ev-notice-hearing-date',
    );
    expect(event).toMatchObject({ date: '2027-03-13', corrected: { correctedByYou: true } });

    const bobRead = await read(bob.agent, `/api/case-review/${opened.caseId}`);
    expect(bobRead.status).toBe(404);
    const bobWrite = await mutation(
      bob.agent,
      'put',
      `/api/case-review/${opened.caseId}/events/ev-notice-hearing-date`,
      bob.token,
      bob.ref,
    )
      .set('Content-Type', 'application/json')
      .send({ label: 'Not mine' });
    expect(bobWrite.status).toBe(404);
    const bobDelete = await mutation(
      bob.agent,
      'delete',
      `/api/case-review/${opened.caseId}/events/ev-notice-hearing-date/correction`,
      bob.token,
      bob.ref,
    );
    expect(bobDelete.status).toBe(404);

    const restored = await mutation(
      alice.agent,
      'delete',
      `/api/case-review/${opened.caseId}/events/ev-notice-hearing-date/correction`,
      alice.token,
      alice.ref,
    );
    expect(restored.status).toBe(204);
    const after = await read(alice.agent, `/api/case-review/${opened.caseId}`);
    const restoredEvent = (after.body.events as Array<Record<string, unknown>>).find(
      (item) => item['id'] === 'ev-notice-hearing-date',
    );
    expect(restoredEvent).toMatchObject({ date: '2027-03-12' });
    expect(restoredEvent).not.toHaveProperty('corrected');

    const missing = await mutation(
      alice.agent,
      'delete',
      `/api/case-review/${opened.caseId}/events/ev-notice-hearing-date/correction`,
      alice.token,
      alice.ref,
    );
    expect(missing.status).toBe(404);
  });

  it('rejects unbounded, unsanitized or malformed corrections before storage', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(
      h,
      'case-review-sanitize@example.test',
    );
    const opened = await openCase(agent, token, ref);
    const path = `/api/case-review/${opened.caseId}/events/ev-notice-hearing-date`;
    const bodies: unknown[] = [
      {},
      { note: 'x'.repeat(501) },
      { note: 'line\u0000break' },
      { note: 'left\u202eright' },
      { note: 'call 123-45-6789' },
      { note: 'card 4111 1111 1111 1111' },
      { date: '2027-02-30' },
      { label: 'Label', extra: true },
    ];
    for (const body of bodies) {
      const response = await mutation(agent, 'put', path, token, ref)
        .set('Content-Type', 'application/json')
        .send(body as Record<string, unknown>);
      expect(response.status, JSON.stringify(body)).toBe(400);
    }

    const wrongType = await mutation(agent, 'put', path, token, ref)
      .set('Content-Type', 'text/plain')
      .send('{"label":"text"}');
    expect(wrongType.status).toBe(415);

    const unknownEvent = await mutation(
      agent,
      'put',
      `/api/case-review/${opened.caseId}/events/ev-does-not-exist`,
      token,
      ref,
    )
      .set('Content-Type', 'application/json')
      .send({ label: 'Unknown' });
    expect(unknownEvent.status).toBe(404);

    const view = await read(agent, `/api/case-review/${opened.caseId}`);
    for (const event of view.body.events as Array<Record<string, unknown>>) {
      expect(event).not.toHaveProperty('corrected');
    }
  });

  it('binds report approval to the exact localized content and renders a valid fictional PDF without storing it', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'case-review-report@example.test');
    const opened = await openCase(agent, token, ref);
    const base = `/api/case-review/${opened.caseId}/report`;
    const database = h.auth.accountStore.db;
    const countDocuments = (): number =>
      (database.prepare('SELECT COUNT(*) AS n FROM private_documents').get() as { n: number }).n;
    const countApprovals = (): number =>
      (
        database.prepare('SELECT COUNT(*) AS n FROM case_review_report_approvals').get() as {
          n: number;
        }
      ).n;

    const previewEn = await mutation(agent, 'post', `${base}/preview?lang=en`, token, ref);
    expect(previewEn.status).toBe(200);
    expect(previewEn.headers['cache-control']).toBe('no-store');
    const en = previewEn.body as {
      digest: string;
      sections: Array<{ id: string; title: string; lines: string[] }>;
    };
    expect(en.digest).toMatch(/^[a-f0-9]{64}$/);
    expect(en.sections.map((section) => section.id)).toEqual([
      'title',
      'overview',
      'documents',
      'timeline',
      'concerns',
      'missing',
      'questions',
      'limitations',
    ]);
    const concernsEn = en.sections.find((section) => section.id === 'concerns')!;
    expect(concernsEn.title).toBe('Potential concerns to review');
    const concernsText = concernsEn.lines.join('\n');
    expect(concernsText).toContain(CASE_REVIEW_COPY.noSourceEn);
    expect(concernsText).toContain('Evidence:');
    expect(concernsText).toContain('Judicial Council of Georgia / Georgia Courts');
    expect(concernsText).toContain('Hearing Date: March 12, 2027');

    const previewEs = await mutation(agent, 'post', `${base}/preview?lang=es`, token, ref);
    expect(previewEs.status).toBe(200);
    const es = previewEs.body as {
      digest: string;
      sections: Array<{ id: string; title: string; lines: string[] }>;
    };
    expect(es.digest).not.toBe(en.digest);
    expect(es.sections.find((section) => section.id === 'concerns')!.title).toBe(
      'Posibles preocupaciones a revisar',
    );

    const invalidLang = await mutation(agent, 'post', `${base}/preview?lang=fr`, token, ref);
    expect(invalidLang.status).toBe(400);

    const beforeApproval = await read(
      agent,
      `${base}.pdf?lang=en&digest=${en.digest}`,
    );
    expect(beforeApproval.status).toBe(409);

    const badApprove = await mutation(agent, 'post', `${base}/approve`, token, ref)
      .set('Content-Type', 'application/json')
      .send({ digest: '0'.repeat(64) });
    expect(badApprove.status).toBe(409);

    const approve = await mutation(agent, 'post', `${base}/approve`, token, ref)
      .set('Content-Type', 'application/json')
      .send({ digest: en.digest });
    expect(approve.status).toBe(200);
    expect(approve.body).toEqual({ approved: true });
    expect(countApprovals()).toBe(1);

    const wrongLang = await read(agent, `${base}.pdf?lang=es&digest=${en.digest}`);
    expect(wrongLang.status).toBe(409);

    const documentsBefore = countDocuments();
    const approvalsBefore = countApprovals();
    const tablesBefore = (
      database
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all() as Array<{ name: string }>
    ).map((row) => row.name);
    const pdf = await read(agent, `${base}.pdf?lang=en&digest=${en.digest}`);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['cache-control']).toBe('no-store');
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect(pdf.headers['content-disposition']).toContain('attachment');
    expect(Buffer.from(pdf.body as Buffer).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(countDocuments()).toBe(documentsBefore);
    expect(countApprovals()).toBe(approvalsBefore);
    const tablesAfter = (
      database
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all() as Array<{ name: string }>
    ).map((row) => row.name);
    expect(tablesAfter).toEqual(tablesBefore);
    expect(tablesAfter.filter((name) => /report.*(pdf|blob|content)/i.test(name))).toEqual([]);

    const outcome = await extractPdf(new Uint8Array(pdf.body as Buffer));
    expect(outcome.status).toBe('ready');
    if (outcome.status !== 'ready') throw new Error('expected ready report PDF');
    expect(outcome.pageCount).toBeGreaterThan(1);
    for (const page of outcome.pages) {
      expect(page.text).toContain(CASE_REVIEW_COPY.report.bannerEn);
      expect(page.text).toContain(CASE_REVIEW_COPY.report.disclaimerEn);
    }
    const text = outcome.pages
      .map((page) => page.text)
      .join('\n')
      .replace(/\s+/g, ' ');
    expect(text).toContain(CASE_REVIEW_COPY.report.draftEn);
    expect(text).toContain('FICT-CR-2027-0412');
    expect(text).toContain('Hearing Date: March 12, 2027');
    expect(text).toContain(CASE_REVIEW_COPY.noSourceEn);
    expect(text).toContain(CASE_REVIEW_COPY.limitsEn[0]!);
    expect(text).not.toMatch(FORBIDDEN);
    for (const section of en.sections) {
      expect(section.title).not.toMatch(FORBIDDEN);
      for (const line of section.lines) expect(line).not.toMatch(FORBIDDEN);
    }
    for (const section of es.sections) {
      expect(section.title).not.toMatch(FORBIDDEN);
      for (const line of section.lines) expect(line).not.toMatch(FORBIDDEN);
    }

    const approveEs = await mutation(agent, 'post', `${base}/approve`, token, ref)
      .set('Content-Type', 'application/json')
      .send({ digest: es.digest });
    expect(approveEs.status).toBe(200);
    const pdfEs = await read(agent, `${base}.pdf?lang=es&digest=${es.digest}`);
    expect(pdfEs.status).toBe(200);
    const outcomeEs = await extractPdf(new Uint8Array(pdfEs.body as Buffer));
    expect(outcomeEs.status).toBe('ready');
    if (outcomeEs.status !== 'ready') throw new Error('expected ready Spanish report PDF');
    for (const page of outcomeEs.pages) {
      expect(page.text).toContain(CASE_REVIEW_COPY.report.bannerEs);
      expect(page.text).toContain(CASE_REVIEW_COPY.report.disclaimerEs);
      expect(page.text).not.toMatch(FORBIDDEN);
    }
  });

  it('invalidates an old report digest after a correction and refuses download until the new digest is approved', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'case-review-digest@example.test');
    const opened = await openCase(agent, token, ref);
    const base = `/api/case-review/${opened.caseId}`;

    const firstPreview = await mutation(agent, 'post', `${base}/report/preview?lang=en`, token, ref);
    expect(firstPreview.status).toBe(200);
    const firstDigest = (firstPreview.body as { digest: string }).digest;
    const firstApprove = await mutation(agent, 'post', `${base}/report/approve`, token, ref)
      .set('Content-Type', 'application/json')
      .send({ digest: firstDigest });
    expect(firstApprove.status).toBe(200);
    const firstDownload = await read(agent, `${base}/report.pdf?lang=en&digest=${firstDigest}`);
    expect(firstDownload.status).toBe(200);

    const corrected = await mutation(
      agent,
      'put',
      `${base}/events/ev-notice-hearing-date`,
      token,
      ref,
    )
      .set('Content-Type', 'application/json')
      .send({ label: 'Corrected hearing label' });
    expect(corrected.status).toBe(200);

    const secondPreview = await mutation(agent, 'post', `${base}/report/preview?lang=en`, token, ref);
    expect(secondPreview.status).toBe(200);
    const secondDigest = (secondPreview.body as { digest: string }).digest;
    expect(secondDigest).not.toBe(firstDigest);

    const staleDownload = await read(agent, `${base}/report.pdf?lang=en&digest=${firstDigest}`);
    expect(staleDownload.status).toBe(409);
    const unapprovedDownload = await read(agent, `${base}/report.pdf?lang=en&digest=${secondDigest}`);
    expect(unapprovedDownload.status).toBe(409);
    const staleApprove = await mutation(agent, 'post', `${base}/report/approve`, token, ref)
      .set('Content-Type', 'application/json')
      .send({ digest: firstDigest });
    expect(staleApprove.status).toBe(409);

    const secondApprove = await mutation(agent, 'post', `${base}/report/approve`, token, ref)
      .set('Content-Type', 'application/json')
      .send({ digest: secondDigest });
    expect(secondApprove.status).toBe(200);
    const freshDownload = await read(agent, `${base}/report.pdf?lang=en&digest=${secondDigest}`);
    expect(freshDownload.status).toBe(200);

    const noteOnly = await mutation(
      agent,
      'put',
      `${base}/events/ev-order-issued`,
      token,
      ref,
    )
      .set('Content-Type', 'application/json')
      .send({ note: 'A synthetic note only.' });
    expect(noteOnly.status).toBe(200);
    const thirdPreview = await mutation(agent, 'post', `${base}/report/preview?lang=en`, token, ref);
    const thirdDigest = (thirdPreview.body as { digest: string }).digest;
    expect(thirdDigest).not.toBe(secondDigest);
    const staleSecond = await read(agent, `${base}/report.pdf?lang=en&digest=${secondDigest}`);
    expect(staleSecond.status).toBe(409);
    const thirdApprove = await mutation(agent, 'post', `${base}/report/approve`, token, ref)
      .set('Content-Type', 'application/json')
      .send({ digest: thirdDigest });
    expect(thirdApprove.status).toBe(200);
    const thirdDownload = await read(agent, `${base}/report.pdf?lang=en&digest=${thirdDigest}`);
    expect(thirdDownload.status).toBe(200);
  });

  it('drops report approval when a correction is saved or restored, so the old digest needs approving again (CR-02)', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'case-review-reapprove@example.test');
    const opened = await openCase(agent, token, ref);
    const base = `/api/case-review/${opened.caseId}`;
    const json = { 'Content-Type': 'application/json' };

    const original = await mutation(agent, 'post', `${base}/report/preview?lang=en`, token, ref);
    const digest = (original.body as { digest: string }).digest;
    expect(
      (await mutation(agent, 'post', `${base}/report/approve`, token, ref).set(json).send({ digest })).status,
    ).toBe(200);
    expect((await read(agent, `${base}/report.pdf?lang=en&digest=${digest}`)).status).toBe(200);

    const eventPath = `${base}/events/ev-notice-hearing-date`;
    expect(
      (await mutation(agent, 'put', eventPath, token, ref).set(json).send({ note: 'A synthetic note.' })).status,
    ).toBe(200);
    // Restoring the indexed content makes the original digest valid again...
    expect((await mutation(agent, 'delete', `${eventPath}/correction`, token, ref)).status).toBe(204);
    const restored = await mutation(agent, 'post', `${base}/report/preview?lang=en`, token, ref);
    expect((restored.body as { digest: string }).digest).toBe(digest);
    // ...but the person must approve it again: the earlier approval was for a report they have since changed.
    expect((await read(agent, `${base}/report.pdf?lang=en&digest=${digest}`)).status).toBe(409);
    expect(
      (await mutation(agent, 'post', `${base}/report/approve`, token, ref).set(json).send({ digest })).status,
    ).toBe(200);
    expect((await read(agent, `${base}/report.pdf?lang=en&digest=${digest}`)).status).toBe(200);
  });

  it('accepts a note with line breaks, stores it as one line and still builds the report (CR-03)', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'case-review-multiline@example.test');
    const opened = await openCase(agent, token, ref);
    const base = `/api/case-review/${opened.caseId}`;
    const saved = await mutation(agent, 'put', `${base}/events/ev-notice-hearing-date`, token, ref)
      .set('Content-Type', 'application/json')
      .send({ note: 'First line.\nSecond line.\r\n\r\nThird line.' });
    expect(saved.status).toBe(200);
    const event = saved.body as { corrected?: { note?: string } };
    expect(event.corrected?.note).toBe('First line. Second line. Third line.');
    const preview = await mutation(agent, 'post', `${base}/report/preview?lang=en`, token, ref);
    expect(preview.status).toBe(200);
    const digest = (preview.body as { digest: string }).digest;
    await mutation(agent, 'post', `${base}/report/approve`, token, ref)
      .set('Content-Type', 'application/json')
      .send({ digest });
    const pdf = await read(agent, `${base}/report.pdf?lang=en&digest=${digest}`);
    expect(pdf.status).toBe(200);
  });

  it('rejects ID-number-like text in every common formatting, as the screen does (CR-04)', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'case-review-idlike@example.test');
    const opened = await openCase(agent, token, ref);
    const path = `/api/case-review/${opened.caseId}/events/ev-notice-hearing-date`;
    for (const note of [
      'id 123456789 here',
      'id 123 45 6789 here',
      'id 123-45-6789 here',
      'id 123 456789 here',
      'card 4111111111111111',
      'card 4111-1111-1111-1111',
    ]) {
      const response = await mutation(agent, 'put', path, token, ref)
        .set('Content-Type', 'application/json')
        .send({ note });
      expect({ note, status: response.status }).toEqual({ note, status: 400 });
    }
    const ok = await mutation(agent, 'put', path, token, ref)
      .set('Content-Type', 'application/json')
      .send({ note: 'Hearing moved to 2026-03-02, courtroom 4.' });
    expect(ok.status).toBe(200);
  });

  it('refuses hidden characters and anything the PDF cannot draw, and shows the same text everywhere (CR-05, CR-06)', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'case-review-printable@example.test');
    const opened = await openCase(agent, token, ref);
    const base = `/api/case-review/${opened.caseId}`;
    const path = `${base}/events/ev-notice-hearing-date`;
    const put = (body: unknown) =>
      mutation(agent, 'put', path, token, ref).set('Content-Type', 'application/json').send(body as object);

    // Hidden characters, including U+061C (a bidirectional control) and zero-width ones between digits.
    for (const note of ['mark؜mark', 'id 123​45​6789', 'x⁠y', 'x﻿y', 'x­y‍z']) {
      expect({ note, status: (await put({ note })).status }).toEqual({ note, status: 400 });
    }
    // Characters the PDF cannot draw would print as "?" there while the preview showed them: refused instead.
    for (const label of ['hearing 中文', 'hearing \u{1F600}', 'hearing Ж']) {
      expect({ label, status: (await put({ label })).status }).toEqual({ label, status: 400 });
    }

    // Typographic dashes and quotes become plain ones, so what is shown is what is printed.
    const saved = await put({ note: 'Moved to 2026‑03‑02 – see “notice”.' });
    expect(saved.status).toBe(200);
    expect((saved.body as { corrected: { note: string } }).corrected.note).toBe('Moved to 2026-03-02 - see "notice".');
    // Accented Spanish and Latin-1 text are kept as written.
    expect((await put({ label: 'Audiencia aplazada ¿dónde?' })).status).toBe(200);

    for (const lang of ['en', 'es']) {
      const preview = await mutation(agent, 'post', `${base}/report/preview?lang=${lang}`, token, ref);
      expect(preview.status).toBe(200);
      const sections = (preview.body as { sections: Array<{ title: string; lines: string[] }> }).sections;
      for (const text of sections.flatMap((section) => [section.title, ...section.lines])) {
        expect(text).toMatch(/^[\x20-\x7e -ÿ]*$/);
      }
    }
  });

  it('prints in the PDF exactly the words shown in the approved preview, in both languages (CR-06 verification)', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'case-review-pdfwords@example.test');
    const opened = await openCase(agent, token, ref);
    const base = `/api/case-review/${opened.caseId}`;
    const json = { 'Content-Type': 'application/json' };
    const put = await mutation(agent, 'put', `${base}/events/ev-notice-hearing-date`, token, ref)
      .set(json)
      .send({ label: 'Audiencia aplazada ¿dónde?', note: 'Moved to 2026‑03‑02 – see “notice”.' });
    expect(put.status).toBe(200);

    for (const lang of ['en', 'es']) {
      const preview = await mutation(agent, 'post', `${base}/report/preview?lang=${lang}`, token, ref);
      const body = preview.body as { digest: string; sections: Array<{ title: string; lines: string[] }> };
      await mutation(agent, 'post', `${base}/report/approve`, token, ref).set(json).send({ digest: body.digest });
      const pdf = await read(agent, `${base}/report.pdf?lang=${lang}&digest=${body.digest}`);
      expect(pdf.status).toBe(200);
      const outcome = await extractPdf(new Uint8Array(pdf.body as Buffer));
      if (outcome.status !== 'ready') throw new Error('expected a readable report PDF');
      const printed = outcome.pages.map((page) => page.text).join(' ');
      const printedWords = new Set(printed.split(/\s+/u).filter((word) => word.length > 0));
      const shown = body.sections.flatMap((section) => [section.title, ...section.lines]).join(' ');
      const missing = shown
        .split(/\s+/u)
        .filter((word) => word.length > 0 && !printedWords.has(word));
      expect({ lang, missing: [...new Set(missing)].slice(0, 10) }).toEqual({ lang, missing: [] });
      // Nothing may be replaced by a placeholder in the PDF that was not in the preview.
      expect((printed.match(/\?/gu) ?? []).length).toBeLessThanOrEqual((shown.match(/\?/gu) ?? []).length);
    }
  });

  it('refuses ID-like numbers separated by non-breaking spaces (CR-07)', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'case-review-nbsp@example.test');
    const opened = await openCase(agent, token, ref);
    const path = `/api/case-review/${opened.caseId}/events/ev-notice-hearing-date`;
    for (const note of ['id 123 45 6789', 'card 4111 1111 1111 1111', 'id 123   45  6789']) {
      const response = await mutation(agent, 'put', path, token, ref).set('Content-Type', 'application/json').send({ note });
      expect({ note, status: response.status }).toEqual({ note, status: 400 });
    }
  });

  it('keeps one canonical spacing in the stored text, the preview, the digest and the PDF (CR-08)', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'case-review-spacing@example.test');
    const opened = await openCase(agent, token, ref);
    const base = `/api/case-review/${opened.caseId}`;
    const json = { 'Content-Type': 'application/json' };
    const saved = await mutation(agent, 'put', `${base}/events/ev-notice-hearing-date`, token, ref)
      .set(json)
      .send({ label: 'Marker  A  B', note: 'Room  4 east;   second  floor' });
    expect(saved.status).toBe(200);
    const stored = saved.body as { corrected: { label: string; note: string } };
    expect(stored.corrected).toMatchObject({ label: 'Marker A B', note: 'Room 4 east; second floor' });

    for (const lang of ['en', 'es']) {
      const preview = await mutation(agent, 'post', `${base}/report/preview?lang=${lang}`, token, ref);
      const body = preview.body as { digest: string; sections: Array<{ title: string; lines: string[] }> };
      // Every previewed string already has the spacing the PDF will print, so approving it approves the PDF.
      for (const text of body.sections.flatMap((section) => [section.title, ...section.lines])) {
        expect(text).toBe(text.split(/\s+/u).filter((word) => word.length > 0).join(' '));
      }
      await mutation(agent, 'post', `${base}/report/approve`, token, ref).set(json).send({ digest: body.digest });
      const pdf = await read(agent, `${base}/report.pdf?lang=${lang}&digest=${body.digest}`);
      expect(pdf.status).toBe(200);
      const outcome = await extractPdf(new Uint8Array(pdf.body as Buffer));
      if (outcome.status !== 'ready') throw new Error('expected a readable report PDF');
      const printed = outcome.pages.map((page) => page.text).join(' ').replace(/\s+/gu, ' ');
      expect(printed).toContain('Marker A B');
      expect(printed).toContain('Room 4 east; second floor');
    }
  });

  it('refuses ID-like and card-like numbers with any common separator, and still allows dates and case numbers (CR-09)', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'case-review-separators@example.test');
    const opened = await openCase(agent, token, ref);
    const path = `/api/case-review/${opened.caseId}/events/ev-notice-hearing-date`;
    const put = (note: string) =>
      mutation(agent, 'put', path, token, ref).set('Content-Type', 'application/json').send({ note });
    for (const note of [
      'id 123 - 45 - 6789',
      'id 123--45--6789',
      'id 123.45.6789',
      'id 123/45/6789',
      'id 123_45_6789',
      'id 123 / 456789',
      'card 4111.1111.1111.1111',
      'card 4111 - 1111 - 1111 - 1111',
      'card 4111/1111/1111/1111',
    ]) {
      expect({ note, status: (await put(note)).status }).toEqual({ note, status: 400 });
    }
    for (const note of [
      'Hearing moved to 2026-03-02.',
      'Hearing moved to 2026-03-02 3 times.',
      'See FICT-CR-2027-0412 and 2027-0413.',
      'Call the clerk, room 4, floor 2.',
      'Phone 555-123-4567.',
      'Order dated 03/02/2027 and 2026.03.02.',
    ]) {
      expect({ note, status: (await put(note)).status }).toEqual({ note, status: 200 });
    }
  });

  it('refuses a single word too long for the PDF line, so the PDF text matches the preview (CR-10)', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'case-review-longword@example.test');
    const opened = await openCase(agent, token, ref);
    const base = `/api/case-review/${opened.caseId}`;
    const path = `${base}/events/ev-notice-hearing-date`;
    const put = (body: object) => mutation(agent, 'put', path, token, ref).set('Content-Type', 'application/json').send(body);
    expect((await put({ label: 'W'.repeat(41) })).status).toBe(400);
    expect((await put({ note: `see ${'W'.repeat(41)} here` })).status).toBe(400);
    expect((await put({ label: 'W'.repeat(40), note: `${'M'.repeat(40)} and ${'W'.repeat(40)}` })).status).toBe(200);

    // In order, in both languages, every word of the approved preview is printed whole in the PDF.
    for (const lang of ['en', 'es']) {
      const preview = await mutation(agent, 'post', `${base}/report/preview?lang=${lang}`, token, ref);
      const body = preview.body as { digest: string; sections: Array<{ title: string; lines: string[] }> };
      await mutation(agent, 'post', `${base}/report/approve`, token, ref)
        .set('Content-Type', 'application/json')
        .send({ digest: body.digest });
      const pdf = await read(agent, `${base}/report.pdf?lang=${lang}&digest=${body.digest}`);
      const outcome = await extractPdf(new Uint8Array(pdf.body as Buffer));
      if (outcome.status !== 'ready') throw new Error('expected a readable report PDF');
      const printed = outcome.pages.flatMap((page) => page.text.split(/\s+/u).filter((word) => word.length > 0));
      const shown = body.sections
        .flatMap((section) => [section.title, ...section.lines])
        .flatMap((text) => text.split(/\s+/u).filter((word) => word.length > 0));
      let at = 0;
      const lost: string[] = [];
      for (const word of shown) {
        const found = printed.indexOf(word, at);
        if (found === -1) lost.push(word);
        else at = found + 1;
      }
      expect({ lang, lost: lost.slice(0, 10) }).toEqual({ lang, lost: [] });
    }
  });

  it('prints the no-source sentence once per unsourced concern, in the preview and the PDF, in both languages (CR-13)', async () => {
    const h = harness();
    const { agent, token, ref } = await registerAndLogin(h, 'case-review-fallback@example.test');
    const opened = await openCase(agent, token, ref);
    const base = `/api/case-review/${opened.caseId}`;
    const unsourced = evaluateIssues(CASE_REVIEW_RULE_INPUT).filter((issue) => issue.citations.length === 0).length;
    expect(unsourced).toBeGreaterThan(0);
    const count = (text: string, sentence: string): number => text.split(sentence).length - 1;
    for (const [lang, sentence] of [
      ['en', CASE_REVIEW_COPY.noSourceEn],
      ['es', CASE_REVIEW_COPY.noSourceEs],
    ] as const) {
      const preview = await mutation(agent, 'post', `${base}/report/preview?lang=${lang}`, token, ref);
      const body = preview.body as { digest: string; sections: Array<{ id: string; lines: string[] }> };
      const concerns = body.sections.find((section) => section.id === 'concerns')!;
      expect({ lang, previewed: count(concerns.lines.join('\n'), sentence) }).toEqual({ lang, previewed: unsourced });
      await mutation(agent, 'post', `${base}/report/approve`, token, ref)
        .set('Content-Type', 'application/json')
        .send({ digest: body.digest });
      const pdf = await read(agent, `${base}/report.pdf?lang=${lang}&digest=${body.digest}`);
      const outcome = await extractPdf(new Uint8Array(pdf.body as Buffer));
      if (outcome.status !== 'ready') throw new Error('expected a readable report PDF');
      const printed = outcome.pages.map((page) => page.text).join(' ').replace(/\s+/gu, ' ');
      expect({ lang, printed: count(printed, sentence) }).toEqual({ lang, printed: unsourced });
    }
  });

  it('keeps report preview, approval and download account-scoped', async () => {
    const h = harness();
    const alice = await registerAndLogin(h, 'case-review-report-alice@example.test');
    const bob = await registerAndLogin(h, 'case-review-report-bob@example.test');
    const opened = await openCase(alice.agent, alice.token, alice.ref);
    const base = `/api/case-review/${opened.caseId}/report`;

    const preview = await mutation(bob.agent, 'post', `${base}/preview?lang=en`, bob.token, bob.ref);
    expect(preview.status).toBe(404);
    const approve = await mutation(bob.agent, 'post', `${base}/approve`, bob.token, bob.ref)
      .set('Content-Type', 'application/json')
      .send({ digest: 'a'.repeat(64) });
    expect(approve.status).toBe(404);
    const pdf = await read(bob.agent, `${base}.pdf?lang=en&digest=${'a'.repeat(64)}`);
    expect(pdf.status).toBe(404);
  });

  it('purges corrections, mappings and approval when the private case is deleted', async () => {
    const h = harness();
    const { agent, token, ref, id } = await registerAndLogin(
      h,
      'case-review-purge@example.test',
    );
    const opened = await openCase(agent, token, ref);
    const base = `/api/case-review/${opened.caseId}`;
    const corrected = await mutation(
      agent,
      'put',
      `${base}/events/ev-notice-hearing-date`,
      token,
      ref,
    )
      .set('Content-Type', 'application/json')
      .send({ note: 'Synthetic note.' });
    expect(corrected.status).toBe(200);
    const preview = await mutation(agent, 'post', `${base}/report/preview?lang=en`, token, ref);
    const digest = (preview.body as { digest: string }).digest;
    const approve = await mutation(agent, 'post', `${base}/report/approve`, token, ref)
      .set('Content-Type', 'application/json')
      .send({ digest });
    expect(approve.status).toBe(200);

    h.service.purgeCase(id, opened.caseId);

    const database = h.auth.accountStore.db;
    const count = (table: string): number =>
      (database.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
    expect(count('case_review_corrections')).toBe(0);
    expect(count('case_review_report_approvals')).toBe(0);
    expect(count('case_review_documents')).toBe(0);
    expect(count('case_review_cases')).toBe(0);
    const after = await read(agent, base);
    expect(after.status).toBe(404);
  });
});
