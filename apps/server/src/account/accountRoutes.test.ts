import express, { type NextFunction, type Request, type Response } from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import type { AuthDependencies } from '../auth/auth';
import { AccountRateLimiter } from '../legal/rateLimiter';
import type { AccountLifecycle } from './accountLifecycleStore';
import type { DeletionResult } from './accountDeletionService';
import { createAccountRouter } from './accountRoutes';

const HOST = '127.0.0.1:3001';
const ORIGIN = 'http://127.0.0.1:5173';
const CSRF = 'csrf-test';
const OWNER = 'usr_synthetic';
const REQUEST_ID = '123e4567-e89b-42d3-a456-426614174000';
const NOW = Date.UTC(2026, 11, 2, 12);
const HASH = '5XAgqJ22yZF2i8_Mv8SmBaE2QeHXwOBc6WhG9b30AbM';

function lifecycle(overrides: Partial<AccountLifecycle> = {}): AccountLifecycle {
  return {
    ownerId: OWNER,
    state: 'deleting',
    generation: 1,
    deletionRequestId: REQUEST_ID,
    mode: 'immediate',
    requestedAt: NOW,
    recoverUntil: null,
    permanentDeletionAt: NOW,
    backupExpiresBy: NOW + 1000,
    secretVerifier: null,
    ...overrides,
  };
}

function fakeAuth(): AuthDependencies {
  return {
    requireLoopbackHost: (req: Request, res: Response, next: NextFunction) => {
      if (req.headers.host !== HOST) return res.status(403).json({ error: 'forbidden' });
      next();
    },
    requireAuth: (req: Request, res: Response, next: NextFunction) => {
      if (req.headers['x-test-user'] !== 'yes') return res.status(401).json({ error: 'unauthenticated' });
      req.user = { id: OWNER, email: 'synthetic@example.test' };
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
    sessionReference: () => 'sessref-test',
  } as unknown as AuthDependencies;
}

function makeApp(result: DeletionResult = { status: 'deleted', lifecycle: lifecycle() }) {
  const session = {} as { reauthenticatedAt?: number };
  const deletion = { requestDeletion: vi.fn(() => result) };
  const app = express();
  app.use((req, _res, next) => {
    req.session = session as never;
    next();
  });
  app.use(createAccountRouter({
    auth: fakeAuth(),
    deletion,
    findAccount: () => ({ id: OWNER, passwordHash: 'synthetic-hash', disabledAt: null }),
    verifyAccountPassword: async (_hash, password) => password === 'Synthetic-Passw0rd-2026!',
    hashRecoverySecret: async () => 'argon2id-synthetic-verifier',
    now: () => NOW,
    rateLimiter: new AccountRateLimiter({ limit: 100, windowMs: 60_000, now: () => NOW }),
  }));
  return { app, session, deletion };
}

function auth(req: request.Test) {
  return req.set('Host', HOST).set('Origin', ORIGIN).set('x-csrf-token', CSRF).set('x-test-user', 'yes');
}

async function reauth(app: express.Express) {
  return auth(request(app).post('/api/auth/reauthenticate')).send({ password: 'Synthetic-Passw0rd-2026!' });
}

describe('account lifecycle HTTP routes', () => {
  it('sets a recent reauthentication marker only after current password verification', async () => {
    const { app, session } = makeApp();
    const wrong = await auth(request(app).post('/api/auth/reauthenticate')).send({ password: 'wrong' });
    expect(wrong.status).toBe(403);
    expect(session.reauthenticatedAt).toBeUndefined();
    const good = await reauth(app);
    expect(good.status).toBe(204);
    expect(session.reauthenticatedAt).toBe(NOW);
  });

  it('rejects deletion without recent reauthentication', async () => {
    const { app, deletion } = makeApp();
    const response = await auth(request(app).post('/api/account/deletion')).send({
      password: 'Synthetic-Passw0rd-2026!',
      confirmText: 'DELETE',
      mode: 'immediate',
      acknowledgeConsequences: true,
      deletionRequestId: REQUEST_ID,
    });
    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: 'forbidden' });
    expect(deletion.requestDeletion).not.toHaveBeenCalled();
  });

  it('accepts immediate deletion after reauth and returns only a non-sensitive lifecycle body', async () => {
    const { app, deletion } = makeApp();
    await reauth(app);
    const response = await auth(request(app).post('/api/account/deletion')).send({
      password: 'Synthetic-Passw0rd-2026!',
      confirmText: 'DELETE',
      mode: 'immediate',
      acknowledgeConsequences: true,
      deletionRequestId: REQUEST_ID,
    });
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['x-psc-session-ref']).toBe('sessref-test');
    expect(response.body).toMatchObject({
      deletionRequestId: REQUEST_ID,
      mode: 'immediate',
      state: 'deleting',
      requestedAt: new Date(NOW).toISOString(),
      recoverBy: null,
      permanentDeletionAt: new Date(NOW).toISOString(),
      backupCleanup: 'ok',
    });
    expect(JSON.stringify(response.body)).not.toMatch(/synthetic@example|password|owner/i);
    expect(deletion.requestDeletion).toHaveBeenCalledWith({
      ownerId: OWNER,
      deletionRequestId: REQUEST_ID,
      mode: 'immediate',
    });
  });

  it('requires saved acknowledgement and a valid client hash for recovery mode', async () => {
    const { app, deletion } = makeApp({ status: 'recovery_pending', lifecycle: lifecycle({ mode: 'recovery' }) });
    await reauth(app);
    const base = {
      password: 'Synthetic-Passw0rd-2026!',
      confirmText: 'DELETE',
      mode: 'recovery',
      acknowledgeConsequences: true,
      deletionRequestId: REQUEST_ID,
    };
    expect((await auth(request(app).post('/api/account/deletion')).send(base)).status).toBe(400);
    expect((await auth(request(app).post('/api/account/deletion')).send({
      ...base,
      acknowledgeSecretSaved: true,
      recoverySecretHash: 'raw-secret-not-allowed',
    })).status).toBe(400);
    const good = await auth(request(app).post('/api/account/deletion')).send({
      ...base,
      acknowledgeSecretSaved: true,
      recoverySecretHash: HASH,
    });
    expect(good.status).toBe(200);
    expect(deletion.requestDeletion).toHaveBeenCalledWith({
      ownerId: OWNER,
      deletionRequestId: REQUEST_ID,
      mode: 'recovery',
      secretVerifier: 'argon2id-synthetic-verifier',
    });
  });

  it('maps conflict and service failure without leaking state', async () => {
    const conflict = makeApp({ status: 'conflict' } as never);
    await reauth(conflict.app);
    expect((await auth(request(conflict.app).post('/api/account/deletion')).send({
      password: 'Synthetic-Passw0rd-2026!', confirmText: 'DELETE', mode: 'immediate',
      acknowledgeConsequences: true, deletionRequestId: REQUEST_ID,
    })).status).toBe(409);
    const failure = makeApp({ status: 'purge-failed' } as never);
    await reauth(failure.app);
    expect((await auth(request(failure.app).post('/api/account/deletion')).send({
      password: 'Synthetic-Passw0rd-2026!', confirmText: 'DELETE', mode: 'immediate',
      acknowledgeConsequences: true, deletionRequestId: REQUEST_ID,
    })).status).toBe(503);
  });
});
