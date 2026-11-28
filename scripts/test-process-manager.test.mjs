import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import test from 'node:test';
import { TestProcessManager } from './test-process-manager.mjs';

function child(script) {
  return spawn(process.execPath, ['-e', script], { stdio: 'ignore' });
}
function gone(pid) {
  try { process.kill(pid, 0); return false; } catch { return true; }
}

test('natural success and owned cleanup', async () => {
  const manager = new TestProcessManager({ ports: [] });
  const owned = manager.spawn(process.execPath, ['-e', 'setTimeout(() => process.exit(0), 3000)'], { stdio: 'ignore' });
  const result = await manager.wait(owned);
  assert.equal(result.code, 0);
  const cleanup = await manager.cleanup();
  assert.equal(cleanup.ok, true, cleanup.errors.join('; '));
  assert.equal(gone(owned.pid), true);
});

test('nonzero test exit code is preserved', async () => {
  const manager = new TestProcessManager({ ports: [] });
  const owned = manager.spawn(process.execPath, ['-e', 'setTimeout(() => process.exit(7), 3000)'], { stdio: 'ignore' });
  const result = await manager.wait(owned);
  assert.equal(result.code, 7);
  const cleanup = await manager.cleanup();
  assert.equal(cleanup.ok, true, cleanup.errors.join('; '));
});

test('timeout is rejected and owned process is cleaned', async () => {
  const manager = new TestProcessManager({ ports: [], timeoutMs: 250 });
  const owned = manager.spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  await assert.rejects(() => manager.wait(owned), /timed out/);
  const cleanup = await manager.cleanup();
  assert.equal(cleanup.ok, true, cleanup.errors.join('; '));
  assert.equal(gone(owned.pid), true);
});

test('unknown port owner is never killed', async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const manager = new TestProcessManager({ ports: [port] });
  assert.throws(() => manager.assertPortsFree(), /in use/);
  assert.equal(server.listening, true);
  await new Promise((resolve) => server.close(resolve));
});

test('unrelated process is protected', async () => {
  const unrelated = child('setInterval(() => {}, 1000)');
  const manager = new TestProcessManager({ ports: [] });
  const owned = manager.spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  await new Promise((resolve) => setTimeout(resolve, 200));
  const cleanup = await manager.cleanup();
  assert.equal(cleanup.ok, true, cleanup.errors.join('; '));
  assert.equal(gone(owned.pid), true);
  assert.equal(gone(unrelated.pid), false);
  unrelated.kill('SIGKILL');
});

test('stale ownership record is refused and reports failure', async () => {
  const manager = new TestProcessManager({ ports: [] });
  const owned = manager.spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  manager.owned.set(999999, { pid: 999999, start: 'stale' });
  const cleanup = await manager.cleanup();
  assert.equal(cleanup.ok, false);
  assert.ok(cleanup.errors.some((error) => /stale|inspection|still alive|port/.test(error)));
  try { process.kill(owned.pid, 'SIGKILL'); } catch {}
});
