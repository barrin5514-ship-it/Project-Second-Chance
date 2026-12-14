import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import Database from 'better-sqlite3';

export interface Account {
  readonly id: string;
  readonly email: string;
  readonly passwordHash: string;
  /** False for an account created through an identity provider (no password). */
  readonly passwordSet: boolean;
  readonly createdAt: number;
  readonly disabledAt: number | null;
}

export interface AccountIdentity {
  readonly provider: string;
  readonly subject: string;
  readonly userId: string;
  readonly emailAtLink: string;
  readonly createdAt: number;
}

export class AccountExistsError extends Error {
  constructor() {
    super('account already exists');
    this.name = 'AccountExistsError';
  }
}

export interface AccountStore {
  readonly db: Database.Database;
  create(input: { email: string; passwordHash: string; now?: number }): Account;
  /**
   * Creates an account with no usable password and its provider identity in
   * one transaction. Either both rows exist afterwards or neither does.
   */
  createWithIdentity(input: {
    email: string;
    passwordHash: string;
    provider: string;
    subject: string;
    emailAtLink: string;
    now?: number;
  }): Account;
  findByEmail(email: string): Account | null;
  findById(id: string): Account | null;
  findIdentity(provider: string, subject: string): AccountIdentity | null;
  findIdentityByUser(provider: string, userId: string): AccountIdentity | null;
  updatePasswordHash(id: string, passwordHash: string): boolean;
  deleteById(id: string): boolean;
  enable(id: string): boolean;
  disable(id: string, now?: number): boolean;
  close(): void;
}

interface AccountRow {
  id: string;
  email: string;
  password_hash: string;
  password_set: number;
  created_at: number;
  disabled_at: number | null;
}

interface IdentityRow {
  provider: string;
  subject: string;
  user_id: string;
  email_at_link: string;
  created_at: number;
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    password_set INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    disabled_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS account_identities (
    provider TEXT NOT NULL,
    subject TEXT NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email_at_link TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (provider, subject)
  );
  CREATE INDEX IF NOT EXISTS account_identities_user
    ON account_identities(user_id);
`;

function isUniqueConstraint(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { code?: unknown }).code === 'string' &&
    (error as { code: string }).code.startsWith('SQLITE_CONSTRAINT')
  );
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function createAccountStore(path: string): AccountStore {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });

  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  // Additive migration for databases created before E1-S4. Existing accounts
  // always had a password, so the default of 1 is their correct state.
  const userColumns = db.prepare("PRAGMA table_info('users')").all() as Array<{ name: string }>;
  if (!userColumns.some((column) => column.name === 'password_set')) {
    db.exec('ALTER TABLE users ADD COLUMN password_set INTEGER NOT NULL DEFAULT 1');
  }

  const insert = db.prepare(
    'INSERT INTO users (id, email, password_hash, password_set, created_at, disabled_at) VALUES (?, ?, ?, ?, ?, NULL)',
  );
  const insertIdentity = db.prepare(
    'INSERT INTO account_identities (provider, subject, user_id, email_at_link, created_at) VALUES (?, ?, ?, ?, ?)',
  );
  const byEmail = db.prepare('SELECT * FROM users WHERE email = ?');
  const byId = db.prepare('SELECT * FROM users WHERE id = ?');
  const identityBySubject = db.prepare(
    'SELECT * FROM account_identities WHERE provider = ? AND subject = ?',
  );
  const identityByUser = db.prepare(
    'SELECT * FROM account_identities WHERE provider = ? AND user_id = ?',
  );
  const updateHash = db.prepare('UPDATE users SET password_hash = ? WHERE id = ?');
  const deleteUser = db.prepare('DELETE FROM users WHERE id = ?');
  const disableStmt = db.prepare('UPDATE users SET disabled_at = ? WHERE id = ?');
  const enableStmt = db.prepare('UPDATE users SET disabled_at = NULL WHERE id = ?');

  function toAccount(row: AccountRow | undefined): Account | null {
    if (row === undefined) return null;
    return {
      id: row.id,
      email: row.email,
      passwordHash: row.password_hash,
      passwordSet: row.password_set === 1,
      createdAt: row.created_at,
      disabledAt: row.disabled_at,
    };
  }

  function toIdentity(row: IdentityRow | undefined): AccountIdentity | null {
    if (row === undefined) return null;
    return {
      provider: row.provider,
      subject: row.subject,
      userId: row.user_id,
      emailAtLink: row.email_at_link,
      createdAt: row.created_at,
    };
  }

  const createWithIdentity = db.transaction(
    (input: {
      email: string;
      passwordHash: string;
      provider: string;
      subject: string;
      emailAtLink: string;
      now?: number;
    }): Account => {
      const normalized = normalizeEmail(input.email);
      const id = `usr_${randomBytes(16).toString('base64url')}`;
      const now = input.now ?? Date.now();
      try {
        insert.run(id, normalized, input.passwordHash, 0, now);
      } catch (error) {
        if (isUniqueConstraint(error)) throw new AccountExistsError();
        throw error;
      }
      try {
        insertIdentity.run(input.provider, input.subject, id, normalizeEmail(input.emailAtLink), now);
      } catch (error) {
        // This transaction rolls back the freshly inserted user row too.
        if (isUniqueConstraint(error)) throw new AccountExistsError();
        throw error;
      }
      return {
        id,
        email: normalized,
        passwordHash: input.passwordHash,
        passwordSet: false,
        createdAt: now,
        disabledAt: null,
      };
    },
  );

  return {
    db,

    create({ email, passwordHash, now = Date.now() }) {
      const normalized = normalizeEmail(email);
      const id = `usr_${randomBytes(16).toString('base64url')}`;
      try {
        insert.run(id, normalized, passwordHash, 1, now);
      } catch (error) {
        if (isUniqueConstraint(error)) throw new AccountExistsError();
        throw error;
      }
      return { id, email: normalized, passwordHash, passwordSet: true, createdAt: now, disabledAt: null };
    },

    createWithIdentity,

    findIdentity(provider, subject) {
      return toIdentity(
        identityBySubject.get(provider, subject) as IdentityRow | undefined,
      );
    },

    findIdentityByUser(provider, userId) {
      return toIdentity(
        identityByUser.get(provider, userId) as IdentityRow | undefined,
      );
    },

    findByEmail(email) {
      return toAccount(byEmail.get(normalizeEmail(email)) as AccountRow | undefined);
    },

    findById(id) {
      return toAccount(byId.get(id) as AccountRow | undefined);
    },

    updatePasswordHash(id, passwordHash) {
      return updateHash.run(passwordHash, id).changes > 0;
    },

    deleteById(id) {
      return deleteUser.run(id).changes > 0;
    },

    disable(id, now = Date.now()) {
      return disableStmt.run(now, id).changes > 0;
    },

    enable(id) {
      return enableStmt.run(id).changes > 0;
    },

    close() {
      db.close();
    },
  };
}
