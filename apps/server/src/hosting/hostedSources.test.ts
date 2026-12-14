// Hosted configuration sources: hosted mode reads environment variables only
// and keeps every data/key directory under PSC_DATA_DIR. Synthetic values only.
import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadAuthSettings } from '../auth/authConfig';
import { loadPrivatePaths } from '../private/privateConfig';
import { loadAnamConfig, readAnamApiKey } from '../anam/anamConfig';
import {
  loadGoogleOAuthSettings,
  readGoogleOAuthEnvironment,
} from '../auth/googleConfig';

const ORIGIN = 'https://psc-hosted.onrender.com';
const SESSION_SECRET = 'synthetic-hosted-session-secret-48-characters-minimum';
const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(dir);
  return dir;
}

function hostedEnv(root: string, extra: Record<string, string | undefined> = {}): NodeJS.ProcessEnv {
  return {
    PSC_HOSTED: '1',
    PSC_PUBLIC_ORIGIN: ORIGIN,
    PSC_DATA_DIR: join(root, 'hosted-data'),
    ...extra,
  };
}

describe('hosted auth settings and session secret', () => {
  it('reads PSC_SESSION_SECRET and puts auth storage under PSC_DATA_DIR without creating a secret file', () => {
    const root = tempDir('psc-hosted-auth-settings-');
    const env = hostedEnv(root, { PSC_SESSION_SECRET: SESSION_SECRET });
    const settings = loadAuthSettings(root, env);

    expect(settings.sessionSecret).toBe(SESSION_SECRET);
    expect(settings.databasePath).toBe(join(root, 'hosted-data', 'psc-auth.sqlite'));
    expect(existsSync(join(root, 'runtime', 'auth-session-secret'))).toBe(false);
    expect(JSON.stringify(settings)).not.toContain('runtime');
  });

  it('fails closed when the hosted session secret is missing or too short', () => {
    const root = tempDir('psc-hosted-auth-secret-missing-');
    expect(() => loadAuthSettings(root, hostedEnv(root))).toThrow(/hosted-session-secret-missing/);
    expect(() =>
      loadAuthSettings(root, hostedEnv(root, { PSC_SESSION_SECRET: 'too-short' })),
    ).toThrow(/hosted-session-secret/);
  });
});

describe('hosted private storage paths', () => {
  it('keeps data and key directories under PSC_DATA_DIR even when local overrides are present', () => {
    const root = tempDir('psc-hosted-private-paths-');
    const paths = loadPrivatePaths(root, {
      ...hostedEnv(root),
      PSC_RUNTIME_DIR: join(root, 'runtime'),
      PSC_PRIVATE_DATA_DIR: join(root, 'elsewhere-data'),
      PSC_PRIVATE_KEY_DIR: join(root, 'elsewhere-keys'),
    });
    expect(paths).toEqual({
      dataDir: join(root, 'hosted-data', 'private'),
      keyDir: join(root, 'hosted-data', 'keys'),
    });
  });

  it('defaults under the OS temp directory when PSC_DATA_DIR is absent', () => {
    const root = tempDir('psc-hosted-private-default-');
    const paths = loadPrivatePaths(root, {
      PSC_HOSTED: '1',
      PSC_PUBLIC_ORIGIN: ORIGIN,
    });
    expect(paths.dataDir.startsWith(tmpdir())).toBe(true);
    expect(paths.keyDir.startsWith(tmpdir())).toBe(true);
    expect(paths.dataDir).not.toContain(root);
  });
});

describe('hosted Anam secrets and persona settings', () => {
  it('reads only process.env in hosted mode and never reads .env or ANAM_ENV_PATH', () => {
    const root = tempDir('psc-hosted-anam-env-');
    writeFileSync(
      join(root, '.env'),
      'ANAM_API_KEY=file-key-must-not-be-read\nANAM_PERSONA_ID=file-persona-must-not-be-read\n',
      'utf8',
    );
    const envPath = join(root, 'owner.env');
    writeFileSync(
      envPath,
      'ANAM_API_KEY=path-key-must-not-be-read\nANAM_PERSONA_ID=path-persona-must-not-be-read\n',
      'utf8',
    );

    expect(readAnamApiKey({ rootDir: root, env: { PSC_HOSTED: '1' } })).toBeNull();
    expect(
      readAnamApiKey({
        rootDir: root,
        env: { PSC_HOSTED: '1', ANAM_ENV_PATH: envPath },
      }),
    ).toBeNull();

    const config = loadAnamConfig({
      rootDir: root,
      env: { PSC_HOSTED: '1', ANAM_ENV_PATH: envPath },
    });
    expect(config.hasApiKey).toBe(false);
    expect(config.keySource).toBe('none');
    expect(config.persona.mode).toBe('ephemeral');
    expect(config.persona.personaId).toBeNull();
    expect(config.requiresSavedPersona).toBe(false);
  });

  it('reads the Anam key and persona variables from process.env in hosted mode', () => {
    const root = tempDir('psc-hosted-anam-env-present-');
    const env = hostedEnv(root, {
      ANAM_API_KEY: 'synthetic-hosted-anam-key',
      ANAM_PERSONA_ID: 'synthetic-hosted-persona',
      ANAM_AVATAR_ID: 'synthetic-hosted-avatar',
      ANAM_AVATAR_MODEL: 'synthetic-hosted-model',
      ANAM_VOICE_ID: 'synthetic-hosted-voice',
      ANAM_LLM_ID: 'synthetic-hosted-llm',
      ANAM_PROVIDER_SESSION_SECONDS: '600',
    });
    const config = loadAnamConfig({ rootDir: root, env });
    expect(config.hasApiKey).toBe(true);
    expect(config.keySource).toBe('environment');
    expect(config.persona).toMatchObject({
      mode: 'persona',
      personaId: 'synthetic-hosted-persona',
      avatarId: 'synthetic-hosted-avatar',
      avatarModel: 'synthetic-hosted-model',
      voiceId: 'synthetic-hosted-voice',
      llmId: 'synthetic-hosted-llm',
    });
    expect(config.providerSessionSeconds).toBe(600);
    expect(JSON.stringify(config)).not.toContain('synthetic-hosted-anam-key');
  });
});

