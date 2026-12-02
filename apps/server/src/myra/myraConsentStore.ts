import type Database from 'better-sqlite3';

/** Per-account, revocable consent for Myra's local document-guidance context. */
export interface MyraConsentStore {
  isGranted(ownerId: string): boolean;
  grant(ownerId: string): void;
  revoke(ownerId: string): void;
}

export function createMyraConsentStore(db: Database.Database, now: () => number = Date.now): MyraConsentStore {
  db.exec(`
    CREATE TABLE IF NOT EXISTS myra_document_guidance_consent (
      owner_id TEXT PRIMARY KEY,
      granted_at INTEGER NOT NULL
    );
  `);
  const isGranted = db.prepare('SELECT 1 AS granted FROM myra_document_guidance_consent WHERE owner_id = ?');
  const grant = db.prepare(
    'INSERT INTO myra_document_guidance_consent (owner_id, granted_at) VALUES (?, ?) ON CONFLICT(owner_id) DO UPDATE SET granted_at = excluded.granted_at',
  );
  const revoke = db.prepare('DELETE FROM myra_document_guidance_consent WHERE owner_id = ?');
  return {
    isGranted(ownerId) {
      return isGranted.get(ownerId) !== undefined;
    },
    grant(ownerId) {
      grant.run(ownerId, now());
    },
    revoke(ownerId) {
      revoke.run(ownerId);
    },
  };
}
