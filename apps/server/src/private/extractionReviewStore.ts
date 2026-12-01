import { randomBytes } from 'node:crypto';
import type Database from 'better-sqlite3';
import { buildExtractionAad, openEnvelope, sealEnvelope, type PrivateKeys } from './crypto';
import { FIELD_KEYS, hasBidiControls, isWhitespaceOnly, type Field } from './extractionCanonical.mjs';
import { ExtractionStoreError, type ExtractionStore, type StoredExtraction } from './extractionStore';

export type ReviewAction = 'confirm' | 'correct' | 'mark-unknown' | 'revert';
export interface ReviewInput {
  ownerId: string; caseId: string; documentId: string; extractionId: string; fieldId: string;
  action: ReviewAction; value?: string; expectedDataVersion: number;
}
/** Immutable original provenance copied into every review (contract §8.2). */
export interface ReviewOriginal {
  state: 'extracted' | 'unknown';
  unknownReason: 'not-found' | 'not-found-in-extracted-pages' | 'candidates-withheld' | null;
  source: { page: number; start: number; end: number } | null;
}
export interface ReviewRecord {
  id: string; extractionId: string; fieldId: string; revision: number; dataVersion: number;
  action: ReviewAction; value: string | null;
  original: ReviewOriginal; previousRevision: number | null; reviewedAt: number;
}
export type ReviewResult =
  | { status: 'stored'; revision: number; dataVersion: number }
  | { status: 'version-conflict'; dataVersion: number }
  | { status: 'invalid-value' | 'not-found' | 'not-reviewable' | 'review-not-allowed' | 'review-limit' | 'unavailable' };
/** Latest authenticated review per field, plus the append-only revision count. */
export interface FieldReviewState {
  action: ReviewAction;
  value: string | null;
  revision: number;
  reviewedAt: number;
  original: ReviewOriginal;
  previousRevision: number | null;
}
export interface ExtractionReviews {
  latest: Map<string, FieldReviewState>;
  counts: Map<string, number>;
}
export interface ExtractionReviewStore {
  addReview(input: ReviewInput): ReviewResult;
  latest(input: { ownerId: string; extractionId: string; fieldId: string }): ReviewRecord | null;
  readAll(input: {
    ownerId: string;
    caseId: string;
    documentId: string;
    extractionId: string;
  }): ExtractionReviews | null;
}
interface DocLookup { getDocument(ownerId: string, caseId: string, id: string): { id: string; caseId: string; ownerId: string; status: string; sha256: string } | null }
interface ExtractionReader { readLatest(input: { ownerId: string; caseId: string; documentId: string }): StoredExtraction | null }
interface ExtractionRow { id: string; owner_id: string; case_id: string; document_id: string; extractor_version: string; status: string; data_version: number }
interface ReviewRow { id: string; extraction_id: string; owner_id: string; case_id: string; document_id: string; field_id: string; revision: number; state: string; payload: Buffer; payload_version: number; created_at: number }
interface ReviewPayload {
  schema: 'psc-ext-review/1';
  fieldId: string;
  revision: number;
  action: ReviewAction;
  value: string | null;
  original: ReviewOriginal;
  previousRevision: number | null;
  reviewedAt: number;
}

const MAX_FIELD_REVIEWS = 50;
const MAX_EXTRACTION_REVIEWS = 2000;
const FIELD_RE = /^(?:f-[1-9]\d?-\d{1,6}-\d{1,6}|u)-(.+)$/;
const FORBIDDEN_TEXT_RE = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\u200e\u200f\uFFFD\uE000-\uF8FF\u{f0000}-\u{10ffff}]/u;
const UNKNOWN_REASONS = ['not-found', 'not-found-in-extracted-pages', 'candidates-withheld'] as const;
const ACTIONS: readonly ReviewAction[] = ['confirm', 'correct', 'mark-unknown', 'revert'];
const PAYLOAD_KEYS = ['action', 'fieldId', 'original', 'previousRevision', 'reviewedAt', 'revision', 'schema', 'value'];
const ORIGINAL_KEYS = ['state', 'unknownReason', 'source'];
const SOURCE_KEYS = ['page', 'start', 'end'];
const id = (prefix: string) => `${prefix}_${randomBytes(16).toString('hex')}`;

function integrity(): Error {
  return new Error('extraction-review-integrity');
}

function validField(fieldId: string): boolean {
  const match = FIELD_RE.exec(fieldId);
  return match !== null && (FIELD_KEYS as readonly string[]).includes(match[1]!);
}

