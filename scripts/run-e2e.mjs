#!/usr/bin/env node
/**
 * Run Playwright under the reusable test-process supervisor.
 *
 * The test exit code is preserved. A cleanup failure changes the final status
 * to failure (never PASS) and is reported separately.
 */
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { TestProcessManager } from './test-process-manager.mjs';

const root = process.cwd();
const manager = new TestProcessManager({ ports: [3001, 5173], label: 'playwright' });
let code = 1;
let cleanup = { ok: false, errors: ['cleanup was not run'] };
try {
  manager.assertPortsFree();
  const child = manager.spawn(
    process.execPath,
    [resolve(root, 'node_modules', '@playwright', 'test', 'cli.js'), 'test'],
    { cwd: root, stdio: 'inherit' },
  );
  code = (await manager.wait(child)).code;
} catch (error) {
  console.error(`test-process: ${error instanceof Error ? error.message : String(error)}`);
  code = 1;
} finally {
  cleanup = await manager.cleanup();
  if (!cleanup.ok) {
    console.error(`test-process cleanup failed: ${cleanup.errors.join('; ')}`);
    code = 1;
  } else {
    console.error(`test-process cleanup verified (run ${cleanup.runId})`);
  }
}
process.exit(code);
