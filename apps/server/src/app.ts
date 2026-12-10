import express, {
  type Express,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import cookieParser from 'cookie-parser';
import { AttemptRegistry, type Clock } from './avatar/attemptRegistry';
import type { AuthDependencies } from './auth/auth';
import { mountHealthRoute, mountReadinessRoute } from './health/health.routes';
import { mintSessionToken, type FetchLike } from './avatar/nuanceGateway';
import type { AnamMintResult } from './anam/anamGateway';
import { ANAM_TOKEN_TTL_MS } from './anam/anamGateway';
import { ANAM_MAX_SESSION_SECONDS } from './anam/anamLimits';
import type { AnamReserveResult, AnamUsageSnapshot, AnamUsageStore } from './anam/anamUsageStore';
import {
  CSRF_HEADER,
  SESSION_COOKIE,
  isLoopbackHost,
  issueSession,
  originAllowedForBootstrap,
  originAllowedForPost,
  safeEqual,
} from './avatar/sessionGuard';

/**
 * The only origins the browser may use. Both loopback, both the Vite dev port,
 * so the page is same-origin with itself and can call the API through the proxy.
 */
import { LOCAL_ORIGINS } from './security/localOrigins';
export { LOCAL_ORIGINS };

export interface AppDependencies {
  hasApiKey: boolean;
  readApiKey: () => string | null;
  fetchImpl: FetchLike;
  registry: AttemptRegistry;
  clock: Clock;
  tokenTtlMs?: number;
  providerTimeoutMs?: number;
  /** Optional in tests/foundation-only runs; production main supplies it. */
  auth?: AuthDependencies;
  /** Private case/document API; requires auth middleware to be mounted. */
  privateDocuments?: { router: RequestHandler };
  /** Authenticated legal retrieval API; requires auth middleware. */
  legalRetrieval?: { router: RequestHandler };
  /** Authenticated extraction API; requires auth middleware. */
  extraction?: { router: RequestHandler };
  /** Authenticated Myra consent/guidance API; requires auth middleware. */
  myraGuidance?: { router: RequestHandler };
  /** Authenticated saved-resource API; requires auth/account-lifecycle middleware. */
  savedResources?: { router: RequestHandler };
  /** Authenticated fixed demonstration-document catalog/open API. */
  demoDocuments?: { router: RequestHandler };
  /** Authenticated fictional Case Review API. */
  caseReview?: { router: RequestHandler };
  /** Authenticated dashboard progress and resume-position API. */
  progress?: { router: RequestHandler };
  /** Authenticated encrypted employment-notice draft API. */
  employmentDraft?: { router: RequestHandler };
  /** Account lifecycle guard/API; requires auth middleware. */
  accountLifecycle?: { router?: RequestHandler; activeGuard?: RequestHandler };
  /** Optional readiness signal; absent means no readiness route. */
  privateReady?: () => boolean;
  /**
   * Optional live Anam service. The key is held inside the service closure and
   * is never exposed to this app dependency object.
   */
  anam?: {
    readonly available: boolean;
    /**
     * Server-held maximum seconds for one conversation. The same value the usage
     * ledger reserves per start; returned to the browser with every token.
     */
    readonly maxSessionSeconds?: number;
    /**
     * When true (production wiring) a live token is minted only for a signed-in
     * account. Without authentication configured the loopback-only prototype
     * rules apply unchanged.
     */
    readonly requireSignIn?: boolean;
    /** The owner's time-limited testing allowance; absent means standard limits. */
    allowance?: {
      reserve(attemptId: string, at: number, email: string | null): Promise<AnamReserveResult>;
      usage(at: number, email: string | null): AnamUsageSnapshot;
    };
    mint(endUserId: string): Promise<AnamMintResult>;
  };
  /** Durable live-Anam usage ledger. Missing or failing means live Anam is unavailable. */
  anamUsage?: AnamUsageStore;
}

interface SessionRecord {
  csrfToken: string;
}

/** Generic bodies only: no provider text, no secrets, no token echo. */
const GENERIC = {
  forbidden: { error: 'forbidden' },
  tooMany: { error: 'attempt-in-progress' },
  unavailable: { error: 'unavailable' },
  provider: { error: 'provider-unavailable' },
  timeout: { error: 'provider-timeout' },
  usageLimit: { error: 'usage-limit' },
  malformed: { error: 'provider-unavailable' },
  method: { error: 'method-not-allowed' },
} as const;

export function createApp(deps: AppDependencies): Express {
  const app = express();
  const sessions = new Map<string, SessionRecord>();
  // Only these attempt ids have an Anam reservation to settle. Nuance attempts
  // must not depend on the Anam ledger to stop.
  const anamAttempts = new Set<string>();
  const allowedOrigins: readonly string[] = LOCAL_ORIGINS;

  app.disable('x-powered-by');

  app.use(cookieParser());
  const defaultJsonParser = express.json({ limit: '1kb' });
  // Match the same case-insensitive/trailing-slash semantics Express uses for
  // the legal route so noncanonical variants cannot reach the global parser
  // before authentication/Origin/CSRF checks.
  const isLegalRetrievalPath = (value: string): boolean => {
    const normalized = value.replace(/\/+$/, '').toLowerCase();
    return normalized === '/api/legal/retrieve' || normalized === '/api/legal/official';
  };
  const isMyraGuidancePath = (value: string): boolean =>
    value.replace(/\/+$/, '').toLowerCase() === '/api/myra/guidance';
  const isAccountMutationPath = (value: string): boolean => {
    const normalized = value.replace(/\/+$/, '').toLowerCase();
    return normalized === '/api/auth/reauthenticate' || normalized === '/api/account/deletion';
  };
  // Saved-resource mutations parse their small JSON body locally, after auth,
  // Origin/CSRF and the content-type/length checks.
  const isSavedResourcesPath = (value: string): boolean =>
    value.replace(/\/+$/, '').toLowerCase() === '/api/resources/saved';
  // Opening a bundled demonstration document has no request body; skipping the
  // global parser keeps that contract from being decided before authentication.
  const isDemoDocumentOpenPath = (value: string): boolean => {
    const normalized = value.replace(/\/+$/, '').toLowerCase();
    return normalized.startsWith('/api/demo-documents/') && normalized.endsWith('/open');
  };
  // Save-and-resume mutations parse their own bounded JSON bodies locally,
  // only after loopback/auth/Origin/CSRF checks. Case and trailing-slash
  // variants must not reach the pre-authentication global parser.
  const SAVE_RESUME_PATHS = new Set([
    '/api/progress',
    '/api/drafts/employment-notice',
    '/api/drafts/employment-notice/approval',
  ]);
  const isSaveResumePath = (value: string): boolean =>
    SAVE_RESUME_PATHS.has(value.replace(/\/+$/, '').toLowerCase());
  // A personalized action-plan update is a save/resume mutation too. Express
  // routes case-insensitively and tolerates a trailing slash, so all of those
  // variants must reach the router's local parser, not the global one.
  const isPlanProgressPath = (value: string): boolean => {
    const normalized = value.replace(/\/+$/, '').toLowerCase();
    return /^\/api\/progress\/plan(?:\/[^/]+)?$/.test(normalized);
  };
  // Usage is a bodyless read. Skip the global parser so every non-GET method
  // reaches the route's exact 405 response even if it sends a malformed body.
  const isAnamUsagePath = (value: string): boolean =>
    value.replace(/\/+$/, '').toLowerCase() === '/api/anam/usage';
  // Case Review mutations parse their own small JSON bodies locally, after
  // loopback/auth/Origin/CSRF. Every variant must stay out of the global parser.
  const isCaseReviewPath = (value: string): boolean =>
    value.replace(/\/+$/, '').toLowerCase().startsWith('/api/case-review');
  // F-06: every extraction mutation route parses its body locally after auth,
  // Origin/CSRF and activation. Trailing-slash and case-insensitive variants must
  // not slip into the pre-authentication global parser.
  const EXTRACTION_MUTATION_PATH = /^\/api\/cases\/[^/]+\/documents\/[^/]+\/extractions$/;
  const EXTRACTION_REVIEW_PATH = /^\/api\/cases\/[^/]+\/documents\/[^/]+\/extractions\/[^/]+\/fields\/[^/]+$/;
  const EXTRACTION_ACK_PATH = /^\/api\/cases\/[^/]+\/documents\/[^/]+\/extractions\/invalidation\/ack$/;
  const MANUAL_ASSERTIONS_PATH = /^\/api\/cases\/[^/]+\/documents\/[^/]+\/manual-assertions(?:\/[^/]+)?$/;
  const isExtractionMutationPath = (value: string): boolean => {
    const normalized = value.replace(/\/+$/, '').toLowerCase();
    return (
      EXTRACTION_MUTATION_PATH.test(normalized) ||
      EXTRACTION_REVIEW_PATH.test(normalized) ||
      EXTRACTION_ACK_PATH.test(normalized) ||
      MANUAL_ASSERTIONS_PATH.test(normalized)
    );
  };
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (
      isLegalRetrievalPath(req.path) ||
      isMyraGuidancePath(req.path) ||
      isAccountMutationPath(req.path) ||
      isSavedResourcesPath(req.path) ||
      isDemoDocumentOpenPath(req.path) ||
      isSaveResumePath(req.path) ||
      isPlanProgressPath(req.path) ||
      isAnamUsagePath(req.path) ||
      isCaseReviewPath(req.path) ||
      isExtractionMutationPath(req.path)
    ) {
      next();
      return;
    }
    defaultJsonParser(req, res, next);
  });
  // No CORS middleware: cross-origin use is not supported or permitted.

  // Foundation contract: exact body, no configuration or provider access.
  mountHealthRoute(app);
  if (deps.privateReady !== undefined) mountReadinessRoute(app, deps.privateReady);

  /**
   * Read-only server-side live-Anam usage counters. They are application-wide
   * aggregates with no personal data, but the read still requires a signed-in
   * account. Host and method are decided first; the authenticated route below
   * is mounted after the account session middleware, exactly like the other
   * authenticated reads.
   */
  const anamUsageGuards: RequestHandler[] = [
    (req: Request, res: Response, next: NextFunction): void => {
      res.setHeader('Cache-Control', 'no-store');
      if (!isLoopbackHost(req.headers.host)) {
        res.status(403).json(GENERIC.forbidden);
        return;
      }
      next();
    },
    (req: Request, res: Response, next: NextFunction): void => {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        res.status(405).json(GENERIC.method);
        return;
      }
      next();
    },
  ];
  const anamUsageHandler = (req: Request, res: Response): void => {
    if (deps.anamUsage === undefined) {
      res.status(503).json(GENERIC.unavailable);
      return;
    }
    try {
      const usage =
        deps.anam?.allowance === undefined
          ? deps.anamUsage.read(deps.clock.now())
          : deps.anam.allowance.usage(deps.clock.now(), req.user?.email ?? null);
      res.status(200).json({
        daily: { usedSeconds: usage.daily.usedSeconds, limitSeconds: usage.daily.limitSeconds },
        monthly: { usedSeconds: usage.monthly.usedSeconds, limitSeconds: usage.monthly.limitSeconds },
        sessionCapSeconds: usage.sessionCapSeconds,
        scope: 'this-application-only',
      });
    } catch {
      res.status(503).json(GENERIC.unavailable);
    }
  };

  // Account sessions are optional so the public foundation/health and Mira
  // tests can run without SQLite or an auth secret. They mount after health so
  // the health contract never depends on session/database state.
  if (deps.auth !== undefined) {
    const auth = deps.auth;
    for (const middleware of auth.middleware) app.use(middleware);
    if (deps.accountLifecycle?.activeGuard !== undefined) app.use(deps.accountLifecycle.activeGuard);
    // Signed-in usage read: loopback Host and GET are checked first, then
    // requireAuth. The counters stay application-wide aggregates.
    app.all('/api/anam/usage', ...anamUsageGuards, auth.requireAuth, anamUsageHandler);
    if (deps.accountLifecycle?.router !== undefined) app.use(deps.accountLifecycle.router);
    if (deps.legalRetrieval !== undefined) app.use(deps.legalRetrieval.router);
    if (deps.myraGuidance !== undefined) app.use(deps.myraGuidance.router);
    // Mounted after accountLifecycle.activeGuard: disabled/deleting accounts
    // are rejected before this router can read or mutate saved references.
    if (deps.savedResources !== undefined) app.use(deps.savedResources.router);
    // Same active-account guard as saved resources: demo documents are stored
    // private data and must not be opened for a disabled/deleting account.
    if (deps.demoDocuments !== undefined) app.use(deps.demoDocuments.router);
    // Same active-account guard: Case Review reads and corrections are
    // account-scoped private data and must never be served for a disabled account.
    if (deps.caseReview !== undefined) app.use(deps.caseReview.router);
    // Mounted after accountLifecycle.activeGuard: disabled/deleting/deleted
    // accounts are rejected before progress or draft data is touched.
    if (deps.progress !== undefined) app.use(deps.progress.router);
    if (deps.employmentDraft !== undefined) app.use(deps.employmentDraft.router);
    app.use(auth.router);
  } else {
    // No authentication configured means the counters must never be served.
    app.all('/api/anam/usage', ...anamUsageGuards, (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      res.status(503).json(GENERIC.unavailable);
    });
  }
  if (deps.extraction !== undefined) app.use(deps.extraction.router);
  if (deps.privateDocuments !== undefined) app.use(deps.privateDocuments.router);

  app.get('/api/avatar/bootstrap', (req: Request, res: Response) => {
    const host = req.headers.host;
    if (!isLoopbackHost(host)) {
      res.status(403).json(GENERIC.forbidden);
      return;
    }
    if (!originAllowedForBootstrap(req.headers.origin, allowedOrigins)) {
      res.status(403).json(GENERIC.forbidden);
      return;
    }

    const { sessionId, csrfToken } = issueSession();
    sessions.set(sessionId, { csrfToken });

    res.cookie(SESSION_COOKIE, sessionId, {
      httpOnly: true,
      sameSite: 'strict',
      // Loopback is treated as a secure context by browsers; secure would break
      // plain-http localhost in some configurations, so it is left off with the
      // HttpOnly + SameSite=Strict pair carrying the protection.
      secure: false,
      path: '/',
      maxAge: 30 * 60 * 1000,
    });
    res.setHeader('Cache-Control', 'no-store');
    // The CSRF value is deliberately readable by the page (double submit).
    res.status(200).json({ csrfToken });
  });

  /** Origin, session cookie and double-submit CSRF, in one place for both POST routes. */
  function authorizePost(req: Request, res: Response): { sessionId: string } | null {
    // The server binds loopback, but still reject a forged Host header before
    // any billable provider route can be reached.
    if (!isLoopbackHost(req.headers.host)) {
      res.status(403).json(GENERIC.forbidden);
      return null;
    }
    if (!originAllowedForPost(req.headers.origin, allowedOrigins)) {
      res.status(403).json(GENERIC.forbidden);
      return null;
    }

    const cookies = req.cookies as Record<string, unknown> | undefined;
    const sessionId = typeof cookies?.[SESSION_COOKIE] === 'string'
      ? (cookies[SESSION_COOKIE] as string)
      : undefined;
    const session = sessionId === undefined ? undefined : sessions.get(sessionId);
    const headerToken = req.headers[CSRF_HEADER];
    const headerValue = Array.isArray(headerToken) ? headerToken[0] : headerToken;

    if (sessionId === undefined || session === undefined || !safeEqual(headerValue, session.csrfToken)) {
      res.status(403).json(GENERIC.forbidden);
      return null;
    }
    return { sessionId };
  }

  app.all('/api/avatar/session-token', (req: Request, res: Response) => {
    if (req.method !== 'POST') {
      res.status(405).json(GENERIC.method);
      return;
    }

    const authorized = authorizePost(req, res);
    if (authorized === null) return;
    const { sessionId } = authorized;

    if (!deps.hasApiKey) {
      res.status(503).json(GENERIC.unavailable);
      return;
    }
    const apiKey = deps.readApiKey();
    if (apiKey === null) {
      res.status(503).json(GENERIC.unavailable);
      return;
    }

    // Everything above is decided before the provider can be contacted.
    void handleMint(req, res, deps, apiKey, sessionId as string);
  });

  /**
   * Live Anam session-token route. It reuses the same loopback bootstrap,
   * Origin, CSRF and one-attempt registry as the Nuance prototype so a browser
   * session cannot mint concurrent or duplicate billable sessions. It never
   * returns the API key or provider error body.
   */
  app.all('/api/anam/session-token', (req: Request, res: Response) => {
    if (req.method !== 'POST') {
      res.status(405).json(GENERIC.method);
      return;
    }

    const proceed = (): void => {
      const authorized = authorizePost(req, res);
      if (authorized === null) return;
      const { sessionId } = authorized;

      if (deps.anam === undefined || !deps.anam.available) {
        res.status(503).json(GENERIC.unavailable);
        return;
      }

      void handleAnamMint(req, res, deps, sessionId, anamAttempts);
    };

    // A signed-in account is checked first, before anything is reserved or any
    // provider is contacted. requireAuth answers 401 itself when nobody is signed in.
    if (deps.anam?.requireSignIn === true && deps.auth !== undefined) {
      deps.auth.requireAuth(req, res, proceed);
      return;
    }
    proceed();
  });

  /**
   * Browser-reported attempt lifecycle for the one identity that browser session
   * holds. Auth-guarded exactly like the token route; never contacts the provider.
   *
   * - POST {attemptId, action:'started'} records that the conversation began, so
   *   the token-start deadline no longer applies to this attempt.
   * - POST {attemptId, action:'stop'} releases the session's active attempt.
   *   Only resource cleanup: the consumed identity can never mint again.
   * - GET ?attemptId=… reports whether the attempt still counts as active.
   *
   * An unknown id, or another session's id, is refused with a generic 409.
   */
  app.all('/api/avatar/attempt-lifecycle', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');

    if (req.method === 'GET') {
      const host = req.headers.host;
      if (!isLoopbackHost(host)) {
        res.status(403).json(GENERIC.forbidden);
        return;
      }
      const attemptId = typeof req.query['attemptId'] === 'string' ? req.query['attemptId'] : '';
      const cookies = req.cookies as Record<string, unknown> | undefined;
      const sessionId = typeof cookies?.[SESSION_COOKIE] === 'string'
        ? (cookies[SESSION_COOKIE] as string)
        : undefined;
      if (sessionId === undefined || !sessions.has(sessionId) || attemptId.length === 0) {
        res.status(403).json(GENERIC.forbidden);
        return;
      }
      // Read-only status: no CSRF value is needed or disclosed.
      res.status(200).json({ active: deps.registry.isSessionActive(attemptId, sessionId) });
      return;
    }

    if (req.method !== 'POST') {
      res.status(405).json(GENERIC.method);
      return;
    }

    const authorized = authorizePost(req, res);
    if (authorized === null) return;
    const { sessionId } = authorized;

    const attemptId = readString(req.body, 'attemptId');
    const action = readString(req.body, 'action');
    if (attemptId === null || (action !== 'started' && action !== 'stop')) {
      res.status(409).json(GENERIC.tooMany);
      return;
    }

    if (!deps.registry.owns(attemptId, sessionId)) {
      res.status(409).json(GENERIC.tooMany);
      return;
    }

    if (action === 'started') {
      deps.registry.markStarted(attemptId, sessionId);
    } else {
      // An accepted stop settles an Anam reservation. A Nuance attempt has no
      // ledger row and is a no-op. A ledger write failure fails closed so the
      // browser can retry; the registry is not closed on that path.
      if (deps.anamUsage !== undefined && anamAttempts.has(attemptId)) {
        try {
          deps.anamUsage.stop(attemptId, deps.clock.now());
          anamAttempts.delete(attemptId);
        } catch {
          res.status(503).json(GENERIC.unavailable);
          return;
        }
      }
      deps.registry.close(attemptId, sessionId, 'stopped');
    }
    res.status(204).end();
  });

  // Generic JSON 404: the Express default is HTML and echoes the request path.
  app.use((_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(404).json({ error: 'not-found' });
  });

  // Final JSON error boundary. body-parser runs before routing and its default
  // errors are HTML with a SyntaxError stack and absolute local paths. These
  // responses carry a generic code only; nothing from the body/path is logged
  // or echoed, and configuration/provider code is never reached.
  app.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    const status =
      typeof error === 'object' && error !== null
        ? (error as { status?: unknown }).status
        : undefined;
    if (status === 413) {
      res.status(413).json({ error: 'payload-too-large' });
      return;
    }
    if (status === 403) {
      res.status(403).json({ error: 'forbidden' });
      return;
    }
    if (status === 401) {
      res.status(401).json({ error: 'unauthenticated' });
      return;
    }
    if (status === 400) {
      res.status(400).json({ error: 'bad-request' });
      return;
    }
    res.status(500).json({ error: 'internal' });
  });

  return app;
}

