// CP-P6 re-derivation tests for contract §19 Option B retention/acknowledgement
// store semantics. Written before implementation; the first run is expected RED.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { loadPrivateKeys, type PrivateKeys } from './crypto';
import { migrateExtractionSchema, EXTRACTION_SCHEMA_VERSION } from './extractionMigration';
import { createExtractionStore, type ExtractionStore, type StoredOutcome } from './extractionStore';
import { createExtractionDeadlineScheduler } from './extractionScheduler';

const OWNER = 'usr_a';
const CASE = 'case_a';
const DOC = 'doc_a';
const NOW = 1_700_000_000_000;
const DAY = 86_400_000;
const OLD_VERSION = 'myra-l2-engine/r3+old';
const CURRENT_VERSION = 'myra-l2-engine/r4+pdfjs-dist@6.5.438';

let db: Database.Database | undefined;
let keyDir: string | undefined;
let keys: PrivateKeys;

function setup(): { old: ExtractionStore; current: ExtractionStore; clock: { now: number } } {
  db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY);
    CREATE TABLE private_cases (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, status TEXT NOT NULL);
    CREATE TABLE private_documents (id TEXT PRIMARY KEY, case_id TEXT NOT NULL, owner_id TEXT NOT NULL, status TEXT NOT NULL);
    CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);
    INSERT INTO users (id) VALUES ('usr_a');
    INSERT INTO private_cases (id, owner_id, status) VALUES ('case_a','usr_a','ready');
    INSERT INTO private_documents (id, case_id, owner_id, status) VALUES ('doc_a','case_a','usr_a','ready');
    INSERT INTO schema_migrations (version, applied_at) VALUES (1, 1);
  `);
  migrateExtractionSchema(db, NOW);
  keyDir = mkdtempSync(join(tmpdir(), 'psc-invalidation-keys-'));
  keys = loadPrivateKeys(keyDir, { allowCreate: true });
  const sha = 'a'.repeat(64);
  const privateStore = {
    getDocument() {
      return { id: DOC, caseId: CASE, ownerId: OWNER, status: 'ready' as const, sha256: sha };
    },
  };
  const clock = { now: NOW };
  const old = createExtractionStore({
    db,
    keys,
    privateStore,
    now: () => clock.now,
    extractorVersion: OLD_VERSION,
  });
  const current = createExtractionStore({
    db,
    keys,
    privateStore,
    now: () => clock.now,
    extractorVersion: CURRENT_VERSION,
  });
  return { old, current, clock };
}

function failedOutcome(version: string, sha = 'a'.repeat(64)): StoredOutcome {
  return {
    status: 'failed',
    outcome: { status: 'failed', kind: 'timeout', reason: 'wall' } as never,
    retryable: true,
    documentSha256: sha,
    extractorVersion: version,
  };
}

function storeOld(store: ExtractionStore, sha = 'a'.repeat(64)): void {
  const claim = store.claim({ ownerId: OWNER, caseId: CASE, documentId: DOC, documentSha256: sha, extractorVersion: OLD_VERSION });
  expect(claim.kind).toBe('claimed');
  if (claim.kind !== 'claimed') throw new Error('old claim failed');
  store.markStarted({ attemptId: claim.attemptId, ownerId: OWNER });
  expect(
    store.finalize({
      attemptId: claim.attemptId,
      ownerId: OWNER,
      caseId: CASE,
      documentId: DOC,
      documentSha256: sha,
      extractorVersion: OLD_VERSION,
      outcome: failedOutcome(OLD_VERSION, sha),
    }).status,
  ).toBe('stored');
}

afterEach(() => {
  db?.close();
  db = undefined;
  if (keyDir !== undefined) rmSync(keyDir, { recursive: true, force: true });
  keyDir = undefined;
});

describe('CP-P6 §19 invalidation store', () => {
  it('records a deadline warning for an outdated ready generation with expires_at = created_at + 30 days', () => {
    const { old, current } = setup();
    storeOld(old);
    current.reconcile();
    const pending = current.pendingInvalidation({ ownerId: OWNER, documentId: DOC });
    expect(pending).toEqual({
      oldExtractorVersions: [OLD_VERSION],
      newExtractorVersion: CURRENT_VERSION,
      reviewLoss: false,
      deletionAt: NOW + 30 * DAY,
    });
    const row = db!.prepare('SELECT old_version, new_version, created_at, expires_at FROM private_extraction_invalidation').get() as {
      old_version: string; new_version: string; created_at: number; expires_at: number;
    };
    expect(row).toMatchObject({ old_version: OLD_VERSION, new_version: CURRENT_VERSION, created_at: NOW, expires_at: NOW + 30 * DAY });
    const cols = (db!.prepare("PRAGMA table_info('private_extraction_invalidation')").all() as Array<{ name: string; notnull: number }>);
    expect(cols.find((c) => c.name === 'expires_at')).toMatchObject({ notnull: 1 });
  });

  it('preserves the original created_at/expires_at across restart reconciliation and never extends retention', () => {
    const { old, current, clock } = setup();
    storeOld(old);
    current.reconcile();
    clock.now = NOW + 10 * DAY;
    current.reconcile();
    const row = db!.prepare('SELECT created_at, expires_at FROM private_extraction_invalidation').get() as { created_at: number; expires_at: number };
    expect(row).toEqual({ created_at: NOW, expires_at: NOW + 30 * DAY });
    expect(current.pendingInvalidation({ ownerId: OWNER, documentId: DOC })?.deletionAt).toBe(NOW + 30 * DAY);
  });

  it('acknowledges by destroying all outdated data/reviews/notices exactly once and returns deletionAt', () => {
    const { old, current } = setup();
    storeOld(old);
    current.reconcile();
    const result = current.acknowledgeInvalidation({ ownerId: OWNER, caseId: CASE, documentId: DOC });
    expect(result).toEqual({ acknowledged: true, deletionAt: NOW + 30 * DAY });
    expect(current.pendingInvalidation({ ownerId: OWNER, documentId: DOC })).toBeNull();
    expect((db!.prepare('SELECT COUNT(*) AS n FROM private_extractions').get() as { n: number }).n).toBe(0);
    expect((db!.prepare('SELECT COUNT(*) AS n FROM private_extraction_invalidation').get() as { n: number }).n).toBe(0);
    expect(current.acknowledgeInvalidation({ ownerId: OWNER, caseId: CASE, documentId: DOC })).toBeNull();
  });

  it('sweeps expired notices/outdated rows at the deadline with no engine call', () => {
    const { old, current } = setup();
    storeOld(old);
    current.reconcile();
    expect(current.sweepExpired({ now: NOW + 30 * DAY - 1 })).toEqual({ expiredNotices: 0, removedExtractions: 0 });
    expect(current.pendingInvalidation({ ownerId: OWNER, documentId: DOC })).not.toBeNull();
    expect(current.sweepExpired({ now: NOW + 30 * DAY })).toEqual({ expiredNotices: 1, removedExtractions: 1 });
    expect(current.pendingInvalidation({ ownerId: OWNER, documentId: DOC })).toBeNull();
    expect((db!.prepare('SELECT COUNT(*) AS n FROM private_extractions').get() as { n: number }).n).toBe(0);
  });

  it('repairs a notice without its outdated row during reconcile', () => {
    const { old, current } = setup();
    storeOld(old);
    current.reconcile();
    db!.prepare('DELETE FROM private_extractions').run();
    current.reconcile();
    expect((db!.prepare('SELECT COUNT(*) AS n FROM private_extraction_invalidation').get() as { n: number }).n).toBe(0);
  });

  it('repairs an outdated row without a notice during reconcile', () => {
    const { old, current } = setup();
    storeOld(old);
    current.reconcile();
    db!.prepare('DELETE FROM private_extraction_invalidation').run();
    current.reconcile();
    expect(current.pendingInvalidation({ ownerId: OWNER, documentId: DOC })).not.toBeNull();
  });

  it('deadline scheduler deletes overdue data at expires_at and never earlier', () => {
    vi.useFakeTimers();
    try {
      const { old, current, clock } = setup();
      storeOld(old);
      current.reconcile();
      // Use a short persisted deadline so the test exercises the exact timer
      // boundary without Node's long-delay timer-cap concerns.
      db!.prepare('UPDATE private_extraction_invalidation SET expires_at = ?').run(NOW + 1_000);
      const scheduler = createExtractionDeadlineScheduler({ store: current, now: () => clock.now });
      scheduler.start();
      expect(scheduler.state()).toMatchObject({ armed: true, nextDeadline: NOW + 1_000 });
      clock.now = NOW + 999;
      vi.advanceTimersByTime(999);
      expect((db!.prepare('SELECT COUNT(*) AS n FROM private_extractions').get() as { n: number }).n).toBe(1);
      clock.now = NOW + 1_000;
      vi.advanceTimersByTime(1);
      expect((db!.prepare('SELECT COUNT(*) AS n FROM private_extractions').get() as { n: number }).n).toBe(0);
      expect(current.pendingInvalidation({ ownerId: OWNER, documentId: DOC })).toBeNull();
      scheduler.stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it('lists multiple outdated generations with the earliest deletion deadline', () => {
    const { old, current } = setup();
    storeOld(old);
    current.reconcile();
    const secondOld = createExtractionStore({
      db: db!,
      keys,
      privateStore: {
        getDocument() {
          return { id: DOC, caseId: CASE, ownerId: OWNER, status: 'ready' as const, sha256: 'a'.repeat(64) };
        },
      },
      now: () => NOW,
      extractorVersion: 'myra-l2-engine/r2+older',
    });
    const claim = secondOld.claim({
      ownerId: OWNER,
      caseId: CASE,
      documentId: DOC,
      documentSha256: 'a'.repeat(64),
      extractorVersion: 'myra-l2-engine/r2+older',
    });
    expect(claim.kind).toBe('claimed');
    if (claim.kind !== 'claimed') throw new Error('second old claim failed');
    secondOld.markStarted({ attemptId: claim.attemptId, ownerId: OWNER });
    expect(
      secondOld.finalize({
        attemptId: claim.attemptId,
        ownerId: OWNER,
        caseId: CASE,
        documentId: DOC,
        documentSha256: 'a'.repeat(64),
        extractorVersion: 'myra-l2-engine/r2+older',
        outcome: failedOutcome('myra-l2-engine/r2+older'),
      }).status,
    ).toBe('stored');
    current.reconcile();
    const pending = current.pendingInvalidation({ ownerId: OWNER, documentId: DOC });
    expect(pending?.oldExtractorVersions).toEqual(['myra-l2-engine/r2+older', OLD_VERSION]);
    expect(pending?.deletionAt).toBe(NOW + 30 * DAY);
  });

  it('does not delete current-generation rows when a stale notice names the current version', () => {
    const { current } = setup();
    const sha = 'a'.repeat(64);
    const claim = current.claim({
      ownerId: OWNER,
      caseId: CASE,
      documentId: DOC,
      documentSha256: sha,
      extractorVersion: CURRENT_VERSION,
    });
    expect(claim.kind).toBe('claimed');
    if (claim.kind !== 'claimed') throw new Error('current claim failed');
    current.markStarted({ attemptId: claim.attemptId, ownerId: OWNER });
    expect(
      current.finalize({
        attemptId: claim.attemptId,
        ownerId: OWNER,
        caseId: CASE,
        documentId: DOC,
        documentSha256: sha,
        extractorVersion: CURRENT_VERSION,
        outcome: failedOutcome(CURRENT_VERSION, sha),
      }).status,
    ).toBe('stored');
    db!
      .prepare(`INSERT INTO private_extraction_invalidation
        (owner_id, document_id, old_version, new_version, created_at, expires_at)
        VALUES (?, ?, ?, ?, ?, ?)`)
      .run(OWNER, DOC, CURRENT_VERSION, 'future-version', NOW, NOW + DAY);
    const ack = current.acknowledgeInvalidation({ ownerId: OWNER, caseId: CASE, documentId: DOC });
    expect(ack).not.toBeNull();
    expect((db!.prepare('SELECT COUNT(*) AS n FROM private_extractions').get() as { n: number }).n).toBe(1);
    expect((db!.prepare('SELECT COUNT(*) AS n FROM private_extraction_invalidation').get() as { n: number }).n).toBe(0);
  });

  it('does not sweep current-generation rows when a stale notice names the current version', () => {
    const { current } = setup();
    const sha = 'a'.repeat(64);
    const claim = current.claim({
      ownerId: OWNER,
      caseId: CASE,
      documentId: DOC,
      documentSha256: sha,
      extractorVersion: CURRENT_VERSION,
    });
    expect(claim.kind).toBe('claimed');
    if (claim.kind !== 'claimed') throw new Error('current claim failed');
    current.markStarted({ attemptId: claim.attemptId, ownerId: OWNER });
    expect(
      current.finalize({
        attemptId: claim.attemptId,
        ownerId: OWNER,
        caseId: CASE,
        documentId: DOC,
        documentSha256: sha,
        extractorVersion: CURRENT_VERSION,
        outcome: failedOutcome(CURRENT_VERSION, sha),
      }).status,
    ).toBe('stored');
    db!
      .prepare(`INSERT INTO private_extraction_invalidation
        (owner_id, document_id, old_version, new_version, created_at, expires_at)
        VALUES (?, ?, ?, ?, ?, ?)`)
      .run(OWNER, DOC, CURRENT_VERSION, 'future-version', NOW, NOW - 1);
    expect(current.sweepExpired({ now: NOW })).toEqual({ expiredNotices: 1, removedExtractions: 0 });
    expect((db!.prepare('SELECT COUNT(*) AS n FROM private_extractions').get() as { n: number }).n).toBe(1);
    expect((db!.prepare('SELECT COUNT(*) AS n FROM private_extraction_invalidation').get() as { n: number }).n).toBe(0);
  });

  it('finalize never destroys outdated corrections while an unacknowledged notice exists', () => {
    const { old, current } = setup();
    storeOld(old);
    current.reconcile();
    const sha = 'a'.repeat(64);
    const claim = current.claim({ ownerId: OWNER, caseId: CASE, documentId: DOC, documentSha256: sha, extractorVersion: CURRENT_VERSION });
    expect(claim.kind).toBe('claimed');
    if (claim.kind !== 'claimed') throw new Error('current claim failed');
    current.markStarted({ attemptId: claim.attemptId, ownerId: OWNER });
    expect(
      current.finalize({
        attemptId: claim.attemptId,
        ownerId: OWNER,
        caseId: CASE,
        documentId: DOC,
        documentSha256: sha,
        extractorVersion: CURRENT_VERSION,
        outcome: failedOutcome(CURRENT_VERSION, sha),
      }).status,
    ).toBe('stored');
    expect((db!.prepare('SELECT COUNT(*) AS n FROM private_extractions').get() as { n: number }).n).toBe(2);
    expect(current.pendingInvalidation({ ownerId: OWNER, documentId: DOC })).not.toBeNull();
  });
});
