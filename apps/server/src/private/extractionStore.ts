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
import { EXTRACTOR_VERSION } from './extractionLimits.mjs';

export interface PendingInvalidation {
  oldExtractorVersions: string[];
  newExtractorVersion: string;
  reviewLoss: boolean;
  deletionAt: number;
}

export interface InvalidationSweep {
  expiredNotices: number;
  removedExtractions: number;
}

export interface AcknowledgementResult {
  acknowledged: true;
  deletionAt: number;
}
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
  | { kind: 'rate-limited'; retryAfterSeconds: number }
  | { kind: 'replay'; record: StoredExtraction };
export interface FinalizeInput extends ClaimInput {
  attemptId: string;
  outcome: StoredOutcome;
}
export interface ExtractionStore {
  claim(input: ClaimInput): ClaimResult;
  /** F-07: mark the reserved start as an actual engine start (never refunded afterwards). */
  markStarted(input: { attemptId: string; ownerId: string }): boolean;
  /** F-07: refund a reservation for a run that never started (pre-spawn engine refusal). */
  refundStart(input: { attemptId: string; ownerId: string }): boolean;
  finalize(input: FinalizeInput): { status: 'stored' | 'not-claimed' };
  discard(input: { attemptId: string; ownerId: string }): boolean;
  readLatest(input: { ownerId: string; caseId: string; documentId: string }): StoredExtraction | null;
  inProgress(input: { ownerId: string; caseId: string; documentId: string }): boolean;
  purgeDocument(input: { ownerId: string; caseId: string; documentId: string }): void;
  purgeCase(input: { ownerId: string; caseId: string }): void;
  /** F-07: reserve a PATCH/manual mutation slot in the fixed account window. */
  reserveMutation(input: { ownerId: string; scope?: string; limit?: number; windowMs?: number }):
    | { ok: true }
    | { ok: false; retryAfterSeconds: number };
  /** F-08/§19: pending deadline warnings for one owned document. */
  pendingInvalidation(input: { ownerId: string; documentId: string }): PendingInvalidation | null;
  /** §19: explicit destructive acknowledgement of all pending outdated data. */
  acknowledgeInvalidation(input: { ownerId: string; caseId: string; documentId: string }): AcknowledgementResult | null;
  /** §19: deadline sweep; overdue data/notices must never be served. */
  sweepExpired(input?: { now?: number }): InvalidationSweep;
  /** §19: earliest persisted notice deadline, or null when none is pending. */
  nextInvalidationDeadline(): number | null;
  reconcile(): { removedClaims: number; refundedReservations: number; removedStale: number };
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
  constructor(readonly reason: 'not-found' | 'busy' | 'integrity' | 'invalid' | 'rate') {
    super(`extraction-${reason}`);
  }
}

const START_SCOPE = 'extract-start';
const PATCH_SCOPE = 'patch';
const DEFAULT_START_LIMIT = 10;
const DEFAULT_START_WINDOW_MS = 10 * 60_000;
const DEFAULT_PATCH_LIMIT = 60;
const DEFAULT_PATCH_WINDOW_MS = 60_000;
const newId = (prefix: string): string => `${prefix}_${randomBytes(16).toString('base64url')}`;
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

interface ReservationRow { attempt_id: string; owner_id: string; scope: string; window_start: number; started: number }

