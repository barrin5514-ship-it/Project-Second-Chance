import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { LegalSourceRepositoryError, createLegalSourceRepository } from './sourceRepository';
import type { SourceVersionInput } from './sourceRegistry';

const tempDirs: string[] = [];

function databasePath(): string {
  const dir = mkdtempSync(join(tmpdir(), 'psc-legal-'));
  tempDirs.push(dir);
  return join(dir, 'legal.sqlite3');
}

function checksum(content: string): string {
  return `sha256:${createHash('sha256').update(content, 'utf8').digest('hex')}`;
}

function source(overrides: Partial<SourceVersionInput> = {}): SourceVersionInput {
  const content = overrides.content ?? 'Synthetic source content. Employees may request a copy.';
  return {
    sourceId: 'syn-ga-source',
    sourceVersionId: 'syn-ga-source-v1',
    authority: 'Synthetic Georgia Authority',
    title: 'Synthetic source',
    officialUrl: 'https://example.invalid/ga/source',
    jurisdiction: 'GA',
    versionLabel: 'v1',
    retrievedAt: '2026-01-01T00:00:00.000Z',
    reviewedAt: '2026-01-02T00:00:00.000Z',
    reviewStatus: 'reviewed',
    effectiveFrom: '2026-01-01',
    effectiveTo: '2026-12-31',
    content,
    excerpt: overrides.excerpt ?? 'Synthetic source content.',
    checksum: checksum(content),
    synthetic: true,
    ...overrides,
  };
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('LegalSourceRepository', () => {
  it('persists, retrieves and orders synthetic versions deterministically', () => {
    const path = databasePath();
    const repo = createLegalSourceRepository(path);
    const newer = source({
      sourceVersionId: 'syn-ga-source-v2',
      versionLabel: 'v2',
      effectiveFrom: '2026-06-01',
      effectiveTo: null,
    });
    const ne = source({
      sourceId: 'syn-ne-source',
      sourceVersionId: 'syn-ne-source-v1',
      authority: 'Synthetic Nebraska Authority',
      officialUrl: 'https://example.invalid/ne/source',
      jurisdiction: 'NE',
      content: 'Synthetic Nebraska source content.',
      excerpt: 'Synthetic Nebraska source content.',
    });
    expect(repo.seed([source(), newer, ne])).toBe(3);
    expect(repo.all()).toHaveLength(3);
    expect(repo.findApplicable({ jurisdiction: 'GA', asOf: '2026-07-01' }).map((v) => v.sourceVersionId)).toEqual([
      'syn-ga-source-v2',
      'syn-ga-source-v1',
    ]);
    expect(repo.findApplicable({ jurisdiction: 'NE', asOf: '2026-07-01' }).map((v) => v.sourceVersionId)).toEqual([
      'syn-ne-source-v1',
    ]);
    expect(repo.getVersion('syn-ga-source-v1')?.checksum).toMatch(/^sha256:[a-f0-9]{64}$/);
    repo.close();
  });

  it('persists sources across close and reopen without changing checksums', () => {
    const path = databasePath();
    const first = createLegalSourceRepository(path);
    first.seed([source()]);
    first.close();
    const reopened = createLegalSourceRepository(path);
    expect(reopened.all()).toHaveLength(1);
    expect(reopened.getVersion('syn-ga-source-v1')?.synthetic).toBe(true);
    reopened.close();
  });

  it('rejects duplicate source versions and rolls back a new source in the failed transaction', () => {
    const path = databasePath();
    const repo = createLegalSourceRepository(path);
    repo.seed([source()]);
    expect(() => repo.seed([source()])).toThrow(LegalSourceRepositoryError);
    expect(repo.all()).toHaveLength(1);
    const duplicateVersionUnderNewSource = source({
      sourceId: 'syn-ga-other-source',
      authority: 'Synthetic Other Authority',
      officialUrl: 'https://example.invalid/ga/other',
      sourceVersionId: 'syn-ga-source-v1',
    });
    expect(() => repo.seed([duplicateVersionUnderNewSource])).toThrow(LegalSourceRepositoryError);
    const row = repo.db.prepare('SELECT source_id FROM legal_sources WHERE source_id = ?').get(
      'syn-ga-other-source',
    );
    expect(row).toBeUndefined();
    expect(repo.all()).toHaveLength(1);
    repo.close();
  });

  it('rejects non-synthetic sources and checksum-invalid sources before persistence', () => {
    const repo = createLegalSourceRepository(databasePath());
    expect(() => repo.seed([source({ synthetic: false })])).toThrow(LegalSourceRepositoryError);
    expect(() => repo.seed([source({ checksum: `sha256:${'0'.repeat(64)}` })])).toThrow();
    expect(repo.all()).toEqual([]);
    repo.close();
  });

  it('fails closed when persisted content no longer matches its checksum', () => {
    const repo = createLegalSourceRepository(databasePath());
    repo.seed([source()]);
    repo.db.prepare("UPDATE legal_source_versions SET content = 'altered persisted content' WHERE source_version_id = ?").run(
      'syn-ga-source-v1',
    );
    expect(() => repo.all()).toThrow(LegalSourceRepositoryError);
    expect(() => repo.findApplicable({ jurisdiction: 'GA', asOf: '2026-06-01' })).toThrow(
      LegalSourceRepositoryError,
    );
    repo.close();
  });

  it('rejects unsupported persisted schema versions before creating or changing legal state', () => {
    const path = databasePath();
    const pre = new Database(path);
    pre.exec('CREATE TABLE legal_schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL)');
    pre.prepare('INSERT INTO legal_schema_migrations (version, applied_at) VALUES (99, 1)').run();
    const journalBefore = pre.pragma('journal_mode', { simple: true });
    pre.close();
    expect(() => createLegalSourceRepository(path)).toThrow(LegalSourceRepositoryError);
    const after = new Database(path);
    expect(after.pragma('journal_mode', { simple: true })).toBe(journalBefore);
    expect(after.prepare('SELECT version FROM legal_schema_migrations').all()).toEqual([{ version: 99 }]);
    expect(
      after.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'legal_sources'").get(),
    ).toBeUndefined();
    after.close();
  });

  it('rejects non-synthetic persisted rows on every read path', () => {
    const repo = createLegalSourceRepository(databasePath());
    repo.seed([source()]);
    repo.db.prepare('UPDATE legal_sources SET synthetic = 0').run();
    expect(() => repo.all()).toThrow(LegalSourceRepositoryError);
    expect(() => repo.getVersion('syn-ga-source-v1')).toThrow(LegalSourceRepositoryError);
    expect(() => repo.findApplicable({ jurisdiction: 'GA', asOf: '2026-06-01' })).toThrow(
      LegalSourceRepositoryError,
    );
    repo.close();
  });

  it('rejects invalid queries and does not mutate unrelated schema', () => {
    const path = databasePath();
    const pre = new Database(path);
    pre.exec('CREATE TABLE unrelated_owner_table (id INTEGER PRIMARY KEY, value TEXT)');
    pre.prepare('INSERT INTO unrelated_owner_table (value) VALUES (?)').run('preserve-me');
    pre.close();
    const repo = createLegalSourceRepository(path);
    expect(repo.db.prepare('SELECT value FROM unrelated_owner_table').get()).toEqual({ value: 'preserve-me' });
    expect(() => repo.findApplicable({ jurisdiction: 'XX' as never, asOf: '2026-06-01' })).toThrow(
      LegalSourceRepositoryError,
    );
    expect(() => repo.findApplicable({ jurisdiction: 'GA', asOf: '2026-02-30' })).toThrow(
      LegalSourceRepositoryError,
    );
    repo.close();
  });
});
