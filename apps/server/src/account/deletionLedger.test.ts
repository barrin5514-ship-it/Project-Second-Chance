import { describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createDeletionLedger,
  ledgerToken,
  loadOrCreateLedgerKey,
} from './deletionLedger';

const OWNER = 'usr_synthetic_ledger';
const KEY = Buffer.alloc(32, 7);

function ledger() {
  const db = new Database(':memory:');
  return { db, ledger: createDeletionLedger(db, KEY) };
}

describe('deletion ledger and key custody', () => {
  it('stores only a keyed pseudonymous token and never the raw account identifier', () => {
    const { db, ledger: store } = ledger();
    store.record(OWNER, {
      state: 'recovery_pending',
      generation: 1,
      requestedAt: 1,
      recoverUntil: 2,
      permanentDeletionAt: 2,
      backupExpiresBy: 2,
      updatedAt: 1,
    });
    const rows = db.prepare('SELECT * FROM deletion_ledger_events').all() as Array<Record<string, unknown>>;
    expect(rows).toHaveLength(1);
    expect(rows[0]!['token']).toBe(ledgerToken(KEY, OWNER));
    expect(JSON.stringify(rows)).not.toContain(OWNER);
    expect(store.latest(OWNER)?.state).toBe('recovery_pending');
  });

  it('appends events and returns the latest state without deleting prior evidence', () => {
    const { db, ledger: store } = ledger();
    store.record(OWNER, { state: 'recovery_pending', generation: 1, requestedAt: 1, recoverUntil: 2, permanentDeletionAt: 2, backupExpiresBy: 2, updatedAt: 1 });
    store.record(OWNER, { state: 'deleting', generation: 1, requestedAt: 1, recoverUntil: 2, permanentDeletionAt: 2, backupExpiresBy: 2, updatedAt: 3 });
    store.record(OWNER, { state: 'deleted', generation: 1, requestedAt: null, recoverUntil: null, permanentDeletionAt: null, backupExpiresBy: null, updatedAt: 4 });
    const count = db.prepare('SELECT COUNT(*) AS n FROM deletion_ledger_events').get() as { n: number };
    expect(count.n).toBe(3);
    expect(store.latest(OWNER)).toMatchObject({ state: 'deleted', updatedAt: 4 });
    expect(store.latestByToken(ledgerToken(KEY, OWNER))?.state).toBe('deleted');
  });

  it('fails closed for malformed tokens, invalid records and missing keys', () => {
    const { ledger: store } = ledger();
    expect(store.latestByToken('not-a-token')).toBeNull();
    expect(() => store.record(OWNER, { state: 'deleted', generation: -1, requestedAt: null, recoverUntil: null, permanentDeletionAt: null, backupExpiresBy: null, updatedAt: 1 })).toThrow('deletion-ledger-generation-invalid');
    const dir = mkdtempSync(join(tmpdir(), 'psc-ledger-key-'));
    try {
      expect(() => loadOrCreateLedgerKey(dir, { allowCreate: false })).toThrow('deletion-ledger-key-missing');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('creates a 32-byte owner-only key file and reloads it deterministically', () => {
    const dir = mkdtempSync(join(tmpdir(), 'psc-ledger-key-'));
    try {
      const created = loadOrCreateLedgerKey(dir, { allowCreate: true });
      expect(created).toHaveLength(32);
      if (process.platform !== 'win32') {
        expect(statSync(join(dir, 'deletion-ledger-key.json')).mode & 0o777).toBe(0o600);
      }
      expect(loadOrCreateLedgerKey(dir).equals(created)).toBe(true);
      expect(ledgerToken(created, OWNER)).not.toBe(ledgerToken(Buffer.alloc(32, 8), OWNER));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
