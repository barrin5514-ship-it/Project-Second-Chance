import { afterEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import Database from 'better-sqlite3';
import { loadPrivateKeys, type PrivateKeys } from './crypto';
import { migrateExtractionSchema } from './extractionMigration';
import { extractPdf } from './extractionCore.mjs';
import { helveticaDoc } from './testFixtures/extractionFixtures';
import { createExtractionStore, type ExtractionStore } from './extractionStore';
import { createExtractionReviewStore, type ExtractionReviewStore } from './extractionReviewStore';

const OWNER = 'usr_a';
const CASE = 'case_a';
const DOC = 'doc_a';
const EXTRACTOR = 'myra-l2-engine/r4+pdfjs-dist@6.5.438';
const FIELD = 'f-1-0-11-document-type';

let db: Database.Database | undefined;
let keys: PrivateKeys;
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
  keys = loadPrivateKeys('test-keys', { allowCreate: true });
  migrateExtractionSchema(db, 1000);
  let sha = '';
  const bytes = await helveticaDoc([['Synthetic notice text', 'Date: 2026-06-01']]);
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
  reviewStore = createExtractionReviewStore({ db, keys, privateStore, now: () => 3000 });
}

afterEach(() => {
  db?.close();
  db = undefined;
  delete (globalThis as Record<string, unknown>)['reviewDone'];
});

describe('extraction review store CP-P3', () => {
  it('appends encrypted corrections/revisions and advances the extraction data version exactly once', async () => {
    await harness();
    const one = reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'correct', value: 'Warehouse supervisor', expectedDataVersion: 1 });
    expect(one).toMatchObject({ status: 'stored', revision: 2, dataVersion: 2 });
    const raw = db!.prepare('SELECT payload FROM private_extraction_reviews').get() as { payload: Buffer };
    expect(raw.payload.includes(Buffer.from('Warehouse supervisor'))).toBe(false);
    expect(reviewStore.latest({ ownerId: OWNER, extractionId, fieldId: FIELD })).toMatchObject({ action: 'correct', value: 'Warehouse supervisor', revision: 2 });
  });

  it('rejects stale writes without changing data_version and preserves append-only history', async () => {
    await harness();
    expect(reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'confirm', expectedDataVersion: 1 }).status).toBe('stored');
    const stale = reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'unknown', expectedDataVersion: 1 });
    expect(stale).toMatchObject({ status: 'version-conflict', dataVersion: 2 });
    expect((db!.prepare('SELECT data_version FROM private_extractions WHERE id = ?').get(extractionId) as { data_version: number }).data_version).toBe(2);
    expect((db!.prepare('SELECT COUNT(*) AS n FROM private_extraction_reviews').get() as { n: number }).n).toBe(1);
  });

  it('rejects malformed/whitespace-only/bidi correction values and unknown field ids', async () => {
    await harness();
    for (const value of ['', '   ', '\u00a0\u00a0', 'has\u202econtrol', 'bad\ud800']) {
      expect(reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'correct', value, expectedDataVersion: 1 }).status).toBe('invalid-value');
    }
    expect(reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: 'f-1-0-11-personal-notes', action: 'confirm', expectedDataVersion: 1 }).status).toBe('invalid-field');
  });

  it('does not let a foreign owner or extractor read or append reviews', async () => {
    await harness();
    expect(reviewStore.addReview({ ownerId: 'usr_b', caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'confirm', expectedDataVersion: 1 }).status).toBe('not-found');
    expect(reviewStore.latest({ ownerId: 'usr_b', extractionId, fieldId: FIELD })).toBeNull();
  });

  it('supports confirm, unknown and revert as distinct append-only states', async () => {
    await harness();
    expect(reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'confirm', expectedDataVersion: 1 }).status).toBe('stored');
    expect(reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'revert', expectedDataVersion: 2 }).status).toBe('stored');
    expect(reviewStore.addReview({ ownerId: OWNER, caseId: CASE, documentId: DOC, extractionId, fieldId: FIELD, action: 'unknown', expectedDataVersion: 3 }).status).toBe('stored');
    expect(reviewStore.latest({ ownerId: OWNER, extractionId, fieldId: FIELD })).toMatchObject({ action: 'unknown', revision: 4, dataVersion: 4 });
  });
});
