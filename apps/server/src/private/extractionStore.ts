import { randomBytes } from 'node:crypto';
import { createHash } from 'node:crypto';
import type Database from 'better-sqlite3';
import {
  buildExtractionAad,
  documentBinding,
  openEnvelope,
  sealEnvelope,
  type PrivateKeys,
} from './crypto';
import { validateChildOutcome } from './extractionSchema';
import type { ChildOutcome } from './extractionCore.mjs';

export interface ParentFailure {
  status: 'failed';
  kind: 'timeout';
  reason: 'wall';
}
export interface StoredOutcome {
  status: 'ready' | 'no-usable-text' | 'failed';
  outcome: ChildOutcome | ParentFailure;
  documentSha256: string;
  extractorVersion: string;
  retryable: boolean;
}
export interface StoredExtraction {
  id: string;
  ownerId: string;
  caseId: string;
  documentId: string;
  extractorVersion: string;
  status: 'ready' | 'no-usable-text' | 'failed';
  retryable: boolean;
  dataVersion: number;
  outcome: ChildOutcome | ParentFailure;
  createdAt: number;
  updatedAt: number;
}
export interface ClaimInput {
  ownerId: string;
  caseId: string;
  documentId: string;
  documentSha256: string;
  extractorVersion: string;
  retry?: boolean;
}
export type ClaimResult =
  | { kind: 'claimed'; attemptId: string }
  | { kind: 'busy' }
  | { kind: 'replay'; record: StoredExtraction };
export interface FinalizeInput extends ClaimInput {
  attemptId: string;
  outcome: StoredOutcome;
}
export interface ExtractionStore {
  claim(input: ClaimInput): ClaimResult;
  finalize(input: FinalizeInput): { status: 'stored' | 'not-claimed' };
  discard(input: { attemptId: string; ownerId: string }): boolean;
  readLatest(input: { ownerId: string; caseId: string; documentId: string }): StoredExtraction | null;
  inProgress(input: { ownerId: string; caseId: string; documentId: string }): boolean;
  purgeDocument(input: { ownerId: string; caseId: string; documentId: string }): void;
  purgeCase(input: { ownerId: string; caseId: string }): void;
  reconcile(): { removedClaims: number };
}
interface DocumentLookup {
  getDocument(ownerId: string, caseId: string, id: string): { id: string; caseId: string; ownerId: string; status: string; sha256: string } | null;
}
interface ExtractionRow {
  id: string; owner_id: string; case_id: string; document_id: string; extractor_version: string;
  status: 'ready' | 'no-usable-text' | 'failed' | 'processing'; retryable: number; payload: Buffer;
  payload_version: number; document_sha256_binding: Buffer; data_version: number;
  created_at: number; updated_at: number;
}
interface StoredPayload {
  version: 1;
  status: 'ready' | 'no-usable-text' | 'failed';
  outcome: ChildOutcome | ParentFailure;
  documentSha256: string;
  extractorVersion: string;
  retryable: boolean;
}

export class ExtractionStoreError extends Error {
  constructor(readonly reason: 'not-found' | 'busy' | 'integrity' | 'invalid') {
    super(`extraction-${reason}`);
  }
}

const newId = (prefix: string): string => `${prefix}_${randomBytes(16).toString('hex')}`;
const isTimeout = (value: unknown): value is ParentFailure =>
  typeof value === 'object' && value !== null &&
  (value as ParentFailure).status === 'failed' &&
  (value as ParentFailure).kind === 'timeout' &&
  (value as ParentFailure).reason === 'wall' &&
  Object.keys(value).length === 3;

function payloadFor(outcome: StoredOutcome): StoredPayload {
  return {
    version: 1,
    status: outcome.status,
    outcome: outcome.outcome,
    documentSha256: outcome.documentSha256,
    extractorVersion: outcome.extractorVersion,
    retryable: outcome.retryable,
  };
}

