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
  approve(ownerId: string, version: number, at?: number): DraftApprovalResult;
  /** Clears approval on the current draft; the content version is unchanged. */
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
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
`;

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

function draftAad(ownerId: string, version: number): string {
  return buildAad('blob', ownerId, DRAFT_NAMESPACE, DRAFT_RECORD, version);
}

export function createEmploymentDraftStore(
  options: EmploymentDraftStoreOptions,
): EmploymentDraftStore {
  const { db, keys } = options;
  const now = options.now ?? Date.now;

  db.exec(SCHEMA);
  const selectOne = db.prepare('SELECT * FROM employment_notice_drafts WHERE owner_id = ?');
  const insertOne = db.prepare(`
    INSERT INTO employment_notice_drafts
      (owner_id, envelope, version, content_binding, approval_version, approval_binding, approved_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, NULL, NULL, NULL, ?, ?)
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
    WHERE owner_id = ? AND version = ?
  `);
  const clearApproval = db.prepare(`
    UPDATE employment_notice_drafts
    SET approval_version = NULL, approval_binding = NULL, approved_at = NULL
    WHERE owner_id = ?
  `);
  const deleteOne = db.prepare('DELETE FROM employment_notice_drafts WHERE owner_id = ?');

  function openRow(row: DraftRow): OpenedDraft {
    if (!isVersion(row.version) || typeof row.updated_at !== 'number' || !Number.isInteger(row.updated_at)) {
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
    let approval: DraftApproval = { approved: false, approvedAt: null };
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
      approval = { approved: true, approvedAt: row.approved_at };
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
        insertOne.run(ownerId, envelope, version, binding, at, at);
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
    openRow(existing);
    if (clearApproval.run(ownerId).changes !== 1) throw integrity();
    const saved = read(ownerId);
    if (saved === null) throw integrity();
    return { kind: 'withdrawn', draft: saved };
  });

  return {
    read,
    saveIfVersion(ownerId, text, expectedVersion, at = now()) {
      return saveAtVersion(ownerId, text, expectedVersion, at);
    },
    approve(ownerId, version, at = now()) {
      if (!isVersion(version)) throw invalid();
      const existing = selectOne.get(ownerId) as DraftRow | undefined;
      if (existing === undefined) return { kind: 'not-found' };
      const opened = openRow(existing);
      if (opened.draft.version !== version) return { kind: 'conflict' };

      const changes = updateApproval.run(
        version,
        opened.contentBinding,
        at,
        ownerId,
        version,
      ).changes;
      if (changes !== 1) return { kind: 'conflict' };

      const saved = read(ownerId);
      if (saved === null) throw integrity();
      return { kind: 'approved', draft: saved };
    },
    withdrawApproval(ownerId) {
      return withdraw(ownerId);
    },
    remove(ownerId) {
      return deleteOne.run(ownerId).changes === 1;
    },
    purgeOwner(ownerId) {
      deleteOne.run(ownerId);
    },
  };
}
