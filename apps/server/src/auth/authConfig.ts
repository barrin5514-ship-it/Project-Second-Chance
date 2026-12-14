import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { assertE2EIsolation } from '../testIsolation';
import { isHostedMode, PSC_SESSION_SECRET_ENV, resolveHostedDataDir } from '../security/hostedConfig';

export interface AuthRuntimeSettings {
  databasePath: string;
  sessionSecret: string;
  /** Only set for isolated browser expiry tests; otherwise the auth default applies. */
  idleTtlMs?: number;
  /** Only set for isolated browser expiry tests; otherwise the auth default applies. */
  absoluteTtlMs?: number;
}

const IDLE_OVERRIDE = 'PSC_E2E_IDLE_TTL_MS';
const ABSOLUTE_OVERRIDE = 'PSC_E2E_ABSOLUTE_TTL_MS';

/**
 * A short idle or absolute lifetime lets a real browser observe genuine
 * server-side expiry. It is honored only in isolated no-key E2E mode and is
 * bounded, so a stray variable cannot silently change a normal server.
 */
function e2eLifetimeMs(env: NodeJS.ProcessEnv, name: string): number | undefined {
  const raw = env[name];
  if (raw === undefined) return undefined;
  if (env['PSC_E2E_NO_KEY'] !== '1' || !env['PSC_RUNTIME_DIR']) {
    throw new Error(`${name} is only allowed in isolated no-key E2E mode`);
  }
  if (!/^\d+$/.test(raw)) throw new Error(`${name} must be a whole number of milliseconds`);
  const value = Number(raw);
  if (value < 1_000 || value > 600_000) {
    throw new Error(`${name} must be between 1000 and 600000`);
  }
  return value;
}

const PROJECT_ROOT = resolve(fileURLToPath(new URL('../../../../', import.meta.url)));

/**
 * Load local auth settings without reading .env values. The secret is generated
 * once into an ignored runtime file and never logged. Existing short/empty
 * secrets fail closed instead of being replaced silently.
 */
export function loadAuthSettings(
  root = PROJECT_ROOT,
  env: NodeJS.ProcessEnv = process.env,
): AuthRuntimeSettings {
  if (
    (env['PSC_E2E_NO_KEY'] === '1' || env['PSC_E2E_AUTH_RELAXED'] === '1') &&
    !env['PSC_RUNTIME_DIR']
  ) {
    // Test mode must never fall back to the project owner runtime.
    throw new Error('E2E mode requires PSC_RUNTIME_DIR');
  }
  assertE2EIsolation(root, env);
  const idleTtlMs = e2eLifetimeMs(env, IDLE_OVERRIDE);
  const absoluteTtlMs = e2eLifetimeMs(env, ABSOLUTE_OVERRIDE);
  if (isHostedMode(env)) {
    const dataDir = resolveHostedDataDir(env);
    mkdirSync(dataDir, { recursive: true, mode: 0o700 });
    const rawSecret = env[PSC_SESSION_SECRET_ENV];
    if (typeof rawSecret !== 'string' || rawSecret.trim().length === 0) {
      throw new Error('hosted-session-secret-missing');
    }
    const sessionSecret = rawSecret.trim();
    if (sessionSecret.length < 32) {
      throw new Error('hosted-session-secret-too-short');
    }
    return {
      databasePath: join(dataDir, 'psc-auth.sqlite'),
      sessionSecret,
      ...(idleTtlMs === undefined ? {} : { idleTtlMs }),
      ...(absoluteTtlMs === undefined ? {} : { absoluteTtlMs }),
    };
  }
  const runtimeDir = env['PSC_RUNTIME_DIR']
    ? resolve(env['PSC_RUNTIME_DIR'])
    : join(root, 'runtime');
  mkdirSync(runtimeDir, { recursive: true });

  const secretPath = join(runtimeDir, 'auth-session-secret');
  let sessionSecret: string;
  if (!existsSync(secretPath)) {
    sessionSecret = randomBytes(48).toString('base64url');
    writeFileSync(secretPath, `${sessionSecret}\n`, { encoding: 'utf8', mode: 0o600 });
    try {
      chmodSync(secretPath, 0o600);
    } catch {
      // Windows may ignore POSIX mode; the file remains under the ignored runtime dir.
    }
  } else {
    sessionSecret = readFileSync(secretPath, 'utf8').trim();
  }
  if (sessionSecret.length < 32) {
    throw new Error('Auth session secret is missing or too short');
  }

  return {
    databasePath: join(runtimeDir, 'psc-auth.sqlite'),
    sessionSecret,
    ...(idleTtlMs === undefined ? {} : { idleTtlMs }),
    ...(absoluteTtlMs === undefined ? {} : { absoluteTtlMs }),
  };
}