async function handleMint(
  req: Request,
  res: Response,
  deps: AppDependencies,
  apiKey: string,
  sessionId: string,
): Promise<void> {
  const requestedAttempt = readString(req.body, 'attemptId');

  let attemptId: string;
  if (requestedAttempt === null) {
    // A fresh explicit Start asks for a new identity. Refused while this
    // browser session already has an attempt in progress.
    const begun = deps.registry.begin(sessionId);
    if (!begun.ok) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(409).json(GENERIC.tooMany);
      return;
    }
    attemptId = begun.attempt.id;
  } else {
    attemptId = requestedAttempt;
  }

  if (!deps.registry.consume(attemptId, sessionId)) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(409).json(GENERIC.tooMany);
    return;
  }

  const result = await mintSessionToken({
    apiKey,
    endUserId: `local-avatar:${sessionId.slice(0, 12)}`,
    fetchImpl: deps.fetchImpl,
    timeoutMs: deps.providerTimeoutMs ?? 8_000,
  });

  res.setHeader('Cache-Control', 'no-store');

  if (!result.ok) {
    deps.registry.close(attemptId, sessionId, 'failed');
    if (result.requestTimedOut) {
      res.status(504).json(GENERIC.timeout);
      return;
    }
    res.status(502).json(result.reason === 'provider-malformed' ? GENERIC.malformed : GENERIC.provider);
    return;
  }

  res.status(200).json({ token: result.token, attemptId });
}

