import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { TestProcessManager } from './test-process-manager.mjs';

function sleeper(ms = 30_000) {
  return spawn(process.execPath, ['-e', `setTimeout(() => {}, ${ms})`], { stdio: 'ignore' });
}

function gone(pid) {
  try { process.kill(pid, 0); return false; } catch { return true; }
}

test('normal execution is tracked and cleaned up', async () => {
  const manager = new TestProcessManager({ ports: [] });
  const child = manager.spawn(process.execPath, ['-e', 'setTimeout(() => {}, 5000)'], { stdio: 'ignore' });
  await new Promise((resolve) => setTimeout(resolve, 200));
  child.kill('SIGTERM');
  const result = await manager.wait(child).catch(() => ({ code: 0 }));
  assert.ok(result);
  const cleanup = await manager.cleanup();
  assert.equal(cleanup.ok, true, cleanup.errors.join('; '));
  assert.equal(gone(child.pid), true);
});

test('timeout is reported and the owned process is cleaned up', async () => {
  const manager = new TestProcessManager({ ports: [], timeoutMs: 300 });
  const child = manager.spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)'], { stdio: 'ignore' });
  await assert.rejects(() => manager.wait(child), /timed out/);
  const cleanup = await manager.cleanup();
  assert.equal(cleanup.ok, true, cleanup.errors.join('; '));
  assert.equal(gone(child.pid), true);
});

test('unknown process using a configured port is never killed', async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const manager = new TestProcessManager({ ports: [port] });
  assert.throws(() => manager.assertPortsFree(), /already in use/);
  assert.equal(server.listening, true);
  await new Promise((resolve) => server.close(resolve));
});

test('cleanup does not kill an unrelated process', async () => {
  const unrelated = sleeper(30_000);
  const manager = new TestProcessManager({ ports: [] });
  const owned = manager.spawn(process.execPath, ['-e', 'setTimeout(() => {}, 5000)'], { stdio: 'ignore' });
  await new Promise((resolve) => setTimeout(resolve, 150));
  await manager.cleanup();
  assert.equal(gone(owned.pid), true);
  assert.equal(gone(unrelated.pid), false);
  unrelated.kill('SIGTERM');
});

test('a stale ownership record for a different process is refused', async () => {
  const manager = new TestProcessManager({ ports: [] });
  const child = manager.spawn(process.execPath, ['-e', 'setTimeout(() => {}, 5000)'], { stdio: 'ignore' });
  manager.records.set(999999, { pid: 999999, start: 'stale', child: null });
  const cleanup = await manager.cleanup();
  assert.equal(cleanup.ok, false);
  child.kill('SIGTERM');
});