export function createExtractionStore(options: {
  db: Database.Database;
  keys: PrivateKeys;
  privateStore: DocumentLookup;
  now?: () => number;
  /** F-07: the extraction-start budget counts actual engine starts only. */
  rateLimit?: { limit?: number; windowMs?: number };
  /** Current extractor generation; reads and reconciliation are bound to it. */
  extractorVersion?: string;
}): ExtractionStore {
  const { db, keys, privateStore } = options;
  const now = options.now ?? Date.now;
  const currentExtractorVersion = options.extractorVersion ?? EXTRACTOR_VERSION;
  const startLimit = options.rateLimit?.limit ?? DEFAULT_START_LIMIT;
  const startWindowMs = options.rateLimit?.windowMs ?? DEFAULT_START_WINDOW_MS;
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

  function windowFor(time: number, windowMs = startWindowMs): number {
    return Math.floor(time / windowMs) * windowMs;
  }
  function retryAfterSeconds(windowStart: number, time: number, windowMs = startWindowMs): number {
    return Math.max(1, Math.ceil((windowStart + windowMs - time) / 1000));
  }
  function refundReservation(reservation: { owner_id: string; scope: string; window_start: number }): void {
    db.prepare(
      `UPDATE private_extraction_rate_windows
       SET used = CASE WHEN used > 0 THEN used - 1 ELSE 0 END
       WHERE owner_id = ? AND scope = ? AND window_start = ?`,
    ).run(reservation.owner_id, reservation.scope, reservation.window_start);
  }
  /** Settles and removes attempt reservations for a scope predicate (refund only if never started). */
  function settleReservations(where: string, params: unknown[]): void {
    const rows = db
      .prepare(`SELECT owner_id, scope, window_start, started FROM private_extraction_reservations WHERE ${where}`)
      .all(...params) as Array<Pick<ReservationRow, 'owner_id' | 'scope' | 'window_start' | 'started'>>;
    for (const row of rows) if (row.started === 0) refundReservation(row);
    db.prepare(`DELETE FROM private_extraction_reservations WHERE ${where}`).run(...params);
  }
  function reserveWindow(
    ownerId: string,
    scope: string,
    limit: number,
    windowMs: number,
    time: number,
  ): { ok: true } | { ok: false; retry: number } {
    const windowStart = windowFor(time, windowMs);
    try {
      const row = db
        .prepare('SELECT used FROM private_extraction_rate_windows WHERE owner_id = ? AND scope = ? AND window_start = ?')
        .get(ownerId, scope, windowStart) as { used: number } | undefined;
      if ((row?.used ?? 0) >= limit) {
        return { ok: false, retry: retryAfterSeconds(windowStart, time, windowMs) };
      }
      db.prepare(
        `INSERT INTO private_extraction_rate_windows (owner_id, scope, window_start, used)
         VALUES (?, ?, ?, 1)
         ON CONFLICT(owner_id, scope, window_start) DO UPDATE SET used = used + 1`,
      ).run(ownerId, scope, windowStart);
      db.prepare('DELETE FROM private_extraction_rate_windows WHERE owner_id = ? AND scope = ? AND window_start < ?')
        .run(ownerId, scope, windowStart - windowMs);
      return { ok: true };
    } catch {
      // Counter/database failure must fail closed (F-07), never silently unlimited.
      throw new ExtractionStoreError('rate');
    }
  }

  function reserveStart(ownerId: string, time: number): { ok: true } | { ok: false; retry: number } {
    return reserveWindow(ownerId, START_SCOPE, startLimit, startWindowMs, time);
  }

  /** F-07 §18: PATCH/manual limiter counts accepted mutation requests after auth/parsing. */
  const reserveMutation = (input: { ownerId: string; scope?: string; limit?: number; windowMs?: number }):
    | { ok: true }
    | { ok: false; retryAfterSeconds: number } => {
    const result = reserveWindow(
      input.ownerId,
      input.scope ?? PATCH_SCOPE,
      input.limit ?? DEFAULT_PATCH_LIMIT,
      input.windowMs ?? DEFAULT_PATCH_WINDOW_MS,
      now(),
    );
    return result.ok ? { ok: true } : { ok: false, retryAfterSeconds: result.retry };
  };

  const claim = (input: ClaimInput): ClaimResult => {
    ownedDocument(input.ownerId, input.caseId, input.documentId);
    const time = now();
    const existing = db.prepare('SELECT * FROM private_extractions WHERE owner_id = ? AND case_id = ? AND document_id = ? AND extractor_version = ?')
      .get(input.ownerId, input.caseId, input.documentId, input.extractorVersion) as ExtractionRow | undefined;
    if (existing) {
      const document = ownedDocument(input.ownerId, input.caseId, input.documentId);
      reviewContinuity(existing, document.sha256);
      const record = decode(existing, document.sha256);
      if (input.retry === true && record.status === 'failed' && record.retryable) {
        return db.transaction((): ClaimResult => {
          const reservation = reserveStart(input.ownerId, time);
          if (!reservation.ok) return { kind: 'rate-limited', retryAfterSeconds: reservation.retry };
          const attemptId = newId('attempt');
          db.prepare('DELETE FROM private_extractions WHERE id = ? AND owner_id = ?').run(record.id, input.ownerId);
          db.prepare('INSERT INTO private_extraction_processing (attempt_id, owner_id, document_id, started_at) VALUES (?, ?, ?, ?)')
            .run(attemptId, input.ownerId, input.documentId, time);
          db.prepare('INSERT INTO private_extraction_reservations (attempt_id, owner_id, scope, window_start, started) VALUES (?, ?, ?, ?, 0)')
            .run(attemptId, input.ownerId, START_SCOPE, windowFor(time));
          return { kind: 'claimed', attemptId };
        })();
      }
      return { kind: 'replay', record };
    }
    return db.transaction((): ClaimResult => {
      const claimRow = db.prepare('SELECT attempt_id FROM private_extraction_processing WHERE owner_id = ? AND document_id = ?')
        .get(input.ownerId, input.documentId) as { attempt_id: string } | undefined;
      if (claimRow) return { kind: 'busy' };
      const reservation = reserveStart(input.ownerId, time);
      if (!reservation.ok) return { kind: 'rate-limited', retryAfterSeconds: reservation.retry };
      const attemptId = newId('attempt');
      db.prepare('INSERT INTO private_extraction_processing (attempt_id, owner_id, document_id, started_at) VALUES (?, ?, ?, ?)')
        .run(attemptId, input.ownerId, input.documentId, time);
      db.prepare('INSERT INTO private_extraction_reservations (attempt_id, owner_id, scope, window_start, started) VALUES (?, ?, ?, ?, 0)')
        .run(attemptId, input.ownerId, START_SCOPE, windowFor(time));
      return { kind: 'claimed', attemptId };
    })();
  };

  const markStarted = (input: { attemptId: string; ownerId: string }): boolean =>
    db.prepare('UPDATE private_extraction_reservations SET started = 1 WHERE attempt_id = ? AND owner_id = ?')
      .run(input.attemptId, input.ownerId).changes === 1;

  /** Refunds a reservation exactly once and removes it; the engine refused before spawning. */
  const refundStart = (input: { attemptId: string; ownerId: string }): boolean =>
    db.transaction((): boolean => {
      const reservation = db
        .prepare('SELECT owner_id, scope, window_start FROM private_extraction_reservations WHERE attempt_id = ? AND owner_id = ?')
        .get(input.attemptId, input.ownerId) as Pick<ReservationRow, 'owner_id' | 'scope' | 'window_start'> | undefined;
      if (reservation === undefined) return false;
      refundReservation(reservation);
      db.prepare('DELETE FROM private_extraction_reservations WHERE attempt_id = ? AND owner_id = ?')
        .run(input.attemptId, input.ownerId);
      return true;
    })();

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
      // The engine ran, so the reservation is settled without a refund.
      db.prepare('DELETE FROM private_extraction_reservations WHERE attempt_id = ? AND owner_id = ?')
        .run(input.attemptId, input.ownerId);
      // §19: never destroy an outdated generation while an unacknowledged
      // deadline warning exists. The extract route blocks this case; this is
      // the store-level race guard.
      const pending = db
        .prepare('SELECT 1 AS present FROM private_extraction_invalidation WHERE owner_id = ? AND document_id = ? AND expires_at > ?')
        .get(input.ownerId, input.documentId, now());
      if (pending === undefined) {
        db.prepare('DELETE FROM private_extractions WHERE document_id = ? AND extractor_version <> ?')
          .run(input.documentId, input.extractorVersion);
        db.prepare('DELETE FROM private_extraction_invalidation WHERE owner_id = ? AND document_id = ?')
          .run(input.ownerId, input.documentId);
      }
      return { status: 'stored' as const };
    });
    return tx();
  };

  const discard = (input: { attemptId: string; ownerId: string }): boolean =>
    db.transaction((): boolean => {
      settleReservations('attempt_id = ? AND owner_id = ?', [input.attemptId, input.ownerId]);
      return db.prepare('DELETE FROM private_extraction_processing WHERE attempt_id = ? AND owner_id = ?')
        .run(input.attemptId, input.ownerId).changes === 1;
    })();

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
    // §5.5/T-I-7: only the current extractor generation is ever served.
    const row = db.prepare('SELECT * FROM private_extractions WHERE owner_id = ? AND case_id = ? AND document_id = ? AND extractor_version = ? ORDER BY created_at DESC, id DESC LIMIT 1')
      .get(input.ownerId, input.caseId, input.documentId, currentExtractorVersion) as ExtractionRow | undefined;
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
    // Deliberately does not require a ready document: deletion must also work for
    // an `error`/`deleting` document being retried (contract §9.1). Ownership is
    // required by the privateStore deletion transaction that calls this.
    const tx = db.transaction(() => {
      const attempts = db.prepare('SELECT attempt_id FROM private_extraction_processing WHERE owner_id = ? AND document_id = ?')
        .all(input.ownerId, input.documentId) as Array<{ attempt_id: string }>;
      for (const attempt of attempts) {
        settleReservations('attempt_id = ? AND owner_id = ?', [attempt.attempt_id, input.ownerId]);
      }
      db.prepare('DELETE FROM private_extraction_reviews WHERE owner_id = ? AND case_id = ? AND document_id = ?').run(input.ownerId, input.caseId, input.documentId);
      db.prepare('DELETE FROM private_manual_assertions WHERE owner_id = ? AND case_id = ? AND document_id = ?').run(input.ownerId, input.caseId, input.documentId);
      db.prepare('DELETE FROM private_extraction_invalidation WHERE owner_id = ? AND document_id = ?').run(input.ownerId, input.documentId);
      db.prepare('DELETE FROM private_extractions WHERE owner_id = ? AND case_id = ? AND document_id = ?').run(input.ownerId, input.caseId, input.documentId);
      db.prepare('DELETE FROM private_extraction_processing WHERE owner_id = ? AND document_id = ?').run(input.ownerId, input.documentId);
    });
    tx();
  };

  const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

  const pendingInvalidation = (input: { ownerId: string; documentId: string }): PendingInvalidation | null => {
    const rows = db
      .prepare(`SELECT i.old_version, i.new_version, i.expires_at, i.created_at,
        (SELECT COUNT(*) FROM private_extraction_reviews r
          JOIN private_extractions e ON e.id = r.extraction_id
          WHERE e.owner_id = i.owner_id AND e.document_id = i.document_id
            AND e.extractor_version = i.old_version) AS reviews
        FROM private_extraction_invalidation i
        WHERE i.owner_id = ? AND i.document_id = ? AND i.expires_at > ?
        ORDER BY i.expires_at ASC, i.old_version ASC`)
      .all(input.ownerId, input.documentId, now()) as Array<{
      old_version: string;
      new_version: string;
      expires_at: number;
      created_at: number;
      reviews: number;
    }>;
    if (rows.length === 0) return null;
    const latest = [...rows].sort((a, b) => b.created_at - a.created_at)[0]!;
    return {
      oldExtractorVersions: rows.map((row) => row.old_version).sort(),
      newExtractorVersion: latest.new_version,
      reviewLoss: rows.some((row) => row.reviews > 0),
      deletionAt: Math.min(...rows.map((row) => row.expires_at)),
    };
  };

  const sweepExpired = (input?: { now?: number }): InvalidationSweep => {
    const deadline = input?.now ?? now();
    return db.transaction((): InvalidationSweep => {
      const expired = db
        .prepare('SELECT owner_id, document_id, old_version FROM private_extraction_invalidation WHERE expires_at <= ?')
        .all(deadline) as Array<{ owner_id: string; document_id: string; old_version: string }>;
      let removedExtractions = 0;
      for (const row of expired) {
        removedExtractions += db
          .prepare(`DELETE FROM private_extractions
            WHERE owner_id = ? AND document_id = ? AND extractor_version = ?
              AND extractor_version <> ?`)
          .run(row.owner_id, row.document_id, row.old_version, currentExtractorVersion).changes;
      }
      const expiredNotices = expired.length;
      if (expired.length > 0) {
        db.prepare('DELETE FROM private_extraction_invalidation WHERE expires_at <= ?').run(deadline);
      }
      // Invariant: a notice without its outdated extraction row is stale.
      db.prepare(`DELETE FROM private_extraction_invalidation
        WHERE NOT EXISTS (
          SELECT 1 FROM private_extractions e
          WHERE e.owner_id = private_extraction_invalidation.owner_id
            AND e.document_id = private_extraction_invalidation.document_id
            AND e.extractor_version = private_extraction_invalidation.old_version
            AND e.extractor_version <> ?
        )`).run(currentExtractorVersion);
      return { expiredNotices, removedExtractions };
    })();
  };

  const nextInvalidationDeadline = (): number | null => {
    const row = db
      .prepare('SELECT MIN(expires_at) AS deadline FROM private_extraction_invalidation')
      .get() as { deadline: number | null };
    return row.deadline;
  };

  const acknowledgeInvalidation = (input: {
    ownerId: string;
    caseId: string;
    documentId: string;
  }): AcknowledgementResult | null =>
    db.transaction((): AcknowledgementResult | null => {
      const rows = db
        .prepare(`SELECT old_version, expires_at FROM private_extraction_invalidation
          WHERE owner_id = ? AND document_id = ? AND expires_at > ?`)
        .all(input.ownerId, input.documentId, now()) as Array<{ old_version: string; expires_at: number }>;
      if (rows.length === 0) return null;
      for (const row of rows) {
        db.prepare(`DELETE FROM private_extractions
          WHERE owner_id = ? AND case_id = ? AND document_id = ? AND extractor_version = ?
            AND extractor_version <> ?`)
          .run(input.ownerId, input.caseId, input.documentId, row.old_version, currentExtractorVersion);
      }
      db.prepare('DELETE FROM private_extraction_invalidation WHERE owner_id = ? AND document_id = ?')
        .run(input.ownerId, input.documentId);
      return { acknowledged: true, deletionAt: Math.min(...rows.map((row) => row.expires_at)) };
    })();

  const reconcile = (): { removedClaims: number; refundedReservations: number; removedStale: number } =>
    db.transaction(() => {
      const reservations = db
        .prepare('SELECT owner_id, scope, window_start, started FROM private_extraction_reservations')
        .all() as Array<Pick<ReservationRow, 'owner_id' | 'scope' | 'window_start' | 'started'>>;
      let refundedReservations = 0;
      for (const reservation of reservations) {
        if (reservation.started === 0) {
          refundReservation(reservation);
          refundedReservations += 1;
        }
      }
      db.prepare('DELETE FROM private_extraction_reservations').run();
      const removedClaims = db.prepare('DELETE FROM private_extraction_processing').run().changes;

      // §19 deadline enforcement: overdue data/notices are destroyed first.
      const sweep = sweepExpired({ now: now() });

      // Rows bound to non-ready documents/cases (deletion lifecycle) are
      // removed; their notices cannot survive.
      const removedStale =
        db.prepare(`DELETE FROM private_extractions
          WHERE document_id NOT IN (SELECT id FROM private_documents WHERE status = 'ready')
             OR case_id NOT IN (SELECT id FROM private_cases WHERE status = 'ready')`)
          .run().changes + sweep.removedExtractions;
      db.prepare(`DELETE FROM private_extraction_invalidation
        WHERE NOT EXISTS (
          SELECT 1 FROM private_documents d JOIN private_cases c ON c.id = d.case_id
          WHERE d.id = private_extraction_invalidation.document_id
            AND d.owner_id = private_extraction_invalidation.owner_id
            AND d.status = 'ready' AND c.status = 'ready'
        )`).run();

      // §19: outdated generations for ready bindings are never served but are
      // retained encrypted for at most 30 days with a deadline warning. A later
      // upgrade refreshes new_version without moving created_at/expires_at.
      const outdated = db
        .prepare(`SELECT DISTINCT e.owner_id, e.document_id, e.extractor_version
          FROM private_extractions e
          JOIN private_documents d ON d.id = e.document_id AND d.owner_id = e.owner_id AND d.case_id = e.case_id
          JOIN private_cases c ON c.id = e.case_id AND c.owner_id = e.owner_id
          WHERE e.extractor_version <> ? AND d.status = 'ready' AND c.status = 'ready'`)
        .all(currentExtractorVersion) as Array<{ owner_id: string; document_id: string; extractor_version: string }>;
      const notice = db.prepare(`INSERT INTO private_extraction_invalidation
        (owner_id, document_id, old_version, new_version, created_at, expires_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(owner_id, document_id, old_version) DO UPDATE SET new_version = excluded.new_version`);
      for (const row of outdated) {
        notice.run(row.owner_id, row.document_id, row.extractor_version, currentExtractorVersion, now(), now() + THIRTY_DAYS_MS);
      }

      return { removedClaims, refundedReservations, removedStale };
    })();

  // Case-scoped purge. Ownership and readiness are authorized by the caller
  // (privateStore's case-deletion transaction) before this runs; rows are
  // scoped by owner and case so a mismatch deletes nothing outside them.
  const purgeCase = (input: { ownerId: string; caseId: string }): void => {
    const tx = db.transaction(() => {
      const attempts = db.prepare(`SELECT attempt_id FROM private_extraction_processing WHERE owner_id = ?
        AND document_id IN (SELECT id FROM private_documents WHERE owner_id = ? AND case_id = ?)`)
        .all(input.ownerId, input.ownerId, input.caseId) as Array<{ attempt_id: string }>;
      for (const attempt of attempts) {
        settleReservations('attempt_id = ? AND owner_id = ?', [attempt.attempt_id, input.ownerId]);
      }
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

  return { claim, markStarted, refundStart, finalize, discard, readLatest, inProgress, reserveMutation, pendingInvalidation, acknowledgeInvalidation, sweepExpired, nextInvalidationDeadline, purgeDocument, purgeCase, reconcile };
}
