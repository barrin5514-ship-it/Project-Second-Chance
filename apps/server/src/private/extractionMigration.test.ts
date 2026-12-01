import { afterEach, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { migrateExtractionSchema, EXTRACTION_SCHEMA_VERSION } from './extractionMigration';

let db: Database.Database | undefined;
afterEach(() => { db?.close(); db = undefined; });

function baseDb(): Database.Database {
  const value = new Database(':memory:');
  value.pragma('foreign_keys = ON');
  value.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY);
    CREATE TABLE private_cases (id TEXT PRIMARY KEY);
    CREATE TABLE private_documents (id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES private_cases(id), owner_id TEXT NOT NULL REFERENCES users(id));
    CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);
    INSERT INTO users (id) VALUES ('usr_a');
    INSERT INTO private_cases (id) VALUES ('case_a');
    INSERT INTO private_documents (id, case_id, owner_id) VALUES ('doc_a', 'case_a', 'usr_a');
    INSERT INTO schema_migrations (version, applied_at) VALUES (1, 1);
  `);
  return value;
}

describe('extraction schema migration v2', () => {
  it('adds all extraction tables and records version 2', () => {
    db = baseDb();
    const first = migrateExtractionSchema(db, 1000);
    expect(first).toMatchObject({ from: 1, to: EXTRACTION_SCHEMA_VERSION });
    const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name);
    for (const name of [
      'private_extractions', 'private_extraction_reviews', 'private_manual_assertions',
      'private_manual_assertion_revisions',
      'private_extraction_processing', 'private_extraction_rate_windows', 'private_extraction_invalidation',
    ]) expect(tables).toContain(name);
    expect((db.prepare('SELECT MAX(version) AS v FROM schema_migrations').get() as { v: number }).v).toBe(EXTRACTION_SCHEMA_VERSION);
  });

  it('is idempotent, preserves existing base rows and indexes uniqueness', () => {
    db = baseDb();
    const one = migrateExtractionSchema(db, 1000);
    const two = migrateExtractionSchema(db, 2000);
    expect(one.to).toBe(EXTRACTION_SCHEMA_VERSION);
    expect(two).toMatchObject({ from: EXTRACTION_SCHEMA_VERSION, to: EXTRACTION_SCHEMA_VERSION, changed: false });
    expect((db.prepare('SELECT COUNT(*) AS n FROM private_documents').get() as { n: number }).n).toBe(1);
    expect(() => {
      db!.prepare(`INSERT INTO private_extractions
        (id, owner_id, case_id, document_id, extractor_version, status, retryable, payload, payload_version, document_sha256_binding, data_version, created_at, updated_at)
        VALUES ('ext_1','usr_a','case_a','doc_a','r4','ready',0,x'00',1,x'00',1,1,1)`).run();
      db!.prepare(`INSERT INTO private_extractions
        (id, owner_id, case_id, document_id, extractor_version, status, retryable, payload, payload_version, document_sha256_binding, data_version, created_at, updated_at)
        VALUES ('ext_2','usr_a','case_a','doc_a','r4','ready',0,x'00',1,x'00',1,1,1)`).run();
    }).toThrow(/UNIQUE/i);
  });

  it('creates the invalidation deadline column and fails closed on a v2 schema without it', () => {
    db = baseDb();
    migrateExtractionSchema(db, 1000);
    const columns = db.prepare("PRAGMA table_info('private_extraction_invalidation')").all() as Array<{ name: string; notnull: number }>;
    expect(columns.find((column) => column.name === 'expires_at')).toMatchObject({ notnull: 1 });
    db.exec('DROP TABLE private_extraction_invalidation');
    db.exec(`CREATE TABLE private_extraction_invalidation (
      owner_id TEXT NOT NULL, document_id TEXT NOT NULL, old_version TEXT NOT NULL,
      new_version TEXT NOT NULL, created_at INTEGER NOT NULL, acknowledged_at INTEGER,
      PRIMARY KEY (owner_id, document_id, old_version))`);
    expect(() => migrateExtractionSchema(db!, 2000)).toThrow(/mismatch/i);
  });

  it('forward-migrates a valid pre-P9 version-2 schema and preserves rows', () => {
    db = baseDb();
    migrateExtractionSchema(db, 1000);
    db.prepare(`INSERT INTO private_manual_assertions
      (id, owner_id, case_id, document_id, field_id, page, revision, confirmation_state, payload, payload_version, data_version, created_at, updated_at)
      VALUES ('man_preserved','usr_a','case_a','doc_a','document-type',1,1,'pending',x'00',1,1,1,1)`).run();
    db.prepare('DELETE FROM schema_migrations WHERE version = ?').run(EXTRACTION_SCHEMA_VERSION);
    db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (2, 1)').run();
    db.exec('DROP TABLE private_manual_assertion_revisions');
    const migrated = migrateExtractionSchema(db, 2000);
    expect(migrated).toMatchObject({ from: 2, to: EXTRACTION_SCHEMA_VERSION, changed: true });
    expect(
      db.prepare("SELECT 1 AS present FROM sqlite_master WHERE type='table' AND name='private_manual_assertion_revisions'").get(),
    ).toBeDefined();
    expect((db.prepare('SELECT COUNT(*) AS n FROM private_manual_assertions').get() as { n: number }).n).toBe(1);
  });

  it('fails closed when a database is ahead of this code or lacks the base migration table', () => {
    db = baseDb();
    db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(99, 1);
    expect(() => migrateExtractionSchema(db!, 3000)).toThrow(/schema|version|unsupported/i);
    const missing = new Database(':memory:');
    expect(() => migrateExtractionSchema(missing, 3000)).toThrow(/schema|migration|base/i);
    missing.close();
  });

  it('requires the version-1 base schema and never advances an empty migration table', () => {
    db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    db.exec(`
      CREATE TABLE users (id TEXT PRIMARY KEY);
      CREATE TABLE private_cases (id TEXT PRIMARY KEY);
      CREATE TABLE private_documents (id TEXT PRIMARY KEY, case_id TEXT NOT NULL, owner_id TEXT NOT NULL);
      CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);
    `);
    expect(() => migrateExtractionSchema(db!, 1000)).toThrow(/base/i);
    expect((db.prepare('SELECT COUNT(*) AS n FROM schema_migrations').get() as { n: number }).n).toBe(0);
  });

  it('cascades a deleted document row to its extraction and reviews', () => {
    db = baseDb();
    migrateExtractionSchema(db, 1000);
    db.prepare(`INSERT INTO private_extractions
      (id, owner_id, case_id, document_id, extractor_version, status, retryable, payload, payload_version, document_sha256_binding, data_version, created_at, updated_at)
      VALUES ('ext_cascade','usr_a','case_a','doc_a','r4','ready',0,x'00',1,x'00',2,1,1)`).run();
    db.prepare(`INSERT INTO private_extraction_reviews
      (id, extraction_id, owner_id, case_id, document_id, field_id, revision, state, payload, payload_version, created_at)
      VALUES ('rev_cascade','ext_cascade','usr_a','case_a','doc_a','f-1-0-11-document-type',2,'confirmed',x'00',1,1)`).run();
    db.prepare('DELETE FROM private_documents WHERE id = ?').run('doc_a');
    expect((db.prepare('SELECT COUNT(*) AS n FROM private_extractions').get() as { n: number }).n).toBe(0);
    expect((db.prepare('SELECT COUNT(*) AS n FROM private_extraction_reviews').get() as { n: number }).n).toBe(0);
  });

  it('fails closed when version 2 is recorded but the cascade-less schema remains', () => {
    db = baseDb();
    db.exec(`
      CREATE TABLE private_extractions (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, case_id TEXT NOT NULL, document_id TEXT NOT NULL);
      INSERT INTO schema_migrations (version, applied_at) VALUES (2, 1);
    `);
    expect(() => migrateExtractionSchema(db!, 4000)).toThrow(/mismatch/i);
  });
});
