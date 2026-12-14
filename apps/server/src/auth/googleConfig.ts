import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'dotenv';
import { PROJECT_ROOT } from '../config';
import { isHostedMode, PSC_PUBLIC_ORIGIN_ENV } from '../security/hostedConfig';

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
const HOSTED_CLIENT_ID = 'GOOGLE_CLIENT_ID';
const HOSTED_CLIENT_SECRET = 'GOOGLE_CLIENT_SECRET';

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

/** Hosted callback: exactly the configured public origin plus the callback path. */
export function isAllowedHostedGoogleRedirectUri(value: string, publicOrigin: string): boolean {
  return (
    publicOrigin.length > 0 &&
    value === `${publicOrigin}/api/auth/google/callback`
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
  if (isHostedMode(env)) {
    // Hosted mode reads only the protected process environment. The redirect
    // URI is derived from the validated public origin, never from a file.
    const publicOrigin = env[PSC_PUBLIC_ORIGIN_ENV];
    if (typeof publicOrigin === 'string' && publicOrigin.length > 0) {
      values['GOOGLE_OAUTH_REDIRECT_URI'] = `${publicOrigin}/api/auth/google/callback`;
    }
    const clientId = env[HOSTED_CLIENT_ID];
    if (typeof clientId === 'string' && clientId.trim().length > 0) {
      values['GOOGLE_OAUTH_CLIENT_ID'] = clientId;
    }
    const clientSecret = env[HOSTED_CLIENT_SECRET];
    if (typeof clientSecret === 'string' && clientSecret.trim().length > 0) {
      values['GOOGLE_OAUTH_CLIENT_SECRET'] = clientSecret;
    }
    return values;
  }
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
  options: { readonly hostedOrigin?: string } = {},
): GoogleOAuthConfiguration {
  if (options.hostedOrigin !== undefined || isHostedMode(env)) {
    const hostedOrigin = (options.hostedOrigin ?? env[PSC_PUBLIC_ORIGIN_ENV] ?? '').trim();
    const clientId = (env[HOSTED_CLIENT_ID] ?? env['GOOGLE_OAUTH_CLIENT_ID'] ?? '').trim();
    const clientSecret = (
      env[HOSTED_CLIENT_SECRET] ?? env['GOOGLE_OAUTH_CLIENT_SECRET'] ?? ''
    ).trim();
    if (hostedOrigin.length === 0 || clientId.length === 0 || clientSecret.length === 0) {
      log('[api] Google sign-in disabled: missing-configuration.');
      return { enabled: false, settings: null };
    }
    const redirectUri = `${hostedOrigin}/api/auth/google/callback`;
    const suppliedRedirect = env['GOOGLE_OAUTH_REDIRECT_URI'];
    if (
      typeof suppliedRedirect === 'string' &&
      suppliedRedirect.trim().length > 0 &&
      !isAllowedHostedGoogleRedirectUri(suppliedRedirect.trim(), hostedOrigin)
    ) {
      log('[api] Google sign-in disabled: invalid-redirect-uri.');
      return { enabled: false, settings: null };
    }
    return { enabled: true, settings: { clientId, clientSecret, redirectUri } };
  }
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
