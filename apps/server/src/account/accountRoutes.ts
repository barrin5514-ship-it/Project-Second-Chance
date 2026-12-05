import express, { Router, type Request, type RequestHandler, type Response } from 'express';
import type { AuthDependencies } from '../auth/auth';
import { hashPassword, verifyPassword } from '../auth/password';
import { AccountRateLimiter } from '../legal/rateLimiter';
import type { DeletionResult, AccountDeletionDeps } from './accountDeletionService';
import type { AccountLifecycle } from './accountLifecycleStore';
import { validateTransmittedRecoverySecretHash } from './recoverySecret';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_BODY = 4 * 1024;
const MAX_PASSWORD = 256;
const REAUTH_WINDOW_MS = 5 * 60_000;

export interface AccountRouterOptions {
  readonly auth: AuthDependencies;
  readonly deletion: {
    requestDeletion(request: {
      ownerId: string;
      deletionRequestId: string;
      mode: 'recovery' | 'immediate';
      secretVerifier?: string | null;
    }): DeletionResult;
  };
  readonly findAccount: (ownerId: string) => { id: string; passwordHash: string; disabledAt: number | null } | null;
  readonly verifyAccountPassword?: (hash: string, password: string) => Promise<boolean>;
  readonly hashRecoverySecret?: (hash: string) => Promise<string>;
  readonly now?: () => number;
  readonly rateLimiter?: AccountRateLimiter;
  readonly reauthRateLimiter?: AccountRateLimiter;
  readonly recovery?: {
    findAccountByEmail(email: string): {
      id: string;
      email: string;
      passwordHash: string;
      disabledAt: number | null;
    } | null;
    getLifecycle(ownerId: string): AccountLifecycle;
    enableAccount(ownerId: string): void;
    disableAccount(ownerId: string): void;
    markRecovered(ownerId: string, expected: { generation: number; deletionRequestId: string; secretVerifier: string }): AccountLifecycle | null;
    recordLedger?(ownerId: string, event: {
      state: 'active';
      generation: number;
      requestedAt: number | null;
      recoverUntil: number | null;
      permanentDeletionAt: number | null;
      backupExpiresBy: number | null;
      updatedAt: number;
    }): void;
  };
  readonly verifyRecoverySecret?: (hash: string, secretHash: string) => Promise<boolean>;
  readonly recoveryRateLimit?: { limit?: number; windowMs?: number };
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function string(value: unknown, max: number): string | null {
  return typeof value === 'string' && value.length >= 1 && value.length <= max ? value : null;
}

function noStore(_req: Request, res: Response, next: () => void): void {
  res.setHeader('Cache-Control', 'no-store');
  next();
}

function generic(res: Response, status: number, error: string): void {
  res.status(status).json({ error });
}

function iso(value: number | null): string | null {
  return value === null ? null : new Date(value).toISOString();
}

function lifecycleBody(lifecycle: AccountLifecycle): Record<string, unknown> {
  return {
    deletionRequestId: lifecycle.deletionRequestId,
    mode: lifecycle.mode,
    state: lifecycle.state === 'deleted' ? 'deleting' : lifecycle.state,
    requestedAt: iso(lifecycle.requestedAt),
    recoverBy: iso(lifecycle.recoverUntil),
    permanentDeletionAt: iso(lifecycle.permanentDeletionAt),
    backupExpiresBy: null,
    backupCleanup: 'unknown',
  };
}

function resultResponse(res: Response, result: DeletionResult): void {
  if (result.status === 'recovery-not-supported') return generic(res, 400, 'recovery-not-supported');
  if (result.status === 'conflict') return generic(res, 409, 'conflict');
  if (result.status === 'revocation-failed' || result.status === 'purge-failed' || result.status === 'unavailable') {
    return generic(res, 503, 'unavailable');
  }
  if (!('lifecycle' in result)) return generic(res, 503, 'unavailable');
  res.status(200).json(lifecycleBody(result.lifecycle));
}

export function createAccountRouter(options: AccountRouterOptions): Router {
  const { auth } = options;
  const router = Router();
  const now = options.now ?? Date.now;
  const verify = options.verifyAccountPassword ?? verifyPassword;
  const verifyRecovery = options.verifyRecoverySecret ?? verifyPassword;
  const hashRecovery = options.hashRecoverySecret ?? hashPassword;
  const limiter = options.rateLimiter ?? new AccountRateLimiter({ limit: 10, windowMs: 60_000 });
  const reauthLimiter = options.reauthRateLimiter ?? new AccountRateLimiter({ limit: 5, windowMs: 60_000 });
  const reauthParser = express.json({ limit: '2kb', type: 'application/json', strict: true });
  const deletionParser = express.json({ limit: '4kb', type: 'application/json', strict: true });
  const recoveryParser = express.json({ limit: '2kb', type: 'application/json', strict: true });
  const requireJson: RequestHandler = (req, res, next) => {
    if (!String(req.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
      generic(res, 415, 'unsupported-media-type');
      return;
    }
    next();
  };
  const ownerOf = (req: Request): string | null => (typeof req.user?.id === 'string' ? req.user.id : null);
  const headers: RequestHandler = (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const reference = auth.sessionReference(req);
    if (reference !== null) res.setHeader('X-PSC-Session-Ref', reference);
    next();
  };
  const authenticated: RequestHandler[] = [
    auth.requireLoopbackHost,
    auth.requireExactOrigin,
    auth.requireAuth,
    auth.csrfProtection,
  ];
  const asyncRoute = (handler: (req: Request, res: Response) => Promise<void>): RequestHandler =>
    (req, res, next) => {
      void handler(req, res).catch(() => {
        if (!res.headersSent) generic(res, 503, 'unavailable');
        else next();
      });
    };

  router.post('/api/auth/reauthenticate', headers, ...authenticated, reauthLimiter.middleware, requireJson, reauthParser, asyncRoute(async (req, res) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) return generic(res, 401, 'unauthenticated');
    const body = record(req.body);
    if (body === null || Object.keys(body).length !== 1) return generic(res, 400, 'invalid-request');
    const password = string(body['password'], MAX_PASSWORD);
    if (password === null) return generic(res, 400, 'invalid-request');
    const account = options.findAccount(ownerId);
    if (account === null || account.disabledAt !== null) return generic(res, 403, 'forbidden');
    if (!(await verify(account.passwordHash, password))) return generic(res, 403, 'forbidden');
    req.session.reauthenticatedAt = now();
    res.status(204).end();
  }));

