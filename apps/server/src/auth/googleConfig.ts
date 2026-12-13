import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'dotenv';
import { PROJECT_ROOT } from '../config';

/**
 * Google OAuth configuration (E1-S4). Values are read programmatically from
 * the server environment by the caller; this module never receives browser
 * input and never returns a value to a client.
 */
export interface GoogleOAuthSettings {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly redirectUri: string;
}

export interface GoogleOAuthConfiguration {
  readonly enabled: boolean;
  /** Present only when enabled. */
  readonly settings: GoogleOAuthSettings | null;
}

export type GoogleConfigLogger = (message: string) => void;

const REQUIRED = ['GOOGLE_OAUTH_CLIENT_ID', 'GOOGLE_OAUTH_CLIENT_SECRET', 'GOOGLE_OAUTH_REDIRECT_URI'] as const;

/**
 * The one accepted local callback shape (G-4): loopback HTTP on one of the two
 * project origins, exact callback path, no query, fragment or credentials.
 */
export function isAllowedGoogleRedirectUri(value: string): boolean {
  if (value.length === 0) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (
    url.protocol === 'http:' &&
    (url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]') &&
    (url.port === '5273' || url.port === '5173') &&
    url.pathname === '/api/auth/google/callback' &&
    url.search === '' &&
    url.hash === '' &&
    url.username === '' &&
    url.password === ''
  );
}

/**
 * Reads the three Google values from the real environment, falling back to the
 * ignored project `.env` file that the owner edits. Real environment values win.
 * Only these three keys are copied; nothing is logged.
 */
export function readGoogleOAuthEnvironment(
  rootDir: string = PROJECT_ROOT,
  env: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  const values: NodeJS.ProcessEnv = {};
  const envPath = join(rootDir, '.env');
  if (existsSync(envPath)) {
    try {
      const parsed = parse(readFileSync(envPath));
      for (const name of REQUIRED) {
        const value = parsed[name];
        if (typeof value === 'string') values[name] = value;
      }
    } catch {
      // An unreadable .env simply leaves the feature disabled.
    }
  }
  // A value exported in the real environment is authoritative over the file.
  for (const name of REQUIRED) {
    const value = env[name];
    if (typeof value === 'string' && value.trim().length > 0) values[name] = value;
  }
  return values;
}

/**
 * Fail closed: any missing value disables Google sign-in. An invalid redirect
 * URI also disables it. Only a reason category is logged; configured values
 * (especially the client secret) are never logged.
 */
export function loadGoogleOAuthSettings(
  env: NodeJS.ProcessEnv = process.env,
  log: GoogleConfigLogger = (message) => console.warn(message),
): GoogleOAuthConfiguration {
  const values = REQUIRED.map((name) => (env[name] ?? '').trim());
  if (values.some((value) => value.length === 0)) {
    log('[api] Google sign-in disabled: missing-configuration.');
    return { enabled: false, settings: null };
  }
  const [clientId, clientSecret, redirectUri] = values as [string, string, string];
  if (!isAllowedGoogleRedirectUri(redirectUri)) {
    log('[api] Google sign-in disabled: invalid-redirect-uri.');
    return { enabled: false, settings: null };
  }
  return { enabled: true, settings: { clientId, clientSecret, redirectUri } };
}
