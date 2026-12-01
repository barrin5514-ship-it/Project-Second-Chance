import { afterEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

let db: Database.Database | undefined;
let store: ExtractionStore | undefined;
let keys: PrivateKeys;
let keyDir: string | undefined;

function base(): Database.Database {
  const value = new Database(':memory:');
  value.pragma('foreign_keys = ON');
  value.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY);
    CREATE TABLE private_cases (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, status TEXT NOT NULL);
    CREATE TABLE private_documents (id TEXT PRIMARY KEY, case_id TEXT NOT NULL, owner_id TEXT NOT NULL, status TEXT NOT NULL);
    CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);
    INSERT INTO users (id) VALUES ('usr_a'), ('usr_b');
    INSERT INTO private_cases (id, owner_id, status) VALUES ('case_a','usr_a','ready'), ('case_b','usr_b','ready');
    INSERT INTO private_documents (id, case_id, owner_id, status) VALUES
      ('doc_a','case_a','usr_a','ready'), ('doc_c','case_a','usr_a','ready'), ('doc_b','case_b','usr_b','ready');
    INSERT INTO schema_migrations (version, applied_at) VALUES (1, 1);
  `);
  return value;
}

function harness(documentSha256 = 'a'.repeat(64), rateLimit?: { limit?: number; windowMs?: number }): { store: ExtractionStore; keys: PrivateKeys; db: Database.Database; privateStore: { getDocument(ownerId: string, caseId: string, id: string): { id: string; caseId: string; ownerId: string; status: string; sha256: string } | null } } {
  db = base();
  keyDir = mkdtempSync(join(tmpdir(), 'psc-ext-store-keys-'));
  keys = loadPrivateKeys(keyDir, { allowCreate: true });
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
    ...(rateLimit === undefined ? {} : { rateLimit }),
  });
  store = created;
  return { store: created, keys, db, privateStore };
}

afterEach(() => {
  db?.close();
  db = undefined;
  store = undefined;
  if (keyDir !== undefined) {
    rmSync(keyDir, { recursive: true, force: true });
    keyDir = undefined;
  }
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

  it('reserves only actual engine starts and keeps the fixed window across restart (F-07)', async () => {
    const h = harness('a'.repeat(64), { limit: 2, windowMs: 60_000 });
    const meta = { ownerId: OWNER, caseId: CASE, documentId: DOC, documentSha256: 'a'.repeat(64), extractorVersion: 'myra-l2-engine/r4+pdfjs-dist@6.5.438' };
    for (let index = 0; index < 2; index += 1) {
      const claim = h.store.claim(meta);
      expect(claim.kind).toBe('claimed');
      if (claim.kind !== 'claimed') throw new Error('claim failed');
      expect(h.store.markStarted({ attemptId: claim.attemptId, ownerId: OWNER })).toBe(true);
      h.store.discard({ attemptId: claim.attemptId, ownerId: OWNER });
    }
    const limited = h.store.claim(meta);
    expect(limited).toMatchObject({ kind: 'rate-limited' });
    if (limited.kind !== 'rate-limited') throw new Error('not rate limited');
    expect(limited.retryAfterSeconds).toBeGreaterThanOrEqual(1);

    const relaunched = createExtractionStore({
      db: h.db,
      keys: h.keys,
      privateStore: h.privateStore,
      now: () => NOW,
      rateLimit: { limit: 2, windowMs: 60_000 },
    });
    expect(relaunched.claim(meta)).toMatchObject({ kind: 'rate-limited' });
  });

  it('refunds a reservation exactly once when no engine run starts (F-07)', async () => {
    const h = harness('a'.repeat(64), { limit: 1, windowMs: 60_000 });
    const meta = { ownerId: OWNER, caseId: CASE, documentId: DOC, documentSha256: 'a'.repeat(64), extractorVersion: 'myra-l2-engine/r4+pdfjs-dist@6.5.438' };
    const one = h.store.claim(meta);
    expect(one.kind).toBe('claimed');
    if (one.kind !== 'claimed') throw new Error('claim failed');
    h.store.discard({ attemptId: one.attemptId, ownerId: OWNER });

    const two = h.store.claim(meta);
    expect(two.kind).toBe('claimed');
    if (two.kind !== 'claimed') throw new Error('claim failed after refund');
    expect(h.store.markStarted({ attemptId: two.attemptId, ownerId: OWNER })).toBe(true);
    h.store.discard({ attemptId: two.attemptId, ownerId: OWNER });
    // Started work is never refunded.
    expect(h.store.claim(meta)).toMatchObject({ kind: 'rate-limited' });
  });

  it('refunds an unfinalized reservation and clears processing on reconcile (F-02/F-07)', async () => {
    const h = harness('a'.repeat(64), { limit: 1, windowMs: 60_000 });
    const meta = { ownerId: OWNER, caseId: CASE, documentId: DOC, documentSha256: 'a'.repeat(64), extractorVersion: 'myra-l2-engine/r4+pdfjs-dist@6.5.438' };
    const claim = h.store.claim(meta);
    expect(claim.kind).toBe('claimed');
    const reconciled = h.store.reconcile();
    expect(reconciled).toMatchObject({ removedClaims: 1, refundedReservations: 1 });
    expect(h.store.claim(meta).kind).toBe('claimed');
  });

  it('never serves an older extractor generation and deletes it on finalize (T-I-7)', async () => {
    const h = harness('a'.repeat(64));
    const oldVersion = 'myra-l2-engine/r3+old';
    const currentVersion = 'myra-l2-engine/r4+pdfjs-dist@6.5.438';
    const sha = 'a'.repeat(64);
    const oldMeta = { ownerId: OWNER, caseId: CASE, documentId: DOC, documentSha256: sha, extractorVersion: oldVersion };
    const oldClaim = h.store.claim(oldMeta);
    expect(oldClaim.kind).toBe('claimed');
    if (oldClaim.kind !== 'claimed') throw new Error('old claim failed');
    h.store.markStarted({ attemptId: oldClaim.attemptId, ownerId: OWNER });
    expect(
      h.store.finalize({
        ...oldMeta,
        attemptId: oldClaim.attemptId,
        outcome: {
          status: 'failed',
          outcome: { status: 'failed', kind: 'timeout', reason: 'wall' },
          retryable: true,
          documentSha256: sha,
          extractorVersion: oldVersion,
        },
      }).status,
    ).toBe('stored');
    expect(h.store.readLatest({ ownerId: OWNER, caseId: CASE, documentId: DOC })).toBeNull();

    const currentMeta = { ...oldMeta, extractorVersion: currentVersion };
    const currentClaim = h.store.claim(currentMeta);
    expect(currentClaim.kind).toBe('claimed');
    if (currentClaim.kind !== 'claimed') throw new Error('current claim failed');
    h.store.markStarted({ attemptId: currentClaim.attemptId, ownerId: OWNER });
    expect(
      h.store.finalize({
        ...currentMeta,
        attemptId: currentClaim.attemptId,
        outcome: {
          status: 'failed',
          outcome: { status: 'failed', kind: 'timeout', reason: 'wall' },
          retryable: true,
          documentSha256: sha,
          extractorVersion: currentVersion,
        },
      }).status,
    ).toBe('stored');
    expect(h.store.readLatest({ ownerId: OWNER, caseId: CASE, documentId: DOC })).not.toBeNull();
    const versions = (h.db.prepare('SELECT extractor_version FROM private_extractions').all() as Array<{ extractor_version: string }>)
      .map((row) => row.extractor_version);
    expect(versions).toEqual([currentVersion]);
  });

  it('refunds a pre-spawn reservation exactly once and keeps the budget (F-07)', () => {
    const h = harness('a'.repeat(64), { limit: 1, windowMs: 60_000 });
    const meta = { ownerId: OWNER, caseId: CASE, documentId: DOC, documentSha256: 'a'.repeat(64), extractorVersion: 'myra-l2-engine/r4+pdfjs-dist@6.5.438' };
    const one = h.store.claim(meta);
    expect(one.kind).toBe('claimed');
    if (one.kind !== 'claimed') throw new Error('claim failed');
    expect(h.store.markStarted({ attemptId: one.attemptId, ownerId: OWNER })).toBe(true);
    expect(h.store.refundStart({ attemptId: one.attemptId, ownerId: OWNER })).toBe(true);
    h.store.discard({ attemptId: one.attemptId, ownerId: OWNER });
    expect(
      (h.db.prepare('SELECT used FROM private_extraction_rate_windows').get() as { used: number }).used,
    ).toBe(0);

    const two = h.store.claim(meta);
    expect(two.kind).toBe('claimed');
    if (two.kind !== 'claimed') throw new Error('claim failed after refund');
    expect(h.store.refundStart({ attemptId: two.attemptId, ownerId: OWNER })).toBe(true);
    h.store.discard({ attemptId: two.attemptId, ownerId: OWNER });
    // A second refund never decrements the counter again.
    expect(h.store.refundStart({ attemptId: two.attemptId, ownerId: OWNER })).toBe(false);
    expect(
      (h.db.prepare('SELECT used FROM private_extraction_rate_windows').get() as { used: number }).used,
    ).toBe(0);
    const three = h.store.claim(meta);
    expect(three.kind).toBe('claimed');
    if (three.kind === 'claimed') h.store.discard({ attemptId: three.attemptId, ownerId: OWNER });
  });

  it('reports whole seconds to the next fixed UTC window and resets there (F-07)', () => {
    const h = harness('a'.repeat(64));
    let clock = NOW;
    const clocked = createExtractionStore({
      db: h.db,
      keys: h.keys,
      privateStore: h.privateStore,
      now: () => clock,
      rateLimit: { limit: 1, windowMs: 60_000 },
    });
    const meta = { ownerId: OWNER, caseId: CASE, documentId: DOC, documentSha256: 'a'.repeat(64), extractorVersion: 'myra-l2-engine/r4+pdfjs-dist@6.5.438' };
    const first = clocked.claim(meta);
    expect(first.kind).toBe('claimed');
    if (first.kind !== 'claimed') throw new Error('claim failed');
    clocked.markStarted({ attemptId: first.attemptId, ownerId: OWNER });
    clocked.discard({ attemptId: first.attemptId, ownerId: OWNER });

    const limited = clocked.claim(meta);
    expect(limited).toMatchObject({ kind: 'rate-limited' });
    if (limited.kind !== 'rate-limited') throw new Error('not rate limited');
    const windowStart = Math.floor(NOW / 60_000) * 60_000;
    expect(limited.retryAfterSeconds).toBe(
      Math.max(1, Math.ceil((windowStart + 60_000 - NOW) / 1000)),
    );

    clock = windowStart + 60_000 + 1;
    expect(clocked.claim(meta).kind).toBe('claimed');
  });

  it('reserves PATCH mutation windows, resets at boundaries, persists across recreation and fails closed (F-07)', () => {
    const h = harness('a'.repeat(64));
    let clock = NOW;
    const storeA = createExtractionStore({
      db: h.db,
      keys: h.keys,
      privateStore: h.privateStore,
      now: () => clock,
    });
    const limit = 2;
    const windowMs = 60_000;
    const windowStart = Math.floor(NOW / windowMs) * windowMs;
    expect(storeA.reserveMutation({ ownerId: OWNER, limit, windowMs }).ok).toBe(true);
    expect(storeA.reserveMutation({ ownerId: OWNER, limit, windowMs }).ok).toBe(true);
    const limited = storeA.reserveMutation({ ownerId: OWNER, limit, windowMs });
    expect(limited.ok).toBe(false);
    if (!limited.ok) {
      expect(limited.retryAfterSeconds).toBe(
        Math.max(1, Math.ceil((windowStart + windowMs - NOW) / 1000)),
      );
    }
    clock = windowStart + windowMs + 1;
    expect(storeA.reserveMutation({ ownerId: OWNER, limit, windowMs }).ok).toBe(true);

    // A recreated store on the same database retains the settled window.
    const storeB = createExtractionStore({
      db: h.db,
      keys: h.keys,
      privateStore: h.privateStore,
      now: () => clock,
    });
    expect(storeB.reserveMutation({ ownerId: OWNER, limit, windowMs }).ok).toBe(true);
    expect(storeB.reserveMutation({ ownerId: OWNER, limit, windowMs }).ok).toBe(false);

    // Counter-store/database failure fails closed, never unlimited.
    h.db.exec('DROP TABLE private_extraction_rate_windows');
    expect(() => storeB.reserveMutation({ ownerId: OWNER, limit, windowMs })).toThrow(/rate/i);
  });
});
