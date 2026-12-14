import { normalizeProviderSessionSeconds } from './providerSession';

const BOOTSTRAP_PATH = '/api/avatar/bootstrap';
const TOKEN_PATH = '/api/anam/session-token';
const LIFECYCLE_PATH = '/api/avatar/attempt-lifecycle';

export interface AnamTokenGrant {
  readonly token: string;
  readonly attemptId: string;
  readonly csrf: string;
  /** The provider's own session length, used only for spoken warnings. */
  readonly providerSessionSeconds: number;
}

/** Generic provider/connection error: never contains a key or provider body. */
export class AnamUnavailableError extends Error {
  constructor() {
    super('Live avatar unavailable');
    this.name = 'AnamUnavailableError';
  }
}

/** Anam refused a new live call (for example, the plan's minutes are used up). */
export class AnamProviderRefusedError extends Error {
  constructor() {
    super('Live avatar provider refused the call');
    this.name = 'AnamProviderRefusedError';
  }
}

/** The sign-in has ended (401/403), or the bootstrap that proves it failed. */
export class AnamAuthError extends Error {
  constructor() {
    super('Live avatar sign-in required');
    this.name = 'AnamAuthError';
  }
}

/** A previous live call is still closing (409); waiting and trying again can help. */
export class AnamBusyError extends Error {
  constructor() {
    super('Previous live call still closing');
    this.name = 'AnamBusyError';
  }
}

async function readJson(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await response.json();
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Exchanges the server-held Anam key for one short-lived browser session token.
 * The API key never reaches this module or the browser.
 */
export async function requestAnamToken(fetchImpl: typeof fetch = fetch): Promise<AnamTokenGrant> {
  const bootstrap = await fetchImpl(BOOTSTRAP_PATH, {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  const bootstrapBody = await readJson(bootstrap);
  const csrf = typeof bootstrapBody?.['csrfToken'] === 'string' ? bootstrapBody['csrfToken'] : '';
  if (!bootstrap.ok || csrf.length === 0) throw new AnamAuthError();

  const minted = await fetchImpl(TOKEN_PATH, {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'x-psc-csrf': csrf,
    },
    body: JSON.stringify({}),
  });
  const mintedBody = await readJson(minted);
  if (minted.status === 401 || minted.status === 403) throw new AnamAuthError();
  if (minted.status === 409) throw new AnamBusyError();
  if (minted.status === 502 && mintedBody?.['error'] === 'provider-refused') throw new AnamProviderRefusedError();
  const token = typeof mintedBody?.['token'] === 'string' ? mintedBody['token'] : '';
  const attemptId = typeof mintedBody?.['attemptId'] === 'string' ? mintedBody['attemptId'] : '';
  if (!minted.ok || token.length < 20 || attemptId.length === 0) throw new AnamUnavailableError();
  return {
    token,
    attemptId,
    csrf,
    providerSessionSeconds: normalizeProviderSessionSeconds(mintedBody?.['providerSessionSeconds']),
  };
}

/**
 * Reports browser-reported lifecycle to release the one-attempt slot. It never
 * contacts Anam and never creates a session token.
 */
export async function reportAnamAttempt(
  input: { attemptId: string; action: 'started' | 'stop'; csrf: string },
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  try {
    const response = await fetchImpl(LIFECYCLE_PATH, {
      method: 'POST',
      credentials: 'same-origin',
      // The stop report is also sent while the page is closing or reloading.
      keepalive: true,
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'x-psc-csrf': input.csrf,
      },
      body: JSON.stringify({ attemptId: input.attemptId, action: input.action }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
