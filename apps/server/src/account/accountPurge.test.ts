import { describe, expect, it, vi } from 'vitest';
import { createAccountPurge } from './accountPurge';

const OWNER = 'usr_synthetic';

function deps() {
  return {
    privateStore: {
      listCases: vi.fn(() => [{ id: 'case_a' }, { id: 'case_b' }]),
      deleteCase: vi.fn(() => true),
    },
    manualAssertions: { purgeOwner: vi.fn() },
    accounts: { deleteById: vi.fn(() => true) },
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
    expect(d.accounts.deleteById).toHaveBeenCalledWith(OWNER);
    expect(d.privateStore.listCases).toHaveBeenCalledWith(OWNER);
  });

  it('fails without deleting the account row when operational cleanup fails', () => {
    const d = deps();
    d.cleanupOperationalRows.mockImplementationOnce(() => { throw new Error('rate window cleanup failed'); });
    expect(() => createAccountPurge(d as never).purgeOwnerData(OWNER)).toThrow('account-purge-failed');
    expect(d.accounts.deleteById).not.toHaveBeenCalled();
  });

  it('fails without deleting the account row when a case cannot be deleted', () => {
    const d = deps();
    d.privateStore.deleteCase.mockReturnValueOnce(false);
    expect(() => createAccountPurge(d as never).purgeOwnerData(OWNER)).toThrow('account-purge-failed');
    expect(d.accounts.deleteById).not.toHaveBeenCalled();
  });

  it('fails without deleting the account row when manual assertion purge fails', () => {
    const d = deps();
    d.manualAssertions.purgeOwner.mockImplementationOnce(() => {
      throw new Error('manual purge failed');
    });
    expect(() => createAccountPurge(d as never).purgeOwnerData(OWNER)).toThrow('account-purge-failed');
    expect(d.accounts.deleteById).not.toHaveBeenCalled();
  });
});
