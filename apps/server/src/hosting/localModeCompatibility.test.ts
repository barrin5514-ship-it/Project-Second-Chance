// Explicit proof that with PSC_HOSTED absent the existing local behaviour is
// kept: loopback-only server, .env readers, loopback origins, non-secure local
// session cookie, registration enabled and no hosted HSTS/SPA serving.
import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp, LOCAL_ORIGINS } from '../app';
import { AttemptRegistry } from '../avatar/attemptRegistry';
import { loadAuthSettings } from '../auth/authConfig';
import { createAuth, type AuthDependencies } from '../auth/auth';
import {
  loadGoogleOAuthSettings,
  readGoogleOAuthEnvironment,
} from '../auth/googleConfig';
import { loadAnamConfig, readAnamApiKey } from '../anam/anamConfig';
import { loadPrivatePaths } from '../private/privateConfig';
import { loadHostedRuntime, resolveListenTarget } from '../security/hostedConfig';

const dirs: string[] = [];
const auths: AuthDependencies[] = [];
const ENV_SECRET = 'synthetic-env-secret-must-not-be-used-locally-32';
const SYNTHETIC_KEY = 'synthetic-local-anam-key-must-not-leave-test';
const SYNTHETIC_GOOGLE_SECRET = 'synthetic-local-google-secret-must-not-leave-test';

afterEach(() => {
  for (const auth of auths.splice(0)) {
    try {
      auth.close();
    } catch {
      // already closed
    }
  }
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'psc-local-compat-'));
  dirs.push(dir);
  return dir;
}

describe('PSC_HOSTED absent keeps local behaviour', () => {
  it('keeps local mode detection, loopback listening and runtime-directory settings', () => {
    const root = tempDir();
    expect(loadHostedRuntime({})).toEqual({ kind: 'local' });
    expect(loadHostedRuntime({ PSC_HOSTED: 'true' })).toEqual({ kind: 'local' });
    expect(resolveListenTarget({ PORT: '3101' })).toEqual({ host: '127.0.0.1', port: 3101 });

    const settings = loadAuthSettings(root, { PSC_SESSION_SECRET: ENV_SECRET });
    expect(settings.sessionSecret).not.toBe(ENV_SECRET);
    expect(settings.databasePath).toBe(join(root, 'runtime', 'psc-auth.sqlite'));
    expect(existsSync(join(root, 'runtime', 'auth-session-secret'))).toBe(true);
    expect(loadPrivatePaths(root, {})).toEqual({
      dataDir: join(root, 'runtime', 'private'),
      keyDir: join(root, 'runtime', 'keys'),
    });
  });

  it('keeps the .env readers for Anam and Google sign-in', () => {
    const root = tempDir();
    writeFileSync(
      join(root, '.env'),
      [
        `ANAM_API_KEY=${SYNTHETIC_KEY}`,
        'ANAM_PERSONA_ID=synthetic-local-persona',
        'GOOGLE_OAUTH_CLIENT_ID=synthetic-local-client-id',
        `GOOGLE_OAUTH_CLIENT_SECRET=${SYNTHETIC_GOOGLE_SECRET}`,
        'GOOGLE_OAUTH_REDIRECT_URI=http://localhost:5273/api/auth/google/callback',
      ].join('\n'),
      'utf8',
    );
    expect(readAnamApiKey({ rootDir: root, env: {} })).toBe(SYNTHETIC_KEY);
    const anam = loadAnamConfig({ env: {}, rootDir: root });
    expect(anam.hasApiKey).toBe(true);
    expect(anam.keySource).toBe('env-file');
    expect(anam.persona.personaId).toBe('synthetic-local-persona');

    const googleEnv = readGoogleOAuthEnvironment(root, {});
    expect(googleEnv.GOOGLE_OAUTH_REDIRECT_URI).toBe(
      'http://localhost:5273/api/auth/google/callback',
    );
    const google = loadGoogleOAuthSettings(googleEnv, () => {});
    expect(google.enabled).toBe(true);
    expect(google.settings?.redirectUri).toBe(
      'http://localhost:5273/api/auth/google/callback',
    );
  });

  it('keeps loopback origins, registration, non-secure cookies, no HSTS and no static serving', async () => {
    const root = tempDir();
    const dir = tempDir();
    const auth = createAuth({
      databasePath: join(dir, 'auth.sqlite'),
      sessionSecret: 'test-only-session-secret-value-32-bytes-minimum',
    });
    auths.push(auth);
    const app = createApp({
      hasApiKey: false,
      readApiKey: () => null,
      fetchImpl: (async () => {
        throw new Error('provider must not be called');
      }) as never,
      registry: new AttemptRegistry({ clock: { now: () => Date.now() }, tokenTtlMs: 60_000 }),
      clock: { now: () => Date.now() },
      auth,
    });
    expect(app.get('trust proxy')).toBe(false);

    const localOrigin = LOCAL_ORIGINS[0];
    const bootstrap = await request(app)
      .get('/api/avatar/bootstrap')
      .set('Host', '127.0.0.1:3001')
      .set('Origin', localOrigin);
    expect(bootstrap.status).toBe(200);
    expect(String(bootstrap.headers['set-cookie'])).not.toMatch(/Secure/i);

    const hostedOnLocal = await request(app)
      .get('/api/avatar/bootstrap')
      .set('Host', 'psc-demo.onrender.com')
      .set('Origin', 'https://psc-demo.onrender.com');
    expect(hostedOnLocal.status).toBe(403);

    const health = await request(app).get('/api/health').set('Host', '127.0.0.1:3001');
    expect(health.status).toBe(200);
    expect(health.headers['strict-transport-security']).toBeUndefined();

    const noSpa = await request(app).get('/dashboard').set('Host', '127.0.0.1:3001');
    expect(noSpa.status).toBe(404);
    expect(noSpa.body).toEqual({ error: 'not-found' });

    const agent = request.agent(app);
    const csrf = await agent.get('/api/auth/csrf').set('Host', '127.0.0.1:3001');
    const token = (csrf.body as { csrfToken: string }).csrfToken;
    const register = await agent
      .post('/api/auth/register')
      .set('Host', '127.0.0.1:3001')
      .set('Origin', localOrigin)
      .set('x-csrf-token', token)
      .send({ email: 'local-only@example.test', password: 'correct horse battery staple' });
    expect(register.status).toBe(201);
    expect(auth.accountStore.findByEmail('local-only@example.test')).not.toBeNull();

    const login = await agent
      .post('/api/auth/login')
      .set('Host', '127.0.0.1:3001')
      .set('Origin', localOrigin)
      .set('x-csrf-token', token)
      .send({ email: 'local-only@example.test', password: 'correct horse battery staple' });
    expect(login.status).toBe(200);
    expect((login.body as { user?: { email?: string } }).user?.email).toBe('local-only@example.test');
    const me = await agent.get('/api/auth/me').set('Host', '127.0.0.1:3001');
    expect(me.status).toBe(200);
  });
});
