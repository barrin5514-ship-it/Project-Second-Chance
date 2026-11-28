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
let cleanupPromise = null;
let finalized = false;
let interrupted = false;

function cleanupOnce() {
  if (!cleanupPromise) cleanupPromise = manager.cleanup();
  return cleanupPromise;
}

async function finish(signal = null) {
  if (finalized) return;
  finalized = true;
  interrupted = signal !== null;
  const cleanup = await cleanupOnce();
  const code = signal === 'SIGINT' ? 130 : signal === 'SIGTERM' ? 143 : testCode;
  const finalCode = signal ? code : (code === 0 && !cleanup.ok ? 1 : code);
  if (cleanup.ok) {
    console.error(`test-process: cleanup verified (run ${cleanup.runId}); test exit ${code}${signal ? `; interrupted by ${signal}` : ''}`);
  } else {
    console.error(`test-process: cleanup FAILED: ${cleanup.errors.join('; ')}; test exit ${code}`);
  }
  process.exit(finalCode);
}

process.once('SIGINT', () => { void finish('SIGINT'); });
process.once('SIGTERM', () => { void finish('SIGTERM'); });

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
  if (!finalized) await finish();
}
