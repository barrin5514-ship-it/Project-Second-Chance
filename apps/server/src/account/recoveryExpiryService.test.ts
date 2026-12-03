import { describe, expect, it, vi } from 'vitest';
import { createRecoveryExpiryService } from './recoveryExpiryService';
import type { AccountLifecycle } from './accountLifecycleStore';

const AT = Date.UTC(2027, 0, 1);
function lifecycle(ownerId: string, state: AccountLifecycle['state'], recoverUntil: number | null): AccountLifecycle {
  return {
    ownerId,
    state,
    generation: 1,
    deletionRequestId: `del_${ownerId}`,
    mode: state === 'recovery_pending' ? 'recovery' : 'immediate',
    requestedAt: AT - 100,
    recoverUntil,
    permanentDeletionAt: recoverUntil,
    backupExpiresBy: recoverUntil,
    secretVerifier: 'verifier',
    revocationCompletedAt: AT - 200,
  };
}

function deps(items: AccountLifecycle[]) {
  const calls: string[] = [];
  return {
    calls,
    listPurgeWork: vi.fn(() => items),
    beginExpiredPurge: vi.fn((ownerId: string) => {
      calls.push(`begin:${ownerId}`);
      return lifecycle(ownerId, 'deleting', AT);
    }),
    revokeAccess: vi.fn((ownerId: string) => {
      calls.push(`revoke:${ownerId}`);
    }),
    purgeAccountData: vi.fn((ownerId: string) => {
      calls.push(`purge:${ownerId}`);
    }),
    markDeleted: vi.fn((ownerId: string) => {
      calls.push(`deleted:${ownerId}`);
      return lifecycle(ownerId, 'deleted', null);
    }),
    recordPurgeAttempt: vi.fn((ownerId: string) => {
      calls.push(`attempt:${ownerId}`);
    }),
    recordLedger: vi.fn(),
  };
}

describe('recovery deadline expiry service', () => {
  it('claims expired recovery entries, revokes access, purges and marks them deleted', () => {
    const d = deps([lifecycle('usr_expired', 'recovery_pending', AT - 1)]);
    const result = createRecoveryExpiryService(d).run(AT, 10);
    expect(result).toEqual({ visited: 1, purged: 1, failed: 0, discoveryFailed: false });
    expect(d.calls).toEqual(['attempt:usr_expired', 'begin:usr_expired', 'revoke:usr_expired', 'purge:usr_expired', 'deleted:usr_expired']);
    expect(d.recordLedger).toHaveBeenNthCalledWith(1, 'usr_expired', expect.objectContaining({ state: 'deleting' }));
    expect(d.recordLedger).toHaveBeenNthCalledWith(2, 'usr_expired', expect.objectContaining({ state: 'deleted' }));
  });

  it('retries an in-progress deleting account without a second expiry claim', () => {
    const d = deps([lifecycle('usr_deleting', 'deleting', null)]);
    const result = createRecoveryExpiryService(d).run(AT, 10);
    expect(result.purged).toBe(1);
    expect(d.beginExpiredPurge).not.toHaveBeenCalled();
    expect(d.calls).toEqual(['attempt:usr_deleting', 'revoke:usr_deleting', 'purge:usr_deleting', 'deleted:usr_deleting']);
  });

  it('keeps failed purge work in deleting state for retry and continues with others', () => {
    const d = deps([
      lifecycle('usr_bad', 'deleting', null),
      lifecycle('usr_good', 'deleting', null),
    ]);
    d.purgeAccountData.mockImplementation((ownerId) => {
      if (ownerId === 'usr_bad') throw new Error('blob purge failed');
    });
    const result = createRecoveryExpiryService(d).run(AT, 10);
    expect(result).toEqual({ visited: 2, purged: 1, failed: 1, discoveryFailed: false });
    expect(d.markDeleted).toHaveBeenCalledTimes(1);
    expect(d.markDeleted).toHaveBeenCalledWith('usr_good');
  });

  it('does not purge if access revocation fails', () => {
    const d = deps([lifecycle('usr_bad_revoke', 'deleting', null)]);
    d.revokeAccess.mockImplementationOnce(() => {
      throw new Error('session revocation failed');
    });
    const result = createRecoveryExpiryService(d).run(AT, 10);
    expect(result).toEqual({ visited: 1, purged: 0, failed: 1, discoveryFailed: false });
    expect(d.purgeAccountData).not.toHaveBeenCalled();
    expect(d.markDeleted).not.toHaveBeenCalled();
  });

  it('honors the limit and reports no work for an empty batch', () => {
    const d = deps([]);
    expect(createRecoveryExpiryService(d).run(AT, 10)).toEqual({ visited: 0, purged: 0, failed: 0, discoveryFailed: false });
    expect(d.listPurgeWork).toHaveBeenCalledWith(AT, 10);
  });

  it('reports discovery failure instead of silently claiming zero work', () => {
    const d = deps([]);
    d.listPurgeWork.mockImplementationOnce(() => { throw new Error('lifecycle database unavailable'); });
    expect(createRecoveryExpiryService(d).run(AT, 10)).toEqual({
      visited: 0,
      purged: 0,
      failed: 0,
      discoveryFailed: true,
    });
  });

  it('records an attempt before a claim exception so the row still rotates', () => {
    const d = deps([lifecycle('usr_claim_fail', 'recovery_pending', AT - 1)]);
    d.beginExpiredPurge.mockImplementationOnce(() => { throw new Error('claim failed'); });
    expect(createRecoveryExpiryService(d).run(AT, 1)).toEqual({
      visited: 1,
      purged: 0,
      failed: 1,
      discoveryFailed: false,
    });
    expect(d.recordPurgeAttempt).toHaveBeenCalledWith('usr_claim_fail', AT);
  });
});