describe('hosted Google sign-in configuration', () => {
  it('reads GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET from process.env and derives the exact redirect URI', () => {
    const root = tempDir('psc-hosted-google-env-');
    writeFileSync(
      join(root, '.env'),
      [
        'GOOGLE_OAUTH_CLIENT_ID=file-client-id-must-not-be-read',
        'GOOGLE_OAUTH_CLIENT_SECRET=file-secret-must-not-be-read',
        'GOOGLE_OAUTH_REDIRECT_URI=http://localhost:5273/api/auth/google/callback',
      ].join('\n'),
      'utf8',
    );
    const env = hostedEnv(root, {
      GOOGLE_CLIENT_ID: 'hosted-client-id',
      GOOGLE_CLIENT_SECRET: 'hosted-client-secret',
    });
    const read = readGoogleOAuthEnvironment(root, env);
    expect(read).toEqual({
      GOOGLE_OAUTH_CLIENT_ID: 'hosted-client-id',
      GOOGLE_OAUTH_CLIENT_SECRET: 'hosted-client-secret',
      GOOGLE_OAUTH_REDIRECT_URI: `${ORIGIN}/api/auth/google/callback`,
    });
    const messages: string[] = [];
    const config = loadGoogleOAuthSettings(read, (message) => messages.push(message), {
      hostedOrigin: ORIGIN,
    });
    expect(config.enabled).toBe(true);
    expect(config.settings?.redirectUri).toBe(`${ORIGIN}/api/auth/google/callback`);
    expect(messages).toEqual([]);
    expect(JSON.stringify(config)).not.toContain('file-secret');
  });

  it('also accepts the hosted environment names directly when given the hosted flag', () => {
    const messages: string[] = [];
    const config = loadGoogleOAuthSettings(
      {
        PSC_HOSTED: '1',
        PSC_PUBLIC_ORIGIN: ORIGIN,
        GOOGLE_CLIENT_ID: 'hosted-client-id',
        GOOGLE_CLIENT_SECRET: 'hosted-client-secret',
      },
      (message) => messages.push(message),
    );
    expect(config.enabled).toBe(true);
    expect(config.settings).toEqual({
      clientId: 'hosted-client-id',
      clientSecret: 'hosted-client-secret',
      redirectUri: `${ORIGIN}/api/auth/google/callback`,
    });
    expect(messages).toEqual([]);
  });

  it('disables Google fail-closed when hosted client values are missing or the redirect is not exact', () => {
    const root = tempDir('psc-hosted-google-missing-');
    const read = readGoogleOAuthEnvironment(root, hostedEnv(root));
    expect(JSON.stringify(read)).not.toContain('file-secret');
    const missingMessages: string[] = [];
    expect(
      loadGoogleOAuthSettings(read, (message) => missingMessages.push(message), {
        hostedOrigin: ORIGIN,
      }),
    ).toEqual({ enabled: false, settings: null });
    expect(missingMessages.join(' ')).toContain('missing-configuration');

    const invalidMessages: string[] = [];
    const invalid = loadGoogleOAuthSettings(
      {
        GOOGLE_OAUTH_CLIENT_ID: 'hosted-client-id',
        GOOGLE_OAUTH_CLIENT_SECRET: 'hosted-client-secret',
        GOOGLE_OAUTH_REDIRECT_URI: 'https://evil.example/api/auth/google/callback',
      },
      (message) => invalidMessages.push(message),
      { hostedOrigin: ORIGIN },
    );
    expect(invalid).toEqual({ enabled: false, settings: null });
    expect(invalidMessages.join(' ')).toContain('invalid-redirect-uri');
    expect(invalidMessages.join(' ')).not.toContain('hosted-client-secret');
  });
});
