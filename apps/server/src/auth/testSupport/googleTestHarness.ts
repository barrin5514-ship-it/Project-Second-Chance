import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Express } from 'express';
import { createApp } from '../../app';
import { AttemptRegistry } from '../../avatar/attemptRegistry';
import { createAuth, type AuthDependencies } from '../auth';
import { createAccountRouter } from '../../account/accountRoutes';
import type { AccountLifecycle } from '../../account/accountLifecycleStore';
import type { DeletionResult } from '../../account/accountDeletionService';
import { FakeOidcIssuer, type FakeIdTokenOptions } from './fakeOidcIssuer';

export const HOST = '127.0.0.1:3001';
export const GOOGLE_CLIENT_ID = 'synthetic-client-id.apps.googleusercontent.com';
export const GOOGLE_CLIENT_SECRET = 'synthetic-client-secret-not-for-any-provider';
export const GOOGLE_REDIRECT_URI = 'http://localhost:5273/api/auth/google/callback';
const SESSION_SECRET = 'test-only-session-secret-value-32-bytes-minimum';

export interface GoogleHarness {
  readonly app: Express;
  readonly auth: AuthDependencies;
  readonly issuer: FakeOidcIssuer;
  readonly clock: { now: number };
  close(): Promise<void>;
}

export interface GoogleHarnessOptions {
  google?: boolean;
  loginPerIp?: number;
  now?: () => number;
  idleTtlMs?: number;
  absoluteTtlMs?: number;
  /** Fake issuer advertises and sends the RFC 9207 "iss" response parameter, as Google does. */
  advertiseIssParameter?: boolean;
}

export async function createGoogleHarness(options: GoogleHarnessOptions = {}): Promise<GoogleHarness> {
  const issuer = await FakeOidcIssuer.start({
    clientId: GOOGLE_CLIENT_ID,
    clientSecret: GOOGLE_CLIENT_SECRET,
    advertiseIssParameter: options.advertiseIssParameter === true,
  });
  const dir = mkdtempSync(join(tmpdir(), 'psc-google-'));
  const clock = { now: options.now?.() ?? Date.now() };
  const now = options.now ?? (() => clock.now);
  const auth = createAuth({
    databasePath: join(dir, 'auth.sqlite'),
    sessionSecret: SESSION_SECRET,
    now,
    ...(options.idleTtlMs === undefined ? {} : { idleTtlMs: options.idleTtlMs }),
    ...(options.absoluteTtlMs === undefined ? {} : { absoluteTtlMs: options.absoluteTtlMs }),
    rateLimit: {
      windowMs: 60_000,
      loginPerIp: options.loginPerIp ?? 1_000,
      loginPerEmail: 1_000,
      registerPerIp: 1_000,
    },
    ...(options.google === false
      ? {}
      : {
          google: {
            settings: {
              clientId: GOOGLE_CLIENT_ID,
              clientSecret: GOOGLE_CLIENT_SECRET,
              redirectUri: GOOGLE_REDIRECT_URI,
            },
            issuer: new URL(issuer.baseUrl),
            fetchImpl: globalThis.fetch,
            allowInsecureRequests: true,
            now,
          },
        }),
  });
  const accountRouter = createAccountRouter({
    auth,
    deletion: {
      requestDeletion: (deletionRequest): DeletionResult => {
        // The route behaviour is under test here, not the purge service. The
        // account row is removed so the identity cascade is observable.
        auth.accountStore.deleteById(deletionRequest.ownerId);
        return {
          status: 'deleted',
          lifecycle: testLifecycle(deletionRequest.ownerId, deletionRequest.deletionRequestId),
        };
      },
    },
    findAccount: (ownerId) => {
      const account = auth.accountStore.findById(ownerId);
      return account === null
        ? null
        : {
            id: account.id,
            passwordHash: account.passwordHash,
            passwordSet: account.passwordSet,
            disabledAt: account.disabledAt,
          };
    },
    now,
  });
  const app = createApp({
    hasApiKey: false,
    readApiKey: () => null,
    fetchImpl: (async () => {
      throw new Error('provider must not be called by Google auth tests');
    }) as never,
    registry: new AttemptRegistry({ clock: { now: () => Date.now() }, tokenTtlMs: 60_000 }),
    clock: { now: () => Date.now() },
    auth,
    accountLifecycle: { router: accountRouter },
  });
  return {
    app,
    auth,
    issuer,
    clock,
    async close() {
      auth.close();
      await issuer.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

function testLifecycle(ownerId: string, deletionRequestId: string): AccountLifecycle {
  const at = Date.now();
  return {
    ownerId,
    state: 'deleting',
    generation: 1,
    deletionRequestId,
    mode: 'immediate',
    requestedAt: at,
    recoverUntil: null,
    permanentDeletionAt: at,
    backupExpiresBy: null,
    secretVerifier: null,
    revocationCompletedAt: at,
  };
}

export interface StartedAuthorization {
  readonly location: URL;
  readonly state: string;
  readonly nonce: string;
  readonly codeChallenge: string;
  readonly codeChallengeMethod: string;
}

export function readAuthorization(location: string | undefined): StartedAuthorization {
  if (location === undefined) throw new Error('missing redirect Location');
  const url = new URL(location);
  const state = url.searchParams.get('state');
  const nonce = url.searchParams.get('nonce');
  const codeChallenge = url.searchParams.get('code_challenge');
  const codeChallengeMethod = url.searchParams.get('code_challenge_method');
  if (state === null || nonce === null || codeChallenge === null || codeChallengeMethod === null) {
    throw new Error('authorization redirect is missing PKCE, state or nonce');
  }
  return { location: url, state, nonce, codeChallenge, codeChallengeMethod };
}

export function callbackPath(
  issuer: FakeOidcIssuer,
  authorization: StartedAuthorization,
  token: FakeIdTokenOptions = {},
  state = authorization.state,
): string {
  const code = issuer.issueCode({ nonce: authorization.nonce, ...token });
  return `/api/auth/google/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`;
}

export function authCookieId(response: { headers: Record<string, unknown> }): string | null {
  const setCookie = response.headers['set-cookie'];
  const raw = Array.isArray(setCookie) ? setCookie.join(';') : String(setCookie ?? '');
  const match = /psc_auth_sid_3001=([^;]+)/.exec(raw);
  return match?.[1] ?? null;
}
