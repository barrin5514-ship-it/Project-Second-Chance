// CP-P9 manual-assertion store tests. Written before implementation (expected RED).
import { afterEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { loadPrivateKeys, type PrivateKeys } from './crypto';
import { migrateExtractionSchema } from './extractionMigration';
import { createExtractionStore } from './extractionStore';
import { createManualAssertionStore, type ManualAssertionStore } from './manualAssertionStore';

const OWNER = 'usr_a';
const CASE = 'case_a';
const DOC = 'doc_a';
const NOW = 1_700_000_000_000;
const VALUE = 'Synthetic manual case number';
const KEY = 'document-type';

let db: Database.Database | undefined;
let keys: PrivateKeys;
let keyDir: string | undefined;

function setup(options: { maxAssertions?: number; maxRevisions?: number } = {}): {
  store: ManualAssertionStore;
  db: Database.Database;
} {
  db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY);
    CREATE TABLE private_cases (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, status TEXT NOT NULL);
    CREATE TABLE private_documents (id TEXT PRIMARY KEY, case_id TEXT NOT NULL, owner_id TEXT NOT NULL, status TEXT NOT NULL);
    CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);
    INSERT INTO users (id) VALUES ('usr_a');
    INSERT INTO private_cases (id, owner_id, status) VALUES ('case_a','usr_a','ready');
    INSERT INTO private_documents (id, case_id, owner_id, status) VALUES ('doc_a','case_a','usr_a','ready');
    INSERT INTO schema_migrations (version, applied_at) VALUES (1, 1);
  `);
  migrateExtractionSchema(db, NOW);
  keyDir = mkdtempSync(join(tmpdir(), 'psc-manual-keys-'));
  keys = loadPrivateKeys(keyDir, { allowCreate: true });
  const sha = 'a'.repeat(64);
  const privateStore = {
    getDocument() {
      return { id: DOC, caseId: CASE, ownerId: OWNER, status: 'ready' as const, sha256: sha };
    },
  };
  const extractionStore = createExtractionStore({ db, keys, privateStore, now: () => NOW });
  const store = createManualAssertionStore({
    db,
    keys,
    privateStore,
    now: () => NOW,
    ...(options.maxAssertions === undefined ? {} : { maxAssertionsPerDocument: options.maxAssertions }),
    ...(options.maxRevisions === undefined ? {} : { maxRevisionsPerDocument: options.maxRevisions }),
  });
  return { store, db };
}

function create(store: ManualAssertionStore) {
  return store.create({
    ownerId: OWNER,
    caseId: CASE,
    documentId: DOC,
    fieldId: KEY,
    page: 1,
    value: VALUE,
  });
}

afterEach(() => {
  db?.close();
  db = undefined;
  if (keyDir !== undefined) rmSync(keyDir, { recursive: true, force: true });
  keyDir = undefined;
});

describe('CP-P9 manual assertion store', () => {
  it('creates an encrypted pending assertion and exposes it only after confirmation', () => {
    const { store } = setup();
    const created = create(store);
    expect(created.status).toBe('stored');
    if (created.status !== 'stored') throw new Error('create failed');
    expect(created.assertion).toMatchObject({
      fieldId: KEY,
      page: 1,
      value: VALUE,
      confirmationState: 'pending',
      source: 'manual_assertion',
      notIndependentlyVerified: true,
      revision: 1,
    });
    expect(store.listConfirmed({ ownerId: OWNER, caseId: CASE, documentId: DOC })).toEqual([]);
    const payload = db!.prepare('SELECT payload FROM private_manual_assertions').get() as { payload: Buffer };
    expect(payload.payload.includes(Buffer.from(VALUE))).toBe(false);
    const confirmed = store.update({
      ownerId: OWNER,
      caseId: CASE,
      documentId: DOC,
      assertionId: created.assertion.id,
      action: 'confirm',
      expectedDataVersion: 1,
    });
    expect(confirmed.status).toBe('stored');
    const listed = store.listConfirmed({ ownerId: OWNER, caseId: CASE, documentId: DOC });
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({ id: created.assertion.id, value: VALUE, revision: 2, confirmationState: 'confirmed' });
  });

  it('edits into a new pending revision, requires reconfirmation, and supports revoke', () => {
    const { store } = setup();
    const created = create(store);
    if (created.status !== 'stored') throw new Error('create failed');
    const id = created.assertion.id;
    expect(
      store.update({ ownerId: OWNER, caseId: CASE, documentId: DOC, assertionId: id, action: 'confirm', expectedDataVersion: 1 }).status,
    ).toBe('stored');
    const edited = store.update({
      ownerId: OWNER,
      caseId: CASE,
      documentId: DOC,
      assertionId: id,
      action: 'edit',
      expectedDataVersion: 2,
      value: 'Synthetic edited value',
      page: 2,
    });
    expect(edited.status).toBe('stored');
    expect(store.listConfirmed({ ownerId: OWNER, caseId: CASE, documentId: DOC })).toEqual([]);
    expect(
      store.update({ ownerId: OWNER, caseId: CASE, documentId: DOC, assertionId: id, action: 'confirm', expectedDataVersion: 3 }).status,
    ).toBe('stored');
    expect(store.listConfirmed({ ownerId: OWNER, caseId: CASE, documentId: DOC })[0]).toMatchObject({
      value: 'Synthetic edited value',
      page: 2,
      revision: 4,
    });
    expect(
      store.update({ ownerId: OWNER, caseId: CASE, documentId: DOC, assertionId: id, action: 'revoke', expectedDataVersion: 4 }).status,
    ).toBe('stored');
    expect(store.listConfirmed({ ownerId: OWNER, caseId: CASE, documentId: DOC })).toEqual([]);
  });

  it('rejects invalid fields/values/pages, stale versions, foreign documents and limits', () => {
    const { store } = setup({ maxAssertions: 1, maxRevisions: 2 });
    expect(
      store.create({ ownerId: OWNER, caseId: CASE, documentId: DOC, fieldId: 'not-a-key', page: 1, value: VALUE }).status,
    ).toBe('invalid-value');
    expect(
      store.create({ ownerId: OWNER, caseId: CASE, documentId: DOC, fieldId: KEY, page: 0, value: VALUE }).status,
    ).toBe('invalid-value');
    expect(
      store.create({ ownerId: OWNER, caseId: CASE, documentId: DOC, fieldId: KEY, page: 1, value: '   ' }).status,
    ).toBe('invalid-value');
    const created = create(store);
    if (created.status !== 'stored') throw new Error('create failed');
    expect(
      store.update({ ownerId: OWNER, caseId: CASE, documentId: DOC, assertionId: created.assertion.id, action: 'confirm', expectedDataVersion: 2 }).status,
    ).toBe('version-conflict');
    expect(create(store).status).toBe('manual-limit');
    expect(
      store.update({
        ownerId: OWNER, caseId: 'case_foreign', documentId: DOC, assertionId: created.assertion.id,
        action: 'confirm', expectedDataVersion: 1,
      }).status,
    ).toBe('not-found');
  });

  it('deletes an assertion and its revisions', () => {
    const { store } = setup();
    const created = create(store);
    if (created.status !== 'stored') throw new Error('create failed');
    expect(
      store.update({ ownerId: OWNER, caseId: CASE, documentId: DOC, assertionId: created.assertion.id, action: 'delete', expectedDataVersion: 1 }).status,
    ).toBe('deleted');
    expect((db!.prepare('SELECT COUNT(*) AS n FROM private_manual_assertions').get() as { n: number }).n).toBe(0);
    expect((db!.prepare('SELECT COUNT(*) AS n FROM private_manual_assertion_revisions').get() as { n: number }).n).toBe(0);
  });

  it('fails closed on tampered row metadata before any update/confirmation', () => {
    const { store } = setup();
    const created = create(store);
    if (created.status !== 'stored') throw new Error('create failed');
    db!.prepare('UPDATE private_manual_assertions SET page = 50 WHERE id = ?').run(created.assertion.id);
    expect(() =>
      store.update({
        ownerId: OWNER,
        caseId: CASE,
        documentId: DOC,
        assertionId: created.assertion.id,
        action: 'confirm',
        expectedDataVersion: 1,
      }),
    ).toThrow(/integrity/);
    expect(store.listConfirmed({ ownerId: OWNER, caseId: CASE, documentId: DOC })).toEqual([]);
  });

  it('allows revocation to remove a confirmed assertion at the revision cap', () => {
    const { store } = setup({ maxRevisions: 2 });
    const created = create(store);
    if (created.status !== 'stored') throw new Error('create failed');
    const id = created.assertion.id;
    expect(
      store.update({ ownerId: OWNER, caseId: CASE, documentId: DOC, assertionId: id, action: 'confirm', expectedDataVersion: 1 }).status,
    ).toBe('stored');
    expect(store.listConfirmed({ ownerId: OWNER, caseId: CASE, documentId: DOC })).toHaveLength(1);
    expect(
      store.update({ ownerId: OWNER, caseId: CASE, documentId: DOC, assertionId: id, action: 'revoke', expectedDataVersion: 2 }).status,
    ).toBe('deleted');
    expect(store.listConfirmed({ ownerId: OWNER, caseId: CASE, documentId: DOC })).toEqual([]);
    expect((db!.prepare('SELECT COUNT(*) AS n FROM private_manual_assertions').get() as { n: number }).n).toBe(0);
  });

  it('rejects unauthenticated data_version rollback and unsupported payload_version', () => {
    const { store } = setup();
    const created = create(store);
    if (created.status !== 'stored') throw new Error('create failed');
    const id = created.assertion.id;
    expect(
      store.update({ ownerId: OWNER, caseId: CASE, documentId: DOC, assertionId: id, action: 'confirm', expectedDataVersion: 1 }).status,
    ).toBe('stored');
    // A stale edit is correctly rejected before tampering.
    expect(
      store.update({
        ownerId: OWNER, caseId: CASE, documentId: DOC, assertionId: id,
        action: 'edit', expectedDataVersion: 1, value: 'Synthetic stale',
      }).status,
    ).toBe('version-conflict');
    // Tampering only data_version must not let the stale edit through.
    db!.prepare('UPDATE private_manual_assertions SET data_version = 1 WHERE id = ?').run(id);
    expect(() =>
      store.update({
        ownerId: OWNER, caseId: CASE, documentId: DOC, assertionId: id,
        action: 'edit', expectedDataVersion: 1, value: 'Synthetic stale',
      }),
    ).toThrow(/integrity/);
    db!.prepare('UPDATE private_manual_assertions SET data_version = 2, payload_version = 99 WHERE id = ?').run(id);
    expect(() =>
      store.update({ ownerId: OWNER, caseId: CASE, documentId: DOC, assertionId: id, action: 'confirm', expectedDataVersion: 2 }),
    ).toThrow(/integrity/);
  });

  it('fails closed on tampered encrypted payloads when listing', () => {
    const { store } = setup();
    const created = create(store);
    if (created.status !== 'stored') throw new Error('create failed');
    store.update({ ownerId: OWNER, caseId: CASE, documentId: DOC, assertionId: created.assertion.id, action: 'confirm', expectedDataVersion: 1 });
    const row = db!.prepare('SELECT payload FROM private_manual_assertions').get() as { payload: Buffer };
    const tampered = Buffer.from(row.payload);
    tampered[tampered.length - 1] = (tampered[tampered.length - 1] ?? 0) ^ 1;
    db!.prepare('UPDATE private_manual_assertions SET payload = ?').run(tampered);
    expect(() => store.listConfirmed({ ownerId: OWNER, caseId: CASE, documentId: DOC })).toThrow();
  });
});
