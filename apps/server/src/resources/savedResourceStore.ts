import type Database from 'better-sqlite3';

/** A saved reference to an approved authoritative-catalog resource. */
export interface SavedResourceRecord {
  readonly sourceId: string;
  readonly savedAt: number;
}

/**
 * Account-scoped persistence for saved catalog references. Owner ids and source
 * ids are supplied by the server; the router validates source ids against the
 * catalog before calling this store.
 */
export interface SavedResourceStore {
  /** Returns true when a new row was created; false when it already existed. */
  save(ownerId: string, sourceId: string, savedAt?: number): boolean;
  get(ownerId: string, sourceId: string): SavedResourceRecord | null;
  list(ownerId: string): SavedResourceRecord[];
  /** Returns true when a row was removed. */
  remove(ownerId: string, sourceId: string): boolean;
  /** Account-deletion hook: removes every row for exactly this owner. */
  purgeOwner(ownerId: string): void;
}

interface SavedRow {
  source_id: string;
  saved_at: number;
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS saved_legal_resources (
    owner_id TEXT NOT NULL,
    source_id TEXT NOT NULL,
    saved_at INTEGER NOT NULL,
    PRIMARY KEY (owner_id, source_id)
  );
  CREATE INDEX IF NOT EXISTS idx_saved_legal_resources_owner
    ON saved_legal_resources (owner_id, saved_at DESC, source_id ASC);
`;

export function createSavedResourceStore(db: Database.Database, now: () => number = Date.now): SavedResourceStore {
  db.exec(SCHEMA);
  const insert = db.prepare(
    'INSERT OR IGNORE INTO saved_legal_resources (owner_id, source_id, saved_at) VALUES (?, ?, ?)',
  );
  const selectOne = db.prepare(
    'SELECT source_id, saved_at FROM saved_legal_resources WHERE owner_id = ? AND source_id = ?',
  );
  const selectAll = db.prepare(
    `SELECT source_id, saved_at FROM saved_legal_resources
      WHERE owner_id = ?
      ORDER BY saved_at DESC, source_id ASC`,
  );
  const removeOne = db.prepare(
    'DELETE FROM saved_legal_resources WHERE owner_id = ? AND source_id = ?',
  );
  const removeOwner = db.prepare('DELETE FROM saved_legal_resources WHERE owner_id = ?');

  return {
    save(ownerId, sourceId, savedAt = now()) {
      return insert.run(ownerId, sourceId, savedAt).changes === 1;
    },
    get(ownerId, sourceId) {
      const row = selectOne.get(ownerId, sourceId) as SavedRow | undefined;
      return row === undefined ? null : { sourceId: row.source_id, savedAt: row.saved_at };
    },
    list(ownerId) {
      return (selectAll.all(ownerId) as SavedRow[]).map((row) => ({
        sourceId: row.source_id,
        savedAt: row.saved_at,
      }));
    },
    remove(ownerId, sourceId) {
      return removeOne.run(ownerId, sourceId).changes === 1;
    },
    purgeOwner(ownerId) {
      removeOwner.run(ownerId);
    },
  };
}
