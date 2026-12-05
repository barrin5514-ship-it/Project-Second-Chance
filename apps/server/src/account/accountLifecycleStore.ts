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
  readonly revocationCompletedAt: number | null;
}

export interface BeginDeletionInput {
  readonly ownerId: string;
  readonly deletionRequestId: string;
  readonly mode: 'recovery' | 'immediate';
  readonly secretVerifier?: string | null;
}

export interface RecoveryExpectation {
  readonly generation: number;
  readonly deletionRequestId: string;
  readonly secretVerifier: string;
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
  revocation_completed_at: number | null;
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
    secret_verifier TEXT,
    revocation_completed_at INTEGER,
    last_purge_attempt_at INTEGER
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
    revocationCompletedAt: row.revocation_completed_at,
  };
}

export function createAccountLifecycleStore(db: Database.Database, now: () => number = Date.now) {
  db.exec(SCHEMA);
  const columns = db.prepare("PRAGMA table_info('account_lifecycle')").all() as Array<{ name: string }>;
  if (!columns.some((column) => column.name === 'revocation_completed_at')) {
    db.exec('ALTER TABLE account_lifecycle ADD COLUMN revocation_completed_at INTEGER');
  }
  if (!columns.some((column) => column.name === 'last_purge_attempt_at')) {
    db.exec('ALTER TABLE account_lifecycle ADD COLUMN last_purge_attempt_at INTEGER');
  }
  const select = db.prepare('SELECT * FROM account_lifecycle WHERE owner_id = ?');
  const insertActive = db.prepare(
    "INSERT OR IGNORE INTO account_lifecycle (owner_id, state, generation) VALUES (?, 'active', 0)",
  );
  const update = db.prepare(`
    UPDATE account_lifecycle
       SET state = ?, generation = generation + 1, deletion_request_id = ?, mode = ?,
           requested_at = ?, recover_until = ?, permanent_deletion_at = ?,
           backup_expires_by = ?, secret_verifier = ?, revocation_completed_at = NULL
     WHERE owner_id = ? AND state = 'active'
  `);
  const revocationComplete = db.prepare(`
    UPDATE account_lifecycle
       SET revocation_completed_at = ?
     WHERE owner_id = ? AND state = 'recovery_pending'
       AND revocation_completed_at IS NULL
  `);
  const markDeletedStmt = db.prepare(
    `UPDATE account_lifecycle
        SET state = 'deleted', secret_verifier = NULL, revocation_completed_at = NULL,
            last_purge_attempt_at = NULL
      WHERE owner_id = ? AND state IN ('deleting','deleted')`,
  );
  const beginExpiredPurgeStmt = db.prepare(`
    UPDATE account_lifecycle
       SET state = 'deleting', permanent_deletion_at = ?
     WHERE owner_id = ? AND state = 'recovery_pending'
       AND recover_until IS NOT NULL AND recover_until <= ?
  `);
  const purgeWorkStmt = db.prepare(`
    SELECT * FROM account_lifecycle
     WHERE state = 'deleting'
        OR (state = 'recovery_pending' AND recover_until IS NOT NULL AND recover_until <= ?)
     ORDER BY COALESCE(last_purge_attempt_at, 0) ASC, requested_at ASC, owner_id ASC
     LIMIT ?
  `);
  const recordPurgeAttemptStmt = db.prepare(`
    UPDATE account_lifecycle SET last_purge_attempt_at = ?
     WHERE owner_id = ? AND (state = 'deleting' OR state = 'recovery_pending')
  `);
  const scrubDeletedCredentials = db.prepare(`
    UPDATE account_lifecycle
       SET secret_verifier = NULL, revocation_completed_at = NULL, last_purge_attempt_at = NULL
     WHERE state = 'deleted'
       AND (secret_verifier IS NOT NULL OR revocation_completed_at IS NOT NULL OR last_purge_attempt_at IS NOT NULL)
  `);
  const markRecoveredStmt = db.prepare(`
    UPDATE account_lifecycle
       SET state = 'active', generation = generation + 1,
           deletion_request_id = NULL, mode = NULL, requested_at = NULL,
           recover_until = NULL, permanent_deletion_at = NULL,
           backup_expires_by = NULL, secret_verifier = NULL,
           revocation_completed_at = NULL
     WHERE owner_id = ? AND state = 'recovery_pending'
       AND generation = ? AND deletion_request_id = ? AND secret_verifier = ?
       AND recover_until IS NOT NULL AND recover_until > ?
       AND revocation_completed_at IS NOT NULL
  `);

  // Clean credential material from tombstones created before this correction.
  scrubDeletedCredentials.run();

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
    // Only the superseded recovery model carried a backup-retention window.
    // Immediate deletion accepts no backup retention, so recording a 30-day
    // expiry here would assert a guarantee the system cannot keep.
    const backupExpiresBy = isRecovery ? requestedAt + RECOVERY_WINDOW_MS : null;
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

  /** Records that all sessions/permissions were successfully revoked. Idempotent. */
  const markRevocationComplete = (ownerId: string): AccountLifecycle | null => {
    insertActive.run(ownerId);
    const changed = revocationComplete.run(now(), ownerId);
    if (changed.changes === 1) return get(ownerId);
    const current = get(ownerId);
    return current.state === 'recovery_pending' && current.revocationCompletedAt !== null
      ? current
      : null;
  };

  const markDeleted = (ownerId: string): AccountLifecycle | null => {
    insertActive.run(ownerId);
    const current = get(ownerId);
    if (current.state !== 'deleting' && current.state !== 'deleted') return null;
    markDeletedStmt.run(ownerId);
    return get(ownerId);
  };

  const listPurgeWork = (at: number = now(), limit = 100): AccountLifecycle[] => {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000) throw new Error('account-lifecycle-invalid-limit');
    const rows = purgeWorkStmt.all(at, limit) as LifecycleRow[];
    return rows.map(toLifecycle);
  };

  const beginExpiredPurge = (ownerId: string, at: number = now()): AccountLifecycle | null => {
    insertActive.run(ownerId);
    const changed = beginExpiredPurgeStmt.run(at, ownerId, at);
    return changed.changes === 1 ? get(ownerId) : null;
  };

  /** Rotates retry work so persistently failing rows cannot starve others. */
  const recordPurgeAttempt = (ownerId: string, at: number = now()): void => {
    recordPurgeAttemptStmt.run(at, ownerId);
  };

  /**
   * Completion is bound to the exact verified lifecycle generation, deletion
   * request and secret verifier, and is impossible until revocation completed.
   */
  const markRecovered = (ownerId: string, expected: RecoveryExpectation): AccountLifecycle | null => {
    insertActive.run(ownerId);
    const changed = markRecoveredStmt.run(
      ownerId,
      expected.generation,
      expected.deletionRequestId,
      expected.secretVerifier,
      now(),
    );
    return changed.changes === 1 ? get(ownerId) : null;
  };

  return {
    get,
    beginDeletion,
    markRevocationComplete,
    markDeleted,
    markRecovered,
    listPurgeWork,
    beginExpiredPurge,
    recordPurgeAttempt,
  };
}
