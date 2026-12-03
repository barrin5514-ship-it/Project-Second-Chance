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
    revocationCompletedAt: NOW,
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

function makeApp(
  result: DeletionResult = { status: 'deleted', lifecycle: lifecycle() },
  options: { reauthLimit?: number; findAccount?: () => never } = {},
) {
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
    findAccount: options.findAccount ?? (() => ({ id: OWNER, passwordHash: 'synthetic-hash', disabledAt: null })),
    verifyAccountPassword: async (_hash, password) => password === 'Synthetic-Passw0rd-2026!',
    hashRecoverySecret: async () => 'argon2id-synthetic-verifier',
    now: () => NOW,
    rateLimiter: new AccountRateLimiter({ limit: 100, windowMs: 60_000, now: () => NOW }),
    ...(options.reauthLimit === undefined ? {} : {
      reauthRateLimiter: new AccountRateLimiter({ limit: options.reauthLimit, windowMs: 60_000, now: () => NOW }),
    }),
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
      backupExpiresBy: null,
      backupCleanup: 'unknown',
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

  it('throttles repeated reauthentication attempts before password verification', async () => {
    const { app } = makeApp(undefined, { reauthLimit: 2 });
    expect((await auth(request(app).post('/api/auth/reauthenticate')).send({ password: 'wrong' })).status).toBe(403);
    expect((await auth(request(app).post('/api/auth/reauthenticate')).send({ password: 'wrong' })).status).toBe(403);
    const limited = await auth(request(app).post('/api/auth/reauthenticate')).send({ password: 'wrong' });
    expect(limited.status).toBe(429);
    expect(limited.headers['cache-control']).toBe('no-store');
  });

  it('enforces route-specific body content-type and size bounds', async () => {
    const { app } = makeApp();
    const nonJson = await auth(request(app).post('/api/auth/reauthenticate'))
      .set('Content-Type', 'text/plain')
      .send('password=x');
    expect(nonJson.status).toBe(415);
    const oversized = await auth(request(app).post('/api/auth/reauthenticate'))
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ password: 'x'.repeat(3000) }));
    expect(oversized.status).toBe(413);
    expect(oversized.body).toEqual({ error: 'request-too-large' });
    const malformed = await auth(request(app).post('/api/account/deletion'))
      .set('Content-Type', 'application/json')
      .send('{not-json');
    expect(malformed.status).toBe(400);
    expect(malformed.body).toEqual({ error: 'invalid-request' });
  });

  it('fails closed with a generic 503 when account storage lookup throws', async () => {
    const { app } = makeApp(undefined, { findAccount: () => { throw new Error('database unavailable'); } });
    const response = await auth(request(app).post('/api/auth/reauthenticate')).send({ password: 'Synthetic-Passw0rd-2026!' });
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: 'unavailable' });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('checks exact Origin before authentication failures', async () => {
    const { app } = makeApp();
    const response = await request(app)
      .post('/api/account/deletion')
      .set('Host', HOST)
      .set('Origin', 'https://evil.example')
      .set('Content-Type', 'application/json')
      .send({});
    expect(response.status).toBe(403);
  });

  it('reports immediate deletion as still deleting while backup cleanup is unknown', async () => {
    const { app } = makeApp({ status: 'deleted', lifecycle: lifecycle({ state: 'deleted' }) });
    await reauth(app);
    const response = await auth(request(app).post('/api/account/deletion')).send({
      password: 'Synthetic-Passw0rd-2026!', confirmText: 'DELETE', mode: 'immediate',
      acknowledgeConsequences: true, deletionRequestId: REQUEST_ID,
    });
    expect(response.status).toBe(200);
    expect(response.body.state).toBe('deleting');
    expect(response.body.backupCleanup).toBe('unknown');
    expect(response.body.backupExpiresBy).toBeNull();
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

  describe('recovery verification', () => {
    function recoveryApp(overrides: {
      expired?: boolean;
      wrongSecret?: boolean;
      unknown?: boolean;
      concurrentLoser?: boolean;
      markThrows?: boolean;
    } = {}) {
      const account = { id: OWNER, email: 'synthetic@example.test', passwordHash: 'account-hash', disabledAt: NOW };
      const current = (): AccountLifecycle => ({
        ownerId: OWNER,
        state: 'recovery_pending',
        generation: 1,
        deletionRequestId: REQUEST_ID,
        mode: 'recovery',
        requestedAt: NOW - 1000,
        recoverUntil: overrides.expired === true ? NOW : NOW + 1000,
        permanentDeletionAt: NOW + 1000,
        backupExpiresBy: NOW + 1000,
        secretVerifier: 'secret-verifier',
        revocationCompletedAt: NOW,
      });
      let attempted = false;
      const getLifecycle = vi.fn(() =>
        attempted && overrides.concurrentLoser === true
          ? { ...current(), state: 'active' as const, generation: 2 }
          : current(),
      );
      const markRecovered = vi.fn((_ownerId: string, _expected: { generation: number; deletionRequestId: string; secretVerifier: string }): AccountLifecycle | null => {
        attempted = true;
        if (overrides.markThrows === true) throw new Error('lifecycle store failed');
        if (overrides.concurrentLoser === true) return null;
        return { ...current(), state: 'active', generation: 2 };
      });
      const enableAccount = vi.fn();
      const disableAccount = vi.fn();
      const recordLedger = vi.fn();
      const session = {} as { reauthenticatedAt?: number };
      const app = express();
      app.use((req, _res, next) => {
        req.session = session as never;
        next();
      });
      app.use(createAccountRouter({
        auth: {
          ...fakeAuth(),
          establishSession: vi.fn(async () => ({ csrfToken: 'fresh-csrf' })),
        } as never,
        deletion: { requestDeletion: vi.fn() },
        findAccount: () => ({ id: OWNER, passwordHash: 'account-hash', disabledAt: NOW }),
        recovery: {
          findAccountByEmail: () => (overrides.unknown === true ? null : account),
          getLifecycle,
          enableAccount,
          disableAccount,
          markRecovered,
          recordLedger,
        },
        verifyAccountPassword: async (_hash, password) => password === 'Synthetic-Passw0rd-2026!',
        verifyRecoverySecret: async (_hash, secret) => secret === HASH && overrides.wrongSecret !== true,
        now: () => NOW,
      }));
      return { app, markRecovered, enableAccount, disableAccount, recordLedger };
    }

    const body = { email: 'synthetic@example.test', password: 'Synthetic-Passw0rd-2026!', recoverySecretHash: HASH };

    it('recovers a verified pending account and establishes a fresh session', async () => {
      const { app, markRecovered, enableAccount, recordLedger } = recoveryApp();
      const response = await auth(request(app).post('/api/account/recovery/verify')).send(body);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        status: 'recovered',
        sessionRestored: true,
        user: { id: OWNER, email: 'synthetic@example.test' },
        csrfToken: 'fresh-csrf',
      });
      expect(enableAccount).toHaveBeenCalledWith(OWNER);
      expect(markRecovered).toHaveBeenCalledWith(OWNER, {
        generation: 1,
        deletionRequestId: REQUEST_ID,
        secretVerifier: 'secret-verifier',
      });
      expect(recordLedger).toHaveBeenCalledWith(OWNER, expect.objectContaining({ state: 'active', generation: 2 }));
    });

    it('returns one generic failure for wrong credentials/secret, expired recovery or unknown account', async () => {
      for (const app of [
        recoveryApp({ wrongSecret: true }).app,
        recoveryApp({ expired: true }).app,
        recoveryApp({ unknown: true }).app,
      ]) {
        const response = await auth(request(app).post('/api/account/recovery/verify')).send(body);
        expect(response.status).toBe(400);
        expect(response.body).toEqual({ error: 'recovery-failed' });
      }
    });

    it('throttles repeated recovery verification attempts', async () => {
      const { app } = recoveryApp();
      for (let i = 0; i < 5; i += 1) {
        await auth(request(app).post('/api/account/recovery/verify')).send({ ...body, password: 'wrong' });
      }
      const limited = await auth(request(app).post('/api/account/recovery/verify')).send({ ...body, password: 'wrong' });
      expect(limited.status).toBe(429);
    });

    it('normalizes email whitespace for the recovery throttle key', async () => {
      const { app } = recoveryApp();
      for (let i = 0; i < 5; i += 1) {
        await auth(request(app).post('/api/account/recovery/verify')).send({
          ...body,
          email: `  ${body.email.toUpperCase()}  `,
          password: 'wrong',
        });
      }
      expect((await auth(request(app).post('/api/account/recovery/verify')).send({ ...body, password: 'wrong' })).status).toBe(429);
    });

    it('does not disable the account when a concurrent recovery already won', async () => {
      const { app, markRecovered, enableAccount, disableAccount } = recoveryApp({ concurrentLoser: true });
      const response = await auth(request(app).post('/api/account/recovery/verify')).send(body);
      expect(response.status).toBe(400);
      expect(markRecovered).toHaveBeenCalled();
      expect(enableAccount).toHaveBeenCalledWith(OWNER);
      expect(disableAccount).not.toHaveBeenCalled();
    });

    it('rolls back enablement if lifecycle recovery throws before completion', async () => {
      const { app, enableAccount, disableAccount } = recoveryApp({ markThrows: true });
      const response = await auth(request(app).post('/api/account/recovery/verify')).send(body);
      expect(response.status).toBe(503);
      expect(enableAccount).toHaveBeenCalledWith(OWNER);
      expect(disableAccount).toHaveBeenCalledWith(OWNER);
    });
  });
});
