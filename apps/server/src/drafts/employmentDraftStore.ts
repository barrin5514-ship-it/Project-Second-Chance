import type Database from 'better-sqlite3';
import {
  buildAad,
  draftContentBinding,
  openEnvelope,
  sealEnvelope,
  type PrivateKeys,
} from '../private/crypto';

export const MAX_DRAFT_CHARS = 8000;
export const MAX_DRAFT_BYTES = 16 * 1024;

const DRAFT_NAMESPACE = 'employment-notice';
const DRAFT_RECORD = 'response-draft';
// C0 controls except tab (0009), line feed (000a) and carriage return (000d),
// plus DEL. Text is user-authored, but it must stay printable.
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

export interface DraftApproval {
  readonly approved: boolean;
  readonly approvedAt: number | null;
  /**
   * Monotonic per-draft approval revision. Every withdrawal increments it, and
   * an approval must present the exact stored value, so an approval request
   * prepared before a withdrawal cannot resurrect the withdrawal.
   */
  readonly revision: number;
}

export interface EmploymentDraft {
  readonly text: string;
  readonly version: number;
  readonly updatedAt: number;
  readonly approval: DraftApproval;
}

export type DraftApprovalResult =
  | { readonly kind: 'approved'; readonly draft: EmploymentDraft }
  | { readonly kind: 'not-found' }
  | { readonly kind: 'conflict' };

export type DraftSaveResult =
  | { readonly kind: 'saved'; readonly draft: EmploymentDraft }
  | { readonly kind: 'conflict' };

export type DraftApprovalWithdrawalResult =
  | { readonly kind: 'withdrawn'; readonly draft: EmploymentDraft }
  | { readonly kind: 'not-found' };

export interface EmploymentDraftStore {
  read(ownerId: string): EmploymentDraft | null;
  /**
   * Compare-and-save in one transaction. `null` creates only when no draft
   * exists; a number updates only the exact stored version. Any mismatch is a
   * conflict and writes nothing.
   */
  saveIfVersion(
    ownerId: string,
    text: string,
    expectedVersion: number | null,
    at?: number,
  ): DraftSaveResult;
  approve(
    ownerId: string,
    version: number,
    revision: number,
    at?: number,
  ): DraftApprovalResult;
  /**
   * Clears approval and increments `approval.revision` in one transaction; the
   * content version is unchanged. Works when the draft is not approved.
   */
  withdrawApproval(ownerId: string): DraftApprovalWithdrawalResult;
  /** Does not decrypt; a tampered row can still be discarded safely. */
  remove(ownerId: string): boolean;
  purgeOwner(ownerId: string): void;
}

export interface EmploymentDraftStoreOptions {
  readonly db: Database.Database;
  readonly keys: PrivateKeys;
  readonly now?: () => number;
}

export class EmploymentDraftValidationError extends Error {
  constructor() {
    super('employment-draft-invalid');
    this.name = 'EmploymentDraftValidationError';
  }
}

export class EmploymentDraftIntegrityError extends Error {
  constructor() {
    super('employment-draft-integrity-failure');
    this.name = 'EmploymentDraftIntegrityError';
  }
}

interface DraftRow {
  owner_id: string;
  envelope: Buffer;
  version: number;
  content_binding: string;
  approval_version: number | null;
  approval_binding: string | null;
  approved_at: number | null;
  approval_revision: number;
  created_at: number;
  updated_at: number;
}

