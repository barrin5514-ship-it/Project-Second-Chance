// Spawned production-server tests for the opt-in hosted mode.
// Synthetic environment values only. No provider, Google or Render call is made.
import { afterEach, describe, expect, it } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import http from 'node:http';
import { createServer } from 'node:net';
import { closeSync, existsSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import request from 'supertest';
import express from 'express';
import { createAuth } from '../auth/auth';
import { createAccountStore } from '../auth/accountStore';
import { hashPassword } from '../auth/password';
import { FakeOidcIssuer } from '../auth/testSupport/fakeOidcIssuer';
import { createHostedAccessPolicy } from '../security/accessPolicy';

const ROOT = process.cwd();
const children: ChildProcess[] = [];
const roots: string[] = [];

afterEach(async () => {
  for (const child of children.splice(0)) {
    if (child.exitCode !== null || child.signalCode !== null) continue;
    const exited = new Promise<void>((resolve) => {
      child.once('exit', () => resolve());
    });
    try {
      child.kill();
    } catch {
      // already exited
    }
    await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 5_000))]);
  }
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (address === null || typeof address === 'string') {
        server.close();
        reject(new Error('no port'));
        return;
      }
      const port = address.port;
      server.close(() => resolve(port));
    });
  });
}

async function waitForHealth(port: number, timeoutMs = 60_000): Promise<Response> {
  const started = Date.now();
  let lastError: unknown;
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (response.ok) return response;
      lastError = new Error(`status ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw lastError instanceof Error ? lastError : new Error('server did not start');
}

async function waitForExit(child: ChildProcess, timeoutMs = 60_000): Promise<number | null> {
  if (child.exitCode !== null) return child.exitCode;
  const code = await Promise.race([
    new Promise<number | null>((resolve) => child.once('exit', (exitCode) => resolve(exitCode))),
    new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), timeoutMs)),
  ]);
  if (code === 'timeout') return null;
  return code;
}

function cleanEnv(): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) =>
        !name.startsWith('PSC_') &&
        !name.startsWith('ANAM_') &&
        !name.startsWith('GOOGLE_') &&
        name !== 'NODE_OPTIONS' &&
        name !== 'PORT',
    ),
  );
}

function makePreload(root: string): string {
  const path = join(root, 'listen-probe.mjs');
  writeFileSync(
    path,
    [
      "import net from 'node:net';",
      "import fs from 'node:fs';",
      "import { writeFileSync } from 'node:fs';",
      "import { syncBuiltinESMExports } from 'node:module';",
      'const original = net.Server.prototype.listen;',
      'net.Server.prototype.listen = function (...args) {',
      '  const record = process.env.PSC_TEST_LISTEN_RECORD;',
      "  if (record) writeFileSync(record, JSON.stringify({ port: typeof args[0] === 'number' ? args[0] : null, host: typeof args[1] === 'string' ? args[1] : null }));",
      '  return original.apply(this, args);',
      '};',
      'const originalExistsSync = fs.existsSync;',
      'fs.existsSync = function existsSync(candidate) {',
      "  if (process.env.PSC_TEST_WEB_BUILD_MISSING === '1' && typeof candidate === 'string') {",
      "    if (candidate.replace(/\\\\/g, '/').toLowerCase().endsWith('/dist/web/index.html')) return false;",
      '  }',
      '  return originalExistsSync.call(fs, candidate);',
      '};',
      'syncBuiltinESMExports();',
      '',
    ].join('\n'),
  );
  return path;
}

interface RawResponse {
  status: number;
  headers: http.IncomingHttpHeaders;
  text: string;
}

function rawRequest(
  port: number,
  method: string,
  path: string,
  headers: Record<string, string> = {},
  body?: string,
): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        method,
        path,
        headers: {
          Host: 'psc-demo.onrender.com',
          ...headers,
        },
      },
      (res) => {
        let text = '';
        res.on('data', (chunk) => (text += String(chunk)));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, text }));
      },
    );
    req.on('error', reject);
    req.end(body);
  });
}

function responseCookie(response: { headers: Record<string, unknown> }, name: string): string {
  const raw = response.headers['set-cookie'];
  const list = Array.isArray(raw) ? raw : raw === undefined ? [] : [raw];
  const entry = list.find((value) => String(value).startsWith(`${name}=`));
  return entry === undefined ? '' : String(entry).split(';')[0] ?? '';
}

function startServer(
  env: NodeJS.ProcessEnv,
  root: string,
): { child: ChildProcess; logPath: string; listenRecord: string } {
  const logPath = join(root, 'server.log');
  const listenRecord = join(root, 'listen.json');
  const preload = makePreload(root);
  const sandboxLoader = process.env['PSC_TEST_TS_LOADER'];
  const runnerArgs = sandboxLoader
    ? ['--loader', pathToFileURL(sandboxLoader).href, '--import', pathToFileURL(preload).href]
    : ['--import', 'tsx', '--import', pathToFileURL(preload).href];
  const logFd = openSync(logPath, 'w');
  let child: ChildProcess;
  try {
    child = spawn(
      process.execPath,
      [...runnerArgs, 'apps/server/src/main.ts'],
      {
        cwd: ROOT,
        env: {
          ...cleanEnv(),
          PSC_TEST_LISTEN_RECORD: listenRecord,
          ...env,
        },
        stdio: ['ignore', logFd, logFd],
        windowsHide: true,
      },
    );
  } finally {
    closeSync(logFd);
  }
  children.push(child);
  return { child, logPath, listenRecord };
}

async function seedHostedGoogleSession(options: {
  dataDir: string;
  publicOrigin: string;
  sessionSecret: string;
  email: string;
  sub: string;
}): Promise<string> {
  const clientId = 'synthetic-hosted-main-client-id.apps.googleusercontent.com';
  const clientSecret = 'synthetic-hosted-main-client-secret';
  const issuer = await FakeOidcIssuer.start({ clientId, clientSecret });
  const auth = createAuth({
    databasePath: join(options.dataDir, 'psc-auth.sqlite'),
    sessionSecret: options.sessionSecret,
    accessPolicy: createHostedAccessPolicy(options.publicOrigin),
    rateLimit: {
      windowMs: 60_000,
      loginPerEmail: 1_000,
      loginPerIp: 1_000,
      registerPerIp: 1_000,
    },
    google: {
      settings: {
        clientId,
        clientSecret,
        redirectUri: `${options.publicOrigin}/api/auth/google/callback`,
      },
      issuer: new URL(issuer.baseUrl),
      fetchImpl: globalThis.fetch,
      allowInsecureRequests: true,
      allowedEmails: new Set([options.email]),
    },
  } as Parameters<typeof createAuth>[0]);
  try {
    const app = express();
    app.use(auth.middleware);
    app.use(auth.router);
    const start = await request(app)
      .get('/api/auth/google/start')
      .set('Host', 'psc-demo.onrender.com')
      .set('X-Forwarded-Proto', 'https');
    expect(start.status).toBe(302);
    const location = new URL(String(start.headers.location));
    const state = location.searchParams.get('state') ?? '';
    const nonce = location.searchParams.get('nonce') ?? '';
    const code = issuer.issueCode({ nonce, sub: options.sub, email: options.email });
    const callback = await request(app)
      .get(`/api/auth/google/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`)
      .set('Host', 'psc-demo.onrender.com')
      .set('X-Forwarded-Proto', 'https')
      .set('Cookie', responseCookie(start, 'psc_auth_sid'));
    expect(callback.status).toBe(302);
    expect(callback.headers.location).toBe('/dashboard');
    const authCookie = responseCookie(callback, 'psc_auth_sid');
    expect(authCookie).toContain('psc_auth_sid=');
    return authCookie;
  } finally {
    auth.close();
    await issuer.close();
  }
}

function baseIsolatedEnv(port: number, root: string): NodeJS.ProcessEnv {
  return {
    PORT: String(port),
    PSC_RUNTIME_DIR: join(root, 'runtime'),
    PSC_E2E_NO_KEY: '1',
    PSC_EXTRACTION_ENABLED: '0',
  };
}

describe('hosted mode startup — listening posture', () => {
  it('binds loopback only when PSC_HOSTED is absent', async () => {
    const root = mkdtempSync(join(tmpdir(), 'psc-hosted-listen-local-'));
    roots.push(root);
    const port = await freePort();
    const { listenRecord } = startServer(baseIsolatedEnv(port, root), root);
    await waitForHealth(port);
    expect(JSON.parse(readFileSync(listenRecord, 'utf8'))).toEqual({ port, host: '127.0.0.1' });
  }, 90_000);

  it('binds 0.0.0.0 on PORT when PSC_HOSTED=1 and creates fresh key/storage directories', async () => {
    const root = mkdtempSync(join(tmpdir(), 'psc-hosted-listen-'));
    roots.push(root);
    const port = await freePort();
    const dataDir = join(root, 'hosted-data');
    const { listenRecord } = startServer(
      {
        ...baseIsolatedEnv(port, root),
        PSC_HOSTED: '1',
        PSC_PUBLIC_ORIGIN: 'https://psc-demo.onrender.com',
        PSC_SESSION_SECRET: 'synthetic-hosted-session-secret-32-bytes-minimum',
        PSC_DATA_DIR: dataDir,
        PSC_ALLOWED_EMAILS: 'owner@example.test',
      },
      root,
    );
    const health = await waitForHealth(port);
    expect(await health.json()).toEqual({ status: 'ok', mode: 'fictional-demo' });
    expect(JSON.parse(readFileSync(listenRecord, 'utf8'))).toEqual({ port, host: '0.0.0.0' });
    expect(existsSync(join(dataDir, 'private'))).toBe(true);
    expect(existsSync(join(dataDir, 'keys'))).toBe(true);
    expect(existsSync(join(dataDir, 'psc-auth.sqlite'))).toBe(true);
    expect(existsSync(join(dataDir, 'private', 'extraction.lock.sqlite'))).toBe(true);
    expect(existsSync(join(dataDir, 'keys', 'master-key.json'))).toBe(true);
    expect(existsSync(join(dataDir, 'keys', 'deletion-ledger-key.json'))).toBe(true);
    expect(existsSync(join(root, 'runtime'))).toBe(false);
  }, 90_000);
});

describe('hosted mode startup — missing web build', () => {
  it('logs web-build-missing and serves only /api when dist/web/index.html is missing', async () => {
    const root = mkdtempSync(join(tmpdir(), 'psc-hosted-web-missing-'));
    roots.push(root);
    const port = await freePort();
    const { logPath } = startServer(
      {
        ...baseIsolatedEnv(port, root),
        PSC_HOSTED: '1',
        PSC_PUBLIC_ORIGIN: 'https://psc-demo.onrender.com',
        PSC_SESSION_SECRET: 'synthetic-hosted-session-secret-32-bytes-minimum',
        PSC_DATA_DIR: join(root, 'hosted-data'),
        PSC_ALLOWED_EMAILS: 'owner@example.test',
        PSC_TEST_WEB_BUILD_MISSING: '1',
      },
      root,
    );
    await waitForHealth(port);
    const log = readFileSync(logPath, 'utf8');
    expect(log).toMatch(/web-build-missing/);
    expect(log).not.toMatch(/dist[\\/]web/i);

    const web = await rawRequest(port, 'GET', '/');
    expect(web.status).toBe(404);
    expect(JSON.parse(web.text)).toEqual({ error: 'not-found' });

    const api = await rawRequest(port, 'GET', '/api/health');
    expect(api.status).toBe(200);
  }, 90_000);
});

describe('hosted mode startup — public origin validation', () => {
  it('refuses an insecure public origin with a category-only log and a non-zero exit', async () => {
    const root = mkdtempSync(join(tmpdir(), 'psc-hosted-origin-'));
    roots.push(root);
    const port = await freePort();
    const invalidOrigin = 'http://insecure-hosted-value.example.test';
    const { child, logPath } = startServer(
      {
        ...baseIsolatedEnv(port, root),
        PSC_HOSTED: '1',
        PSC_PUBLIC_ORIGIN: invalidOrigin,
        PSC_SESSION_SECRET: 'synthetic-hosted-session-secret-32-bytes-minimum',
        PSC_DATA_DIR: join(root, 'hosted-data'),
        PSC_ALLOWED_EMAILS: 'owner@example.test',
      },
      root,
    );
    const exitCode = await waitForExit(child, 30_000);
    expect(exitCode, 'hosted startup must fail closed').not.toBeNull();
    expect(exitCode).not.toBe(0);
    const log = readFileSync(logPath, 'utf8');
    expect(log).toMatch(/invalid-public-origin/i);
    expect(log).not.toContain(invalidOrigin);
    expect(log).not.toContain('insecure-hosted-value');
  }, 90_000);

  it('refuses a missing hosted session secret with a category-only log', async () => {
    const root = mkdtempSync(join(tmpdir(), 'psc-hosted-secret-'));
    roots.push(root);
    const port = await freePort();
    const { child, logPath } = startServer(
      {
        ...baseIsolatedEnv(port, root),
        PSC_HOSTED: '1',
        PSC_PUBLIC_ORIGIN: 'https://psc-demo.onrender.com',
        PSC_DATA_DIR: join(root, 'hosted-data'),
        PSC_ALLOWED_EMAILS: 'owner@example.test',
      },
      root,
    );
    const exitCode = await waitForExit(child, 30_000);
    expect(exitCode, 'missing session secret must fail closed').not.toBeNull();
    expect(exitCode).not.toBe(0);
    expect(readFileSync(logPath, 'utf8')).toMatch(/hosted-session-secret-missing/i);
  }, 90_000);
});

describe('hosted mode fresh boot — fictional demo content', () => {
  it('offers and opens the server-generated demo documents with keys generated at boot', async () => {
    const root = mkdtempSync(join(tmpdir(), 'psc-hosted-demo-'));
    roots.push(root);
    const dataDir = join(root, 'hosted-data');
    const publicOrigin = 'https://psc-demo.onrender.com';
    const sessionSecret = 'synthetic-hosted-session-secret-32-bytes-minimum';
    const password = 'correct horse battery staple';
    // A pre-existing synthetic password account is seeded only to prove that
    // hosted password login is refused. The real session comes from Google.
    const store = createAccountStore(join(dataDir, 'psc-auth.sqlite'));
    try {
      store.create({ email: 'password-outside@example.test', passwordHash: await hashPassword(password) });
    } finally {
      store.close();
    }
    const authCookie = await seedHostedGoogleSession({
      dataDir,
      publicOrigin,
      sessionSecret,
      email: 'owner@example.test',
      sub: 'hosted-main-owner-subject',
    });
    const port = await freePort();
    startServer(
      {
        ...baseIsolatedEnv(port, root),
        PSC_HOSTED: '1',
        PSC_PUBLIC_ORIGIN: publicOrigin,
        PSC_SESSION_SECRET: sessionSecret,
        PSC_DATA_DIR: dataDir,
        PSC_ALLOWED_EMAILS: 'owner@example.test',
      },
      root,
    );
    await waitForHealth(port);
    const httpsHeaders = { 'X-Forwarded-Proto': 'https' };

    const anonCsrf = await rawRequest(port, 'GET', '/api/auth/csrf', {
      ...httpsHeaders,
    });
    expect(anonCsrf.status).toBe(200);
    const anonCsrfToken = (JSON.parse(anonCsrf.text) as { csrfToken: string }).csrfToken;
    const anonCookie = responseCookie(anonCsrf, 'psc_auth_sid');
    expect(anonCookie).toContain('psc_auth_sid=');

    const passwordLogin = await rawRequest(
      port,
      'POST',
      '/api/auth/login',
      {
        ...httpsHeaders,
        Origin: publicOrigin,
        Cookie: anonCookie,
        'Content-Type': 'application/json',
        'x-csrf-token': anonCsrfToken,
      },
      JSON.stringify({ email: 'password-outside@example.test', password }),
    );
    expect(passwordLogin.status).toBe(403);
    expect(JSON.parse(passwordLogin.text)).toEqual({ error: 'forbidden' });

    const me = await rawRequest(port, 'GET', '/api/auth/me', {
      ...httpsHeaders,
      Cookie: authCookie,
    });
    expect(me.status).toBe(200);
    const sessionRef = String(me.headers['x-psc-session-ref'] ?? '');
    expect(sessionRef.length).toBeGreaterThan(0);

    const csrf = await rawRequest(port, 'GET', '/api/auth/csrf', {
      ...httpsHeaders,
      Cookie: authCookie,
    });
    expect(csrf.status).toBe(200);
    const csrfToken = (JSON.parse(csrf.text) as { csrfToken: string }).csrfToken;

    const list = await rawRequest(port, 'GET', '/api/demo-documents', {
      ...httpsHeaders,
      Cookie: authCookie,
      'X-PSC-Session-Ref': sessionRef,
    });
    expect(list.status).toBe(200);
    const documents = (JSON.parse(list.text) as { documents: Array<{ id: string }> }).documents;
    expect(documents.map((item) => item.id)).toContain('demo-pre-adverse-notice');

    const opened = await rawRequest(
      port,
      'POST',
      '/api/demo-documents/demo-pre-adverse-notice/open',
      {
        ...httpsHeaders,
        Origin: publicOrigin,
        Cookie: authCookie,
        'x-csrf-token': csrfToken,
        'X-PSC-Session-Ref': sessionRef,
      },
    );
    expect(opened.status).toBe(200);
    const openedBody = JSON.parse(opened.text) as { caseId?: unknown; documentId?: unknown };
    expect(openedBody.caseId).toMatch(/^case_[A-Za-z0-9_-]{22}$/);
    expect(openedBody.documentId).toMatch(/^doc_[A-Za-z0-9_-]{22}$/);
    expect(existsSync(join(dataDir, 'keys', 'master-key.json'))).toBe(true);
  }, 90_000);
});
