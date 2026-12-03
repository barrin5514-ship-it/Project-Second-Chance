import type { PrivateStore } from '../private/privateStore';
import type { ManualAssertionStore } from '../private/manualAssertionStore';
import type { AccountStore } from '../auth/accountStore';

export interface AccountPurgeDeps {
  readonly privateStore: Pick<PrivateStore, 'listCases' | 'deleteCase'>;
  readonly manualAssertions?: Pick<ManualAssertionStore, 'purgeOwner'>;
  readonly accounts: Pick<AccountStore, 'deleteById'>;
  /** Removes account-keyed operational rows without a private-store cascade. */
  readonly cleanupOperationalRows?: (ownerId: string) => void;
}

export function createAccountPurge(deps: AccountPurgeDeps) {
  return {
    purgeOwnerData(ownerId: string): void {
      try {
        // Manual assertion rows reference documents without a cascade; remove
        // them before the case/document purge, then delete all case blobs and
        // derived rows, then the account row last.
        deps.manualAssertions?.purgeOwner(ownerId);
        const cases = deps.privateStore.listCases(ownerId);
        for (const item of cases) {
          if (!deps.privateStore.deleteCase(ownerId, item.id)) throw new Error('case-delete-failed');
        }
        deps.cleanupOperationalRows?.(ownerId);
        if (!deps.accounts.deleteById(ownerId)) throw new Error('account-delete-failed');
      } catch {
        throw new Error('account-purge-failed');
      }
    },
  };
}
