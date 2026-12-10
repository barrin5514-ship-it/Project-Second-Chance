import type { PrivateStore } from '../private/privateStore';
import type { ManualAssertionStore } from '../private/manualAssertionStore';
import type { AccountStore } from '../auth/accountStore';
import type { SavedResourceStore } from '../resources/savedResourceStore';
import type { ProgressStore } from '../progress/progressStore';
import type { EmploymentDraftStore } from '../drafts/employmentDraftStore';

export interface AccountPurgeDeps {
  readonly privateStore: Pick<PrivateStore, 'listCases' | 'deleteCase'>;
  readonly manualAssertions?: Pick<ManualAssertionStore, 'purgeOwner'>;
  /** Removes account-scoped saved catalog references before the account row. */
  readonly savedResources?: Pick<SavedResourceStore, 'purgeOwner'>;
  /** Removes the account's dashboard progress and resume position. */
  readonly progress?: Pick<ProgressStore, 'purgeOwner'>;
  /** Removes the account's encrypted employment-notice draft and approval row. */
  readonly employmentDraft?: Pick<EmploymentDraftStore, 'purgeOwner'>;
  /** Removes the server-owned demonstration-case/document mapping rows. */
  readonly demoDocuments?: { purgeOwner(ownerId: string): void };
  /** Removes the account's Case Review corrections, mappings and approval. */
  readonly caseReview?: { purgeOwner(ownerId: string): void };
  readonly accounts: Pick<AccountStore, 'deleteById' | 'findById'>;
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
        deps.savedResources?.purgeOwner(ownerId);
        deps.progress?.purgeOwner(ownerId);
        deps.employmentDraft?.purgeOwner(ownerId);
        deps.demoDocuments?.purgeOwner(ownerId);
        deps.caseReview?.purgeOwner(ownerId);
        const cases = deps.privateStore.listCases(ownerId);
        for (const item of cases) {
          // A missing case is already purged work; partial purges are resumable.
          deps.privateStore.deleteCase(ownerId, item.id);
        }
        deps.cleanupOperationalRows?.(ownerId);
        if (!deps.accounts.deleteById(ownerId) && deps.accounts.findById(ownerId) !== null) {
          throw new Error('account-delete-failed');
        }
      } catch {
        throw new Error('account-purge-failed');
      }
    },
  };
}