interface OpenedDraft {
  readonly draft: EmploymentDraft;
  readonly contentBinding: string;
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS employment_notice_drafts (
    owner_id TEXT PRIMARY KEY,
    envelope BLOB NOT NULL,
    version INTEGER NOT NULL,
    content_binding TEXT NOT NULL,
    approval_version INTEGER,
    approval_binding TEXT,
    approved_at INTEGER,
    approval_revision INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS employment_notice_draft_revisions (
    owner_id TEXT PRIMARY KEY,
    revision INTEGER NOT NULL
  );
`;

interface SchemaColumn {
  readonly name: string;
}

/**
 * Adds `approval_revision` to a database created before the revision existed.
 * Existing rows keep their encrypted content and approval; they start at
 * revision 0, which is also copied into the per-owner revision watermark.
 */
function migrateSchema(db: Database.Database): void {
  const columns = db
    .prepare('PRAGMA table_info(employment_notice_drafts)')
    .all() as SchemaColumn[];
  if (!columns.some((column) => column.name === 'approval_revision')) {
    db.exec(
      'ALTER TABLE employment_notice_drafts ADD COLUMN approval_revision INTEGER NOT NULL DEFAULT 0',
    );
  }
  db.exec(`
    INSERT OR IGNORE INTO employment_notice_draft_revisions (owner_id, revision)
    SELECT owner_id, approval_revision FROM employment_notice_drafts;
  `);
}

function invalid(): EmploymentDraftValidationError {
  return new EmploymentDraftValidationError();
}

function integrity(): EmploymentDraftIntegrityError {
  return new EmploymentDraftIntegrityError();
}

function hasUnpairedSurrogate(text: string): boolean {
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
      index += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}

function isStoredText(text: string): boolean {
  return (
    text.length >= 1 &&
    text.length <= MAX_DRAFT_CHARS &&
    Buffer.byteLength(text, 'utf8') <= MAX_DRAFT_BYTES &&
    !CONTROL.test(text) &&
    !hasUnpairedSurrogate(text)
  );
}

function validateText(text: string): void {
  if (!isValidDraftText(text)) throw invalid();
}

/** Shared with the router so both layers reject the same bounded text. */
export function isValidDraftText(text: unknown): text is string {
  return typeof text === 'string' && isStoredText(text);
}

function isVersion(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1;
}

function isRevision(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function draftAad(ownerId: string, version: number): string {
  return buildAad('blob', ownerId, DRAFT_NAMESPACE, DRAFT_RECORD, version);
}

/** Deletes an owner's draft records without opening the store (no keys needed). */
export function purgeDraftTables(db: Database.Database, ownerId: string): void {
  for (const table of ['employment_notice_drafts', 'employment_notice_draft_revisions']) {
    const exists = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table);
    if (exists !== undefined) db.prepare(`DELETE FROM ${table} WHERE owner_id = ?`).run(ownerId);
  }
}

export function createEmploymentDraftStore(
  options: EmploymentDraftStoreOptions,
): EmploymentDraftStore {
  const { db, keys } = options;
  const now = options.now ?? Date.now;

  db.exec(SCHEMA);
  migrateSchema(db);
  const selectOne = db.prepare('SELECT * FROM employment_notice_drafts WHERE owner_id = ?');
  const insertOne = db.prepare(`
    INSERT INTO employment_notice_drafts
      (owner_id, envelope, version, content_binding, approval_version, approval_binding, approved_at, approval_revision, created_at, updated_at)
    VALUES (?, ?, ?, ?, NULL, NULL, NULL, ?, ?, ?)
  `);
  const selectWatermark = db.prepare(
    'SELECT revision FROM employment_notice_draft_revisions WHERE owner_id = ?',
  );
  const upsertWatermark = db.prepare(`
    INSERT INTO employment_notice_draft_revisions (owner_id, revision)
    VALUES (?, ?)
    ON CONFLICT(owner_id) DO UPDATE SET revision = MAX(revision, excluded.revision)
  `);
  const updateKeepingApprovalAtVersion = db.prepare(`
    UPDATE employment_notice_drafts
    SET envelope = ?, version = ?, content_binding = ?, updated_at = ?
    WHERE owner_id = ? AND version = ?
  `);
  const updateClearingApprovalAtVersion = db.prepare(`
    UPDATE employment_notice_drafts
    SET envelope = ?, version = ?, content_binding = ?,
        approval_version = NULL, approval_binding = NULL, approved_at = NULL,
        updated_at = ?
    WHERE owner_id = ? AND version = ?
  `);
  const updateApproval = db.prepare(`
    UPDATE employment_notice_drafts
    SET approval_version = ?, approval_binding = ?, approved_at = ?
    WHERE owner_id = ? AND version = ? AND approval_revision = ?
  `);
  const clearApproval = db.prepare(`
    UPDATE employment_notice_drafts
    SET approval_version = NULL, approval_binding = NULL, approved_at = NULL,
        approval_revision = ?
    WHERE owner_id = ? AND approval_revision = ?
  `);
  const deleteOne = db.prepare('DELETE FROM employment_notice_drafts WHERE owner_id = ?');
  const deleteRevisions = db.prepare(
    'DELETE FROM employment_notice_draft_revisions WHERE owner_id = ?',
  );

  function openRow(row: DraftRow): OpenedDraft {
    if (
      !isVersion(row.version) ||
      !isRevision(row.approval_revision) ||
      typeof row.updated_at !== 'number' ||
      !Number.isInteger(row.updated_at)
    ) {
      throw integrity();
    }
    let text: string;
    try {
      text = openEnvelope(keys, 'blob', draftAad(row.owner_id, row.version), row.envelope).toString(
        'utf8',
      );
    } catch {
      throw integrity();
    }
    if (!isStoredText(text)) throw integrity();

    const contentBinding = draftContentBinding(keys, row.owner_id, text);
    if (contentBinding !== row.content_binding) throw integrity();

    const approvalFields = [row.approval_version, row.approval_binding, row.approved_at];
    const present = approvalFields.filter((value) => value !== null).length;
    let approval: DraftApproval = {
      approved: false,
      approvedAt: null,
      revision: row.approval_revision,
    };
    if (present === 3) {
      if (
        !isVersion(row.approval_version) ||
        row.approval_version > row.version ||
        typeof row.approval_binding !== 'string' ||
        typeof row.approved_at !== 'number' ||
        !Number.isInteger(row.approved_at) ||
        row.approval_binding !== contentBinding
      ) {
        throw integrity();
      }
      approval = {
        approved: true,
        approvedAt: row.approved_at,
        revision: row.approval_revision,
      };
    } else if (present !== 0) {
      throw integrity();
    }

    return {
      draft: {
        text,
        version: row.version,
        updatedAt: row.updated_at,
        approval,
      },
      contentBinding,
    };
  }

  function read(ownerId: string): EmploymentDraft | null {
    const row = selectOne.get(ownerId) as DraftRow | undefined;
    return row === undefined ? null : openRow(row).draft;
  }

  /**
   * The existence/version check and the write share one SQLite transaction and
   * the update itself is guarded by the old version, so a concurrent save
   * cannot slip between the check and the write.
   */
  const saveAtVersion = db.transaction(
    (
      ownerId: string,
      text: string,
      expectedVersion: number | null,
      at: number,
    ): DraftSaveResult => {
      validateText(text);
      const existing = selectOne.get(ownerId) as DraftRow | undefined;
      const plaintext = Buffer.from(text, 'utf8');
      const binding = draftContentBinding(keys, ownerId, text);

      if (expectedVersion === null) {
        if (existing !== undefined) {
          // Fail closed on a tampered row before reporting "a draft exists";
          // a create request must not become a silent read of bad ciphertext.
          openRow(existing);
          return { kind: 'conflict' };
        }
        const version = 1;
        const envelope = sealEnvelope(keys, 'blob', draftAad(ownerId, version), plaintext);
        // A recreated draft must not reuse a revision the deleted draft could
        // still be named in an in-flight approval request. Creation time is a
        // base; the per-owner watermark makes it strictly increasing even when
        // the clock repeats or steps backwards.
        if (!isRevision(at)) throw integrity();
        const watermark = selectWatermark.get(ownerId) as { revision: number } | undefined;
        const previous = watermark === undefined ? 0 : watermark.revision;
        if (!isRevision(previous)) throw integrity();
        const revision = Math.max(at, previous + 1);
        if (!isRevision(revision)) throw integrity();
        insertOne.run(ownerId, envelope, version, binding, revision, at, at);
        upsertWatermark.run(ownerId, revision);
      } else {
        if (!isVersion(expectedVersion)) throw invalid();
        if (existing === undefined) return { kind: 'conflict' };
        const opened = openRow(existing);
        if (opened.draft.version !== expectedVersion) return { kind: 'conflict' };
        const version = expectedVersion + 1;
        if (!isVersion(version)) throw integrity();
        const envelope = sealEnvelope(keys, 'blob', draftAad(ownerId, version), plaintext);
        const changes =
          binding === existing.content_binding
            ? updateKeepingApprovalAtVersion.run(
                envelope,
                version,
                binding,
                at,
                ownerId,
                expectedVersion,
              ).changes
            : updateClearingApprovalAtVersion.run(
                envelope,
                version,
                binding,
                at,
                ownerId,
                expectedVersion,
              ).changes;
        if (changes !== 1) return { kind: 'conflict' };
      }

      const saved = read(ownerId);
      if (saved === null) throw integrity();
      return { kind: 'saved', draft: saved };
    },
  );

  const withdraw = db.transaction((ownerId: string): DraftApprovalWithdrawalResult => {
    const existing = selectOne.get(ownerId) as DraftRow | undefined;
    if (existing === undefined) return { kind: 'not-found' };
    // Never clear metadata on a tampered row silently.
    const opened = openRow(existing);
    const current = opened.draft.approval.revision;
    const next = current + 1;
    if (!isRevision(next)) throw integrity();
    if (clearApproval.run(next, ownerId, current).changes !== 1) throw integrity();
    upsertWatermark.run(ownerId, next);
    const saved = read(ownerId);
    if (saved === null) throw integrity();
    return { kind: 'withdrawn', draft: saved };
  });

  /**
   * Checking the row and writing the approval share one transaction, and the
   * UPDATE is guarded by both the content version and the approval revision.
   * A withdrawal processed first therefore makes an older queued approval a
   * conflict instead of resurrecting the withdrawn state.
   */
  const approveAtRevision = db.transaction(
    (
      ownerId: string,
      version: number,
      revision: number,
      at: number,
    ): DraftApprovalResult => {
      if (!isVersion(version) || !isRevision(revision)) throw invalid();
      const existing = selectOne.get(ownerId) as DraftRow | undefined;
      if (existing === undefined) return { kind: 'not-found' };
      const opened = openRow(existing);
      if (
        opened.draft.version !== version ||
        opened.draft.approval.revision !== revision
      ) {
        return { kind: 'conflict' };
      }

      const changes = updateApproval.run(
        version,
        opened.contentBinding,
        at,
        ownerId,
        version,
        revision,
      ).changes;
      if (changes !== 1) return { kind: 'conflict' };

      const saved = read(ownerId);
      if (saved === null) throw integrity();
      return { kind: 'approved', draft: saved };
    },
  );

  const purge = db.transaction((ownerId: string) => {
    deleteOne.run(ownerId);
    deleteRevisions.run(ownerId);
  });

  return {
    read,
    saveIfVersion(ownerId, text, expectedVersion, at = now()) {
      return saveAtVersion(ownerId, text, expectedVersion, at);
    },
    approve(ownerId, version, revision, at = now()) {
      return approveAtRevision(ownerId, version, revision, at);
    },
    withdrawApproval(ownerId) {
      return withdraw(ownerId);
    },
    remove(ownerId) {
      return deleteOne.run(ownerId).changes === 1;
    },
    purgeOwner(ownerId) {
      purge(ownerId);
    },
  };
}
