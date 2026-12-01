import type Database from 'better-sqlite3';

export const EXTRACTION_SCHEMA_VERSION = 3;

const MANUAL_REVISIONS_TABLE = `CREATE TABLE IF NOT EXISTS private_manual_assertion_revisions (
  assertion_id TEXT NOT NULL REFERENCES private_manual_assertions(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL CHECK (revision >= 1),
  payload BLOB NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (assertion_id, revision)
);`;

const TABLES = `
-- Needed for the composite foreign keys below (contract §3.1).
CREATE UNIQUE INDEX IF NOT EXISTS private_documents_identity
  ON private_documents(id, case_id, owner_id);
CREATE TABLE IF NOT EXISTS private_extractions (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  case_id TEXT NOT NULL REFERENCES private_cases(id),
  document_id TEXT NOT NULL,
  extractor_version TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ready','partial','no-usable-text','failed','processing')),
  retryable INTEGER NOT NULL DEFAULT 0 CHECK (retryable IN (0,1)),
  payload BLOB,
  payload_version INTEGER NOT NULL DEFAULT 1 CHECK (payload_version >= 1),
  document_sha256_binding BLOB,
  data_version INTEGER NOT NULL DEFAULT 1 CHECK (data_version >= 1),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (document_id, extractor_version),
  FOREIGN KEY (document_id, case_id, owner_id)
    REFERENCES private_documents(id, case_id, owner_id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS private_extraction_reviews (
  id TEXT PRIMARY KEY,
  extraction_id TEXT NOT NULL REFERENCES private_extractions(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id),
  case_id TEXT NOT NULL REFERENCES private_cases(id),
  document_id TEXT NOT NULL,
  field_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision >= 1),
  state TEXT NOT NULL CHECK (state IN ('confirmed','corrected','unknown','reverted')),
  payload BLOB NOT NULL,
  payload_version INTEGER NOT NULL DEFAULT 1 CHECK (payload_version >= 1),
  created_at INTEGER NOT NULL,
  UNIQUE (extraction_id, field_id, revision),
  FOREIGN KEY (document_id, case_id, owner_id)
    REFERENCES private_documents(id, case_id, owner_id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS private_manual_assertions (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  case_id TEXT NOT NULL REFERENCES private_cases(id),
  document_id TEXT NOT NULL REFERENCES private_documents(id),
  field_id TEXT NOT NULL,
  page INTEGER NOT NULL CHECK (page >= 1 AND page <= 50),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  confirmation_state TEXT NOT NULL CHECK (confirmation_state IN ('pending','confirmed','revoked')),
  payload BLOB NOT NULL,
  payload_version INTEGER NOT NULL DEFAULT 1 CHECK (payload_version >= 1),
  data_version INTEGER NOT NULL DEFAULT 1 CHECK (data_version >= 1),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
${MANUAL_REVISIONS_TABLE}
CREATE TABLE IF NOT EXISTS private_extraction_processing (
  attempt_id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  document_id TEXT NOT NULL REFERENCES private_documents(id),
  started_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS private_extraction_rate_windows (
  owner_id TEXT NOT NULL REFERENCES users(id),
  scope TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  used INTEGER NOT NULL CHECK (used >= 0),
  PRIMARY KEY (owner_id, scope, window_start)
);
CREATE TABLE IF NOT EXISTS private_extraction_reservations (
  attempt_id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  scope TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  started INTEGER NOT NULL CHECK (started IN (0,1))
);
CREATE TABLE IF NOT EXISTS private_extraction_invalidation (
  owner_id TEXT NOT NULL REFERENCES users(id),
  document_id TEXT NOT NULL REFERENCES private_documents(id),
  old_version TEXT NOT NULL,
  new_version TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  acknowledged_at INTEGER,
  PRIMARY KEY (owner_id, document_id, old_version)
);
CREATE INDEX IF NOT EXISTS private_extractions_document ON private_extractions(document_id, extractor_version);
CREATE INDEX IF NOT EXISTS private_reviews_extraction ON private_extraction_reviews(extraction_id, field_id, revision);
CREATE INDEX IF NOT EXISTS private_manual_document ON private_manual_assertions(document_id, confirmation_state);
CREATE INDEX IF NOT EXISTS private_invalidation_document ON private_extraction_invalidation(owner_id, document_id);
`;

