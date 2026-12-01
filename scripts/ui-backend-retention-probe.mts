/**
 * CP-P10 real-backend retention/ack probe (diagnostic, not CI).
 *
 * Starts the real persistence server from PSC_BACKEND_ROOT, creates a synthetic
 * account/case/document, stops the server, stages an outdated extraction
 * generation directly through the persistence store, restarts, then verifies the
 * UI ExtractionApiClient sees the Option B upgrade warning and acknowledges it.
 * Synthetic-only; no provider, real records or external transmission.
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import Database from 'better-sqlite3';
import { PDFDocument } from 'pdf-lib';
import { createExtractionApiClient } from '../apps/web/src/dashboard/extractionApiClient.ts';

const ROOT = process.env['PSC_BACKEND_ROOT'];
if (ROOT === undefined || ROOT.length === 0) throw new Error('PSC_BACKEND_ROOT is required');
const ORIGIN = 'http://127.0.0.1:5173';
const OLD_VERSION = 'myra-l2-engine/r3+pdfjs-dist@6.5.438';
const runtimeRoot = mkdtempSync(join(tmpdir(), 'psc-ui-retention-probe-'));
const runtime = join(runtimeRoot, 'runtime');
const freePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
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
const port = await freePort();
const base = `http://127.0.0.1:${port}`;
let serverLog = '';
let child = spawnServer();
function spawnServer() {
  const spawned = spawn(process.execPath, ['--import', 'tsx', 'apps/server/src/main.ts'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      PSC_RUNTIME_DIR: runtime,
      PSC_E2E_NO_KEY: '1',
      PSC_EXTRACTION_ENABLED: '1',
    },
    stdio: ['ignore', 'ignore', 'pipe'],
    windowsHide: true,
  });
  spawned.stderr.on('data', (chunk) => {
    serverLog += String(chunk);
  });
  return spawned;
}
async function waitHealth(): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < 30_000) {
    try {
      if ((await fetch(`${base}/api/health`)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('server did not start');
}
async function stopServer(instance: ReturnType<typeof spawnServer>): Promise<void> {
  if (instance.exitCode !== null || instance.signalCode !== null) return;
  const exited = new Promise<void>((resolve) => instance.once('exit', () => resolve()));
  instance.kill();
  await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 5_000))]);
}

const cookieMap = new Map<string, string>();
const cookies = () => (cookieMap.size > 0 ? [...cookieMap.entries()].map(([k, v]) => `${k}=${v}`).join('; ') : undefined);
const browserFetch: typeof fetch = async (input, init) => {
  const headers = new Headers(init?.headers);
  const cookie = cookies();
  if (cookie !== undefined) headers.set('cookie', cookie);
  headers.set('origin', ORIGIN);
  const response = await fetch(new URL(String(input), `${base}/`).toString(), { ...init, headers });
  const values = (response.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
  for (const value of values) {
    const pair = value.split(';', 1)[0] ?? '';
    const index = pair.indexOf('=');
    if (index > 0) cookieMap.set(pair.slice(0, index), pair.slice(index + 1));
  }
  return response;
};

try {
  await waitHealth();
  const csrf = async (): Promise<string> => {
    const response = await browserFetch('/api/auth/csrf', { headers: { Accept: 'application/json' } });
    const body = (await response.json()) as { csrfToken?: unknown };
    if (typeof body.csrfToken !== 'string') throw new Error(`csrf failed ${response.status}`);
    return body.csrfToken;
  };
  const email = `synthetic-retention-${Date.now()}@example.test`;
  const password = 'Synthetic-Passw0rd-2026!';
  let token = await csrf();
  let response = await browserFetch('/api/auth/register', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'x-csrf-token': token },
    body: JSON.stringify({ email, password }),
  });
  if (response.status !== 201) throw new Error(`register ${response.status}`);
  token = await csrf();
  response = await browserFetch('/api/auth/login', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'x-csrf-token': token },
    body: JSON.stringify({ email, password }),
  });
  if (response.status !== 200) throw new Error(`login ${response.status}`);
  response = await browserFetch('/api/auth/me', { headers: { Accept: 'application/json' } });
  const me = (await response.json()) as { user?: { id?: unknown } };
  const sessionRef = response.headers.get('X-PSC-Session-Ref');
  if (typeof me.user?.id !== 'string' || sessionRef === null) throw new Error('missing identity');
  const identity = { id: me.user.id, sessionRef };
  token = await csrf();
  response = await browserFetch('/api/cases', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'x-csrf-token': token },
    body: JSON.stringify({ label: 'Synthetic retention probe case', jurisdiction: 'Georgia' }),
  });
  if (response.status !== 201) throw new Error(`case ${response.status}`);
  const caseId = ((await response.json()) as { case: { id: string } }).case.id;
  const pdf = await PDFDocument.create();
  pdf.setTitle('Synthetic retention probe document');
  pdf.addPage();
  token = await csrf();
  const form = new FormData();
  form.append('file', new File([await pdf.save()], 'synthetic-retention.pdf', { type: 'application/pdf' }));
  response = await browserFetch(`/api/cases/${caseId}/documents`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'x-csrf-token': token },
    body: form,
  });
  if (response.status !== 201) throw new Error(`upload ${response.status}`);
  const documentId = ((await response.json()) as { document: { id: string } }).document.id;

  // Stage an outdated extraction generation through the real persistence store
  // while the server is stopped, then restart so startup reconciliation creates
  // the Â§19 warning.
  await stopServer(child);
  const { loadPrivatePaths, initializePrivateStore } = await import(
    pathToFileURL(join(ROOT, 'apps/server/src/private/privateConfig.ts')).href
  );
  const { createExtractionStore } = await import(
    pathToFileURL(join(ROOT, 'apps/server/src/private/extractionStore.ts')).href
  );
  const { migrateExtractionSchema } = await import(
    pathToFileURL(join(ROOT, 'apps/server/src/private/extractionMigration.ts')).href
  );
  const db = new Database(join(runtime, 'psc-auth.sqlite'));
  const paths = loadPrivatePaths(ROOT, { ...process.env, PSC_RUNTIME_DIR: runtime });
  const privateStore = initializePrivateStore({ db, paths });
  migrateExtractionSchema(db);
  const document = privateStore.store.getDocument(identity.id, caseId, documentId);
  if (document === null) throw new Error('staged document not found');
  const oldStore = createExtractionStore({
    db,
    keys: privateStore.keys,
    privateStore: privateStore.store,
    extractorVersion: OLD_VERSION,
  });
  const claim = oldStore.claim({
    ownerId: identity.id,
    caseId,
    documentId,
    documentSha256: document.sha256,
    extractorVersion: OLD_VERSION,
  });
  if (claim.kind !== 'claimed') throw new Error(`claim ${claim.kind}`);
  oldStore.markStarted({ attemptId: claim.attemptId, ownerId: identity.id });
  const outcome = {
    status: 'failed' as const,
    outcome: { status: 'failed' as const, kind: 'timeout' as const, reason: 'wall' as const },
    retryable: true,
    documentSha256: document.sha256,
    extractorVersion: OLD_VERSION,
  };
  const stored = oldStore.finalize({
    attemptId: claim.attemptId,
    ownerId: identity.id,
    caseId,
    documentId,
    documentSha256: document.sha256,
    extractorVersion: OLD_VERSION,
    outcome: outcome as never,
  });
  db.close();
  if (stored.status !== 'stored') throw new Error(`finalize ${stored.status}`);

  child = spawnServer();
  await waitHealth();
  const ready = await fetch(`${base}/api/ready`);
  const readyBody = await ready.text();
  const rawLatest = await browserFetch(`/api/cases/${caseId}/documents/${documentId}/extractions/latest`, {
    headers: { Accept: 'application/json' },
  });
  const rawLatestBody = await rawLatest.text();
  const api = createExtractionApiClient({
    fetch: browserFetch,
    csrf,
    session: () => identity,
    documentLabel: 'Synthetic retention probe document',
  });
  const warning = await api.latest(caseId, documentId);
  if (!warning.ok || warning.value.kind !== 'upgrade-invalidated') {
    throw new Error(
      `expected upgrade warning: ${JSON.stringify(warning)} ready=${ready.status}:${readyBody} raw=${rawLatest.status}:${rawLatestBody}`,
    );
  }
  const notice = warning.value.notice;
  if (!notice.oldExtractorVersions.includes(OLD_VERSION) || notice.reviewLoss !== false || notice.deletionAt <= Date.now()) {
    throw new Error(`unexpected notice: ${JSON.stringify(notice)}`);
  }
  const acknowledged = await api.acknowledgeUpgradeNotice(caseId, documentId);
  if (!acknowledged.ok || acknowledged.value.kind !== 'none') {
    throw new Error(`ack failed: ${JSON.stringify(acknowledged)}`);
  }
  const after = await api.latest(caseId, documentId);
  if (!after.ok || after.value.kind !== 'none') throw new Error(`warning not cleared: ${JSON.stringify(after)}`);
  console.log(
    JSON.stringify({
      ok: true,
      port,
      caseId,
      documentId,
      oldVersion: notice.oldExtractorVersions,
      newVersion: notice.newExtractorVersion,
      reviewLoss: notice.reviewLoss,
      deletionAt: notice.deletionAt,
      acknowledged: acknowledged.value.kind,
      after: after.value.kind,
      serverLog,
    }),
  );
} catch (error) {
  console.error(JSON.stringify({ ok: false, error: String(error), serverLog }));
  process.exitCode = 1;
} finally {
  await stopServer(child);
  try {
    rmSync(runtimeRoot, { recursive: true, force: true });
  } catch {
    // best-effort temp cleanup
  }
}