function wellFormed(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
      i++;
    } else if (code >= 0xdc00 && code <= 0xdfff) return false;
  }
  return true;
}
export function normalizeValue(value: unknown): string | null {
  if (typeof value !== 'string' || value.length < 1 || value.length > 1000) return null;
  const normalized = value.normalize('NFC');
  if (!wellFormed(normalized) || normalized.length < 1 || normalized.length > 1000 ||
    isWhitespaceOnly(normalized) || hasBidiControls(normalized) || FORBIDDEN_TEXT_RE.test(normalized)) return null;
  return normalized;
}

function fieldOriginal(extraction: StoredExtraction, fieldId: string): ReviewOriginal | null {
  if (extraction.outcome.status !== 'ready') return null;
  const field = (extraction.outcome.fields as Field[]).find((candidate) => candidate.id === fieldId);
  if (field === undefined) return null;
  return field.state === 'extracted'
    ? {
        state: 'extracted',
        unknownReason: null,
        source: { page: field.source.page, start: field.source.start, end: field.source.end },
      }
    : { state: 'unknown', unknownReason: field.unknownReason, source: null };
}

function sameOriginal(a: ReviewOriginal, b: ReviewOriginal): boolean {
  if (a.state !== b.state || a.unknownReason !== b.unknownReason) return false;
  if (a.source === null || b.source === null) return a.source === b.source;
  return a.source.page === b.source.page && a.source.start === b.source.start && a.source.end === b.source.end;
}

function exactKeys(value: object, expected: readonly string[]): boolean {
  const keys = Object.keys(value).sort();
  return keys.length === expected.length && [...expected].sort().every((key, index) => key === keys[index]);
}

function validateOriginal(value: unknown): ReviewOriginal {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw integrity();
  if (!exactKeys(value, ORIGINAL_KEYS)) throw integrity();
  const original = value as Partial<ReviewOriginal>;
  if (original.state === 'unknown') {
    if (original.source !== null || !UNKNOWN_REASONS.includes(original.unknownReason as never)) throw integrity();
    return original as ReviewOriginal;
  }
  if (original.state !== 'extracted' || original.unknownReason !== null) throw integrity();
  const source = original.source;
  if (typeof source !== 'object' || source === null || Array.isArray(source)) throw integrity();
  if (!exactKeys(source, SOURCE_KEYS)) throw integrity();
  if (
    !Number.isSafeInteger(source.page) || source.page < 1 ||
    !Number.isSafeInteger(source.start) || source.start < 0 ||
    !Number.isSafeInteger(source.end) || source.end <= source.start
  ) {
    throw integrity();
  }
  return original as ReviewOriginal;
}

function validatePayload(value: unknown, row: ReviewRow): ReviewPayload {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw integrity();
  if (!exactKeys(value, PAYLOAD_KEYS)) throw integrity();
  const payload = value as Partial<ReviewPayload>;
  if (payload.schema !== 'psc-ext-review/1') throw integrity();
  if (payload.fieldId !== row.field_id || payload.revision !== row.revision) throw integrity();
  if (!ACTIONS.includes(payload.action as ReviewAction)) throw integrity();
  if (payload.reviewedAt !== row.created_at || !Number.isSafeInteger(payload.reviewedAt)) throw integrity();
  if (payload.action === 'correct') {
    if (typeof payload.value !== 'string' || normalizeValue(payload.value) !== payload.value) throw integrity();
  } else if (payload.value !== null) {
    throw integrity();
  }
  const previous = payload.previousRevision;
  if (previous !== null && (typeof previous !== 'number' || !Number.isSafeInteger(previous) || previous < 2)) {
    throw integrity();
  }
  validateOriginal(payload.original);
  return payload as ReviewPayload;
}

