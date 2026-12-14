import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import {
  AccountExistsError,
  createAccountStore,
  type AccountStore,
} from './accountStore';

const tempDirs: string[] = [];
const stores: AccountStore[] = [];

function tempDb(): string {
  const dir = mkdtempSync(join(tmpdir(), 'psc-identity-store-'));
  tempDirs.push(dir);
  return join(dir, 'auth.sqlite');
}

function open(path = tempDb()): AccountStore {
  const store = createAccountStore(path);
  stores.push(store);
  return store;
}

afterEach(() => {
  for (const store of stores.splice(0)) {
    try {
      store.close();
    } catch {
      // already closed
    }
  }
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('provider identities and password_set', () => {
  it('marks password accounts as password_set and a Google account as passwordless', () => {
    const store = open();
    const password = store.create({ email: 'password@example.test', passwordHash: 'hash' });
    expect(password.passwordSet).toBe(true);

    const google = store.createWithIdentity({
      email: '  Person@Example.TEST ',
      passwordHash: 'unusable-random-hash',
      provider: 'google',
      subject: 'google-subject-1',
      emailAtLink: '  Person@Example.TEST ',
      now: 1_800_000_000_000,
    });
    expect(google.email).toBe('person@example.test');
    expect(google.passwordSet).toBe(false);

    const stored = store.findById(google.id);
    expect(stored?.passwordSet).toBe(false);
    const identity = store.findIdentity('google', 'google-subject-1');
    expect(identity).toEqual({
      provider: 'google',
      subject: 'google-subject-1',
      userId: google.id,
      emailAtLink: 'person@example.test',
      createdAt: 1_800_000_000_000,
    });
    expect(store.findIdentityByUser('google', google.id)).toEqual(identity);
    expect(store.findIdentity('google', 'missing')).toBeNull();
    expect(store.findIdentityByUser('google', password.id)).toBeNull();
  });

  it('refuses a duplicate email without linking and leaves no identity row', () => {
    const store = open();
    const password = store.create({ email: 'taken@example.test', passwordHash: 'hash' });
    expect(() =>
      store.createWithIdentity({
        email: ' TAKEN@example.test ',
        passwordHash: 'unusable-random-hash',
        provider: 'google',
        subject: 'google-subject-2',
        emailAtLink: 'taken@example.test',
      }),
    ).toThrow(AccountExistsError);
    expect(store.findIdentity('google', 'google-subject-2')).toBeNull();
    expect(store.findById(password.id)?.passwordSet).toBe(true);
  });

  it('is atomic when the identity already exists: no orphan account is created', () => {
    const store = open();
    const first = store.createWithIdentity({
      email: 'first@example.test',
      passwordHash: 'hash-1',
      provider: 'google',
      subject: 'same-subject',
      emailAtLink: 'first@example.test',
    });
    const before = (store.db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n;
    expect(() =>
      store.createWithIdentity({
        email: 'second@example.test',
        passwordHash: 'hash-2',
        provider: 'google',
        subject: 'same-subject',
        emailAtLink: 'second@example.test',
      }),
    ).toThrow(AccountExistsError);
    const after = (store.db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n;
    expect(after).toBe(before);
    expect(store.findById(first.id)?.email).toBe('first@example.test');
    expect(store.findByEmail('second@example.test')).toBeNull();
  });

  it('deletes the identity with the account (foreign-key cascade)', () => {
    const store = open();
    const google = store.createWithIdentity({
      email: 'delete@example.test',
      passwordHash: 'hash',
      provider: 'google',
      subject: 'delete-subject',
      emailAtLink: 'delete@example.test',
    });
    expect(store.deleteById(google.id)).toBe(true);
    expect(store.findIdentity('google', 'delete-subject')).toBeNull();
  });

  it('upgrades a pre-E1-S4 database additively and keeps existing accounts password_set', () => {
    const path = tempDb();
    const legacy = new Database(path);
    legacy.pragma('foreign_keys = ON');
    legacy.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        disabled_at INTEGER
      );
      INSERT INTO users (id, email, password_hash, created_at, disabled_at)
      VALUES ('usr_legacy', 'legacy@example.test', 'legacy-hash', 1000, NULL);
    `);
    legacy.close();

    const store = open(path);
    const columns = store.db.prepare("PRAGMA table_info('users')").all() as Array<{ name: string }>;
    expect(columns.map((column) => column.name)).toContain('password_set');
    expect((store.db.prepare("SELECT password_set FROM users WHERE id = 'usr_legacy'").get() as { password_set: number }).password_set).toBe(1);
    expect(store.findById('usr_legacy')?.passwordSet).toBe(true);

    const created = store.createWithIdentity({
      email: 'new-google@example.test',
      passwordHash: 'hash',
      provider: 'google',
      subject: 'new-subject',
      emailAtLink: 'new-google@example.test',
    });
    expect(created.passwordSet).toBe(false);
    expect(store.findIdentity('google', 'new-subject')?.userId).toBe(created.id);
  });
});
