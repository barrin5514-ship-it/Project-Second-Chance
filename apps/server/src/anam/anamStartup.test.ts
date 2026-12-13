// Spawned production-server test for the LIM-1 startup contract.
// The real main.ts is launched with an isolated runtime, no provider key and
// stale app-side limit variables. It must start cleanly and say the app-side
// limits are off. No provider is contacted.
import { afterEach, describe, expect, it } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const children: ChildProcess[] = [];
const roots: string[] = [];

afterEach(async () => {
  for (const child of children.splice(0)) {
    if (child.exitCode !== null || child.signalCode !== null) continue;
    const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()));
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

async function waitForHealth(port: number, timeoutMs = 20_000): Promise<void> {
  const started = Date.now();
  let lastError: unknown;
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (response.ok) return;
      lastError = new Error(`status ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw lastError instanceof Error ? lastError : new Error('server did not start');
}

describe('live-Anam startup without app-side limits', () => {
  it('starts cleanly with stale limit variables and logs that app-side limits are off', async () => {
    const root = mkdtempSync(join(tmpdir(), 'psc-anam-startup-'));
    roots.push(root);
    const logPath = join(root, 'server.log');
    const logFd = openSync(logPath, 'w');
    const port = await freePort();
    // Normal runs use the project's tsx loader. The DSH sandbox denies esbuild's
    // pipe-stdio service, so a harness run may point PSC_TEST_TS_LOADER at an
    // in-process TypeScript loader that runs the same main.ts source.
    const sandboxLoader = process.env['PSC_TEST_TS_LOADER'];
    const entry = './apps/server/src/main.ts';
    const nodeArgs = sandboxLoader
      ? ['--loader', pathToFileURL(sandboxLoader).href, entry]
      : ['--import', 'tsx', entry];
    let child: ChildProcess;
    try {
      child = spawn(
        process.execPath,
        nodeArgs,
        {
          cwd: ROOT,
          env: {
            ...process.env,
            NODE_OPTIONS: '',
            PORT: String(port),
            PSC_RUNTIME_DIR: join(root, 'runtime'),
            PSC_E2E_NO_KEY: '1',
            PSC_EXTRACTION_ENABLED: '0',
            // Stale START-script values that LIM-1 says must be ignored.
            PSC_ANAM_TEMP_OWNER_EMAIL: 'owner@example.test',
            PSC_ANAM_TEMP_REMAINING_SECONDS: '2400',
            PSC_ANAM_TEMP_VERIFIED_AT: '2026-12-10T09:00:00.000Z',
            PSC_ANAM_TEMP_NO_OUTSIDE_USE: 'no',
            PSC_ANAM_DAILY_SECONDS: '0',
            PSC_ANAM_MONTHLY_SECONDS: '0',
            ANAM_MAX_SESSION_SECONDS: '1',
          },
          // File descriptors avoid the sandbox's pipe-stdio restriction.
          stdio: ['ignore', logFd, logFd],
          windowsHide: true,
        },
      );
    } finally {
      closeSync(logFd);
    }
    children.push(child);

    await waitForHealth(port);
    const log = readFileSync(logPath, 'utf8');
    expect(log).toMatch(/App-side live-avatar usage limits are off/i);
    expect(log).not.toMatch(/Temporary owner allowance:/);
  }, 30_000);
});