  router.post('/api/account/deletion', headers, ...authenticated, limiter.middleware, requireJson, deletionParser, asyncRoute(async (req, res) => {    const ownerId = ownerOf(req);
    if (ownerId === null) return generic(res, 401, 'unauthenticated');
    const body = record(req.body);
    if (body === null) return generic(res, 400, 'invalid-request');
    const allowed = new Set([
      'password', 'confirmText', 'mode', 'acknowledgeConsequences', 'acknowledgeSecretSaved',
      'deletionRequestId', 'recoverySecretHash',
    ]);
    if (Object.keys(body).some((key) => !allowed.has(key))) return generic(res, 400, 'invalid-request');
    const password = string(body['password'], MAX_PASSWORD);
    const mode = body['mode'];
    const deletionRequestId = body['deletionRequestId'];
    if (
      password === null ||
      body['confirmText'] !== 'DELETE' ||
      mode !== 'immediate' ||
      body['acknowledgeConsequences'] !== true ||
      typeof deletionRequestId !== 'string' ||
      !UUID.test(deletionRequestId)
    ) {
      return generic(res, 400, 'invalid-request');
    }
    // OD-61 removes the recovery/undo path, so validation now accepts only
    // immediate mode and this is always false. The recovery branches are kept
    // until the full removal lands in a later slice; the widened comparison
    // documents that they are unreachable rather than deleting them blind.
    const recovery = (mode as string) === 'recovery';
    const recoverySecretHash = body['recoverySecretHash'];
    if (recovery) {
      if (
        body['acknowledgeSecretSaved'] !== true ||
        !validateTransmittedRecoverySecretHash(recoverySecretHash)
      ) {
        return generic(res, 400, 'invalid-request');
      }
    } else if (body['acknowledgeSecretSaved'] !== undefined || recoverySecretHash !== undefined) {
      return generic(res, 400, 'invalid-request');
    }
    const reauthenticatedAt = req.session.reauthenticatedAt;
    if (typeof reauthenticatedAt !== 'number' || now() - reauthenticatedAt > REAUTH_WINDOW_MS) {
      return generic(res, 403, 'forbidden');
    }
    const account = options.findAccount(ownerId);
    if (account === null || account.disabledAt !== null) return generic(res, 403, 'forbidden');
    if (!(await verify(account.passwordHash, password))) return generic(res, 403, 'forbidden');
    let secretVerifier: string | null = null;
    if (recovery) {
      try {
        secretVerifier = await hashRecovery(recoverySecretHash as string);
      } catch {
        return generic(res, 503, 'unavailable');
      }
    }
    let result: DeletionResult;
    try {
      result = options.deletion.requestDeletion({
        ownerId,
        deletionRequestId,
        mode,
        ...(recovery ? { secretVerifier } : {}),
      });
    } catch {
      return generic(res, 503, 'unavailable');
    }
    resultResponse(res, result);
  }));

