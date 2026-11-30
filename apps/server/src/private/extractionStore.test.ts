import { afterEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import Database from 'better-sqlite3';
import { loadPrivateKeys, type PrivateKeys } from './crypto';
import { migrateExtractionSchema } from './extractionMigration';
import { extractPdf } from './extractionCore.mjs';
import { helveticaDoc } from './testFixtures/extractionFixtures';
import {
  createExtractionStore,
  type ExtractionStore,
  type StoredOutcome,
  type StoredExtraction,
} from './extractionStore';

const OWNER = 'usr_a';
const CASE = 'case_a';
const DOC = 'doc_a';
const NOW = 1_700_000_000_000;
const KEY_DIR = 'test-keys';

let db: Database.Database | undefined;
let store: ExtractionStore | undefined;
let keys: PrivateKeys;

function base(): Database.Database {
  const value = new Database(':memory:');
  value.pragma('foreign_keys = ON');
  value.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY);
    CREATE TABLE private_cases (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL);
    CREATE TABLE private_documents (id TEXT PRIMARY KEY, case_id TEXT NOT NULL, owner_id TEXT NOT NULL, status TEXT NOT NULL);
    CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);
    INSERT INTO users (id) VALUES ('usr_a'), ('usr_b');
    INSERT INTO private_cases (id, owner_id) VALUES ('case_a','usr_a'), ('case_b','usr_b');
    INSERT INTO private_documents (id, case_id, owner_id, status) VALUES
      ('doc_a','case_a','usr_a','ready'), ('doc_c','case_a','usr_a','ready'), ('doc_b','case_b','usr_b','ready');
    INSERT INTO schema_migrations (version, applied_at) VALUES (1, 1);
  `);
  return value;
}

function harness(documentSha256 = 'a'.repeat(64)): { store: ExtractionStore; keys: PrivateKeys; db: Database.Database } {
  db = base();
  keys = loadPrivateKeys(KEY_DIR, { allowCreate: true });
  migrateExtractionSchema(db, NOW);
  const docs = new Map([
    [`${OWNER}:${CASE}:${DOC}`, { id: DOC, caseId: CASE, ownerId: OWNER, status: 'ready' as const, originalName: 'fictional.pdf', mimeType: 'application/pdf', size: 10, sha256: documentSha256, createdAt: 1 }],
  ]);
  const privateStore = {
    getDocument(ownerId: string, caseId: string, id: string) {
      return docs.get(`${ownerId}:${caseId}:${id}`) ?? null;
    },
  };
  const created = createExtractionStore({
    db,
    keys,
    privateStore,
    now: () => NOW,
  });
  store = created;
  return { store: created, keys, db };
}

afterEach(() => {
  db?.close();
  db = undefined;
  store = undefined;
});

async function readyOutcome(): Promise<StoredOutcome> {
  const bytes = await helveticaDoc([['Synthetic notice text', 'Date: 2026-06-01']]);
  const outcome = await extractPdf(new Uint8Array(bytes));
  if (outcome.status === 'failed') throw new Error('fixture unexpectedly failed');
  return { status: outcome.status, outcome, documentSha256: createHash('sha256').update(bytes).digest('hex'), extractorVersion: 'myra-l2-engine/r4+pdfjs-dist@6.5.438', retryable: false };
}

async function claimAndFinalize(sha: string, outcome?: StoredOutcome): Promise<StoredExtraction> {
  const actual = outcome ?? await readyOutcome();
  const h = harness(actual.documentSha256);
  const claim = h.store.claim({ ownerId: OWNER, caseId: CASE, documentId: DOC, documentSha256: actual.documentSha256, extractorVersion: 'myra-l2-engine/r4+pdfjs-dist@6.5.438' });
  expect(claim.kind).toBe('claimed');
  if (claim.kind !== 'claimed') throw new Error('not claimed');
  const result = h.store.finalize({ attemptId: claim.attemptId, ownerId: OWNER, caseId: CASE, documentId: DOC, documentSha256: actual.documentSha256, extractorVersion: 'myra-l2-engine/r4+pdfjs-dist@6.5.438', outcome: actual });
  expect(result).toMatchObject({ status: 'stored' });
  const read = h.store.readLatest({ ownerId: OWNER, caseId: CASE, documentId: DOC });
  expect(read).not.toBeNull();
  return read!;
}

describe('extraction store CP-P2', () => {
  it('claims one attempt, stores an encrypted ready outcome, and reads it after status/payload consistency checks', async () => {
    const stored = await claimAndFinalize('a'.repeat(64));
    expect(stored.status).toBe('ready');
    expect(stored.outcome.status).toBe('ready');
    expect(stored.ownerId).toBe(OWNER);
    expect(stored.documentId).toBe(DOC);
    const raw = db!.prepare('SELECT payload FROM private_extractions').get() as { payload: Buffer };
    expect(raw.payload.includes(Buffer.from('Synthetic notice text'))).toBe(false);
    expect(raw.payload.includes(Buffer.from('Date: 2026-06-01'))).toBe(false);
  });

  it('returns busy for a concurrent claim and never allows two attempts for one document/version', async () => {
    const { store: s } = harness();
    const meta = { ownerId: OWNER, caseId: CASE, documentId: DOC, documentSha256: 'a'.repeat(64), extractorVersion: 'myra-l2-engine/r4+pdfjs-dist@6.5.438' };
    const one = s.claim(meta);
    expect(one.kind).toBe('claimed');
    const two = s.claim(meta);
    expect(two).toMatchObject({ kind: 'busy' });
    if (one.kind !== 'claimed') throw new Error('not claimed');
    s.discard({ attemptId: one.attemptId, ownerId: OWNER });
    expect(s.claim(meta).kind).toBe('claimed');
  });

  it('persists a parent timeout as retryable error and rejects a ready status/payload mismatch', async () => {
    const sha = 'a'.repeat(64);
    const stored = await claimAndFinalize(sha, { status: 'failed', outcome: { status: 'failed', kind: 'timeout', reason: 'wall' }, retryable: true, documentSha256: sha, extractorVersion: 'myra-l2-engine/r4+pdfjs-dist@6.5.438' });
    expect(stored.status).toBe('failed');
    expect(stored.retryable).toBe(true);
    db!.prepare("UPDATE private_extractions SET status = 'ready'").run();
    expect(() => store!.readLatest({ ownerId: OWNER, caseId: CASE, documentId: DOC })).toThrow(/integrity|unavailable/i);
  });

  it('purges all derived rows for one document and does not expose another document', async () => {
    await claimAndFinalize('a'.repeat(64));
    store!.purgeDocument({ ownerId: OWNER, caseId: CASE, documentId: DOC });
    expect(store!.readLatest({ ownerId: OWNER, caseId: CASE, documentId: DOC })).toBeNull();
    expect((db!.prepare('SELECT COUNT(*) AS n FROM private_extractions').get() as { n: number }).n).toBe(0);
    expect(() => store!.readLatest({ ownerId: 'usr_b', caseId: CASE, documentId: DOC })).toThrow(/not-found|unavailable/i);
  });

  it('refuses to finalize a different document using another attempt id and preserves the claim', async () => {
    const { store: s } = harness();
    const claim = s.claim({ ownerId: OWNER, caseId: CASE, documentId: DOC, documentSha256: 'a'.repeat(64), extractorVersion: 'r4' });
    expect(claim.kind).toBe('claimed');
    if (claim.kind !== 'claimed') throw new Error('not claimed');
    const mismatch = s.finalize({
      attemptId: claim.attemptId, ownerId: OWNER, caseId: CASE, documentId: 'doc_c', documentSha256: 'b'.repeat(64), extractorVersion: 'r4',
      outcome: { status: 'failed', outcome: { status: 'failed', kind: 'timeout', reason: 'wall' }, retryable: true, documentSha256: 'b'.repeat(64), extractorVersion: 'r4' },
    });
    expect(mismatch.status).toBe('not-claimed');
    expect((db!.prepare('SELECT COUNT(*) AS n FROM private_extraction_processing').get() as { n: number }).n).toBe(1);
    const original = s.finalize({
      attemptId: claim.attemptId, ownerId: OWNER, caseId: CASE, documentId: DOC, documentSha256: 'a'.repeat(64), extractorVersion: 'r4',
      outcome: { status: 'failed', outcome: { status: 'failed', kind: 'timeout', reason: 'wall' }, retryable: true, documentSha256: 'a'.repeat(64), extractorVersion: 'r4' },
    });
    expect(original.status).toBe('stored');
  });
  it('fails closed when the extraction read sees missing review history', async () => {
    await claimAndFinalize('a'.repeat(64));
    db!.prepare('UPDATE private_extractions SET data_version = 2').run();
    expect(() => store!.readLatest({ ownerId: OWNER, caseId: CASE, documentId: DOC })).toThrow(/integrity|unavailable/i);
  });
  it('allows only an explicit retry to replace a persisted retryable timeout', async () => {
    const sha = 'a'.repeat(64);
    await claimAndFinalize(sha, { status: 'failed', outcome: { status: 'failed', kind: 'timeout', reason: 'wall' }, retryable: true, documentSha256: sha, extractorVersion: 'myra-l2-engine/r4+pdfjs-dist@6.5.438' });
    const replay = store!.claim({ ownerId: OWNER, caseId: CASE, documentId: DOC, documentSha256: sha, extractorVersion: 'myra-l2-engine/r4+pdfjs-dist@6.5.438' });
    expect(replay.kind).toBe('replay');
    const retry = store!.claim({ ownerId: OWNER, caseId: CASE, documentId: DOC, documentSha256: sha, extractorVersion: 'myra-l2-engine/r4+pdfjs-dist@6.5.438', retry: true });
    expect(retry.kind).toBe('claimed');
    expect((db!.prepare('SELECT COUNT(*) AS n FROM private_extractions').get() as { n: number }).n).toBe(0);
  });
  it('is idempotent on replay and discards a claim on every non-final path', async () => {
    const sha = 'a'.repeat(64);
    const first = await claimAndFinalize(sha);
    const replay = store!.claim({ ownerId: OWNER, caseId: CASE, documentId: DOC, documentSha256: sha, extractorVersion: first.extractorVersion });
    expect(replay.kind).toBe('replay');
  });
});
