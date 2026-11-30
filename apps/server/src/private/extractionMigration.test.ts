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
    CREATE TABLE private_documents (id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES private_cases(id));
    CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);
    INSERT INTO users (id) VALUES ('usr_a');
    INSERT INTO private_cases (id) VALUES ('case_a');
    INSERT INTO private_documents (id, case_id) VALUES ('doc_a', 'case_a');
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
      'private_extraction_processing', 'private_extraction_rate_windows', 'private_extraction_invalidation',
    ]) expect(tables).toContain(name);
    expect((db.prepare('SELECT MAX(version) AS v FROM schema_migrations').get() as { v: number }).v).toBe(2);
  });

  it('is idempotent, preserves existing base rows and indexes uniqueness', () => {
    db = baseDb();
    const one = migrateExtractionSchema(db, 1000);
    const two = migrateExtractionSchema(db, 2000);
    expect(one.to).toBe(2);
    expect(two).toMatchObject({ from: 2, to: 2, changed: false });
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

  it('fails closed when a database is ahead of this code or lacks the base migration table', () => {
    db = baseDb();
    db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(99, 1);
    expect(() => migrateExtractionSchema(db!, 3000)).toThrow(/schema|version|unsupported/i);
    const missing = new Database(':memory:');
    expect(() => migrateExtractionSchema(missing, 3000)).toThrow(/schema|migration|base/i);
    missing.close();
  });
});
