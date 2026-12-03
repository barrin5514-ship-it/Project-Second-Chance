import { createHmac, randomBytes } from 'node:crypto';
import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  writeFileSync,
  chmodSync,
} from 'node:fs';
import { join } from 'node:path';
import type Database from 'better-sqlite3';

const KEY_BYTES = 32;
const KEY_FILE = 'deletion-ledger-key.json';
const TOKEN_DOMAIN = 'psc-deletion-ledger-v1\0';
const TOKEN_PATTERN = /^[a-f0-9]{64}$/;

export interface DeletionLedgerRecord {
  readonly state: 'recovery_pending' | 'deleting' | 'deleted' | 'active';
  readonly generation: number;
  readonly requestedAt: number | null;
  readonly recoverUntil: number | null;
  readonly permanentDeletionAt: number | null;
  readonly backupExpiresBy: number | null;
  readonly updatedAt: number;
  readonly failureClass?: string | null;
}

interface LedgerEventRow {
  id: number;
  token: string;
  state: string;
  generation: number;
  requested_at: number | null;
  recover_until: number | null;
  permanent_deletion_at: number | null;
  backup_expires_by: number | null;
  updated_at: number;
  failure_class: string | null;
}

function parseKeyFile(raw: string): Buffer {
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) throw new Error('invalid');
    const file = value as { version?: unknown; key?: unknown };
    if (file.version !== 1 || typeof file.key !== 'string') throw new Error('invalid');
    const key = Buffer.from(file.key, 'base64');
    if (key.length !== KEY_BYTES) throw new Error('invalid');
    return key;
  } catch {
    throw new Error('deletion-ledger-key-invalid');
  }
}

/** Loads the separate ledger HMAC key, or creates it with owner-only permissions. */
export function loadOrCreateLedgerKey(keyDir: string, options: { allowCreate?: boolean } = {}): Buffer {
  const path = join(keyDir, KEY_FILE);
  if (existsSync(path)) {
    return parseKeyFile(readFileSync(path, 'utf8'));
  }
  if (options.allowCreate !== true) throw new Error('deletion-ledger-key-missing');
  mkdirSync(keyDir, { recursive: true, mode: 0o700 });
  const key = randomBytes(KEY_BYTES);
  const temporary = `${path}.${process.pid}.tmp`;
  const fd = openSync(temporary, 'wx', 0o600);
  try {
    writeFileSync(fd, JSON.stringify({ version: 1, key: key.toString('base64') }));
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  chmodSync(temporary, 0o600);
  writeFileSync(path, readFileSync(temporary));
  chmodSync(path, 0o600);
  return key;
}

export function ledgerToken(key: Buffer, ownerId: string): string {
  if (key.length !== KEY_BYTES) throw new Error('deletion-ledger-key-invalid');
  if (ownerId.length === 0) throw new Error('deletion-ledger-owner-invalid');
  return createHmac('sha256', key).update(TOKEN_DOMAIN).update(ownerId).digest('hex');
}

export function createDeletionLedger(db: Database.Database, key: Buffer) {
  if (key.length !== KEY_BYTES) throw new Error('deletion-ledger-key-invalid');
  db.exec(`
    CREATE TABLE IF NOT EXISTS deletion_ledger_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token TEXT NOT NULL,
      state TEXT NOT NULL CHECK (state IN ('recovery_pending','deleting','deleted','active')),
      generation INTEGER NOT NULL,
      requested_at INTEGER,
      recover_until INTEGER,
      permanent_deletion_at INTEGER,
      backup_expires_by INTEGER,
      updated_at INTEGER NOT NULL,
      failure_class TEXT,
      CHECK (length(token) = 64 AND token GLOB '[0-9a-f]*')
    );
    CREATE INDEX IF NOT EXISTS deletion_ledger_events_token ON deletion_ledger_events(token, id DESC);
  `);
  const insert = db.prepare(`
    INSERT INTO deletion_ledger_events
      (token, state, generation, requested_at, recover_until, permanent_deletion_at,
       backup_expires_by, updated_at, failure_class)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const latestStmt = db.prepare(
    'SELECT * FROM deletion_ledger_events WHERE token = ? ORDER BY id DESC LIMIT 1',
  );
  const latestForOwnerStmt = latestStmt;

  const record = (
    ownerId: string,
    event: DeletionLedgerRecord,
  ): { readonly token: string } => {
    const token = ledgerToken(key, ownerId);
    if (!TOKEN_PATTERN.test(token)) throw new Error('deletion-ledger-token-invalid');
    if (!Number.isSafeInteger(event.generation) || event.generation < 0) {
      throw new Error('deletion-ledger-generation-invalid');
    }
    if (!Number.isSafeInteger(event.updatedAt) || event.updatedAt < 0) {
      throw new Error('deletion-ledger-time-invalid');
    }
    insert.run(
      token,
      event.state,
      event.generation,
      event.requestedAt,
      event.recoverUntil,
      event.permanentDeletionAt,
      event.backupExpiresBy,
      event.updatedAt,
      event.failureClass ?? null,
    );
    return { token };
  };

  const toRecord = (row: LedgerEventRow) => ({
    state: row.state,
    generation: row.generation,
    requestedAt: row.requested_at,
    recoverUntil: row.recover_until,
    permanentDeletionAt: row.permanent_deletion_at,
    backupExpiresBy: row.backup_expires_by,
    updatedAt: row.updated_at,
    failureClass: row.failure_class,
  });

  return {
    record,
    latest(ownerId: string) {
      const row = latestForOwnerStmt.get(ledgerToken(key, ownerId)) as LedgerEventRow | undefined;
      return row === undefined ? null : { token: row.token, ...toRecord(row) };
    },
    latestByToken(token: string) {
      if (!TOKEN_PATTERN.test(token)) return null;
      const row = latestStmt.get(token) as LedgerEventRow | undefined;
      return row === undefined ? null : { token: row.token, ...toRecord(row) };
    },
  };
}
