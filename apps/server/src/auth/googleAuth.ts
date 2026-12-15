import { randomBytes, timingSafeEqual } from 'node:crypto';
import { Router, type Request, type RequestHandler, type Response } from 'express';
import {
  allowInsecureRequests,
  authorizationCodeGrant,
  buildAuthorizationUrl,
  calculatePKCECodeChallenge,
  customFetch,
  discovery,
  enableNonRepudiationChecks,
  randomNonce,
  randomPKCECodeVerifier,
  randomState,
  type Configuration,
  type CustomFetch,
  type DiscoveryRequestOptions,
} from 'openid-client';
import { AccountExistsError, normalizeEmail, type AccountStore } from './accountStore';
import type { GoogleOAuthSettings } from './googleConfig';
import { hashPassword } from './password';
import { isEmailAllowed } from '../security/hostedConfig';

const PROVIDER = 'google';
const DEFAULT_ISSUER = 'https://accounts.google.com';
/** The authorization response is accepted for ten minutes (handoff 4.3). */
const STATE_TTL_MS = 10 * 60 * 1000;
/** Google reauthentication must be recent enough for deletion (handoff 4.6). */
const REAUTH_MAX_AGE_SECONDS = 5 * 60;
/** Allowance for a slightly future auth_time from clock skew. */
const REAUTH_FUTURE_SKEW_SECONDS = 60;

export interface GoogleAuthOptions {
  readonly settings: GoogleOAuthSettings;
  /** Discovery issuer. Production uses https://accounts.google.com. */
  readonly issuer?: URL;
  readonly fetchImpl?: typeof fetch;
  /** Tests only: permits a local HTTP fake issuer. Never set by production main. */
  readonly allowInsecureRequests?: boolean;
  /** Hosted mode only: verified emails admitted by sign-in. Absent keeps local behaviour. */
  readonly allowedEmails?: ReadonlySet<string>;
  readonly now?: () => number;
}

export interface GoogleRouterOptions extends GoogleAuthOptions {
  readonly accounts: AccountStore;
  readonly requireLoopbackHost: RequestHandler;
  /** The same per-IP login limiter used by password sign-in. */
  readonly rateLimit: RequestHandler;
  readonly establishSession: (req: Request, user: Express.User) => Promise<{ csrfToken: string }>;
}

type Outcome = 'failed' | 'cancelled' | 'password-account' | 'reauth' | 'reauth-required';

function redirectOutcome(res: Response, outcome: Outcome): void {
  res.setHeader('Cache-Control', 'no-store');
  res.status(302).redirect(`/account?google=${outcome}`);
}

function noStore(_req: Request, res: Response, next: () => void): void {
  res.setHeader('Cache-Control', 'no-store');
  next();
}

function safeStateEqual(stored: string, received: string): boolean {
  const left = Buffer.from(stored, 'utf8');
  const right = Buffer.from(received, 'utf8');
  return left.length === right.length && timingSafeEqual(left, right);
}

function saveSession(req: Request): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.save((error) => {
      if (error !== null && error !== undefined) reject(error);
      else resolve();
    });
  });
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

/**
 * Mounted only when all three configuration values are present and valid.
 * Every route is loopback-only and no-store; the sign-in routes use the same
 * per-IP limiter as password sign-in. The callback is a top-level navigation,
 * so it has no Origin check; the single-use session state is its CSRF defence
 * (handoff 4.3).
 */
