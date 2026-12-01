// CP-P7 single-process extraction lock tests (expected RED before implementation).
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
  it('creates a PID lock, refuses a concurrent holder, and releases for reacquisition', () => {
    const root = setup();
    const path = join(root, 'extraction.lock');
    const first = acquireExtractionProcessLock(path);
    expect(JSON.parse(readFileSync(path, 'utf8'))).toMatchObject({ pid: process.pid });
    expect(() => acquireExtractionProcessLock(path)).toThrow(ExtractionLockError);
    first.release();
    expect(() => acquireExtractionProcessLock(path)).not.toThrow();
    rmSync(path, { force: true });
  });

  it('replaces a stale lock whose process is no longer alive', () => {
    const root = setup();
    const path = join(root, 'extraction.lock');
    writeFileSync(path, JSON.stringify({ pid: 2_147_483_647, startedAt: 1 }), 'utf8');
    const handle = acquireExtractionProcessLock(path);
    expect(JSON.parse(readFileSync(path, 'utf8'))).toMatchObject({ pid: process.pid });
    handle.release();
  });

  it('fails closed on a malformed lock file rather than guessing ownership', () => {
    const root = setup();
    const path = join(root, 'extraction.lock');
    writeFileSync(path, '{broken', 'utf8');
    expect(() => acquireExtractionProcessLock(path)).toThrow(ExtractionLockError);
  });

  it('serializes stale-lock recovery so a live replacement cannot be unlinked', () => {
    const root = setup();
    const path = join(root, 'extraction.lock');
    writeFileSync(path, JSON.stringify({ pid: 2_147_483_647, startedAt: 1 }), 'utf8');
    // Another contender is already recovering (live recovery marker).
    writeFileSync(`${path}.recover`, JSON.stringify({ pid: process.pid }), 'utf8');
    expect(() => acquireExtractionProcessLock(path)).toThrow(/held/i);
    rmSync(`${path}.recover`, { force: true });
    const handle = acquireExtractionProcessLock(path);
    handle.release();
  });

  it('recovers a stale recovery marker left by a dead recoverer', () => {
    const root = setup();
    const path = join(root, 'extraction.lock');
    writeFileSync(path, JSON.stringify({ pid: 2_147_483_647, startedAt: 1 }), 'utf8');
    writeFileSync(`${path}.recover`, JSON.stringify({ pid: 2_147_483_647 }), 'utf8');
    const handle = acquireExtractionProcessLock(path);
    expect(JSON.parse(readFileSync(path, 'utf8'))).toMatchObject({ pid: process.pid });
    handle.release();
  });
});