function validatePayload(raw: unknown, documentSha256: string, extractorVersion: string): StoredPayload {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new ExtractionStoreError('integrity');
  const value = raw as Partial<StoredPayload>;
  if (value.version !== 1 || value.documentSha256 !== documentSha256 || value.extractorVersion !== extractorVersion) {
    throw new ExtractionStoreError('integrity');
  }
  if (value.retryable !== isTimeout(value.outcome)) throw new ExtractionStoreError('integrity');
  if (isTimeout(value.outcome)) {
    if (value.status !== 'failed' || value.retryable !== true) throw new ExtractionStoreError('integrity');
  } else {
    const checked = validateChildOutcome(value.outcome, { documentSha256 });
    if (!checked.ok) throw new ExtractionStoreError('integrity');
    if (checked.outcome.status === 'failed') {
      if (value.status !== 'failed' || value.retryable !== false) throw new ExtractionStoreError('integrity');
    } else if (value.status !== checked.outcome.status || value.retryable !== false) {
      throw new ExtractionStoreError('integrity');
    }
  }
  return value as StoredPayload;
}

export function createExtractionStore(options: {
  db: Database.Database;
  keys: PrivateKeys;
  privateStore: DocumentLookup;
  now?: () => number;
}): ExtractionStore {
  const { db, keys, privateStore } = options;
  const now = options.now ?? Date.now;
  db.pragma('foreign_keys = ON');

  function ownedDocument(ownerId: string, caseId: string, documentId: string): NonNullable<ReturnType<DocumentLookup['getDocument']>> {
    const document = privateStore.getDocument(ownerId, caseId, documentId);
    if (!document || document.ownerId !== ownerId || document.caseId !== caseId || document.status !== 'ready') {
      throw new ExtractionStoreError('not-found');
    }
    return document;
  }

  function aad(row: Pick<ExtractionRow, 'id' | 'owner_id' | 'case_id' | 'document_id' | 'extractor_version'>, version: number, documentSha256: string): string {
    return buildExtractionAad({
      kind: 'payload',
      ownerId: row.owner_id,
      caseId: row.case_id,
      documentId: row.document_id,
      extractionId: row.id,
      payloadVersion: version,
      documentSha256,
      extractorVersion: row.extractor_version,
    });
  }

  function decode(row: ExtractionRow, documentSha256: string): StoredExtraction {
    const payload = JSON.parse(
      openEnvelope(keys, 'extraction', aad(row, row.payload_version, documentSha256), row.payload).toString('utf8'),
    ) as unknown;
    // The payload does not contain the checksum; recover it from the authenticated
    // envelope AAD path by reading metadata supplied at finalize time. The row's
    // HMAC binding is verified below and the payload's checksum must be present.
    const candidate = payload as Partial<StoredPayload>;
    if (typeof candidate.documentSha256 !== 'string') throw new ExtractionStoreError('integrity');
    const checked = validatePayload(payload, candidate.documentSha256, row.extractor_version);
    if (checked.status !== row.status || checked.retryable !== (row.retryable === 1)) {
      throw new ExtractionStoreError('integrity');
    }
    const expected = documentBinding(keys, row.document_id, checked.documentSha256, row.extractor_version);
    if (!expected.equals(row.document_sha256_binding)) throw new ExtractionStoreError('integrity');
    return {
      id: row.id, ownerId: row.owner_id, caseId: row.case_id, documentId: row.document_id,
      extractorVersion: row.extractor_version, status: checked.status, retryable: checked.retryable,
      dataVersion: row.data_version, outcome: checked.outcome,
      createdAt: row.created_at, updatedAt: row.updated_at,
    };
  }

  const claim = (input: ClaimInput): ClaimResult => {
    const document = ownedDocument(input.ownerId, input.caseId, input.documentId);
    const existing = db.prepare('SELECT * FROM private_extractions WHERE owner_id = ? AND case_id = ? AND document_id = ? AND extractor_version = ?')
      .get(input.ownerId, input.caseId, input.documentId, input.extractorVersion) as ExtractionRow | undefined;
    if (existing) {
      reviewContinuity(existing, document!.sha256);
      const record = decode(existing, document!.sha256);
      if (input.retry === true && record.status === 'failed' && record.retryable) {
        const attemptId = newId('attempt');
        const tx = db.transaction(() => {
          db.prepare('DELETE FROM private_extractions WHERE id = ? AND owner_id = ?').run(record.id, input.ownerId);
          db.prepare('INSERT INTO private_extraction_processing (attempt_id, owner_id, document_id, started_at) VALUES (?, ?, ?, ?)').run(attemptId, input.ownerId, input.documentId, now());
        });
        tx();
        return { kind: 'claimed', attemptId };
      }
      return { kind: 'replay', record };
    }
    const claimRow = db.prepare('SELECT attempt_id FROM private_extraction_processing WHERE owner_id = ? AND document_id = ?')
      .get(input.ownerId, input.documentId) as { attempt_id: string } | undefined;
    if (claimRow) return { kind: 'busy' };
    const attemptId = newId('attempt');
    db.prepare('INSERT INTO private_extraction_processing (attempt_id, owner_id, document_id, started_at) VALUES (?, ?, ?, ?)')
      .run(attemptId, input.ownerId, input.documentId, now());
    return { kind: 'claimed', attemptId };
  };

  const finalize = (input: FinalizeInput): { status: 'stored' | 'not-claimed' } => {
    const claimRow = db.prepare('SELECT attempt_id, owner_id, document_id FROM private_extraction_processing WHERE attempt_id = ?').get(input.attemptId) as { attempt_id: string; owner_id: string; document_id: string } | undefined;
    if (!claimRow || claimRow.owner_id !== input.ownerId || claimRow.document_id !== input.documentId) {
      return { status: 'not-claimed' };
    }
    const document = ownedDocument(input.ownerId, input.caseId, input.documentId);
    if (document.sha256 !== input.documentSha256) throw new ExtractionStoreError('integrity');
    const payload = payloadFor(input.outcome);
    validatePayload(JSON.parse(JSON.stringify(payload)), input.documentSha256, input.extractorVersion);
    const id = newId('ext');
    const envelope = sealEnvelope(keys, 'extraction', aad({ id, owner_id: input.ownerId, case_id: input.caseId, document_id: input.documentId, extractor_version: input.extractorVersion }, 1, input.documentSha256), Buffer.from(JSON.stringify(payload), 'utf8'));
    const binding = documentBinding(keys, input.documentId, input.documentSha256, input.extractorVersion);
    const tx = db.transaction(() => {
      const claimed = db.prepare('DELETE FROM private_extraction_processing WHERE attempt_id = ? AND owner_id = ? AND document_id = ?')
        .run(input.attemptId, input.ownerId, input.documentId);
      if (claimed.changes !== 1) return { status: 'not-claimed' as const };
      db.prepare(`INSERT INTO private_extractions
        (id, owner_id, case_id, document_id, extractor_version, status, retryable, payload, payload_version, document_sha256_binding, data_version, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?, ?)`)
        .run(id, input.ownerId, input.caseId, input.documentId, input.extractorVersion, input.outcome.status, input.outcome.retryable ? 1 : 0, envelope, binding, now(), now());
      return { status: 'stored' as const };
    });
    return tx();
  };

  const discard = (input: { attemptId: string; ownerId: string }): boolean =>
    db.prepare('DELETE FROM private_extraction_processing WHERE attempt_id = ? AND owner_id = ?').run(input.attemptId, input.ownerId).changes === 1;

  function reviewContinuity(row: ExtractionRow, documentSha256: string): void {
    const reviews = db.prepare('SELECT field_id, revision, payload, created_at FROM private_extraction_reviews WHERE extraction_id = ? ORDER BY revision ASC').all(row.id) as { field_id: string; revision: number; payload: Buffer; created_at: number }[];
    if (reviews.length !== row.data_version - 1) throw new ExtractionStoreError('integrity');
    const previousByField = new Map<string, number>();
    for (let index = 0; index < reviews.length; index++) {
      const review = reviews[index]!;
      if (review.revision !== index + 2) throw new ExtractionStoreError('integrity');
      try {
        const value = JSON.parse(openEnvelope(keys, 'extraction', buildExtractionAad({ kind: 'review', ownerId: row.owner_id, caseId: row.case_id, documentId: row.document_id, extractionId: row.id, recordId: review.field_id, revision: review.revision, payloadVersion: 1, documentSha256, extractorVersion: row.extractor_version }), review.payload).toString('utf8')) as Record<string, unknown>;
        const payloadKeys = Object.keys(value).sort();
        const expectedKeys = ['action', 'fieldId', 'original', 'previousRevision', 'reviewedAt', 'revision', 'schema', 'value'].sort();
        if (
          payloadKeys.length !== expectedKeys.length ||
          !expectedKeys.every((key, position) => key === payloadKeys[position]) ||
          value['schema'] !== 'psc-ext-review/1' ||
          value['revision'] !== review.revision ||
          value['fieldId'] !== review.field_id ||
          value['reviewedAt'] !== review.created_at
        ) {
          throw new ExtractionStoreError('integrity');
        }
        const expectedPrevious = previousByField.get(review.field_id) ?? null;
        if (value['previousRevision'] !== expectedPrevious) throw new ExtractionStoreError('integrity');
        previousByField.set(review.field_id, review.revision);
      } catch {
        throw new ExtractionStoreError('integrity');
      }
    }
  }
  const readLatest = (input: { ownerId: string; caseId: string; documentId: string }): StoredExtraction | null => {
    const document = ownedDocument(input.ownerId, input.caseId, input.documentId);
    const row = db.prepare('SELECT * FROM private_extractions WHERE owner_id = ? AND case_id = ? AND document_id = ? ORDER BY created_at DESC LIMIT 1')
      .get(input.ownerId, input.caseId, input.documentId) as ExtractionRow | undefined;
    if (!row) return null;
    reviewContinuity(row, document.sha256);
    return decode(row, document.sha256);
  };

  const inProgress = (input: { ownerId: string; caseId: string; documentId: string }): boolean => {
    ownedDocument(input.ownerId, input.caseId, input.documentId);
    return (
      db
        .prepare(
          'SELECT 1 AS present FROM private_extraction_processing WHERE owner_id = ? AND document_id = ?',
        )
        .get(input.ownerId, input.documentId) !== undefined
    );
  };

  const purgeDocument = (input: { ownerId: string; caseId: string; documentId: string }): void => {
    ownedDocument(input.ownerId, input.caseId, input.documentId);
    const tx = db.transaction(() => {
      db.prepare('DELETE FROM private_extraction_reviews WHERE owner_id = ? AND case_id = ? AND document_id = ?').run(input.ownerId, input.caseId, input.documentId);
      db.prepare('DELETE FROM private_manual_assertions WHERE owner_id = ? AND case_id = ? AND document_id = ?').run(input.ownerId, input.caseId, input.documentId);
      db.prepare('DELETE FROM private_extraction_invalidation WHERE owner_id = ? AND document_id = ?').run(input.ownerId, input.documentId);
      db.prepare('DELETE FROM private_extractions WHERE owner_id = ? AND case_id = ? AND document_id = ?').run(input.ownerId, input.caseId, input.documentId);
      db.prepare('DELETE FROM private_extraction_processing WHERE owner_id = ? AND document_id = ?').run(input.ownerId, input.documentId);
    });
    tx();
  };

  const reconcile = (): { removedClaims: number } => {
    const result = db.prepare('DELETE FROM private_extraction_processing').run();
    return { removedClaims: result.changes };
  };

  // Case-scoped purge. Ownership and readiness are authorized by the caller
  // (privateStore's case-deletion transaction) before this runs; rows are
  // scoped by owner and case so a mismatch deletes nothing outside them.
  const purgeCase = (input: { ownerId: string; caseId: string }): void => {
    const tx = db.transaction(() => {
      db.prepare('DELETE FROM private_extraction_reviews WHERE owner_id = ? AND case_id = ?').run(input.ownerId, input.caseId);
      db.prepare('DELETE FROM private_manual_assertions WHERE owner_id = ? AND case_id = ?').run(input.ownerId, input.caseId);
      db.prepare(`DELETE FROM private_extraction_invalidation WHERE owner_id = ?
        AND document_id IN (SELECT id FROM private_documents WHERE owner_id = ? AND case_id = ?)`)
        .run(input.ownerId, input.ownerId, input.caseId);
      db.prepare(`DELETE FROM private_extraction_processing WHERE owner_id = ?
        AND document_id IN (SELECT id FROM private_documents WHERE owner_id = ? AND case_id = ?)`)
        .run(input.ownerId, input.ownerId, input.caseId);
      db.prepare('DELETE FROM private_extractions WHERE owner_id = ? AND case_id = ?').run(input.ownerId, input.caseId);
    });
    tx();
  };

  return { claim, finalize, discard, readLatest, inProgress, purgeDocument, purgeCase, reconcile };
}
