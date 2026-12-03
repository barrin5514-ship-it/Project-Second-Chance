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
    const recovered = lifecycles.markRecovered('usr_synthetic');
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
    });
    expect(lifecycles.markRecovered('usr_synthetic')).toBeNull();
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
    clock = NOW + 30 * DAY;
    expect(lifecycles.markRecovered('usr_synthetic')).toBeNull();
    expect(lifecycles.get('usr_synthetic').state).toBe('recovery_pending');
  });
});
