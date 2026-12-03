import express, { type NextFunction, type Request, type Response } from 'express';
import request from 'supertest';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuthDependencies } from '../auth/auth';
import { createMyraConsentStore } from './myraConsentStore';
import type { MyraContext } from './myraContext';
import type { MyraLegalResult } from './myraLegal';
import { createMyraRouter } from './myraRoutes';
import type { ConversationProvider, ProviderRequest } from './conversationOrchestrator';

const HOST = '127.0.0.1:3001';
const ORIGIN = 'http://127.0.0.1:5173';
const CSRF = 'test-csrf-token';
const CASE = 'case_AAAAAAAAAAAAAAAAAAAAAA';
const USER = 'usr_myra_test';

const legal: MyraLegalResult = {
  status: 'ok',
  reason: null,
  citations: [
    {
      citationId: 'cit_source_v1_0_20',
      authority: 'Synthetic Authority',
      title: 'Synthetic notice guidance',
      jurisdiction: 'GA',
      versionLabel: 'v1',
      claim: 'A synthetic claim.',
      synthetic: true,
    },
  ],
  uncertainty: ['Synthetic only.'],
  syntheticOnly: true,
};

function fakeAuth(): AuthDependencies {
  return {
    requireLoopbackHost: (req: Request, res: Response, next: NextFunction) => {
      if (req.headers.host !== HOST) return res.status(403).json({ error: 'forbidden' });
      next();
    },
    requireAuth: (req: Request, res: Response, next: NextFunction) => {
      const user = req.headers['x-test-user'];
      if (typeof user !== 'string' || user.length === 0) return res.status(401).json({ error: 'unauthenticated' });
      req.user = { id: user, email: `${user}@example.invalid` };
      next();
    },
    requireExactOrigin: (req: Request, res: Response, next: NextFunction) => {
      if (req.headers.origin !== ORIGIN) return res.status(403).json({ error: 'forbidden' });
      next();
    },
    csrfProtection: (req: Request, res: Response, next: NextFunction) => {
      if (req.headers['x-csrf-token'] !== CSRF) return res.status(403).json({ error: 'forbidden' });
      next();
    },
    sessionReference: () => 'sessref-fictional-0001',
    isAuthorized: (req: Request) => typeof req.user?.id === 'string',
    rejectUnauthorized: (_req: Request, res: Response) => res.status(401).json({ error: 'unauthenticated' }),
  } as unknown as AuthDependencies;
}

const databases: Database.Database[] = [];

function makeApp(options: {
  context?: MyraContext | null;
  legal?: MyraLegalResult;
  retrieve?: ReturnType<typeof vi.fn>;
  conversation?: ConversationProvider;
} = {}) {
  const db = new Database(':memory:');
  databases.push(db);
  const consent = createMyraConsentStore(db, () => 1_700_000_000_000);
  const retrieve = (options.retrieve ?? vi.fn(() => options.legal ?? legal)) as (request: { query: string; jurisdiction: 'GA' | 'NE'; asOf: string }) => MyraLegalResult;
  const app = express();
  app.use(createMyraRouter({
    auth: fakeAuth(),
    consent,
    readContext: () => (options.context === undefined ? null : options.context),
    legal: { retrieve },
    ...(options.conversation === undefined ? {} : { conversation: options.conversation }),
  }));
  return { app, db, retrieve, consent };
}

function auth(req: request.Test) {
  return req.set('Host', HOST).set('Origin', ORIGIN).set('x-test-user', USER);
}

function mutation(req: request.Test) {
  return auth(req).set('x-csrf-token', CSRF);
}

const context: MyraContext = {
  caseId: CASE,
  truncated: false,
  entries: [
    {
      documentId: 'doc_BBBBBBBBBBBBBBBBBBBBBB',
      key: 'organization-name',
      basis: 'user-confirmed',
      value: 'Example Widgets Co. (fictional)',
      page: 1,
      source: 'document',
    },
  ],
};

afterEach(() => {
  for (const db of databases.splice(0)) db.close();
});

