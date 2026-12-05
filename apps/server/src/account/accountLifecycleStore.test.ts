import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { createAccountLifecycleStore } from './accountLifecycleStore';

const NOW = Date.UTC(2026, 11, 2, 12);
const DAY = 86_400_000;
const databases: Database.Database[] = [];

function store() {
  const db = new Database(':memory:');
  databases.push(db);
  return createAccountLifecycleStore(db, () => NOW);
}

afterEach(() => {
  for (const db of databases.splice(0)) db.close();
});

describe('account lifecycle store', () => {
  it('defaults to an active generation-zero lifecycle with no deletion state', () => {
    const lifecycle = store().get('usr_synthetic');
    expect(lifecycle).toMatchObject({
      ownerId: 'usr_synthetic',
      state: 'active',
      generation: 0,
      deletionRequestId: null,
      mode: null,
      requestedAt: null,
      recoverUntil: null,
      permanentDeletionAt: null,
      backupExpiresBy: null,
      secretVerifier: null,
    });
  });

  it('starts a recovery-mode deletion idempotently and increments the generation once', () => {
    const lifecycles = store();
    const input = {
      ownerId: 'usr_synthetic',
      deletionRequestId: 'del_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      mode: 'recovery' as const,
      secretVerifier: 'argon2id-fictional-verifier',
    };
    const first = lifecycles.beginDeletion(input);
    expect(first).toMatchObject({
      state: 'recovery_pending',
      generation: 1,
      mode: 'recovery',
      requestedAt: NOW,
      recoverUntil: NOW + 30 * DAY,
      permanentDeletionAt: NOW + 30 * DAY,
      backupExpiresBy: NOW + 30 * DAY,
    });
    expect(lifecycles.beginDeletion(input)).toEqual(first);
    expect(
      lifecycles.beginDeletion({ ...input, deletionRequestId: 'del_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' }),
    ).toBeNull();
  });

  it('starts immediate deletion with no recovery/backup acceptance and increments once', () => {
    const lifecycles = store();
    const first = lifecycles.beginDeletion({
      ownerId: 'usr_synthetic',
      deletionRequestId: 'del_cccccccccccccccccccccccccccccccc',
      mode: 'immediate',
    });
    expect(first).toMatchObject({
      state: 'deleting',
      generation: 1,
      mode: 'immediate',
      recoverUntil: null,
      secretVerifier: null,
      // Immediate deletion has no backup-retention acceptance, so it must not
      // record a 30-day backup expiry that the system cannot honour.
      backupExpiresBy: null,
    });
    expect(lifecycles.beginDeletion({
      ownerId: 'usr_synthetic',
      deletionRequestId: 'del_dddddddddddddddddddddddddddddddd',
      mode: 'immediate',
    })).toBeNull();
  });

  it('records deletion completion and never returns to active through lifecycle calls', () => {
    const lifecycles = store();
    lifecycles.beginDeletion({
      ownerId: 'usr_synthetic',
      deletionRequestId: 'del_eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
      mode: 'immediate',
    });
    expect(lifecycles.markDeleted('usr_synthetic')).toMatchObject({
      state: 'deleted',
      generation: 1,
      secretVerifier: null,
    });
    expect(lifecycles.get('usr_synthetic').state).toBe('deleted');
    expect(lifecycles.markDeleted('usr_synthetic')).not.toBeNull();
  });

  it('recovers a pending account before the deadline with a new generation and cleared deletion state', () => {
    const lifecycles = store();
    lifecycles.beginDeletion({
      ownerId: 'usr_synthetic',
      deletionRequestId: 'del_ffffffffffffffffffffffffffffffff',
      mode: 'recovery',
      secretVerifier: 'verifier',
    });
    lifecycles.markRevocationComplete('usr_synthetic');
    const recovered = lifecycles.markRecovered('usr_synthetic', {
      generation: 1,
      deletionRequestId: 'del_ffffffffffffffffffffffffffffffff',
      secretVerifier: 'verifier',
    });
    expect(recovered).toMatchObject({
      state: 'active',
      generation: 2,
      deletionRequestId: null,
      mode: null,
      requestedAt: null,
      recoverUntil: null,
      permanentDeletionAt: null,
      backupExpiresBy: null,
      secretVerifier: null,
      revocationCompletedAt: null,
    });
    expect(lifecycles.markRecovered('usr_synthetic', {
      generation: 1,
      deletionRequestId: 'del_ffffffffffffffffffffffffffffffff',
      secretVerifier: 'verifier',
    })).toBeNull();
  });

  it('rejects recovery at/after the deadline', () => {
    const db = new Database(':memory:');
    databases.push(db);
    let clock = NOW;
    const lifecycles = createAccountLifecycleStore(db, () => clock);
    lifecycles.beginDeletion({
      ownerId: 'usr_synthetic',
      deletionRequestId: 'del_gggggggggggggggggggggggggggggggg',
      mode: 'recovery',
      secretVerifier: 'verifier',
    });
    lifecycles.markRevocationComplete('usr_synthetic');
    clock = NOW + 30 * DAY;
    expect(lifecycles.markRecovered('usr_synthetic', {
      generation: 1,
      deletionRequestId: 'del_gggggggggggggggggggggggggggggggg',
      secretVerifier: 'verifier',
    })).toBeNull();
    expect(lifecycles.get('usr_synthetic').state).toBe('recovery_pending');
  });

  it('cannot recover without a completed revocation marker', () => {
    const lifecycles = store();
    lifecycles.beginDeletion({
      ownerId: 'usr_synthetic',
      deletionRequestId: 'del_hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      mode: 'recovery',
      secretVerifier: 'verifier',
    });
    expect(lifecycles.markRecovered('usr_synthetic', {
      generation: 1,
      deletionRequestId: 'del_hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      secretVerifier: 'verifier',
    })).toBeNull();
  });

  it('binds recovery completion to the exact generation, request and verifier', () => {
    const lifecycles = store();
    lifecycles.beginDeletion({
      ownerId: 'usr_synthetic',
      deletionRequestId: 'del_iiiiiiiiiiiiiiiiiiiiiiiiiiiiiiii',
      mode: 'recovery',
      secretVerifier: 'verifier',
    });
    lifecycles.markRevocationComplete('usr_synthetic');
    expect(lifecycles.markRecovered('usr_synthetic', {
      generation: 0,
      deletionRequestId: 'del_iiiiiiiiiiiiiiiiiiiiiiiiiiiiiiii',
      secretVerifier: 'verifier',
    })).toBeNull();
    expect(lifecycles.markRecovered('usr_synthetic', {
      generation: 1,
      deletionRequestId: 'del_iiiiiiiiiiiiiiiiiiiiiiiiiiiiiiii',
      secretVerifier: 'other-verifier',
    })).toBeNull();
  });

  it('lists only expired recovery and in-progress deleting accounts for purge retry', () => {
    const db = new Database(':memory:');
    databases.push(db);
    let clock = NOW;
    const lifecycles = createAccountLifecycleStore(db, () => clock);
    lifecycles.beginDeletion({
      ownerId: 'usr_pending',
      deletionRequestId: 'del_jjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjj',
      mode: 'recovery',
      secretVerifier: 'verifier',
    });
    lifecycles.beginDeletion({
      ownerId: 'usr_immediate',
      deletionRequestId: 'del_kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk',
      mode: 'immediate',
    });
    expect(lifecycles.listPurgeWork(NOW, 10).map((item) => item.ownerId)).toEqual(['usr_immediate']);
    clock = NOW + 30 * DAY;
    expect(lifecycles.listPurgeWork(clock, 10).map((item) => item.ownerId).sort()).toEqual([
      'usr_immediate',
      'usr_pending',
    ]);
    const claimed = lifecycles.beginExpiredPurge('usr_pending', clock);
    expect(claimed).toMatchObject({ state: 'deleting', ownerId: 'usr_pending' });
    expect(lifecycles.beginExpiredPurge('usr_pending', clock)).toBeNull();
  });

  it('rotates retry order after a purge attempt so failing work cannot starve others', () => {
    const lifecycles = store();
    for (const [ownerId, suffix] of [['usr_a', 'l'], ['usr_b', 'm']] as const) {
      lifecycles.beginDeletion({
        ownerId,
        deletionRequestId: `del_${suffix.repeat(32)}`,
        mode: 'immediate',
      });
    }
    const first = lifecycles.listPurgeWork(NOW, 10).map((item) => item.ownerId);
    expect(first).toEqual(['usr_a', 'usr_b']);
    lifecycles.recordPurgeAttempt('usr_a', NOW);
    expect(lifecycles.listPurgeWork(NOW, 10).map((item) => item.ownerId)).toEqual(['usr_b', 'usr_a']);
  });

  it('cleans credential material from existing deleted tombstones', () => {
    const db = new Database(':memory:');
    databases.push(db);
    const lifecycles = createAccountLifecycleStore(db, () => NOW);
    lifecycles.beginDeletion({
      ownerId: 'usr_old_deleted',
      deletionRequestId: 'del_nnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnn',
      mode: 'recovery',
      secretVerifier: 'verifier',
    });
    expect(lifecycles.markDeleted('usr_old_deleted')).toBeNull();
    db.prepare("UPDATE account_lifecycle SET state = 'deleted', secret_verifier = 'legacy', revocation_completed_at = ? WHERE owner_id = ?")
      .run(NOW, 'usr_old_deleted');
    const reopened = createAccountLifecycleStore(db, () => NOW);
    expect(reopened.get('usr_old_deleted')).toMatchObject({
      state: 'deleted',
      secretVerifier: null,
      revocationCompletedAt: null,
    });
  });
});
