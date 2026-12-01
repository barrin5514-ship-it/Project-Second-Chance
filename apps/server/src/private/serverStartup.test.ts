// Spawned production-server startup/fault tests (CP-P7/CP-P8).
// These tests launch the real `main.ts` with an isolated temp runtime and synthetic
// accounts only; they assert fail-closed startup behavior, not owner acceptance.
import { afterEach, describe, expect, it } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { acquireExtractionProcessLock, type ExtractionLockHandle } from './extractionProcessLock';
import { createAccountStore } from '../auth/accountStore';
import { initializePrivateStore, loadPrivatePaths } from './privateConfig';
import { migrateExtractionSchema } from './extractionMigration';

const ROOT = process.cwd();
const children: ChildProcess[] = [];
const roots: string[] = [];
let lock: ExtractionLockHandle | undefined;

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
  lock?.release();
  lock = undefined;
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

async function waitForHealth(port: number, timeoutMs = 20_000): Promise<Response> {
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

function spawnServer(port: number, runtimeDir: string): ChildProcess {
  const child = spawn(
    process.execPath,
    ['--import', 'tsx', 'apps/server/src/main.ts'],
    {
      cwd: ROOT,
      env: {
        ...process.env,
        PORT: String(port),
        PSC_RUNTIME_DIR: runtimeDir,
        PSC_E2E_NO_KEY: '1',
        PSC_EXTRACTION_ENABLED: '0',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    },
  );
  children.push(child);
  return child;
}

describe('spawned production server startup faults', () => {
  it('starts with private readiness when the runtime is isolated and no extraction lock is held', async () => {
    const root = mkdtempSync(join(tmpdir(), 'psc-server-startup-'));
    roots.push(root);
    const port = await freePort();
    const child = spawnServer(port, join(root, 'runtime'));
    await waitForHealth(port);
    const ready = await fetch(`http://127.0.0.1:${port}/api/ready`);
    expect(ready.status).toBe(200);
    expect(await ready.json()).toEqual({ status: 'ready', privateStorage: 'ready' });
    expect(existsSync(join(root, 'runtime', 'private', 'extraction.lock.sqlite'))).toBe(true);
  }, 30_000);

  it('fails readiness closed but stays live when another process holds the extraction lock', async () => {
    const root = mkdtempSync(join(tmpdir(), 'psc-server-lockheld-'));
    roots.push(root);
    const runtimeDir = join(root, 'runtime');
    lock = acquireExtractionProcessLock(join(runtimeDir, 'private', 'extraction.lock.sqlite'));
    const port = await freePort();
    spawnServer(port, runtimeDir);
    await waitForHealth(port);
    const ready = await fetch(`http://127.0.0.1:${port}/api/ready`);
    expect(ready.status).toBe(503);
    expect(await ready.json()).toEqual({ status: 'not-ready', privateStorage: 'unavailable' });
    const held = new Database(join(runtimeDir, 'private', 'extraction.lock.sqlite'));
    expect(held.prepare('SELECT pid FROM extraction_process_lock WHERE id = 1').get()).toEqual({
      pid: process.pid,
    });
    held.close();
  }, 30_000);

  it('starts live but keeps extraction fail-closed/disclosed when the extraction schema is ahead', async () => {
    const root = mkdtempSync(join(tmpdir(), 'psc-server-migration-fail-'));
    roots.push(root);
    const runtimeDir = join(root, 'runtime');
    const accountStore = createAccountStore(join(runtimeDir, 'psc-auth.sqlite'));
    try {
      const paths = loadPrivatePaths(root, { PSC_RUNTIME_DIR: runtimeDir });
      initializePrivateStore({ db: accountStore.db, paths });
      migrateExtractionSchema(accountStore.db);
      accountStore.db
        .prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (99, 1)')
        .run();
    } finally {
      accountStore.close();
    }
    const port = await freePort();
    spawnServer(port, runtimeDir);
    await waitForHealth(port);
    // Private storage is live; extraction initialization fails closed into the
    // authenticated degraded router rather than taking down health/readiness.
    const ready = await fetch(`http://127.0.0.1:${port}/api/ready`);
    expect(ready.status).toBe(200);
    const capability = await fetch(`http://127.0.0.1:${port}/api/extraction/capability`);
    expect(capability.status).toBe(401);
  }, 30_000);
});
