import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOTS = ['apps/server/src', 'apps/web/src'];
const DIRECTION_CONTROLS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/;

function files(dir: string): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) result.push(...files(path));
    else if (/\.(ts|tsx|mjs|js)$/.test(entry)) result.push(path);
  }
  return result;
}

describe('source hygiene', () => {
  it('does not contain raw Unicode direction-control characters in app source', () => {
    const offenders = ROOTS.flatMap(files).filter((path) =>
      DIRECTION_CONTROLS.test(readFileSync(path, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });

  it('production modules never import the test-only extraction engine factory (CP-P7)', () => {
    const offenders = files('apps/server/src/private')
      .filter((path) => !path.endsWith('.test.ts'))
      .filter((path) => !path.endsWith('extractionEngine.ts'))
      .filter((path) => readFileSync(path, 'utf8').includes('createExtractionEngineForTest'));
    expect(offenders).toEqual([]);
    const main = readFileSync('apps/server/src/main.ts', 'utf8');
    expect(main).toContain('createExtractionEngine');
    expect(main).toContain('createExtractionDeadlineScheduler');
    expect(main).toContain('acquireExtractionProcessLock');
    expect(main).toContain('extractions:');
    expect(main).toContain('extractionLifecycle');
    expect(main).toContain('startupReconcileRetry');
    expect(main).toContain('createUnavailableExtractionRouter');
    expect(main).not.toContain('createExtractionEngineForTest');

    // CL-6/CL-R1 ordering: private destructive reconcile runs while the
    // single-process lock is held, and a degraded extraction wiring failure does
    // not release the lock while the private store remains live.
    const shutdownSource = main.slice(main.indexOf('function shutdown'));
    expect(shutdownSource.indexOf('privateStore?.store.reconcile()')).toBeLessThan(
      shutdownSource.indexOf('extractionLock?.release()'),
    );
    const catchSource = main.slice(main.indexOf('} catch (error) {'));
    expect(catchSource).toContain('if (privateStore === null)');
  });
});
