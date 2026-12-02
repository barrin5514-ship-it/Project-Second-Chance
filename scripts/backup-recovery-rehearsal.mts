/**
 * Synthetic backup/restore rehearsal (diagnostic, not CI).
 *
 * Creates a temporary server runtime with a synthetic account/case/document,
 * stops the server, snapshots the runtime, restores it after removing the
 * original, and verifies login/case/document integrity. It also verifies that a
 * restore missing the key directory fails private readiness closed instead of
 * silently regenerating keys.
 *
 * No real records, owner runtime, provider or network outside loopback.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:net';
import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PDFDocument } from 'pdf-lib';

const BACKEND = process.env['PSC_BACKEND_ROOT'];
if (BACKEND === undefined || BACKEND.length === 0) throw new Error('PSC_BACKEND_ROOT is required');
const root = mkdtempSync(join(tmpdir(), 'psc-backup-rehearsal-'));
const runtime = join(root, 'runtime');
const snapshot = join(root, 'snapshot');
let server: ChildProcess | undefined;

const portFree = (port: number): Promise<boolean> =>
  new Promise((resolve) => {
    const probe = createServer();
    probe.once('error', () => resolve(false));
    probe.listen(port, '127.0.0.1', () => probe.close(() => resolve(true)));
  });
const port = await (async () => {
  for (let i = 0; i < 20; i += 1) {
    const candidate = 31000 + Math.floor(Math.random() * 1000);
    if (await portFree(candidate)) return candidate;
  }
  throw new Error('no free port');
})();
const base = `http://127.0.0.1:${port}`;
const cookies = new Map<string, string>();
const browserFetch: typeof fetch = async (input, init) => {
  const headers = new Headers(init?.headers);
  if (cookies.size > 0) headers.set('cookie', [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; '));
  headers.set('origin', 'http://127.0.0.1:5173');
  const response = await fetch(new URL(String(input), `${base}/`).toString(), { ...init, headers });
  const setCookies = (response.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
  for (const value of setCookies) {
    const pair = value.split(';', 1)[0] ?? '';
    const index = pair.indexOf('=');
    if (index > 0) cookies.set(pair.slice(0, index), pair.slice(index + 1));
  }
  return response;
};
function startServer(): ChildProcess {
  const child = spawn(process.execPath, ['--import', 'tsx', 'apps/server/src/main.ts'], {
    cwd: BACKEND,
    env: {
      ...process.env,
      PORT: String(port),
      PSC_RUNTIME_DIR: runtime,
      PSC_E2E_NO_KEY: '1',
      PSC_EXTRACTION_ENABLED: '0',
    },
    stdio: ['ignore', 'ignore', 'pipe'],
    windowsHide: true,
  });
  return child;
}
async function waitHealth(): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < 20_000) {
    try {
      if ((await fetch(`${base}/api/health`)).ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('server did not start');
}
async function stopServer(instance: ChildProcess | undefined): Promise<void> {
  if (instance === undefined || instance.exitCode !== null || instance.signalCode !== null) return;
  const exited = new Promise<void>((resolve) => instance.once('exit', () => resolve()));
  instance.kill();
  await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 5_000))]);
}
async function csrf(): Promise<string> {
  const response = await browserFetch('/api/auth/csrf', { headers: { Accept: 'application/json' } });
  const body = (await response.json()) as { csrfToken?: unknown };
  if (typeof body.csrfToken !== 'string') throw new Error('csrf failed');
  return body.csrfToken;
}
async function login(email: string, password: string): Promise<void> {
  const token = await csrf();
  const response = await browserFetch('/api/auth/login', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'x-csrf-token': token },
    body: JSON.stringify({ email, password }),
  });
  if (response.status !== 200) throw new Error(`login failed ${response.status}`);
}

const result: Record<string, unknown> = { ok: false };
try {
  server = startServer();
  await waitHealth();
  const email = `synthetic-backup-${Date.now()}@example.test`;
  const password = 'Synthetic-Passw0rd-2026!';
  let token = await csrf();
  let response = await browserFetch('/api/auth/register', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'x-csrf-token': token },
    body: JSON.stringify({ email, password }),
  });
  if (response.status !== 201) throw new Error(`register ${response.status}`);
  await login(email, password);
  token = await csrf();
  response = await browserFetch('/api/cases', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'x-csrf-token': token },
    body: JSON.stringify({ label: 'Synthetic backup case', jurisdiction: 'Georgia' }),
  });
  if (response.status !== 201) throw new Error(`case ${response.status}`);
  const caseId = ((await response.json()) as { case: { id: string } }).case.id;
  const pdf = await PDFDocument.create();
  pdf.setTitle('Synthetic backup document');
  pdf.addPage();
  const pdfBytes = Buffer.from(await pdf.save());
  token = await csrf();
  const form = new FormData();
  form.append('file', new File([pdfBytes], 'backup.pdf', { type: 'application/pdf' }));
  response = await browserFetch(`/api/cases/${caseId}/documents`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'x-csrf-token': token },
    body: form,
  });
  if (response.status !== 201) throw new Error(`upload ${response.status}`);
  const documentId = ((await response.json()) as { document: { id: string } }).document.id;
  const sha = createHash('sha256').update(pdfBytes).digest('hex');

  await stopServer(server);
  cpSync(runtime, snapshot, { recursive: true });
  rmSync(runtime, { recursive: true, force: true });
  cpSync(snapshot, runtime, { recursive: true });
  server = startServer();
  await waitHealth();
  await login(email, password);
  response = await browserFetch('/api/auth/me', { headers: { Accept: 'application/json' } });
  if (response.status !== 200) throw new Error(`restored login failed ${response.status}`);
  response = await browserFetch('/api/cases', { headers: { Accept: 'application/json' } });
  const cases = ((await response.json()) as { cases: Array<{ id: string; label: string }> }).cases;
  if (!cases.some((item) => item.id === caseId)) throw new Error('restored case missing');
  response = await browserFetch(`/api/cases/${caseId}/documents/${documentId}/download`);
  if (response.status !== 200) throw new Error(`restored download ${response.status}`);
  const downloaded = Buffer.from(await response.arrayBuffer());
  if (createHash('sha256').update(downloaded).digest('hex') !== sha) throw new Error('restored blob mismatch');

  // Missing-key restore must fail closed rather than regenerate keys.
  await stopServer(server);
  const keyDir = join(runtime, 'keys');
  if (!existsSync(keyDir)) throw new Error('expected key directory not found');
  rmSync(keyDir, { recursive: true, force: true });
  server = startServer();
  await waitHealth();
  response = await fetch(`${base}/api/ready`);
  const ready = (await response.json()) as { status?: string; privateStorage?: string };
  if (response.status !== 503 || ready.privateStorage !== 'unavailable') {
    throw new Error(`missing-key restore did not fail closed: ${response.status} ${JSON.stringify(ready)}`);
  }
  result.ok = true;
  result.restoredLogin = 200;
  result.restoredCase = caseId;
  result.restoredDocumentSha256 = sha;
  result.missingKeyReadiness = response.status;
} catch (error) {
  result.error = String(error);
} finally {
  await stopServer(server);
  try {
    rmSync(root, { recursive: true, force: true });
  } catch {
    // best effort
  }
  console.log(JSON.stringify(result));
  process.exitCode = result['ok'] === true ? 0 : 1;
}