  if (options.recovery !== undefined) {
    const recoveryLimits = {
      limit: options.recoveryRateLimit?.limit ?? 5,
      windowMs: options.recoveryRateLimit?.windowMs ?? 60_000,
    };
    const attempts = new Map<string, { count: number; resetAt: number }>();
    const recoveryLimiter: RequestHandler = (req, res, next) => {
      const body = record(req.body);
      const email = typeof body?.['email'] === 'string' ? body['email'].trim().toLowerCase() : '';
      const key = `${req.ip ?? 'unknown'}|${email}`;
      const at = now();
      for (const [candidate, counter] of attempts) {
        if (counter.resetAt <= at) attempts.delete(candidate);
      }
      if (attempts.size > 1000 && !attempts.has(key)) return generic(res, 429, 'rate-limited');
      const counter = attempts.get(key) ?? { count: 0, resetAt: at + recoveryLimits.windowMs };
      if (counter.count >= recoveryLimits.limit) {
        res.setHeader('Retry-After', String(Math.max(1, Math.ceil((counter.resetAt - at) / 1000))));
        return generic(res, 429, 'rate-limited');
      }
      counter.count += 1;
      attempts.set(key, counter);
      next();
    };

    router.post(
      '/api/account/recovery/verify',
      headers,
      auth.requireLoopbackHost,
      auth.requireExactOrigin,
      auth.csrfProtection,
      requireJson,
      recoveryParser,
      recoveryLimiter,
      asyncRoute(async (req, res) => {
        const fail = (): void => generic(res, 400, 'recovery-failed');
        const body = record(req.body);
        if (body === null) return fail();
        const allowed = new Set(['email', 'password', 'recoverySecretHash']);
        if (Object.keys(body).some((key) => !allowed.has(key))) return fail();
        const email = string(body['email'], 254);
        const password = string(body['password'], MAX_PASSWORD);
        const secretHash = body['recoverySecretHash'];
        if (email === null || password === null || !validateTransmittedRecoverySecretHash(secretHash)) {
          return fail();
        }
        let account;
        let lifecycle;
        try {
          account = options.recovery!.findAccountByEmail(email);
          lifecycle = account === null ? null : options.recovery!.getLifecycle(account.id);
        } catch {
          return generic(res, 503, 'unavailable');
        }
        if (account === null || account.disabledAt === null || lifecycle === null) return fail();
        if (
          lifecycle.state !== 'recovery_pending' ||
          lifecycle.recoverUntil === null ||
          lifecycle.secretVerifier === null ||
          lifecycle.revocationCompletedAt === null ||
          lifecycle.deletionRequestId === null ||
          now() >= lifecycle.recoverUntil
        ) {
          return fail();
        }
        if (!(await verify(account.passwordHash, password))) return fail();
        if (!(await verifyRecovery(lifecycle.secretVerifier, secretHash as string))) return fail();
        const expected = {
          generation: lifecycle.generation,
          deletionRequestId: lifecycle.deletionRequestId,
          secretVerifier: lifecycle.secretVerifier,
        };
        try {
          options.recovery!.enableAccount(account.id);
        } catch {
          return generic(res, 503, 'unavailable');
        }
        let recovered;
        try {
          recovered = options.recovery!.markRecovered(account.id, expected);
        } catch {
          try {
            const latest = options.recovery!.getLifecycle(account.id);
            if (latest.state === 'recovery_pending') options.recovery!.disableAccount(account.id);
          } catch {
            // The lifecycle guard still blocks a non-active account; report generic.
          }
          return generic(res, 503, 'unavailable');
        }
        if (recovered === null) {
          try {
            const latest = options.recovery!.getLifecycle(account.id);
            // A concurrent successful recovery is not rolled back by the loser.
            if (latest.state === 'recovery_pending') options.recovery!.disableAccount(account.id);
          } catch {
            // Fail closed; lifecycle remains authoritative.
          }
          return fail();
        }
        try {
          options.recovery!.recordLedger?.(account.id, {
            state: 'active',
            generation: recovered.generation,
            requestedAt: recovered.requestedAt,
            recoverUntil: recovered.recoverUntil,
            permanentDeletionAt: recovered.permanentDeletionAt,
            backupExpiresBy: recovered.backupExpiresBy,
            updatedAt: now(),
          });
        } catch {
          return generic(res, 503, 'unavailable');
        }
        try {
          const established = await auth.establishSession(req, { id: account.id, email: account.email });
          const reference = auth.sessionReference(req);
          if (reference !== null) res.setHeader('X-PSC-Session-Ref', reference);
          res.status(200).json({
            status: 'recovered',
            sessionRestored: true,
            user: { id: account.id, email: account.email },
            csrfToken: established.csrfToken,
          });
        } catch {
          generic(res, 503, 'unavailable');
        }
      }),
    );
  }

  router.use((error: unknown, _req: Request, res: Response, next: () => void) => {
    if (res.headersSent) {
      next();
      return;
    }
    const value = error as { type?: unknown; status?: unknown } | null;
    if (value?.type === 'entity.too.large') {
      generic(res, 413, 'request-too-large');
      return;
    }
    if (typeof value?.status === 'number' && value.status >= 400 && value.status < 500) {
      const status = value.status;
      const code = status === 401 ? 'unauthenticated'
        : status === 403 ? 'forbidden'
          : status === 429 ? 'rate-limited'
            : 'invalid-request';
      generic(res, status, code);
      return;
    }
    generic(res, 503, 'unavailable');
  });

  return router;
}
