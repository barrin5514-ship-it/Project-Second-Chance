import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { loadPrivateKeys, type PrivateKeys } from '../private/crypto';
import {
  createEmploymentDraftStore,
  EmploymentDraftIntegrityError,
  EmploymentDraftValidationError,
  MAX_DRAFT_BYTES,
  MAX_DRAFT_CHARS,
  purgeDraftTables,
  type EmploymentDraft,
  type EmploymentDraftStore,
} from './employmentDraftStore';

interface Open {
  readonly db: Database.Database;
  readonly root: string;
}

const open: Open[] = [];

function keysFor(root: string): PrivateKeys {
  return loadPrivateKeys(join(root, 'keys'), { allowCreate: true });
}

function harness(
  databasePath = ':memory:',
  now: () => number = () => 1_000,
): { db: Database.Database; store: EmploymentDraftStore; root: string } {
  const root = mkdtempSync(join(tmpdir(), 'psc-draft-store-'));
  const db = new Database(databasePath);
  open.push({ db, root });
  return {
    db,
    store: createEmploymentDraftStore({ db, keys: keysFor(root), now }),
    root,
  };
}

afterEach(() => {
  for (const entry of open.splice(0)) {
    try {
      entry.db.close();
    } catch {
      // already closed
    }
    rmSync(entry.root, { recursive: true, force: true });
  }
});

/** Test convenience: write through the public versioned API with the current version. */
function save(
  store: EmploymentDraftStore,
  ownerId: string,
  text: string,
  at?: number,
): EmploymentDraft {
  const current = store.read(ownerId);
  const result = store.saveIfVersion(ownerId, text, current === null ? null : current.version, at);
  if (result.kind !== 'saved') throw new Error('unexpected employment draft conflict');
  return result.draft;
}

function row(db: Database.Database, ownerId: string) {
  return db
    .prepare('SELECT * FROM employment_notice_drafts WHERE owner_id = ?')
    .get(ownerId) as
    | {
        owner_id: string;
        envelope: Buffer;
        version: number;
        content_binding: string;
        approval_version: number | null;
        approval_binding: string | null;
        approved_at: number | null;
        approval_revision: number;
      }
    | undefined;
}