export function createExtractionReviewStore(options: {
  db: Database.Database; keys: PrivateKeys; privateStore: DocLookup; extractionStore: Pick<ExtractionStore, 'readLatest'>; now?: () => number;
}): ExtractionReviewStore {
  const { db, keys, privateStore, extractionStore } = options;
  const now = options.now ?? Date.now;

  function extraction(ownerId: string, caseId: string, documentId: string, extractionId: string): ExtractionRow | null {
    const row = db.prepare('SELECT * FROM private_extractions WHERE id = ? AND owner_id = ? AND case_id = ? AND document_id = ? AND status = ?')
      .get(extractionId, ownerId, caseId, documentId, 'ready') as ExtractionRow | undefined;
    if (!row) return null;
    const document = privateStore.getDocument(ownerId, caseId, documentId);
    return document && document.ownerId === ownerId && document.caseId === caseId && document.status === 'ready' ? row : null;
  }

  function aad(row: { extractionId: string; ownerId: string; caseId: string; documentId: string; documentSha256: string; extractorVersion: string }, revision: number, fieldId: string): string {
    return buildExtractionAad({ kind: 'review', ownerId: row.ownerId, caseId: row.caseId, documentId: row.documentId, extractionId: row.extractionId, recordId: fieldId, revision, payloadVersion: 1, documentSha256: row.documentSha256, extractorVersion: row.extractorVersion });
  }

  function authenticated(input: { ownerId: string; caseId: string; documentId: string; extractionId: string }): StoredExtraction | null {
    try {
      const value = extractionStore.readLatest({ ownerId: input.ownerId, caseId: input.caseId, documentId: input.documentId });
      return value && value.id === input.extractionId ? value : null;
    } catch {
      return null;
    }
  }

  function decode(row: ReviewRow, documentSha256: string, extractorVersion: string): ReviewPayload {
    let value: unknown;
    try {
      value = JSON.parse(
        openEnvelope(
          keys,
          'extraction',
          aad(
            {
              extractionId: row.extraction_id,
              ownerId: row.owner_id,
              caseId: row.case_id,
              documentId: row.document_id,
              documentSha256,
              extractorVersion,
            },
            row.revision,
            row.field_id,
          ),
          row.payload,
        ).toString('utf8'),
      );
    } catch {
      throw integrity();
    }
    return validatePayload(value, row);
  }

  function continuity(extractionId: string, dataVersion: number, documentSha256: string, extractorVersion: string): boolean {
    const rows = db.prepare('SELECT * FROM private_extraction_reviews WHERE extraction_id = ? ORDER BY revision ASC').all(extractionId) as ReviewRow[];
    if (rows.length !== dataVersion - 1) return false;
    const previousByField = new Map<string, number>();
    for (let index = 0; index < rows.length; index++) {
      const row = rows[index]!;
      if (row.revision !== index + 2) return false;
      try {
        const payload = decode(row, documentSha256, extractorVersion);
        const expectedPrevious = previousByField.get(row.field_id) ?? null;
        if (payload.previousRevision !== expectedPrevious) return false;
        previousByField.set(row.field_id, row.revision);
      } catch {
        return false;
      }
    }
    return true;
  }

  function resolveField(extraction: StoredExtraction, fieldId: string, action: ReviewAction): boolean {
    const match = FIELD_RE.exec(fieldId);
    if (!match) return false;
    const fields = (extraction.outcome as { fields?: { id: string; state: string; key: string }[] }).fields ?? [];
    const field = fields.find((candidate) => candidate.id === fieldId);
    if (!field) return false;
    if (field.state === 'unknown') return action === 'mark-unknown' || action === 'revert' || action === 'correct';
    if (field.state === 'extracted') return action !== 'mark-unknown';
    return false;
  }

  function previousRevision(extractionId: string, fieldId: string): number | null {
    const row = db
      .prepare('SELECT MAX(revision) AS revision FROM private_extraction_reviews WHERE extraction_id = ? AND field_id = ?')
      .get(extractionId, fieldId) as { revision: number | null };
    return row.revision ?? null;
  }

  const addReview = (input: ReviewInput): ReviewResult => {
    if (!ACTIONS.includes(input.action)) return { status: 'review-not-allowed' };
    if (!validField(input.fieldId)) return { status: 'not-found' };
    let authenticatedExtraction: StoredExtraction | null;
    try {
      authenticatedExtraction = extractionStore.readLatest({
        ownerId: input.ownerId,
        caseId: input.caseId,
        documentId: input.documentId,
      });
      if (authenticatedExtraction !== null && authenticatedExtraction.id !== input.extractionId) {
        authenticatedExtraction = null;
      }
    } catch (error) {
      if (error instanceof ExtractionStoreError && error.reason === 'not-found') {
        authenticatedExtraction = null;
      } else {
        return { status: 'unavailable' };
      }
    }
    if (authenticatedExtraction === null) {
      const row = db
        .prepare('SELECT status FROM private_extractions WHERE id = ? AND owner_id = ? AND case_id = ? AND document_id = ?')
        .get(input.extractionId, input.ownerId, input.caseId, input.documentId) as { status: string } | undefined;
      if (row !== undefined && row.status !== 'ready') return { status: 'not-reviewable' };
      return { status: 'not-found' };
    }
    if (authenticatedExtraction.status !== 'ready') return { status: 'not-reviewable' };
    // Resource lookup comes before body semantics (§6.2/F-11): an absent field is
    // a 404 even when the correction value would be invalid.
    const fields = (authenticatedExtraction.outcome as { fields?: Array<{ id: string; state: string }> }).fields ?? [];
    const field = fields.find((candidate) => candidate.id === input.fieldId);
    if (field === undefined) return { status: 'not-found' };
    const actionAllowed =
      field.state === 'unknown'
        ? input.action === 'mark-unknown' || input.action === 'correct' || input.action === 'revert'
        : input.action === 'confirm' || input.action === 'correct' || input.action === 'revert';
    if (!actionAllowed) return { status: 'review-not-allowed' };
    // Revert is allowed only when the field already has at least one review (§6.6).
    if (input.action === 'revert' && previousRevision(input.extractionId, input.fieldId) === null) {
      return { status: 'review-not-allowed' };
    }
    if (input.action === 'correct') {
      if (normalizeValue(input.value) === null) return { status: 'invalid-value' };
    } else if (input.value !== undefined) {
      return { status: 'invalid-value' };
    }
    const original = fieldOriginal(authenticatedExtraction, input.fieldId);
    if (original === null) return { status: 'not-found' };
    const row = extraction(input.ownerId, input.caseId, input.documentId, input.extractionId);
    if (!row || row.data_version !== authenticatedExtraction.dataVersion) {
      return { status: 'unavailable' };
    }
    if (row.data_version !== input.expectedDataVersion || !Number.isSafeInteger(input.expectedDataVersion) || input.expectedDataVersion < 1) {
      return { status: 'version-conflict', dataVersion: row.data_version };
    }
    const document = privateStore.getDocument(input.ownerId, input.caseId, input.documentId)!;
    if (!continuity(input.extractionId, row.data_version, document.sha256, row.extractor_version)) {
      return { status: 'unavailable' };
    }
    const fieldCount = (db.prepare('SELECT COUNT(*) AS n FROM private_extraction_reviews WHERE extraction_id = ? AND field_id = ?').get(input.extractionId, input.fieldId) as { n: number }).n;
    const totalCount = (db.prepare('SELECT COUNT(*) AS n FROM private_extraction_reviews WHERE extraction_id = ?').get(input.extractionId) as { n: number }).n;
    if (fieldCount >= MAX_FIELD_REVIEWS || totalCount >= MAX_EXTRACTION_REVIEWS) return { status: 'review-limit' };
    const revision = input.expectedDataVersion + 1;
    const state = input.action === 'confirm' ? 'confirmed' : input.action === 'correct' ? 'corrected' : input.action === 'mark-unknown' ? 'unknown' : 'reverted';
    const payload: ReviewPayload = {
      schema: 'psc-ext-review/1',
      fieldId: input.fieldId,
      revision,
      action: input.action,
      value: input.action === 'correct' ? normalizeValue(input.value)! : null,
      original,
      previousRevision: previousRevision(input.extractionId, input.fieldId),
      reviewedAt: now(),
    };
    const envelope = sealEnvelope(keys, 'extraction', aad({ extractionId: input.extractionId, ownerId: input.ownerId, caseId: input.caseId, documentId: input.documentId, documentSha256: document.sha256, extractorVersion: row.extractor_version }, revision, input.fieldId), Buffer.from(JSON.stringify(payload), 'utf8'));
    const tx = db.transaction((): ReviewResult => {
      const updated = db.prepare('UPDATE private_extractions SET data_version = ?, updated_at = ? WHERE id = ? AND data_version = ? AND status = ?')
        .run(revision, now(), input.extractionId, input.expectedDataVersion, 'ready');
      if (updated.changes !== 1) return { status: 'version-conflict', dataVersion: (db.prepare('SELECT data_version FROM private_extractions WHERE id = ?').get(input.extractionId) as { data_version: number }).data_version };
      db.prepare(`INSERT INTO private_extraction_reviews
        (id, extraction_id, owner_id, case_id, document_id, field_id, revision, state, payload, payload_version, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`)
        .run(id('rev'), input.extractionId, input.ownerId, input.caseId, input.documentId, input.fieldId, revision, state, envelope, payload.reviewedAt);
      return { status: 'stored', revision, dataVersion: revision };
    });
    return tx();
  };

  const latest = (input: { ownerId: string; extractionId: string; fieldId: string }): ReviewRecord | null => {
    const extractionRow = db.prepare('SELECT * FROM private_extractions WHERE id = ? AND owner_id = ?').get(input.extractionId, input.ownerId) as ExtractionRow | undefined;
    if (!extractionRow) return null;
    let auth: StoredExtraction | null;
    try {
      auth = extractionStore.readLatest({ ownerId: input.ownerId, caseId: extractionRow.case_id, documentId: extractionRow.document_id });
    } catch {
      throw new Error('extraction-review-integrity');
    }
    const authDocument = privateStore.getDocument(extractionRow.owner_id, extractionRow.case_id, extractionRow.document_id);
    if (!authDocument) return null;
    if (!auth || auth.id !== input.extractionId || auth.dataVersion !== extractionRow.data_version) return null;
    if (!continuity(input.extractionId, extractionRow.data_version, authDocument.sha256, extractionRow.extractor_version)) throw new Error('extraction-review-integrity');
    if (!resolveField(auth, input.fieldId, 'confirm')) {
      if (!resolveField(auth, input.fieldId, 'revert')) return null;
    }
    const document = privateStore.getDocument(extractionRow.owner_id, extractionRow.case_id, extractionRow.document_id)!;
    const row = db.prepare('SELECT * FROM private_extraction_reviews WHERE extraction_id = ? AND owner_id = ? AND field_id = ? ORDER BY revision DESC LIMIT 1')
      .get(input.extractionId, input.ownerId, input.fieldId) as ReviewRow | undefined;
    if (!row) return null;
    const payload = decode(row, document.sha256, extractionRow.extractor_version);
    const expectedPrevious = db
      .prepare('SELECT MAX(revision) AS revision FROM private_extraction_reviews WHERE extraction_id = ? AND field_id = ? AND revision < ?')
      .get(input.extractionId, input.fieldId, row.revision) as { revision: number | null };
    if (payload.previousRevision !== (expectedPrevious.revision ?? null)) throw integrity();
    const authenticatedOriginal = fieldOriginal(auth, input.fieldId);
    if (authenticatedOriginal === null || !sameOriginal(payload.original, authenticatedOriginal)) throw integrity();
    return {
      id: row.id, extractionId: row.extraction_id, fieldId: row.field_id, revision: row.revision,
      dataVersion: extractionRow.data_version, action: payload.action, value: payload.value,
      original: payload.original, previousRevision: payload.previousRevision, reviewedAt: payload.reviewedAt,
    };
  };

  /** Decrypts and authenticates every revision; any gap, tamper or mismatch fails closed. */
  const readAll = (input: {
    ownerId: string;
    caseId: string;
    documentId: string;
    extractionId: string;
  }): ExtractionReviews | null => {
    const authenticatedExtraction = authenticated(input);
    if (!authenticatedExtraction || authenticatedExtraction.id !== input.extractionId) return null;
    const row = extraction(input.ownerId, input.caseId, input.documentId, input.extractionId);
    if (!row || row.data_version !== authenticatedExtraction.dataVersion) return null;
    const document = privateStore.getDocument(input.ownerId, input.caseId, input.documentId);
    if (!document || document.status !== 'ready') return null;
    if (!continuity(input.extractionId, row.data_version, document.sha256, row.extractor_version)) {
      throw new Error('extraction-review-integrity');
    }
    const rows = db
      .prepare(
        'SELECT * FROM private_extraction_reviews WHERE extraction_id = ? AND owner_id = ? AND case_id = ? AND document_id = ? ORDER BY revision ASC',
      )
      .all(input.extractionId, input.ownerId, input.caseId, input.documentId) as ReviewRow[];
    if (rows.length !== row.data_version - 1) throw new Error('extraction-review-integrity');
    const latestByField = new Map<string, FieldReviewState>();
    const counts = new Map<string, number>();
    for (const [index, review] of rows.entries()) {
      if (review.revision !== index + 2) throw new Error('extraction-review-integrity');
      const payload = decode(review, document.sha256, row.extractor_version);
      const authenticatedOriginal = fieldOriginal(authenticatedExtraction, review.field_id);
      if (authenticatedOriginal === null || !sameOriginal(payload.original, authenticatedOriginal)) {
        throw new Error('extraction-review-integrity');
      }
      counts.set(review.field_id, (counts.get(review.field_id) ?? 0) + 1);
      latestByField.set(review.field_id, {
        action: payload.action,
        value: payload.value,
        revision: payload.revision,
        reviewedAt: payload.reviewedAt,
        original: payload.original,
        previousRevision: payload.previousRevision,
      });
    }
    return { latest: latestByField, counts };
  };

  return { addReview, latest, readAll };
}