export function createGoogleRouter(options: GoogleRouterOptions): Router {
  const router = Router();
  const now = options.now ?? Date.now;
  const issuer = options.issuer ?? new URL(DEFAULT_ISSUER);
  let configuration: Promise<Configuration> | null = null;

  function getConfiguration(): Promise<Configuration> {
    if (configuration !== null) return configuration;
    const discoveryOptions: DiscoveryRequestOptions = {
      timeout: 10,
      ...(options.allowInsecureRequests === true ? { execute: [allowInsecureRequests] } : {}),
      ...(options.fetchImpl === undefined
        ? {}
        : { [customFetch]: options.fetchImpl as unknown as CustomFetch }),
    };
    configuration = discovery(
      issuer,
      options.settings.clientId,
      options.settings.clientSecret,
      undefined,
      discoveryOptions,
    )
      .then((config) => {
        // openid-client v6 does not verify an ID token's signature on the
        // authorization-code flow unless this is explicitly enabled.
        enableNonRepudiationChecks(config);
        return config;
      })
      .catch((error: unknown) => {
        configuration = null;
        throw error;
      });
    return configuration;
  }

  /**
   * Removes the stored state only when it matches, before any outbound request.
   * A replay therefore finds no state. A wrong state is refused without
   * clearing the real state, so an attacker cannot cancel an honest flow.
   */
  async function consumeState(req: Request, received: string | null): Promise<boolean> {
    const stored = req.session.googleOAuth;
    if (stored === undefined || received === null || !safeStateEqual(stored.state, received)) {
      return false;
    }
    delete req.session.googleOAuth;
    try {
      await saveSession(req);
    } catch {
      return false;
    }
    return true;
  }

  async function handleStart(req: Request, res: Response): Promise<void> {
    const purpose = req.query['purpose'] === 'reauth' ? 'reauth' : 'signin';
    if (purpose === 'reauth') {
      if (!req.isAuthenticated() || req.user === undefined) {
        redirectOutcome(res, 'reauth-required');
        return;
      }
      if (options.accounts.findIdentityByUser(PROVIDER, req.user.id) === null) {
        redirectOutcome(res, 'reauth-required');
        return;
      }
    }

    let config: Configuration;
    try {
      config = await getConfiguration();
    } catch {
      redirectOutcome(res, 'failed');
      return;
    }

    const state = randomState();
    const nonce = randomNonce();
    const codeVerifier = randomPKCECodeVerifier();
    const codeChallenge = await calculatePKCECodeChallenge(codeVerifier);
    req.session.googleOAuth = {
      state,
      nonce,
      codeVerifier,
      createdAt: now(),
      purpose,
    };

    const parameters: Record<string, string> = {
      redirect_uri: options.settings.redirectUri,
      response_type: 'code',
      scope: 'openid email',
      state,
      nonce,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    };
    if (purpose === 'reauth') {
      parameters['prompt'] = 'login';
      parameters['max_age'] = '0';
    }
    const authorizationUrl = buildAuthorizationUrl(config, parameters);
    try {
      await saveSession(req);
    } catch {
      redirectOutcome(res, 'failed');
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(302).redirect(authorizationUrl.href);
  }

  async function handleCallback(req: Request, res: Response): Promise<void> {
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : null;
    const stored = req.session.googleOAuth;
    // Every terminal outcome after a matching state consumes the state first.
    if (!(await consumeState(req, state))) {
      redirectOutcome(res, 'failed');
      return;
    }
    if (stored === undefined || now() - stored.createdAt > STATE_TTL_MS) {
      redirectOutcome(res, 'failed');
      return;
    }
    if (typeof req.query['error'] === 'string') {
      redirectOutcome(res, req.query['error'] === 'access_denied' ? 'cancelled' : 'failed');
      return;
    }
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : null;
    if (code === null || code.length === 0 || state === null) {
      redirectOutcome(res, 'failed');
      return;
    }

    let config: Configuration;
    try {
      config = await getConfiguration();
    } catch {
      redirectOutcome(res, 'failed');
      return;
    }

    let claims: Record<string, unknown> | undefined;
    try {
      const callbackUrl = new URL(options.settings.redirectUri);
      callbackUrl.searchParams.set('code', code);
      callbackUrl.searchParams.set('state', state);
      // RFC 9207: Google sends "iss" and openid-client requires it to equal
      // the discovered issuer, so it is passed through for that check.
      const iss = req.query['iss'];
      if (typeof iss === 'string') callbackUrl.searchParams.set('iss', iss);
      const tokens = await authorizationCodeGrant(config, callbackUrl, {
        expectedState: stored.state,
        expectedNonce: stored.nonce,
        pkceCodeVerifier: stored.codeVerifier,
        idTokenExpected: true,
      });
      const parsed = tokens.claims();
      claims = record(parsed) ?? undefined;
    } catch {
      redirectOutcome(res, 'failed');
      return;
    }
    if (claims === undefined) {
      redirectOutcome(res, 'failed');
      return;
    }

    const subject = claims['sub'];
    const email = typeof claims['email'] === 'string' ? normalizeEmail(claims['email']) : null;
    if (
      typeof subject !== 'string' ||
      subject.length === 0 ||
      email === null ||
      email.length === 0 ||
      claims['email_verified'] !== true
    ) {
      redirectOutcome(res, 'failed');
      return;
    }

    // Hosted access restriction: only verified emails on the allow-list are
    // admitted; everyone else gets the same existing failed outcome with no
    // account or identity created. Local mode leaves this absent.
    if (options.allowedEmails !== undefined && !isEmailAllowed(email, options.allowedEmails)) {
      redirectOutcome(res, 'failed');
      return;
    }

    if (stored.purpose === 'reauth') {
      const user = req.user;
      const identity =
        user === undefined ? null : options.accounts.findIdentityByUser(PROVIDER, user.id);
      if (identity === null || identity.subject !== subject) {
        redirectOutcome(res, 'failed');
        return;
      }
      const authTime = claims['auth_time'];
      const nowSeconds = Math.floor(now() / 1000);
      if (
        typeof authTime !== 'number' ||
        nowSeconds - authTime > REAUTH_MAX_AGE_SECONDS ||
        authTime > nowSeconds + REAUTH_FUTURE_SKEW_SECONDS
      ) {
        redirectOutcome(res, 'failed');
        return;
      }
      req.session.reauthenticatedAt = now();
      try {
        await saveSession(req);
      } catch {
        redirectOutcome(res, 'failed');
        return;
      }
      redirectOutcome(res, 'reauth');
      return;
    }

    let user: Express.User | null = null;
    const identity = options.accounts.findIdentity(PROVIDER, subject);
    if (identity !== null) {
      const account = options.accounts.findById(identity.userId);
      if (account !== null && account.disabledAt === null) {
        user = { id: account.id, email: account.email };
      }
    } else {
      const existing = options.accounts.findByEmail(email);
      if (existing !== null) {
        // G-2: no automatic linking. This message is shown only after Google
        // proved control of the email, so it discloses nothing to anyone else.
        redirectOutcome(res, 'password-account');
        return;
      }
      const discardedPassword = randomBytes(32).toString('base64url');
      const passwordHash = await hashPassword(discardedPassword);
      try {
        const created = options.accounts.createWithIdentity({
          email,
          passwordHash,
          provider: PROVIDER,
          subject,
          emailAtLink: email,
          now: now(),
        });
        user = { id: created.id, email: created.email };
      } catch (error) {
        // A concurrent request may have created the identity first.
        const raced = error instanceof AccountExistsError
          ? options.accounts.findIdentity(PROVIDER, subject)
          : null;
        const account = raced === null ? null : options.accounts.findById(raced.userId);
        if (account !== null && account.disabledAt === null) {
          user = { id: account.id, email: account.email };
        } else {
          redirectOutcome(res, 'failed');
          return;
        }
      }
    }

    if (user === null) {
      redirectOutcome(res, 'failed');
      return;
    }
    try {
      await options.establishSession(req, user);
    } catch {
      redirectOutcome(res, 'failed');
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(302).redirect('/dashboard');
  }

  const guarded = [noStore, options.requireLoopbackHost, options.rateLimit];
  // The boolean status read is loopback-only and no-store but does not consume
  // a password sign-in slot on every account-page load.
  router.get('/api/auth/google/status', noStore, options.requireLoopbackHost, (_req, res) => {
    res.status(200).json({ enabled: true });
  });
  router.get('/api/auth/google/start', ...guarded, (req, res) => {
    void handleStart(req, res).catch(() => {
      if (!res.headersSent) redirectOutcome(res, 'failed');
    });
  });
  router.get('/api/auth/google/callback', ...guarded, (req, res) => {
    void handleCallback(req, res).catch(() => {
      if (!res.headersSent) redirectOutcome(res, 'failed');
    });
  });

  return router;
}