describe('employment draft store', () => {
  it('reads null for a new account and persists the draft text with an increasing version', () => {
    const { store } = harness();

    expect(store.read('usr_a')).toBeNull();

    const first = save(store, 'usr_a', 'Dear fictional employer,', 1_100);
    expect(first).toMatchObject({
      text: 'Dear fictional employer,',
      version: 1,
      updatedAt: 1_100,
      approval: { approved: false, approvedAt: null },
    });
    expect(Number.isSafeInteger(first.approval.revision)).toBe(true);
    expect(first.approval.revision).toBeGreaterThanOrEqual(0);

    const second = save(store, 'usr_a', 'Dear fictional employer, thank you.', 1_200);
    expect(second.version).toBe(2);
    expect(second.text).toBe('Dear fictional employer, thank you.');
    expect(second.approval.revision).toBe(first.approval.revision);
    expect(store.read('usr_a')).toEqual(second);
  });

  it('binds approval to the exact content and rejects a stale approval version or revision', () => {
    const { store } = harness();
    const saved = save(store, 'usr_a', 'First reviewed text', 1_000);
    const revision = saved.approval.revision;

    expect(store.approve('usr_a', 1, revision, 1_050)).toMatchObject({
      kind: 'approved',
      draft: { version: 1, approval: { approved: true, approvedAt: 1_050, revision } },
    });

    const changed = save(store, 'usr_a', 'Changed text after approval', 1_100);
    expect(changed.version).toBe(2);
    expect(changed.approval).toEqual({ approved: false, approvedAt: null, revision });

    expect(store.approve('usr_a', 1, revision, 1_150)).toEqual({ kind: 'conflict' });
    expect(store.approve('usr_a', 2, revision + 1, 1_155)).toEqual({ kind: 'conflict' });
    expect(store.approve('usr_a', 2, revision, 1_160)).toMatchObject({
      kind: 'approved',
      draft: { version: 2, approval: { approved: true, approvedAt: 1_160, revision } },
    });

    // Re-saving the exact approved text keeps the approval bound to that content.
    const identical = save(store, 'usr_a', 'Changed text after approval', 1_200);
    expect(identical.version).toBe(3);
    expect(identical.approval).toEqual({ approved: true, approvedAt: 1_160, revision });

    // Returning to an older text does not restore an approval that was cleared.
    const edited = save(store, 'usr_a', 'A third text', 1_300);
    expect(edited.approval).toEqual({ approved: false, approvedAt: null, revision });
    const reverted = save(store, 'usr_a', 'Changed text after approval', 1_400);
    expect(reverted.version).toBe(5);
    expect(reverted.approval).toEqual({ approved: false, approvedAt: null, revision });
  });

  it('saves only at the expected version and withdraws approval without changing content', () => {
    const { store } = harness();

    expect(store.saveIfVersion('usr_a', 'First version', null, 1_000)).toMatchObject({
      kind: 'saved',
      draft: { text: 'First version', version: 1 },
    });
    expect(store.saveIfVersion('usr_a', 'Premature create', null, 1_100)).toEqual({
      kind: 'conflict',
    });
    expect(store.read('usr_a')).toMatchObject({ text: 'First version', version: 1 });

    expect(store.saveIfVersion('usr_a', 'Second version', 1, 1_200)).toMatchObject({
      kind: 'saved',
      draft: { text: 'Second version', version: 2 },
    });
    expect(store.saveIfVersion('usr_a', 'Stale update', 1, 1_300)).toEqual({
      kind: 'conflict',
    });
    expect(store.read('usr_a')).toMatchObject({ text: 'Second version', version: 2 });

    expect(store.saveIfVersion('usr_b', 'No draft exists', 1, 1_400)).toEqual({
      kind: 'conflict',
    });
    expect(store.read('usr_b')).toBeNull();

    expect(store.withdrawApproval('usr_b')).toEqual({ kind: 'not-found' });
    const revision = store.read('usr_a')!.approval.revision;
    expect(store.approve('usr_a', 2, revision, 1_500)).toMatchObject({ kind: 'approved' });
    const withdrawn = store.withdrawApproval('usr_a');
    expect(withdrawn).toMatchObject({
      kind: 'withdrawn',
      draft: {
        text: 'Second version',
        version: 2,
        approval: { approved: false, approvedAt: null, revision: revision + 1 },
      },
    });
    expect(store.read('usr_a')?.approval).toEqual({
      approved: false,
      approvedAt: null,
      revision: revision + 1,
    });
    expect(store.read('usr_a')?.version).toBe(2);
  });

  it('reports not-found for approval without a draft', () => {
    const { store } = harness();
    expect(store.approve('usr_a', 1, 0)).toEqual({ kind: 'not-found' });
  });

  it('rejects an approval prepared before a withdrawal and keeps the withdrawn state', () => {
    const { store } = harness();
    const created = save(store, 'usr_a', 'Reviewed fictional text', 1_000);
    const revision = created.approval.revision;

    expect(store.approve('usr_a', 1, revision, 1_050)).toMatchObject({ kind: 'approved' });

    // The page sends the withdrawal immediately; the older approval is still in flight.
    expect(store.withdrawApproval('usr_a')).toMatchObject({
      kind: 'withdrawn',
      draft: { version: 1, approval: { approved: false, approvedAt: null, revision: revision + 1 } },
    });

    expect(store.approve('usr_a', 1, revision, 1_100)).toEqual({ kind: 'conflict' });
    expect(store.read('usr_a')).toMatchObject({
      text: 'Reviewed fictional text',
      version: 1,
      approval: { approved: false, approvedAt: null, revision: revision + 1 },
    });
  });

  it('advances the approval revision on every withdrawal even when nothing is approved', () => {
    const { store } = harness();
    const created = save(store, 'usr_a', 'Not yet approved', 1_000);
    const revision = created.approval.revision;

    expect(created.approval).toEqual({ approved: false, approvedAt: null, revision });

    expect(store.withdrawApproval('usr_a')).toMatchObject({
      kind: 'withdrawn',
      draft: { version: 1, approval: { approved: false, approvedAt: null, revision: revision + 1 } },
    });
    expect(store.withdrawApproval('usr_a')).toMatchObject({
      kind: 'withdrawn',
      draft: { version: 1, approval: { approved: false, approvedAt: null, revision: revision + 2 } },
    });

    // Withdrawal never changes the content version, so autosave is unaffected.
    expect(store.read('usr_a')).toMatchObject({
      text: 'Not yet approved',
      version: 1,
      approval: { approved: false, approvedAt: null, revision: revision + 2 },
    });
  });

  it('starts a recreated draft above every revision the previous draft used', () => {
    const { store } = harness();
    const created = save(store, 'usr_a', 'Old draft text', 1_000);
    expect(store.approve('usr_a', 1, created.approval.revision, 1_100)).toMatchObject({
      kind: 'approved',
    });

    const withdrawn = store.withdrawApproval('usr_a');
    if (withdrawn.kind !== 'withdrawn') throw new Error('unexpected withdrawal result');
    const lastOldRevision = withdrawn.draft.approval.revision;
    expect(lastOldRevision).toBeGreaterThan(created.approval.revision);
    expect(store.remove('usr_a')).toBe(true);

    // The clock is deliberately unchanged: reusing creation time alone would collide.
    const recreated = save(store, 'usr_a', 'New draft text', 1_000);
    expect(recreated.version).toBe(1);
    expect(recreated.approval.revision).toBeGreaterThan(lastOldRevision);

    // A queued approval for the old draft has the same version but a stale revision.
    expect(store.approve('usr_a', 1, lastOldRevision, 2_000)).toEqual({ kind: 'conflict' });
    expect(store.read('usr_a')).toMatchObject({
      text: 'New draft text',
      version: 1,
      approval: {
        approved: false,
        approvedAt: null,
        revision: recreated.approval.revision,
      },
    });
  });

  it('rejects empty, oversized and control-character text before writing', () => {
    const { store } = harness();

    expect(() => save(store, 'usr_a', '')).toThrow(EmploymentDraftValidationError);
    expect(() => save(store, 'usr_a', 'x'.repeat(MAX_DRAFT_CHARS + 1))).toThrow(
      EmploymentDraftValidationError,
    );
    expect(() => save(store, 'usr_a', '€'.repeat(MAX_DRAFT_CHARS))).toThrow(
      EmploymentDraftValidationError,
    );
    expect(() => save(store, 'usr_a', 'line one\u0000line two')).toThrow(
      EmploymentDraftValidationError,
    );
    expect(() => save(store, 'usr_a', `bad ${String.fromCharCode(0xd800)} surrogate`)).toThrow(
      EmploymentDraftValidationError,
    );
    expect(() => store.approve('usr_a', 1.5, 0)).toThrow(EmploymentDraftValidationError);
    expect(() => store.approve('usr_a', 1, -1)).toThrow(EmploymentDraftValidationError);
    expect(() => store.approve('usr_a', 1, 1.5)).toThrow(EmploymentDraftValidationError);
    expect(() => store.approve('usr_a', 1, Number.MAX_SAFE_INTEGER + 1)).toThrow(
      EmploymentDraftValidationError,
    );

    expect(store.read('usr_a')).toBeNull();
    expect('€'.repeat(8000).length).toBe(MAX_DRAFT_CHARS);
    expect(Buffer.byteLength('€'.repeat(8000), 'utf8')).toBeGreaterThan(MAX_DRAFT_BYTES);
    expect(save(store, 'usr_a', 'x'.repeat(MAX_DRAFT_CHARS)).version).toBe(1);
    expect(save(store, 'usr_a', 'line one\nline two\tindented').version).toBe(2);
    expect(save(store, 'usr_a', 'valid 😀 surrogate pair').version).toBe(3);
  });

  it('stores ciphertext only: the plaintext is absent from the row and the database file', () => {
    const root = mkdtempSync(join(tmpdir(), 'psc-draft-at-rest-'));
    const dbPath = join(root, 'draft.sqlite');
    const db = new Database(dbPath);
    open.push({ db, root });
    const store = createEmploymentDraftStore({ db, keys: keysFor(root) });
    const canary = 'SENSITIVE-DRAFT-CANARY-7f3c9a';

    save(store, 'usr_a', `Dear fictional employer, ${canary}.`, 1_000);

    const stored = row(db, 'usr_a');
    expect(stored).toBeDefined();
    expect(stored!.envelope.includes(Buffer.from(canary))).toBe(false);
    expect(JSON.stringify(stored)).not.toContain(canary);
    expect(stored!.envelope.subarray(0, 4).toString('utf8')).toBe('PSC1');

    db.close();
    expect(readFileSync(dbPath).includes(Buffer.from(canary))).toBe(false);
  });

  it('fails closed on tampered ciphertext, version, binding or approval metadata', () => {
    const { db, store } = harness();
    const created = save(store, 'usr_a', 'Approved draft body', 1_000);
    store.approve('usr_a', 1, created.approval.revision, 1_100);

    const original = row(db, 'usr_a')!;
    const tamperedCiphertext = Buffer.from(original.envelope);
    const lastByte = tamperedCiphertext.length - 1;
    tamperedCiphertext[lastByte] = tamperedCiphertext[lastByte]! ^ 0xff;
    db.prepare('UPDATE employment_notice_drafts SET envelope = ? WHERE owner_id = ?').run(
      tamperedCiphertext,
      'usr_a',
    );
    expect(() => store.read('usr_a')).toThrow(EmploymentDraftIntegrityError);
    expect(() => save(store, 'usr_a', 'replacement', 1_200)).toThrow(
      EmploymentDraftIntegrityError,
    );
    expect(() => store.withdrawApproval('usr_a')).toThrow(EmploymentDraftIntegrityError);
    expect(row(db, 'usr_a')!.envelope.equals(tamperedCiphertext)).toBe(true);

    db.prepare('UPDATE employment_notice_drafts SET envelope = ?, version = 9 WHERE owner_id = ?').run(
      original.envelope,
      'usr_a',
    );
    expect(() => store.read('usr_a')).toThrow(EmploymentDraftIntegrityError);

    db.prepare(
      "UPDATE employment_notice_drafts SET version = 1, content_binding = 'tampered' WHERE owner_id = 'usr_a'",
    ).run();
    expect(() => store.read('usr_a')).toThrow(EmploymentDraftIntegrityError);

    db.prepare('UPDATE employment_notice_drafts SET content_binding = ? WHERE owner_id = ?').run(
      original.content_binding,
      'usr_a',
    );
    db.prepare("UPDATE employment_notice_drafts SET approval_binding = 'tampered' WHERE owner_id = 'usr_a'").run();
    expect(() => store.read('usr_a')).toThrow(EmploymentDraftIntegrityError);

    db.prepare('UPDATE employment_notice_drafts SET approval_binding = ? WHERE owner_id = ?').run(
      original.approval_binding,
      'usr_a',
    );
    db.prepare('UPDATE employment_notice_drafts SET approval_revision = -1 WHERE owner_id = ?').run(
      'usr_a',
    );
    expect(() => store.read('usr_a')).toThrow(EmploymentDraftIntegrityError);
    db.prepare('UPDATE employment_notice_drafts SET approval_revision = ? WHERE owner_id = ?').run(
      original.approval_revision,
      'usr_a',
    );
    db.prepare('UPDATE employment_notice_drafts SET approval_version = 99 WHERE owner_id = ?').run('usr_a');
    expect(() => store.read('usr_a')).toThrow(EmploymentDraftIntegrityError);
  });

  it('fails closed when one account envelope is copied onto another account', () => {
    const { db, store } = harness();
    save(store, 'usr_a', 'Account A private draft', 1_000);
    const source = row(db, 'usr_a')!;

    db.prepare(
      `INSERT INTO employment_notice_drafts
        (owner_id, envelope, version, content_binding, approval_version, approval_binding, approved_at, approval_revision, created_at, updated_at)
       VALUES (?, ?, ?, ?, NULL, NULL, NULL, ?, ?, ?)`,
    ).run(
      'usr_b',
      source.envelope,
      source.version,
      source.content_binding,
      source.approval_revision,
      1_000,
      1_000,
    );

    expect(() => store.read('usr_b')).toThrow(EmploymentDraftIntegrityError);
  });

  it('removes and purges exactly one account draft', () => {
    const { store } = harness();
    save(store, 'usr_a', 'Account A draft', 1_000);
    save(store, 'usr_b', 'Account B draft', 1_000);

    expect(store.remove('usr_a')).toBe(true);
    expect(store.remove('usr_a')).toBe(false);
    expect(store.read('usr_a')).toBeNull();
    expect(store.read('usr_b')?.text).toBe('Account B draft');

    store.purgeOwner('usr_b');
    expect(store.read('usr_b')).toBeNull();
  });

  it('migrates a database created without approval_revision in place', () => {
    const root = mkdtempSync(join(tmpdir(), 'psc-draft-migration-'));
    const keys = keysFor(root);

    // Build a valid encrypted draft + approval with the current schema, then
    // copy that row into a database that still has the pre-revision shape.
    const currentDb = new Database(':memory:');
    open.push({ db: currentDb, root });
    const current = createEmploymentDraftStore({ db: currentDb, keys, now: () => 1_000 });
    const created = save(current, 'usr_old', 'Text from before the upgrade', 1_000);
    const approved = current.approve('usr_old', 1, created.approval.revision, 1_100);
    if (approved.kind !== 'approved') throw new Error('unexpected approval fixture result');
    const source = currentDb
      .prepare('SELECT * FROM employment_notice_drafts WHERE owner_id = ?')
      .get('usr_old') as {
      envelope: Buffer;
      version: number;
      content_binding: string;
      approval_version: number;
      approval_binding: string;
      approved_at: number;
      created_at: number;
      updated_at: number;
    };

    const oldDb = new Database(':memory:');
    open.push({ db: oldDb, root });
    oldDb.exec(`
      CREATE TABLE employment_notice_drafts (
        owner_id TEXT PRIMARY KEY,
        envelope BLOB NOT NULL,
        version INTEGER NOT NULL,
        content_binding TEXT NOT NULL,
        approval_version INTEGER,
        approval_binding TEXT,
        approved_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `);
    oldDb
      .prepare(
        `INSERT INTO employment_notice_drafts
          (owner_id, envelope, version, content_binding, approval_version, approval_binding, approved_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        'usr_old',
        source.envelope,
        source.version,
        source.content_binding,
        source.approval_version,
        source.approval_binding,
        source.approved_at,
        source.created_at,
        source.updated_at,
      );

    const migrated = createEmploymentDraftStore({ db: oldDb, keys, now: () => 2_000 });
    expect(migrated.read('usr_old')).toEqual({
      text: 'Text from before the upgrade',
      version: 1,
      updatedAt: 1_000,
      approval: { approved: true, approvedAt: 1_100, revision: 0 },
    });

    // The migrated approval is still usable, and withdrawal starts advancing
    // the revision from the migrated value.
    expect(migrated.approve('usr_old', 1, 0, 1_200)).toMatchObject({ kind: 'approved' });
    expect(migrated.withdrawApproval('usr_old')).toMatchObject({
      kind: 'withdrawn',
      draft: { version: 1, approval: { approved: false, approvedAt: null, revision: 1 } },
    });

    // Reopening the already-migrated database is a no-op and keeps the data.
    const reopened = createEmploymentDraftStore({ db: oldDb, keys, now: () => 3_000 });
    expect(reopened.read('usr_old')).toMatchObject({
      text: 'Text from before the upgrade',
      version: 1,
      approval: { approved: false, approvedAt: null, revision: 1 },
    });
  });
});

describe('purge when the draft store never opened', () => {
  it('removes every draft record of that owner and no one else', () => {
    const { db, store } = harness();
    save(store, 'usr_a', 'Fictional words A');
    save(store, 'usr_b', 'Fictional words B');

    purgeDraftTables(db, 'usr_a');

    const owners = (table: string) =>
      (db.prepare(`SELECT owner_id FROM ${table}`).all() as { owner_id: string }[]).map((entry) => entry.owner_id);
    expect(owners('employment_notice_drafts')).toEqual(['usr_b']);
    expect(owners('employment_notice_draft_revisions')).toEqual(['usr_b']);
  });

  it('does nothing on a database that never had draft tables', () => {
    const db = new Database(':memory:');
    expect(() => purgeDraftTables(db, 'usr_a')).not.toThrow();
    db.close();
  });
});
