import Database from 'better-sqlite3';
import { describe, expect, it, vi } from 'vitest';
import { createProgressStore } from '../progress/progressStore';
import { createAccountPurge } from './accountPurge';

const OWNER = 'usr_synthetic';

function deps() {
  return {
    privateStore: {
      listCases: vi.fn(() => [{ id: 'case_a' }, { id: 'case_b' }]),
      deleteCase: vi.fn(() => true),
    },
    manualAssertions: { purgeOwner: vi.fn() },
    savedResources: { purgeOwner: vi.fn() },
    progress: { purgeOwner: vi.fn() },
    employmentDraft: { purgeOwner: vi.fn() },
    demoDocuments: { purgeOwner: vi.fn() },
    accounts: { deleteById: vi.fn(() => true), findById: vi.fn(() => null) },
    cleanupOperationalRows: vi.fn(),
  };
}

describe('account data purge', () => {
  it('deletes every owned case, operational rows, manual assertions, then the account row', () => {
    const d = deps();
    createAccountPurge(d as never).purgeOwnerData(OWNER);
    expect(d.privateStore.deleteCase).toHaveBeenNthCalledWith(1, OWNER, 'case_a');
    expect(d.privateStore.deleteCase).toHaveBeenNthCalledWith(2, OWNER, 'case_b');
    expect(d.cleanupOperationalRows).toHaveBeenCalledWith(OWNER);
    expect(d.manualAssertions.purgeOwner).toHaveBeenCalledWith(OWNER);
    expect(d.savedResources.purgeOwner).toHaveBeenCalledWith(OWNER);
    expect(d.progress.purgeOwner).toHaveBeenCalledWith(OWNER);
    expect(d.employmentDraft.purgeOwner).toHaveBeenCalledWith(OWNER);
    expect(d.demoDocuments.purgeOwner).toHaveBeenCalledWith(OWNER);
    expect(d.accounts.deleteById).toHaveBeenCalledWith(OWNER);
    expect(d.privateStore.listCases).toHaveBeenCalledWith(OWNER);
  });

  it('fails without deleting the account row when operational cleanup fails', () => {
    const d = deps();
    d.cleanupOperationalRows.mockImplementationOnce(() => { throw new Error('rate window cleanup failed'); });
    expect(() => createAccountPurge(d as never).purgeOwnerData(OWNER)).toThrow('account-purge-failed');
    expect(d.accounts.deleteById).not.toHaveBeenCalled();
  });

  it('treats an already-missing case as idempotent and continues the purge', () => {
    const d = deps();
    d.privateStore.deleteCase.mockReturnValueOnce(false);
    createAccountPurge(d as never).purgeOwnerData(OWNER);
    expect(d.accounts.deleteById).toHaveBeenCalledWith(OWNER);
  });

  it('completes when only the account row was already removed', () => {
    const d = deps();
    d.accounts.deleteById.mockReturnValueOnce(false);
    createAccountPurge(d as never).purgeOwnerData(OWNER);
    expect(d.accounts.findById).toHaveBeenCalledWith(OWNER);
  });

  it('fails when the account row still exists after a reported delete failure', () => {
    const d = deps();
    d.accounts.deleteById.mockReturnValueOnce(false);
    d.accounts.findById.mockReturnValueOnce({ id: OWNER } as never);
    expect(() => createAccountPurge(d as never).purgeOwnerData(OWNER)).toThrow('account-purge-failed');
  });

  it('fails without deleting the account row when manual assertion purge fails', () => {
    const d = deps();
    d.manualAssertions.purgeOwner.mockImplementationOnce(() => {
      throw new Error('manual purge failed');
    });
    expect(() => createAccountPurge(d as never).purgeOwnerData(OWNER)).toThrow('account-purge-failed');
    expect(d.accounts.deleteById).not.toHaveBeenCalled();
  });

  it('fails without deleting private cases or the account when demonstration mapping purge fails', () => {
    const d = deps();
    d.demoDocuments.purgeOwner.mockImplementationOnce(() => {
      throw new Error('demo mapping purge failed');
    });
    expect(() => createAccountPurge(d as never).purgeOwnerData(OWNER)).toThrow('account-purge-failed');
    expect(d.privateStore.deleteCase).not.toHaveBeenCalled();
    expect(d.accounts.deleteById).not.toHaveBeenCalled();
  });

  it('removes real plan rows on a successful account purge', () => {
    const db = new Database(':memory:');
    try {
      const progress = createProgressStore(db);
      const documentSubject = `doc_${'d'.repeat(22)}`;
      progress.setPlanStep(OWNER, 'sample', 'keep-original', true);
      progress.setPlanStep(OWNER, documentSubject, 'court-records', true);
      const d = deps();
      Object.assign(d, { progress });

      createAccountPurge(d as never).purgeOwnerData(OWNER);

      expect(progress.readPlan(OWNER, 'sample')).toEqual([]);
      expect(progress.readPlan(OWNER, documentSubject)).toEqual([]);
      expect(d.accounts.deleteById).toHaveBeenCalledWith(OWNER);
    } finally {
      db.close();
    }
  });

  it('removes real plan rows before a degraded private-store purge fails', () => {
    const db = new Database(':memory:');
    try {
      const progress = createProgressStore(db);
      progress.setPlanStep(OWNER, 'sample', 'keep-original', true);
      const d = deps();
      Object.assign(d, { progress });
      d.privateStore.listCases.mockImplementationOnce(() => {
        throw new Error('private storage unavailable');
      });

      expect(() => createAccountPurge(d as never).purgeOwnerData(OWNER)).toThrow(
        'account-purge-failed',
      );
      expect(progress.readPlan(OWNER, 'sample')).toEqual([]);
      expect(d.accounts.deleteById).not.toHaveBeenCalled();
    } finally {
      db.close();
    }
  });

  it('fails without deleting the account row when progress or draft purge fails', () => {
    const progressFailure = deps();
    progressFailure.progress.purgeOwner.mockImplementationOnce(() => {
      throw new Error('progress purge failed');
    });
    expect(() => createAccountPurge(progressFailure as never).purgeOwnerData(OWNER)).toThrow(
      'account-purge-failed',
    );
    expect(progressFailure.accounts.deleteById).not.toHaveBeenCalled();

    const draftFailure = deps();
    draftFailure.employmentDraft.purgeOwner.mockImplementationOnce(() => {
      throw new Error('draft purge failed');
    });
    expect(() => createAccountPurge(draftFailure as never).purgeOwnerData(OWNER)).toThrow(
      'account-purge-failed',
    );
    expect(draftFailure.accounts.deleteById).not.toHaveBeenCalled();
  });
});
