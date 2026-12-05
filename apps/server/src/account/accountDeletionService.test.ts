import { describe, expect, it, vi } from 'vitest';
import { createAccountDeletionService } from './accountDeletionService';
import type { AccountLifecycle } from './accountLifecycleStore';

const OWNER = 'usr_synthetic';
const REQUEST = 'del_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

function lifecycle(overrides: Partial<AccountLifecycle> = {}): AccountLifecycle {
  return {
    ownerId: OWNER,
    state: 'recovery_pending',
    generation: 1,
    deletionRequestId: REQUEST,
    mode: 'recovery',
    requestedAt: 1,
    recoverUntil: 2,
    permanentDeletionAt: 2,
    backupExpiresBy: 2,
    secretVerifier: 'verifier',
    revocationCompletedAt: null,
    ...overrides,
  };
}

function makeDeps() {
  const calls: string[] = [];
  const deps = {
    beginDeletion: vi.fn((input) => {
      calls.push('begin');
      return lifecycle({ mode: input.mode, state: input.mode === 'immediate' ? 'deleting' : 'recovery_pending' });
    }),
    markRevocationComplete: vi.fn(() => {
      calls.push('revoked');
    }),
    disableAccount: vi.fn(() => {
      calls.push('disable');
    }),
    markDeleted: vi.fn(() => {
      calls.push('deleted');
      return lifecycle({ state: 'deleted' });
    }),
    destroyAllSessions: vi.fn(() => {
      calls.push('sessions');
      return 2;
    }),
    revokeMyraPermission: vi.fn(() => {
      calls.push('myra');
    }),
    cancelPendingOperations: vi.fn(() => {
      calls.push('pending');
    }),
    purgeAccountData: vi.fn(() => {
      calls.push('purge');
    }),
    recordLedger: vi.fn(),
  };
  return { deps, calls };
}

describe('account deletion service', () => {
  it('immediately revokes global sessions, Myra permission and pending operations before purging', () => {
    const { deps, calls } = makeDeps();
    const service = createAccountDeletionService(deps);
    const result = service.requestDeletion({
      ownerId: OWNER,
      deletionRequestId: REQUEST,
      mode: 'immediate',
    });
    expect(result.status).toBe('deleted');
    expect(calls).toEqual(['begin', 'disable', 'sessions', 'myra', 'pending', 'purge', 'deleted']);
    expect(deps.markRevocationComplete).not.toHaveBeenCalled();
    expect(deps.destroyAllSessions).toHaveBeenCalledWith(OWNER);
    expect(deps.revokeMyraPermission).toHaveBeenCalledWith(OWNER);
    expect(deps.purgeAccountData).toHaveBeenCalledWith(OWNER);
    expect(deps.recordLedger).toHaveBeenNthCalledWith(1, OWNER, expect.objectContaining({ state: 'deleting' }));
    expect(deps.recordLedger).toHaveBeenNthCalledWith(2, OWNER, expect.objectContaining({ state: 'deleted' }));
  });

  it('refuses recovery mode and performs no side effect at the service layer', () => {
    const { deps, calls } = makeDeps();
    const service = createAccountDeletionService(deps);
    const result = service.requestDeletion({
      ownerId: OWNER,
      deletionRequestId: REQUEST,
      mode: 'recovery',
      secretVerifier: 'verifier',
    });
    expect(result.status).toBe('recovery-not-supported');
    expect(calls).toEqual([]);
    expect(deps.beginDeletion).not.toHaveBeenCalled();
    expect(deps.purgeAccountData).not.toHaveBeenCalled();
    expect(deps.markDeleted).not.toHaveBeenCalled();
  });

  it('does not purge or claim deletion when global revocation fails', () => {
    const { deps } = makeDeps();
    deps.destroyAllSessions.mockImplementationOnce(() => { throw new Error('session store unavailable'); });
    const service = createAccountDeletionService(deps);
    const result = service.requestDeletion({
      ownerId: OWNER,
      deletionRequestId: REQUEST,
      mode: 'immediate',
    });
    expect(result.status).toBe('revocation-failed');
    expect(deps.purgeAccountData).not.toHaveBeenCalled();
    expect(deps.markDeleted).not.toHaveBeenCalled();
  });

  it('does not claim deletion when purge fails and remains reportably unavailable', () => {
    const { deps } = makeDeps();
    deps.purgeAccountData.mockImplementationOnce(() => {
      throw new Error('blob purge failed');
    });
    const service = createAccountDeletionService(deps);
    const result = service.requestDeletion({
      ownerId: OWNER,
      deletionRequestId: REQUEST,
      mode: 'immediate',
    });
    expect(result.status).toBe('purge-failed');
    expect(deps.markDeleted).not.toHaveBeenCalled();
  });

  it('returns conflict for a different deletion request and does not revoke or purge again', () => {
    const { deps } = makeDeps();
    deps.beginDeletion.mockImplementationOnce(() => null as unknown as AccountLifecycle);
    const service = createAccountDeletionService(deps);
    const result = service.requestDeletion({
      ownerId: OWNER,
      deletionRequestId: 'del_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      mode: 'immediate',
    });
    expect(result.status).toBe('conflict');
    expect(deps.destroyAllSessions).not.toHaveBeenCalled();
    expect(deps.purgeAccountData).not.toHaveBeenCalled();
  });

  it('fails closed before revocation if the no-resurrection ledger cannot record the request', () => {
    const { deps } = makeDeps();
    deps.recordLedger.mockImplementationOnce(() => { throw new Error('ledger unavailable'); });
    const service = createAccountDeletionService(deps);
    const result = service.requestDeletion({
      ownerId: OWNER,
      deletionRequestId: REQUEST,
      mode: 'immediate',
    });
    expect(result.status).toBe('unavailable');
    expect(deps.destroyAllSessions).not.toHaveBeenCalled();
    expect(deps.purgeAccountData).not.toHaveBeenCalled();
  });
  it('records the true lifecycle state when a completed deletion is replayed', () => {
    // Regression guard for e856842, not test-first evidence. That commit changed
    // this behaviour without a covering test: a replayed completed request made
    // the ledger record the stale value deleting. It must record the real state.
    const { deps } = makeDeps();
    deps.beginDeletion.mockReturnValueOnce(lifecycle({ state: 'deleted', mode: 'immediate' }));
    const service = createAccountDeletionService(deps);
    const result = service.requestDeletion({
      ownerId: OWNER,
      deletionRequestId: REQUEST,
      mode: 'immediate',
    });
    expect(result.status).toBe('deleted');
    expect(deps.recordLedger).toHaveBeenNthCalledWith(
      1,
      OWNER,
      expect.objectContaining({ state: 'deleted' }),
    );
  });});
