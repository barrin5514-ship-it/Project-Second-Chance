import { existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { PROJECT_ROOT } from '../config';

/**
 * Hosted mode is strictly opt-in. Only the exact value "1" enables it; any
 * other value, including absence, keeps the existing local behaviour.
 */
export const PSC_HOSTED_ENV = 'PSC_HOSTED';
export const PSC_PUBLIC_ORIGIN_ENV = 'PSC_PUBLIC_ORIGIN';
export const PSC_ALLOWED_EMAILS_ENV = 'PSC_ALLOWED_EMAILS';
export const PSC_DATA_DIR_ENV = 'PSC_DATA_DIR';
export const PSC_SESSION_SECRET_ENV = 'PSC_SESSION_SECRET';

export const HOSTED_LISTEN_HOST = '0.0.0.0' as const;
export const LOCAL_LISTEN_HOST = '127.0.0.1' as const;
export const DEFAULT_HOSTED_DATA_DIR_NAME = 'project-second-chance-hosted';

export type HostedLogger = (message: string) => void;

export function isHostedMode(env: NodeJS.ProcessEnv = process.env): boolean {
  return env[PSC_HOSTED_ENV] === '1';
}

export interface ListenTarget {
  readonly host: typeof HOSTED_LISTEN_HOST | typeof LOCAL_LISTEN_HOST;
  readonly port: number;
}

/**
 * Local mode keeps the original expression exactly. Hosted mode listens on
 * 0.0.0.0 so Render's TLS proxy can reach the service on $PORT.
 */
export function resolveListenTarget(env: NodeJS.ProcessEnv = process.env): ListenTarget {
  const port = Number(env['PORT'] ?? 3001);
  return { host: isHostedMode(env) ? HOSTED_LISTEN_HOST : LOCAL_LISTEN_HOST, port };
}

export type PublicOriginFailure = 'missing-public-origin' | 'invalid-public-origin';

export type PublicOriginResult =
  | { readonly ok: true; readonly origin: string }
  | { readonly ok: false; readonly reason: PublicOriginFailure };

/**
 * Exact https origin only: no path, query, fragment, credentials, trailing
 * slash or non-canonical spelling. Only the failure category is returned so
 * callers can log without echoing a configured value.
 */
export function parsePublicOrigin(raw: string | undefined): PublicOriginResult {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return { ok: false, reason: 'missing-public-origin' };
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: 'invalid-public-origin' };
  }
  if (
    url.protocol !== 'https:' ||
    url.hostname.length === 0 ||
    url.username !== '' ||
    url.password !== '' ||
    url.pathname !== '/' ||
    url.search !== '' ||
    url.hash !== '' ||
    url.origin !== raw
  ) {
    return { ok: false, reason: 'invalid-public-origin' };
  }
  return { ok: true, origin: url.origin };
}

/** Comma-separated, trimmed and compared case-insensitively. */
export function parseAllowedEmails(raw: string | undefined): ReadonlySet<string> {
  const allowed = new Set<string>();
  if (typeof raw !== 'string') return allowed;
  for (const entry of raw.split(',')) {
    const email = entry.trim().toLowerCase();
    if (email.length > 0) allowed.add(email);
  }
  return allowed;
}

export function isEmailAllowed(
  email: string | null | undefined,
  allowed: ReadonlySet<string>,
): boolean {
  return typeof email === 'string' && allowed.has(email.trim().toLowerCase());
}

/** Hosted data and key directories never default into the repository. */
export function resolveHostedDataDir(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env[PSC_DATA_DIR_ENV];
  if (typeof configured === 'string' && configured.trim().length > 0) {
    return resolve(configured.trim());
  }
  return join(tmpdir(), DEFAULT_HOSTED_DATA_DIR_NAME);
}

/** Creates the hosted data, private-blob and key directories at boot. */
export function prepareHostedDataDirs(dataDir: string): {
  readonly dataDir: string;
  readonly privateDir: string;
  readonly keyDir: string;
} {
  const privateDir = join(dataDir, 'private');
  const keyDir = join(dataDir, 'keys');
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  mkdirSync(privateDir, { recursive: true, mode: 0o700 });
  mkdirSync(keyDir, { recursive: true, mode: 0o700 });
  return { dataDir, privateDir, keyDir };
}

/**
 * Vite builds to dist/web in this repository; a plain dist/index.html build is
 * also accepted so the server follows the actual build output.
 */
export function resolveWebRoot(rootDir: string = PROJECT_ROOT): string {
  const web = join(rootDir, 'dist', 'web');
  if (existsSync(join(web, 'index.html'))) return web;
  const dist = join(rootDir, 'dist');
  if (existsSync(join(dist, 'index.html'))) return dist;
  return web;
}

export interface HostedRuntimeConfig {
  readonly publicOrigin: string;
  readonly allowedEmails: ReadonlySet<string>;
  readonly dataDir: string;
  readonly webRoot: string;
}

export type HostedRuntime =
  | { readonly kind: 'local' }
  | { readonly kind: 'invalid'; readonly reason: PublicOriginFailure }
  | { readonly kind: 'hosted'; readonly config: HostedRuntimeConfig };

export function loadHostedRuntime(
  env: NodeJS.ProcessEnv = process.env,
  options: { readonly rootDir?: string } = {},
): HostedRuntime {
  if (!isHostedMode(env)) return { kind: 'local' };
  const publicOrigin = parsePublicOrigin(env[PSC_PUBLIC_ORIGIN_ENV]);
  if (!publicOrigin.ok) return { kind: 'invalid', reason: publicOrigin.reason };
  return {
    kind: 'hosted',
    config: {
      publicOrigin: publicOrigin.origin,
      allowedEmails: parseAllowedEmails(env[PSC_ALLOWED_EMAILS_ENV]),
      dataDir: resolveHostedDataDir(env),
      webRoot: resolveWebRoot(options.rootDir ?? PROJECT_ROOT),
    },
  };
}
