import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  isAllowedGoogleRedirectUri,
  loadGoogleOAuthSettings,
  readGoogleOAuthEnvironment,
} from './googleConfig';

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function writeEnvFile(contents: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'psc-google-env-'));
  tempDirs.push(dir);
  writeFileSync(join(dir, '.env'), contents, 'utf8');
  return dir;
}

const SECRET = 'synthetic-google-client-secret-do-not-log';

function env(overrides: Record<string, string | undefined> = {}): NodeJS.ProcessEnv {
  return {
    GOOGLE_OAUTH_CLIENT_ID: 'synthetic-client-id.apps.googleusercontent.com',
    GOOGLE_OAUTH_CLIENT_SECRET: SECRET,
    GOOGLE_OAUTH_REDIRECT_URI: 'http://localhost:5273/api/auth/google/callback',
    ...overrides,
  };
}

describe('Google OAuth configuration', () => {
  it('enables Google only when all three values are present and the callback is an allowed loopback URI', () => {
    const messages: string[] = [];
    const config = loadGoogleOAuthSettings(env(), (message) => messages.push(message));
    expect(config).toEqual({
      enabled: true,
      settings: {
        clientId: 'synthetic-client-id.apps.googleusercontent.com',
        clientSecret: SECRET,
        redirectUri: 'http://localhost:5273/api/auth/google/callback',
      },
    });
    expect(messages).toEqual([]);
  });

  it('accepts both approved loopback ports and both loopback host spellings', () => {
    for (const uri of [
      'http://localhost:5273/api/auth/google/callback',
      'http://localhost:5173/api/auth/google/callback',
      'http://127.0.0.1:5273/api/auth/google/callback',
      'http://127.0.0.1:5173/api/auth/google/callback',
      'http://[::1]:5273/api/auth/google/callback',
    ]) {
      expect(isAllowedGoogleRedirectUri(uri), uri).toBe(true);
      const config = loadGoogleOAuthSettings(env({ GOOGLE_OAUTH_REDIRECT_URI: uri }), () => {});
      expect(config.enabled, uri).toBe(true);
    }
  });

  it('fails closed when any of the three values is missing or blank', () => {
    for (const name of [
      'GOOGLE_OAUTH_CLIENT_ID',
      'GOOGLE_OAUTH_CLIENT_SECRET',
      'GOOGLE_OAUTH_REDIRECT_URI',
    ]) {
      const messages: string[] = [];
      const config = loadGoogleOAuthSettings(env({ [name]: undefined }), (message) => messages.push(message));
      expect(config, name).toEqual({ enabled: false, settings: null });
      expect(messages.join(' '), name).toContain('missing-configuration');

      const blank = loadGoogleOAuthSettings(env({ [name]: '   ' }), () => {});
      expect(blank, `${name} blank`).toEqual({ enabled: false, settings: null });
    }
  });

  it.each([
    ['https', 'https://localhost:5273/api/auth/google/callback'],
    ['other port', 'http://localhost:3000/api/auth/google/callback'],
    ['no port', 'http://localhost/api/auth/google/callback'],
    ['other host', 'http://192.168.1.20:5273/api/auth/google/callback'],
    ['other path', 'http://localhost:5273/api/auth/google/callback/extra'],
    ['query', 'http://localhost:5273/api/auth/google/callback?next=https://example.test'],
    ['fragment', 'http://localhost:5273/api/auth/google/callback#fragment'],
    ['credentials', 'http://user:pass@localhost:5273/api/auth/google/callback'],
    ['not a URL', 'not-a-url'],
  ])('rejects a %s redirect and disables Google without logging the secret', (_label, uri) => {
    const messages: string[] = [];
    const config = loadGoogleOAuthSettings(env({ GOOGLE_OAUTH_REDIRECT_URI: uri }), (message) =>
      messages.push(message),
    );
    expect(config).toEqual({ enabled: false, settings: null });
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('Google sign-in disabled');
    expect(messages[0]).not.toContain(SECRET);
    expect(messages[0]).not.toContain('synthetic-client-id');
  });

  it('reads the three values programmatically from the project .env, with the real environment winning', () => {
    const root = writeEnvFile(
      [
        'GOOGLE_OAUTH_CLIENT_ID=file-client-id',
        `GOOGLE_OAUTH_CLIENT_SECRET=${SECRET}`,
        'GOOGLE_OAUTH_REDIRECT_URI=http://localhost:5173/api/auth/google/callback',
        'UNRELATED_SECRET=must-not-be-copied',
      ].join('\n'),
    );
    const fromFile = readGoogleOAuthEnvironment(root, {});
    expect(fromFile).toEqual({
      GOOGLE_OAUTH_CLIENT_ID: 'file-client-id',
      GOOGLE_OAUTH_CLIENT_SECRET: SECRET,
      GOOGLE_OAUTH_REDIRECT_URI: 'http://localhost:5173/api/auth/google/callback',
    });
    expect(JSON.stringify(fromFile)).not.toContain('UNRELATED_SECRET');

    const fromEnvironment = readGoogleOAuthEnvironment(root, {
      GOOGLE_OAUTH_CLIENT_ID: 'environment-client-id',
    });
    expect(fromEnvironment.GOOGLE_OAUTH_CLIENT_ID).toBe('environment-client-id');
    expect(fromEnvironment.GOOGLE_OAUTH_CLIENT_SECRET).toBe(SECRET);
    expect(loadGoogleOAuthSettings(fromEnvironment, () => {}).enabled).toBe(true);
  });

  it('trims surrounding whitespace but keeps the configured values private', () => {
    const config = loadGoogleOAuthSettings(
      env({
        GOOGLE_OAUTH_CLIENT_ID: '  synthetic-client-id  ',
        GOOGLE_OAUTH_CLIENT_SECRET: `  ${SECRET}  `,
        GOOGLE_OAUTH_REDIRECT_URI: '  http://localhost:5273/api/auth/google/callback  ',
      }),
      () => {},
    );
    expect(config.enabled).toBe(true);
    expect(config.settings).toEqual({
      clientId: 'synthetic-client-id',
      clientSecret: SECRET,
      redirectUri: 'http://localhost:5273/api/auth/google/callback',
    });
    expect(JSON.stringify(config)).not.toContain('Google sign-in disabled');
  });
});