async function handleAnamMint(
  req: Request,
  res: Response,
  deps: AppDependencies,
  sessionId: string,
  anamAttempts: Set<string>,
): Promise<void> {
  const anam = deps.anam;
  if (anam === undefined) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(503).json(GENERIC.unavailable);
    return;
  }
  const requestedAttempt = readString(req.body, 'attemptId');

  let attemptId: string;
  if (requestedAttempt === null) {
    const begun = deps.registry.begin(sessionId);
    if (!begun.ok) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(409).json(GENERIC.tooMany);
      return;
    }
    attemptId = begun.attempt.id;
  } else {
    attemptId = requestedAttempt;
  }

  // The one-attempt registry is intentionally shared with the Nuance
  // prototype: at most one live avatar identity per browser session.
  if (!deps.registry.consume(attemptId, sessionId)) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(409).json(GENERIC.tooMany);
    return;
  }

  // The ledger is written before the billable provider call. A missing or
  // failing ledger fails closed; a limit refusal is made without the provider.
  const usage = deps.anamUsage;
  if (usage === undefined) {
    deps.registry.close(attemptId, sessionId, 'failed');
    res.setHeader('Cache-Control', 'no-store');
    res.status(503).json(GENERIC.unavailable);
    return;
  }
  try {
    const reservation =
      anam.allowance === undefined
        ? usage.reserve(attemptId, deps.clock.now())
        : await anam.allowance.reserve(attemptId, deps.clock.now(), req.user?.email ?? null);
    if (!reservation.ok) {
      deps.registry.close(attemptId, sessionId, 'failed');
      res.setHeader('Cache-Control', 'no-store');
      res.status(429).json(GENERIC.usageLimit);
      return;
    }
    anamAttempts.add(attemptId);
  } catch {
    deps.registry.close(attemptId, sessionId, 'failed');
    res.setHeader('Cache-Control', 'no-store');
    res.status(503).json(GENERIC.unavailable);
    return;
  }

  const releaseReservation = (): boolean => {
    // No token reached the browser, so the reservation is not usage. If the
    // release cannot be written, fail closed and keep the conservative charge.
    try {
      usage.release(attemptId, deps.clock.now());
      anamAttempts.delete(attemptId);
      return true;
    } catch {
      anamAttempts.delete(attemptId);
      deps.registry.close(attemptId, sessionId, 'failed');
      res.setHeader('Cache-Control', 'no-store');
      res.status(503).json(GENERIC.unavailable);
      return false;
    }
  };

  let result: AnamMintResult;
  try {
    result = await anam.mint(`local-anam:${sessionId.slice(0, 12)}`);
  } catch {
    // A thrown/rejected mint still must not leave a charged reservation or an
    // unhandled rejection.
    res.setHeader('Cache-Control', 'no-store');
    if (!releaseReservation()) return;
    deps.registry.close(attemptId, sessionId, 'failed');
    res.status(502).json(GENERIC.provider);
    return;
  }
  res.setHeader('Cache-Control', 'no-store');

  if (!result.ok) {
    if (!releaseReservation()) return;
    deps.registry.close(attemptId, sessionId, 'failed');
    if (result.requestTimedOut) {
      res.status(504).json(GENERIC.timeout);
      return;
    }
    res.status(502).json(result.reason === 'provider-malformed' ? GENERIC.malformed : GENERIC.provider);
    return;
  }

  // The provider token is valid for ANAM_TOKEN_TTL_MS from mint completion.
  // Ownership must cover that entire window, including any mint delay.
  deps.registry.extendStartDeadline(attemptId, sessionId, ANAM_TOKEN_TTL_MS);
  res.status(200).json({
    token: result.token,
    attemptId,
    maxSessionSeconds: anam.maxSessionSeconds ?? ANAM_MAX_SESSION_SECONDS,
  });
}

function readString(body: unknown, key: string): string | null {
  if (typeof body !== 'object' || body === null) return null;
  const value = (body as Record<string, unknown>)[key];
  return typeof value === 'string' && value.length > 0 && value.length < 200 ? value : null;
}