function hasTable(db: Database.Database, name: string): boolean {
  return db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(name) !== undefined;
}

export function migrateExtractionSchema(
  db: Database.Database,
  now = Date.now(),
): { from: number; to: number; changed: boolean } {
  if (!hasTable(db, 'schema_migrations')) {
    throw new Error('extraction-migration-base-missing');
  }
  const current = (db.prepare('SELECT MAX(version) AS v FROM schema_migrations').get() as { v: number | null }).v ?? 0;
  if (current > EXTRACTION_SCHEMA_VERSION) throw new Error('extraction-migration-version-unsupported');
  // Contract §3.1: version 1 must already exist; an empty migration table is not
  // a base schema and must never be advanced past it.
  if (current < 1) throw new Error('extraction-migration-base-missing');
  if (current >= EXTRACTION_SCHEMA_VERSION) {
    verifyExtractionSchema(db);
    return { from: current, to: current, changed: false };
  }
  // CP-P9 forward migration from a previously valid version-2 database: add the
  // encrypted manual-assertion revision table transactionally and preserve all
  // existing rows. (Version-2 databases created by this code already include it.)
  if (current === 2) {
    const applyV3 = db.transaction(() => {
      db.exec(MANUAL_REVISIONS_TABLE);
      db.prepare('INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (?, ?)')
        .run(EXTRACTION_SCHEMA_VERSION, now);
    });
    applyV3();
    verifyExtractionSchema(db);
    return { from: 2, to: EXTRACTION_SCHEMA_VERSION, changed: true };
  }
  for (const table of ['users', 'private_cases', 'private_documents']) {
    if (!hasTable(db, table)) throw new Error('extraction-migration-base-missing');
  }
  const apply = db.transaction(() => {
    db.exec(TABLES);
    db.prepare('INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (?, ?)')
      .run(EXTRACTION_SCHEMA_VERSION, now);
  });
  apply();
  verifyExtractionSchema(db);
  return { from: current, to: EXTRACTION_SCHEMA_VERSION, changed: true };
}

/**
 * A database that recorded version 2 with an older, cascade-less definition is
 * not silently accepted: it fails closed and must be recreated. This guard was
 * added before any real data existed (synthetic-only checkpoints).
 */
function verifyExtractionSchema(db: Database.Database): void {
  const index = db
    .prepare(
      "SELECT 1 AS present FROM sqlite_master WHERE type = 'index' AND name = 'private_documents_identity'",
    )
    .get();
  const reservations = db
    .prepare(
      "SELECT 1 AS present FROM sqlite_master WHERE type = 'table' AND name = 'private_extraction_reservations'",
    )
    .get();
  const manualRevisions = db
    .prepare(
      "SELECT 1 AS present FROM sqlite_master WHERE type = 'table' AND name = 'private_manual_assertion_revisions'",
    )
    .get();
  const foreignKeys = db
    .prepare("PRAGMA foreign_key_list('private_extractions')")
    .all() as Array<{ table?: string; from?: string; on_delete?: string }>;
  const invalidationColumns = db
    .prepare("PRAGMA table_info('private_extraction_invalidation')")
    .all() as Array<{ name?: string; notnull?: number }>;
  const expiresAt =
    invalidationColumns.some((column) => column.name === 'expires_at' && column.notnull === 1);
  const cascades =
    index !== undefined &&
    reservations !== undefined &&
    manualRevisions !== undefined &&
    expiresAt &&
    foreignKeys.some(
      (key) =>
        key.table === 'private_documents' &&
        key.from === 'document_id' &&
        key.on_delete === 'CASCADE',
    );
  if (!cascades) throw new Error('extraction-migration-schema-mismatch');
}