describe('Myra consent and local guidance routes', () => {
  it('starts without document guidance consent and grants/revokes it with CSRF', async () => {
    const { app } = makeApp();
    expect((await auth(request(app).get('/api/myra/consent'))).status).toBe(200);
    expect((await auth(request(app).get('/api/myra/consent'))).body.documentGuidance).toBe(false);

    expect((await auth(request(app).post('/api/myra/consent'))).status).toBe(403);
    const granted = await mutation(request(app).post('/api/myra/consent'));
    expect(granted.status).toBe(200);
    expect(granted.body.documentGuidance).toBe(true);
    expect(granted.headers['x-psc-session-ref']).toBe('sessref-fictional-0001');
    expect(granted.headers['cache-control']).toBe('no-store');
    expect((await auth(request(app).get('/api/myra/consent'))).body.documentGuidance).toBe(true);

    const revoked = await mutation(request(app).delete('/api/myra/consent'));
    expect(revoked.status).toBe(200);
    expect(revoked.body.documentGuidance).toBe(false);
    expect(revoked.headers['x-psc-session-ref']).toBe('sessref-fictional-0001');
  });

  it('does not read or send document context without consent', async () => {
    const { app } = makeApp({ context });
    const response = await mutation(request(app).post('/api/myra/guidance').send({
      caseId: CASE,
      query: 'What does my notice say?',
    }));
    expect(response.status).toBe(200);
    expect(response.body.consentGranted).toBe(false);
    expect(response.body.usedConfirmedEntries).toBe(0);
    expect(response.body.text).toMatch(/have not given me permission/i);
    expect(response.body.text).not.toContain('Example Widgets Co. (fictional)');
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['x-psc-session-ref']).toBe('sessref-fictional-0001');
  });

  it('uses confirmed context after consent and returns supported synthetic citations', async () => {
    const { app } = makeApp({ context });
    await mutation(request(app).post('/api/myra/consent'));
    const response = await mutation(request(app).post('/api/myra/guidance').send({
      caseId: CASE,
      query: 'What can I do next?',
      jurisdiction: 'GA',
    }));
    expect(response.status).toBe(200);
    expect(response.body.consentGranted).toBe(true);
    expect(response.body.usedConfirmedEntries).toBe(1);
    expect(response.body.text).toContain('Example Widgets Co. (fictional)');
    expect(response.body.citations).toHaveLength(1);
    expect(response.body.synthetic).toBe(true);
    expect(response.body.mode).toBe('local-deterministic-synthetic');
  });

  it('fails closed for invalid input, foreign cases and unavailable legal retrieval', async () => {
    const { app } = makeApp({ context: null, legal: { ...legal, status: 'unavailable', citations: [] } });
    await mutation(request(app).post('/api/myra/consent'));
    const invalid = await mutation(request(app).post('/api/myra/guidance').send({ query: 'x' }));
    expect(invalid.status).toBe(400);
    const unknown = await mutation(request(app).post('/api/myra/guidance').send({ query: 'hello', extra: true }));
    expect(unknown.status).toBe(400);
    const missing = await mutation(request(app).post('/api/myra/guidance').send({ caseId: CASE, query: 'hello' }));
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({ error: 'not-found' });
  });

  it('returns the safe unavailable/fallback answer when the legal source index is down', async () => {
    const { app } = makeApp({ legal: { ...legal, status: 'unavailable', citations: [] } });
    const response = await mutation(request(app).post('/api/myra/guidance').send({ query: 'What does the law say?' }));
    expect(response.status).toBe(200);
    expect(response.body.fallback).toBe('legal-source-unavailable');
    expect(response.body.text).toMatch(/unavailable right now/i);
    expect(response.body.citations).toEqual([]);
  });

  it('rejects a non-loopback Host or missing CSRF without echoing sensitive details', async () => {
    const { app } = makeApp();
    const wrongHost = await request(app).get('/api/myra/consent').set('Host', 'evil.example').set('x-test-user', USER);
    expect(wrongHost.status).toBe(403);
    const noCsrf = await auth(request(app).post('/api/myra/guidance').send({ query: 'hello world' }));
    expect(noCsrf.status).toBe(403);
    expect(JSON.stringify(noCsrf.body)).not.toMatch(/database|sqlite|owner-id|session-secret/i);
  });

  it('returns a provider-independent conversation using only consent-gated confirmed context', async () => {
    const respond = vi.fn(async (_request: ProviderRequest) => ({ answer: 'Mock conversational reply.', citedClaimIds: ['cit_source_v1_0_20', 'cit_invented'] }));
    const { app, consent } = makeApp({ context, conversation: { id: 'mock-route', respond } });
    consent.grant(USER);
    const response = await mutation(request(app).post('/api/myra/conversation')).send({
      caseId: CASE,
      question: 'What does this notice mean?',
      history: [{ role: 'user', content: 'Earlier question.' }],
    });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      text: 'Mock conversational reply.',
      consentGranted: true,
      usedConfirmedEntries: 1,
      fallback: false,
      synthetic: true,
    });
    expect(response.body.citations).toHaveLength(1);
    expect(response.body.uncertainty).toEqual(expect.arrayContaining([
      expect.stringMatching(/unsupported citation/i),
    ]));
    const requestBody = respond.mock.calls[0]![0];
    expect(requestBody.confirmedFacts).toEqual([{ key: 'organization-name', value: 'Example Widgets Co. (fictional)' }]);
    expect(requestBody.turns.at(-1)).toEqual({ role: 'user', content: 'What does this notice mean?' });
    expect(JSON.stringify(response.body)).not.toMatch(/usr_myra_test|example\.invalid|database|sqlite/i);
  });

  it('does not pass context without consent and rejects malformed history', async () => {
    const respond = vi.fn(async (_request: ProviderRequest) => ({ answer: 'General synthetic reply.', citedClaimIds: [] }));
    const { app } = makeApp({ context, conversation: { id: 'mock-route', respond } });
    const invalid = await mutation(request(app).post('/api/myra/conversation')).send({
      caseId: CASE,
      question: 'General question?',
      history: Array.from({ length: 12 }, () => ({ role: 'user', content: 'x'.repeat(1200) })),
    });
    expect(invalid.status).toBe(413);
    const valid = await mutation(request(app).post('/api/myra/conversation')).send({
      question: 'General question?',
      history: [{ role: 'user', content: 'Earlier synthetic exchange.' }],
    });
    expect(valid.status).toBe(200);
    expect(valid.body.consentGranted).toBe(false);
    expect(valid.body.usedConfirmedEntries).toBe(0);
    expect(respond.mock.calls[0]![0].confirmedFacts).toEqual([]);
  });

  it('returns a safe fallback when the conversation provider fails', async () => {
    const { app } = makeApp({
      conversation: { id: 'failing-route', respond: async () => { throw new Error('provider down'); } },
    });
    const response = await mutation(request(app).post('/api/myra/conversation')).send({ question: 'Synthetic question?' });
    expect(response.status).toBe(200);
    expect(response.body.fallback).toBe(true);
    expect(response.body.text).toMatch(/could not generate/i);
    expect(response.body.citations).toEqual([]);
  });

  it('rejects malformed conversation bodies and exposes no route without a provider', async () => {
    const { app } = makeApp();
    expect((await mutation(request(app).post('/api/myra/conversation')).send({ question: 'Synthetic question?' })).status).toBe(404);
    const { app: configured } = makeApp({ conversation: { id: 'mock-route', respond: async () => ({ answer: 'ok', citedClaimIds: [] }) } });
    const malformed = await mutation(request(configured).post('/api/myra/conversation')).send({
      question: 'Synthetic question?',
      history: [{ role: 'system', content: 'forbidden' }],
    });
    expect(malformed.status).toBe(400);
    const unknown = await mutation(request(configured).post('/api/myra/conversation')).send({
      question: 'Synthetic question?',
      extra: true,
    });
    expect(unknown.status).toBe(400);
  });

  it('reports only the bounded number of confirmed facts sent to the provider', async () => {
    const manyContext: MyraContext = {
      caseId: CASE,
      truncated: false,
      entries: Array.from({ length: 25 }, (_, index) => ({
        documentId: 'doc_BBBBBBBBBBBBBBBBBBBBBB',
        key: `synthetic-field-${index}`,
        basis: 'user-confirmed' as const,
        value: `Synthetic value ${index}`,
        page: null,
        source: 'document' as const,
      })),
    };
    const respond = vi.fn(async (_request: ProviderRequest) => ({ answer: 'Bounded reply.', citedClaimIds: [] }));
    const { app, consent } = makeApp({ context: manyContext, conversation: { id: 'mock-route', respond } });
    consent.grant(USER);
    const response = await mutation(request(app).post('/api/myra/conversation')).send({
      caseId: CASE,
      question: 'Synthetic question?',
    });
    expect(response.status).toBe(200);
    expect(response.body.usedConfirmedEntries).toBe(20);
    expect(respond.mock.calls[0]![0].confirmedFacts).toHaveLength(20);
  });
});
