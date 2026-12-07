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

    const second = save(store, 'usr_a', 'Dear fictional employer, thank you.', 1_200);
    expect(second.version).toBe(2);
    expect(second.text).toBe('Dear fictional employer, thank you.');
    expect(store.read('usr_a')).toEqual(second);
  });

  it('binds approval to the exact content and rejects a stale approval version', () => {
    const { store } = harness();
    save(store, 'usr_a', 'First reviewed text', 1_000);

    expect(store.approve('usr_a', 1, 1_050)).toMatchObject({
      kind: 'approved',
      draft: { version: 1, approval: { approved: true, approvedAt: 1_050 } },
    });

    const changed = save(store, 'usr_a', 'Changed text after approval', 1_100);
    expect(changed.version).toBe(2);
    expect(changed.approval).toEqual({ approved: false, approvedAt: null });

    expect(store.approve('usr_a', 1, 1_150)).toEqual({ kind: 'conflict' });
    expect(store.approve('usr_a', 2, 1_160)).toMatchObject({
      kind: 'approved',
      draft: { version: 2, approval: { approved: true, approvedAt: 1_160 } },
    });

    // Re-saving the exact approved text keeps the approval bound to that content.
    const identical = save(store, 'usr_a', 'Changed text after approval', 1_200);
    expect(identical.version).toBe(3);
    expect(identical.approval).toEqual({ approved: true, approvedAt: 1_160 });

    // Returning to an older text does not restore an approval that was cleared.
    const edited = save(store, 'usr_a', 'A third text', 1_300);
    expect(edited.approval.approved).toBe(false);
    const reverted = save(store, 'usr_a', 'Changed text after approval', 1_400);
    expect(reverted.version).toBe(5);
    expect(reverted.approval).toEqual({ approved: false, approvedAt: null });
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
    expect(store.approve('usr_a', 2, 1_500)).toMatchObject({ kind: 'approved' });
    expect(store.withdrawApproval('usr_a')).toMatchObject({
      kind: 'withdrawn',
      draft: {
        text: 'Second version',
        version: 2,
        approval: { approved: false, approvedAt: null },
      },
    });
    expect(store.read('usr_a')?.approval).toEqual({ approved: false, approvedAt: null });
  });

  it('reports not-found for approval without a draft', () => {
    const { store } = harness();
    expect(store.approve('usr_a', 1)).toEqual({ kind: 'not-found' });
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
    expect(() => store.approve('usr_a', 1.5)).toThrow(EmploymentDraftValidationError);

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
    save(store, 'usr_a', 'Approved draft body', 1_000);
    store.approve('usr_a', 1, 1_100);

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
    db.prepare('UPDATE employment_notice_drafts SET approval_version = 99 WHERE owner_id = ?').run('usr_a');
    expect(() => store.read('usr_a')).toThrow(EmploymentDraftIntegrityError);
  });

  it('fails closed when one account envelope is copied onto another account', () => {
    const { db, store } = harness();
    save(store, 'usr_a', 'Account A private draft', 1_000);
    const source = row(db, 'usr_a')!;

    db.prepare(
      `INSERT INTO employment_notice_drafts
        (owner_id, envelope, version, content_binding, approval_version, approval_binding, approved_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, NULL, NULL, NULL, ?, ?)`,
    ).run('usr_b', source.envelope, source.version, source.content_binding, 1_000, 1_000);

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
});
