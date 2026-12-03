import type Database from 'better-sqlite3';

export interface AccountLifecycle {
  readonly ownerId: string;
  readonly state: 'active' | 'recovery_pending' | 'deleting' | 'deleted';
  readonly generation: number;
  readonly deletionRequestId: string | null;
  readonly mode: 'recovery' | 'immediate' | null;
  readonly requestedAt: number | null;
  readonly recoverUntil: number | null;
  readonly permanentDeletionAt: number | null;
  readonly backupExpiresBy: number | null;
  readonly secretVerifier: string | null;
}

export interface BeginDeletionInput {
  readonly ownerId: string;
  readonly deletionRequestId: string;
  readonly mode: 'recovery' | 'immediate';
  readonly secretVerifier?: string | null;
}

interface LifecycleRow {
  owner_id: string;
  state: AccountLifecycle['state'];
  generation: number;
  deletion_request_id: string | null;
  mode: AccountLifecycle['mode'];
  requested_at: number | null;
  recover_until: number | null;
  permanent_deletion_at: number | null;
  backup_expires_by: number | null;
  secret_verifier: string | null;
}

const RECOVERY_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS account_lifecycle (
    owner_id TEXT PRIMARY KEY,
    state TEXT NOT NULL CHECK (state IN ('active','recovery_pending','deleting','deleted')),
    generation INTEGER NOT NULL CHECK (generation >= 0),
    deletion_request_id TEXT UNIQUE,
    mode TEXT CHECK (mode IN ('recovery','immediate')),
    requested_at INTEGER,
    recover_until INTEGER,
    permanent_deletion_at INTEGER,
    backup_expires_by INTEGER,
    secret_verifier TEXT
  );
`;

function toLifecycle(row: LifecycleRow): AccountLifecycle {
  return {
    ownerId: row.owner_id,
    state: row.state,
    generation: row.generation,
    deletionRequestId: row.deletion_request_id,
    mode: row.mode,
    requestedAt: row.requested_at,
    recoverUntil: row.recover_until,
    permanentDeletionAt: row.permanent_deletion_at,
    backupExpiresBy: row.backup_expires_by,
    secretVerifier: row.secret_verifier,
  };
}

export function createAccountLifecycleStore(db: Database.Database, now: () => number = Date.now) {
  db.exec(SCHEMA);
  const select = db.prepare('SELECT * FROM account_lifecycle WHERE owner_id = ?');
  const insertActive = db.prepare(
    'INSERT OR IGNORE INTO account_lifecycle (owner_id, state, generation) VALUES (?, \'active\', 0)',
  );
  const update = db.prepare(`
    UPDATE account_lifecycle
       SET state = ?, generation = generation + 1, deletion_request_id = ?, mode = ?,
           requested_at = ?, recover_until = ?, permanent_deletion_at = ?,
           backup_expires_by = ?, secret_verifier = ?
     WHERE owner_id = ? AND state = 'active'
  `);
  const markDeletedStmt = db.prepare(
    "UPDATE account_lifecycle SET state = 'deleted' WHERE owner_id = ? AND state IN ('deleting','deleted')",
  );
  const markRecoveredStmt = db.prepare(`
    UPDATE account_lifecycle
       SET state = 'active', generation = generation + 1,
           deletion_request_id = NULL, mode = NULL, requested_at = NULL,
           recover_until = NULL, permanent_deletion_at = NULL,
           backup_expires_by = NULL, secret_verifier = NULL
     WHERE owner_id = ? AND state = 'recovery_pending'
       AND recover_until IS NOT NULL AND recover_until > ?
  `);

  const get = (ownerId: string): AccountLifecycle => {
    insertActive.run(ownerId);
    const row = select.get(ownerId) as LifecycleRow | undefined;
    if (row === undefined) throw new Error('account-lifecycle-integrity');
    return toLifecycle(row);
  };

  const beginDeletion = (input: BeginDeletionInput): AccountLifecycle | null => {
    insertActive.run(input.ownerId);
    const current = get(input.ownerId);
    if (current.deletionRequestId !== null) {
      if (
        current.deletionRequestId === input.deletionRequestId &&
        current.mode === input.mode &&
        (input.mode === 'immediate' || current.secretVerifier === (input.secretVerifier ?? null))
      ) {
        return current;
      }
      return null;
    }
    if (current.state !== 'active') return null;
    const requestedAt = now();
    const isRecovery = input.mode === 'recovery';
    const recoverUntil = isRecovery ? requestedAt + RECOVERY_WINDOW_MS : null;
    const permanentDeletionAt = isRecovery ? recoverUntil : requestedAt;
    const backupExpiresBy = requestedAt + RECOVERY_WINDOW_MS;
    const state = isRecovery ? 'recovery_pending' : 'deleting';
    const changed = update.run(
      state,
      input.deletionRequestId,
      input.mode,
      requestedAt,
      recoverUntil,
      permanentDeletionAt,
      backupExpiresBy,
      isRecovery ? (input.secretVerifier ?? null) : null,
      input.ownerId,
    );
    if (changed.changes !== 1) return null;
    return get(input.ownerId);
  };

  const markDeleted = (ownerId: string): AccountLifecycle | null => {
    insertActive.run(ownerId);
    const current = get(ownerId);
    if (current.state === 'deleted') return current;
    if (current.state !== 'deleting') return null;
    markDeletedStmt.run(ownerId);
    return get(ownerId);
  };

  const markRecovered = (ownerId: string): AccountLifecycle | null => {
    insertActive.run(ownerId);
    const current = get(ownerId);
    if (current.state !== 'recovery_pending' || current.recoverUntil === null) return null;
    const changed = markRecoveredStmt.run(ownerId, now());
    if (changed.changes !== 1) return null;
    return get(ownerId);
  };

  return { get, beginDeletion, markDeleted, markRecovered };
}
