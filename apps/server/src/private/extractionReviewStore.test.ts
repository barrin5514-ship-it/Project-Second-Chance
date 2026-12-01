import { afterEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { buildExtractionAad, loadPrivateKeys, openEnvelope, sealEnvelope, type PrivateKeys } from './crypto';
import { migrateExtractionSchema } from './extractionMigration';
import { extractPdf } from './extractionCore.mjs';
import { helveticaDoc } from './testFixtures/extractionFixtures';
import { createExtractionStore, type ExtractionStore } from './extractionStore';
import { createExtractionReviewStore, type ExtractionReviewStore } from './extractionReviewStore';

const OWNER = 'usr_a';
const CASE = 'case_a';
const DOC = 'doc_a';
const EXTRACTOR = 'myra-l2-engine/r4+pdfjs-dist@6.5.438';
const FIELD = 'f-1-10-35-pre-adverse-notice-marker';

let db: Database.Database | undefined;
let keys: PrivateKeys;
let keyDir: string | undefined;
let extractionStore: ExtractionStore;
let reviewStore: ExtractionReviewStore;
let extractionId: string;

function base(): Database.Database {
  const value = new Database(':memory:');
  value.pragma('foreign_keys = ON');
  value.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY);
    CREATE TABLE private_cases (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL);
    CREATE TABLE private_documents (id TEXT PRIMARY KEY, case_id TEXT NOT NULL, owner_id TEXT NOT NULL, status TEXT NOT NULL);
    CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);
    INSERT INTO users (id) VALUES ('usr_a');
    INSERT INTO private_cases (id, owner_id) VALUES ('case_a','usr_a');
    INSERT INTO private_documents (id, case_id, owner_id, status) VALUES ('doc_a','case_a','usr_a','ready');
    INSERT INTO schema_migrations (version, applied_at) VALUES (1, 1);
  `);
  return value;
}

async function harness(): Promise<void> {
  db = base();
  keyDir = mkdtempSync(join(tmpdir(), 'psc-ext-review-keys-'));
  keys = loadPrivateKeys(keyDir, { allowCreate: true });
  migrateExtractionSchema(db, 1000);
  let sha = '';
  const bytes = await helveticaDoc([['Synthetic pre-adverse action notice'], ['Date: 2026-06-01']]);
  sha = createHash('sha256').update(bytes).digest('hex');
  const privateStore = {
    getDocument(ownerId: string, caseId: string, id: string) {
      return ownerId === OWNER && caseId === CASE && id === DOC
        ? { id: DOC, caseId: CASE, ownerId: OWNER, status: 'ready', sha256: sha }
        : null;
    },
  };
  extractionStore = createExtractionStore({ db, keys, privateStore, now: () => 2000 });
  const outcome = await extractPdf(new Uint8Array(bytes));
  if (outcome.status === 'failed') throw new Error('fixture failed');
  const claim = extractionStore.claim({ ownerId: OWNER, caseId: CASE, documentId: DOC, documentSha256: sha, extractorVersion: EXTRACTOR });
  expect(claim.kind).toBe('claimed');
  if (claim.kind !== 'claimed') throw new Error('not claimed');
  const final = extractionStore.finalize({ attemptId: claim.attemptId, ownerId: OWNER, caseId: CASE, documentId: DOC, documentSha256: sha, extractorVersion: EXTRACTOR, outcome: { status: 'ready', outcome, documentSha256: sha, extractorVersion: EXTRACTOR, retryable: false } });
  expect(final.status).toBe('stored');
  const stored = extractionStore.readLatest({ ownerId: OWNER, caseId: CASE, documentId: DOC });
  expect(stored).not.toBeNull();
  extractionId = stored!.id;
  reviewStore = createExtractionReviewStore({ db, keys, privateStore, extractionStore, now: () => 3000 });
}

afterEach(() => {
  db?.close();
  db = undefined;
  if (keyDir !== undefined) {
    rmSync(keyDir, { recursive: true, force: true });
    keyDir = undefined;
  }
  delete (globalThis as Record<string, unknown>)['reviewDone'];
});

describe('extraction review store CP-P3', () => {
  it('appends encrypted corrections/revisions and advances the extraction data version exactly once', async () => {
    await harness();
    const one = reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'correct', value: 'Synthetic corrected value', expectedDataVersion: 1 });
    expect(one).toMatchObject({ status: 'stored', revision: 2, dataVersion: 2 });
    const raw = db!.prepare('SELECT payload FROM private_extraction_reviews').get() as { payload: Buffer };
    expect(raw.payload.includes(Buffer.from('Synthetic corrected value'))).toBe(false);
    expect(reviewStore.latest({ ownerId: OWNER, extractionId, fieldId: FIELD })).toMatchObject({ action: 'correct', value: 'Synthetic corrected value', revision: 2 });
  });

  it('rejects stale writes without changing data_version and preserves append-only history', async () => {
    await harness();
    expect(reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'confirm', expectedDataVersion: 1 }).status).toBe('stored');
    const stale = reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'confirm', expectedDataVersion: 1 });
    expect(stale).toMatchObject({ status: 'version-conflict', dataVersion: 2 });
    expect((db!.prepare('SELECT data_version FROM private_extractions WHERE id = ?').get(extractionId) as { data_version: number }).data_version).toBe(2);
    expect((db!.prepare('SELECT COUNT(*) AS n FROM private_extraction_reviews').get() as { n: number }).n).toBe(1);
  });

  it('rejects malformed/whitespace-only/bidi correction values and unknown field ids', async () => {
    await harness();
    for (const value of ['', '   ', '\u00a0\u00a0', 'has\u202econtrol', 'bad\ud800']) {
      expect(reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'correct', value, expectedDataVersion: 1 }).status).toBe('invalid-value');
    }
    expect(reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: 'f-1-0-11-personal-notes', action: 'confirm', expectedDataVersion: 1 }).status).toBe('not-found');
  });

  it('rejects invented fields and confirmation of a field the extractor marked unknown', async () => {
    await harness();
    expect(reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: 'f-99-999999-999999-document-type', action: 'confirm', expectedDataVersion: 1 }).status).toBe('not-found');
    expect(reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: 'u-document-type', action: 'confirm', expectedDataVersion: 1 }).status).toBe('review-not-allowed');
  });

  it('fails closed when a row status is tampered and refuses review of a failed record', async () => {
    await harness();
    db!.prepare("UPDATE private_extractions SET status = 'failed'").run();
    expect(reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'confirm', expectedDataVersion: 1 }).status).toBe('unavailable');

    await harness();
    const existing = extractionStore.readLatest({ ownerId: OWNER, caseId: CASE, documentId: DOC });
    expect(existing).not.toBeNull();
    const sha = (existing!.outcome as { documentSha256: string }).documentSha256;
    db!.prepare('DELETE FROM private_extractions WHERE id = ?').run(extractionId);
    const claim = extractionStore.claim({ ownerId: OWNER, caseId: CASE, documentId: DOC, documentSha256: sha, extractorVersion: EXTRACTOR });
    expect(claim.kind).toBe('claimed');
    if (claim.kind !== 'claimed') throw new Error('claim failed');
    extractionStore.markStarted({ attemptId: claim.attemptId, ownerId: OWNER });
    expect(extractionStore.finalize({
      attemptId: claim.attemptId,
      ownerId: OWNER,
      caseId: CASE,
      documentId: DOC,
      documentSha256: sha,
      extractorVersion: EXTRACTOR,
      outcome: { status: 'failed', outcome: { status: 'failed', kind: 'timeout', reason: 'wall' }, retryable: true, documentSha256: sha, extractorVersion: EXTRACTOR },
    }).status).toBe('stored');
    const failed = extractionStore.readLatest({ ownerId: OWNER, caseId: CASE, documentId: DOC });
    expect(failed).not.toBeNull();
    expect(reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId: failed!.id, fieldId: FIELD, action: 'confirm', expectedDataVersion: 1 }).status).toBe('not-reviewable');
  });

  it('rejects a gap in review history', async () => {
    await harness();
    expect(reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'confirm', expectedDataVersion: 1 }).status).toBe('stored');
    db!.prepare('DELETE FROM private_extraction_reviews WHERE revision = 2').run();
    expect(reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'confirm', expectedDataVersion: 2 }).status).toBe('unavailable');
    expect(() => reviewStore.latest({ ownerId: OWNER, extractionId, fieldId: FIELD })).toThrow(/integrity/i);
  });
  it('rejects unauthenticated prior revision history', async () => {
    await harness();
    expect(reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'confirm', expectedDataVersion: 1 }).status).toBe('stored');
    const payload = Buffer.from((db!.prepare('SELECT payload FROM private_extraction_reviews WHERE revision = 2').get() as { payload: Buffer }).payload);
    payload[payload.length - 1] = (payload[payload.length - 1] ?? 0) ^ 1;
    db!.prepare('UPDATE private_extraction_reviews SET payload = ? WHERE revision = 2').run(payload);
    expect(reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'confirm', expectedDataVersion: 2 }).status).toBe('unavailable');
    expect(() => reviewStore.latest({ ownerId: OWNER, extractionId, fieldId: FIELD })).toThrow(/integrity/i);
  });

  it('normalizes corrections before storage and rejects LF', async () => {
    await harness();
    expect(reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'correct', value: 'e\u0301', expectedDataVersion: 1 }).status).toBe('stored');
    expect(reviewStore.latest({ ownerId: OWNER, extractionId, fieldId: FIELD })).toMatchObject({ value: '\u00e9' });
    const next = reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'correct', value: 'line\nfeed', expectedDataVersion: 2 });
    expect(next.status).toBe('invalid-value');
  });

  it('allows a correction of an authenticated unknown field', async () => {
    await harness();
    expect(reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: 'u-document-type', action: 'correct', value: 'notice', expectedDataVersion: 1 }).status).toBe('stored');
  });
  it('rejects replay claim when review history is tampered or missing', async () => {
    await harness();
    expect(reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'correct', value: 'Synthetic corrected value', expectedDataVersion: 1 }).status).toBe('stored');
    const payload = Buffer.from((db!.prepare('SELECT payload FROM private_extraction_reviews WHERE revision = 2').get() as { payload: Buffer }).payload);
    payload[payload.length - 1] = (payload[payload.length - 1] ?? 0) ^ 1;
    db!.prepare('UPDATE private_extraction_reviews SET payload = ? WHERE revision = 2').run(payload);
    expect(() => extractionStore.claim({ ownerId: OWNER, caseId: CASE, documentId: DOC, documentSha256: 'a'.repeat(64), extractorVersion: EXTRACTOR })).toThrow(/integrity/i);
    db!.prepare('DELETE FROM private_extraction_reviews').run();
    expect(() => extractionStore.claim({ ownerId: OWNER, caseId: CASE, documentId: DOC, documentSha256: 'a'.repeat(64), extractorVersion: EXTRACTOR })).toThrow(/integrity/i);
  });
  it('does not let a foreign owner or extractor read or append reviews', async () => {
    await harness();
    expect(reviewStore.addReview({ ownerId: 'usr_b', caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'confirm', expectedDataVersion: 1 }).status).toBe('not-found');
    expect(reviewStore.latest({ ownerId: 'usr_b', extractionId, fieldId: FIELD })).toBeNull();
  });

  it('supports confirm, mark-unknown and revert as distinct append-only states', async () => {
    await harness();
    expect(reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'confirm', expectedDataVersion: 1 }).status).toBe('stored');
    expect(reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'revert', expectedDataVersion: 2 }).status).toBe('stored');
    expect(reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: 'u-document-type', action: 'mark-unknown', expectedDataVersion: 3 }).status).toBe('stored');
    expect(reviewStore.latest({ ownerId: OWNER, extractionId, fieldId: 'u-document-type' })).toMatchObject({ action: 'mark-unknown', revision: 4, dataVersion: 4 });
  });
});

describe('extraction review payload provenance (CP-P4 corrections)', () => {
  function storedExtraction() {
    const value = extractionStore.readLatest({ ownerId: OWNER, caseId: CASE, documentId: DOC });
    if (value === null) throw new Error('no extraction');
    return value;
  }

  function reviewAad(revision: number, fieldId: string): string {
    const value = storedExtraction();
    if (value.outcome.status !== 'ready') throw new Error('not ready');
    return buildExtractionAad({
      kind: 'review',
      ownerId: OWNER,
      caseId: CASE,
      documentId: DOC,
      extractionId,
      recordId: fieldId,
      revision,
      payloadVersion: 1,
      documentSha256: value.outcome.documentSha256,
      extractorVersion: EXTRACTOR,
    });
  }

  it('records the authenticated original, previous revision and review time', async () => {
    await harness();
    const outcome = storedExtraction().outcome;
    if (outcome.status !== 'ready') throw new Error('not ready');
    const field = outcome.fields.find((candidate) => candidate.id === FIELD);
    if (field?.state !== 'extracted') throw new Error('fixture field is not extracted');

    expect(
      reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'confirm', expectedDataVersion: 1 }).status,
    ).toBe('stored');
    expect(reviewStore.latest({ ownerId: OWNER, extractionId, fieldId: FIELD })).toMatchObject({
      revision: 2,
      action: 'confirm',
      value: null,
      previousRevision: null,
      reviewedAt: expect.any(Number),
      original: {
        state: 'extracted',
        unknownReason: null,
        source: { page: field.source.page, start: field.source.start, end: field.source.end },
      },
    });

    expect(
      reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'correct', value: 'Synthetic corrected value', expectedDataVersion: 2 }).status,
    ).toBe('stored');
    expect(reviewStore.latest({ ownerId: OWNER, extractionId, fieldId: FIELD })).toMatchObject({
      revision: 3,
      previousRevision: 2,
      action: 'correct',
      value: 'Synthetic corrected value',
    });

    const all = reviewStore.readAll({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId });
    expect(all).not.toBeNull();
    expect(all!.latest.get(FIELD)).toMatchObject({
      revision: 3,
      previousRevision: 2,
      original: { state: 'extracted' },
    });
    expect(all!.counts.get(FIELD)).toBe(2);
  });

  it('records unknown-field provenance for a correction', async () => {
    await harness();
    const outcome = storedExtraction().outcome;
    if (outcome.status !== 'ready') throw new Error('not ready');
    const unknown = outcome.fields.find((candidate) => candidate.state === 'unknown');
    if (unknown === undefined || unknown.state !== 'unknown') throw new Error('no unknown fixture field');

    expect(
      reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: unknown.id, action: 'correct', value: 'Synthetic notice', expectedDataVersion: 1 }).status,
    ).toBe('stored');
    expect(reviewStore.latest({ ownerId: OWNER, extractionId, fieldId: unknown.id })).toMatchObject({
      previousRevision: null,
      original: { state: 'unknown', unknownReason: unknown.unknownReason, source: null },
    });
  });

  it('fails closed on an authenticated review whose original contradicts the extraction', async () => {
    await harness();
    expect(
      reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'confirm', expectedDataVersion: 1 }).status,
    ).toBe('stored');
    const row = db!
      .prepare('SELECT payload, created_at FROM private_extraction_reviews WHERE revision = 2')
      .get() as { payload: Buffer; created_at: number };
    const aad = reviewAad(2, FIELD);
    const payload = JSON.parse(openEnvelope(keys, 'extraction', aad, row.payload).toString('utf8')) as {
      original: { source: { start: number } };
    } & Record<string, unknown>;
    expect(payload).toMatchObject({
      schema: 'psc-ext-review/1',
      previousRevision: null,
      reviewedAt: row.created_at,
      original: { state: 'extracted' },
    });
    payload.original.source.start += 1;
    db!
      .prepare('UPDATE private_extraction_reviews SET payload = ? WHERE revision = 2')
      .run(sealEnvelope(keys, 'extraction', aad, Buffer.from(JSON.stringify(payload))));

    expect(() => reviewStore.latest({ ownerId: OWNER, extractionId, fieldId: FIELD })).toThrow(/integrity/i);
    expect(() => reviewStore.readAll({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId })).toThrow(/integrity/i);
  });

  it('fails closed on a forged per-field previous-revision chain', async () => {
    await harness();
    expect(
      reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'confirm', expectedDataVersion: 1 }).status,
    ).toBe('stored');
    expect(
      reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'correct', value: 'Synthetic corrected value', expectedDataVersion: 2 }).status,
    ).toBe('stored');
    const row = db!
      .prepare('SELECT payload FROM private_extraction_reviews WHERE revision = 3')
      .get() as { payload: Buffer };
    const aad = reviewAad(3, FIELD);
    const payload = JSON.parse(openEnvelope(keys, 'extraction', aad, row.payload).toString('utf8')) as {
      previousRevision: number | null;
    } & Record<string, unknown>;
    expect(payload.previousRevision).toBe(2);
    payload.previousRevision = null;
    db!
      .prepare('UPDATE private_extraction_reviews SET payload = ? WHERE revision = 3')
      .run(sealEnvelope(keys, 'extraction', aad, Buffer.from(JSON.stringify(payload))));

    expect(() => reviewStore.latest({ ownerId: OWNER, extractionId, fieldId: FIELD })).toThrow(/integrity/i);
    // The forged chain also fails extraction-read continuity, so readAll fails
    // closed by returning null instead of a partial list.
    expect(reviewStore.readAll({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId })).toBeNull();
  });
});
