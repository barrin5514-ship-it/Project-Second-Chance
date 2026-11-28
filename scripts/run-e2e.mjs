#!/usr/bin/env node
/**
 * Playwright entry point with owned-process supervision.
 *
 * Playwright retains its normal webServer lifecycle. The supervisor tracks the
 * process tree, preserves the test exit code, and fails closed if cleanup or
 * ownership cannot be verified. It forwards all Playwright CLI arguments.
 */
import { resolve } from 'node:path';
import { TestProcessManager } from './test-process-manager.mjs';

const manager = new TestProcessManager({ ports: [3001, 5173], label: 'playwright' });
let testCode = 1;
let cleanup = { ok: false, errors: ['cleanup did not run'], runId: manager.runId };
let interrupted = false;

async function shutdown(signal) {
  if (interrupted) return;
  interrupted = true;
  cleanup = await manager.cleanup();
  const code = signal === 'SIGINT' ? 130 : 143;
  console.error(`test-process: interrupted by ${signal}; cleanup ${cleanup.ok ? 'verified' : 'FAILED'}`);
  process.exit(code);
}
process.once('SIGINT', () => { void shutdown('SIGINT'); });
process.once('SIGTERM', () => { void shutdown('SIGTERM'); });

try {
  manager.assertPortsFree();
  const child = manager.spawn(
    process.execPath,
    [resolve(process.cwd(), 'node_modules', '@playwright', 'test', 'cli.js'), 'test', ...process.argv.slice(2)],
    { cwd: process.cwd(), stdio: 'inherit' },
  );
  testCode = (await manager.wait(child)).code;
} catch (error) {
  console.error(`test-process: ${error instanceof Error ? error.message : String(error)}`);
  testCode = 1;
} finally {
  if (!interrupted) cleanup = await manager.cleanup();
  if (cleanup.ok) {
    console.error(`test-process: cleanup verified (run ${cleanup.runId}); test exit ${testCode}`);
  } else {
    console.error(`test-process: cleanup FAILED: ${cleanup.errors.join('; ')}; test exit ${testCode}`);
  }
}
const finalCode = testCode === 0 && !cleanup.ok ? 1 : testCode;
process.exit(finalCode);
