// CP-P7 single-process extraction lock tests. The lock uses SQLite's serialized
// write transaction so stale-owner recovery cannot be raced by two contenders.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import Database from 'better-sqlite3';
import { acquireExtractionProcessLock, ExtractionLockError } from './extractionProcessLock';

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function setup(): string {
  const root = mkdtempSync(join(tmpdir(), 'psc-extraction-lock-'));
  roots.push(root);
  return root;
}

describe('extraction single-process lock', () => {
  it('holds one winner, refuses a concurrent holder, and releases for reacquisition', () => {
    const root = setup();
    const path = join(root, 'extraction.lock.sqlite');
    const first = acquireExtractionProcessLock(path);
    expect(() => acquireExtractionProcessLock(path)).toThrow(ExtractionLockError);
    first.release();
    const second = acquireExtractionProcessLock(path);
    second.release();
  });

  it('replaces a stale owner row atomically for a dead process', () => {
    const root = setup();
    const path = join(root, 'extraction.lock.sqlite');
    const db = new Database(path);
    db.exec(`CREATE TABLE IF NOT EXISTS extraction_process_lock (
      id INTEGER PRIMARY KEY CHECK (id = 1), pid INTEGER NOT NULL, started_at INTEGER NOT NULL)`);
    db.prepare('INSERT INTO extraction_process_lock (id, pid, started_at) VALUES (1, ?, 1)').run(
      2_147_483_647,
    );
    db.close();
    const handle = acquireExtractionProcessLock(path);
    handle.release();
    const check = new Database(path);
    expect(check.prepare('SELECT COUNT(*) AS n FROM extraction_process_lock').get()).toEqual({ n: 0 });
    check.close();
  });

  it('fails closed on a non-database lock file', () => {
    const root = setup();
    const path = join(root, 'extraction.lock.sqlite');
    writeFileSync(path, 'not-a-sqlite-database', 'utf8');
    expect(() => acquireExtractionProcessLock(path)).toThrow(ExtractionLockError);
  });

  it('serializes two simultaneous acquirers to exactly one winner', async () => {
    const root = setup();
    const path = join(root, 'extraction.lock.sqlite');
    const attempts = await Promise.allSettled([
      Promise.resolve().then(() => acquireExtractionProcessLock(path)),
      Promise.resolve().then(() => acquireExtractionProcessLock(path)),
    ]);
    const fulfilled = attempts.filter((attempt) => attempt.status === 'fulfilled');
    const rejected = attempts.filter((attempt) => attempt.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    for (const attempt of fulfilled) {
      if (attempt.status === 'fulfilled') attempt.value.release();
    }
  });

  it('serializes real two-process contention to exactly one winner', async () => {
    const root = setup();
    const lockPath = join(root, 'extraction.lock.sqlite');
    const workerPath = join(root, 'lock-worker.mjs');
    const moduleUrl = pathToFileURL(join(process.cwd(), 'apps/server/src/private/extractionProcessLock.ts')).href;
    writeFileSync(
      workerPath,
      `import { acquireExtractionProcessLock } from ${JSON.stringify(moduleUrl)};
const handle = acquireExtractionProcessLock(process.argv[2]);
await new Promise((resolve) => setTimeout(resolve, 700));
handle.release();
process.exit(0);
`,
      'utf8',
    );
    const run = (): Promise<number> =>
      new Promise((resolve) => {
        const child = spawn(process.execPath, ['--import', 'tsx', workerPath, lockPath], {
          cwd: process.cwd(),
          stdio: 'ignore',
          windowsHide: true,
        });
        child.once('exit', (code) => resolve(code ?? 1));
        child.once('error', () => resolve(1));
      });
    const exits = await Promise.all([run(), run()]);
    expect(exits.filter((code) => code === 0)).toHaveLength(1);
    expect(exits.filter((code) => code !== 0)).toHaveLength(1);
  }, 30_000);
});
