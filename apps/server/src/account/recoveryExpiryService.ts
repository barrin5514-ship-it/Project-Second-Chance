import type { AccountLifecycle } from './accountLifecycleStore';
import type { DeletionLedgerRecord } from './deletionLedger';

export interface RecoveryExpiryDeps {
  readonly listPurgeWork: (at: number, limit: number) => AccountLifecycle[];
  readonly beginExpiredPurge: (ownerId: string, at: number) => AccountLifecycle | null;
  readonly revokeAccess: (ownerId: string) => void;
  readonly purgeAccountData: (ownerId: string) => void;
  readonly markDeleted: (ownerId: string) => AccountLifecycle | null;
  readonly recordPurgeAttempt?: (ownerId: string, at: number) => void;
  readonly recordLedger?: (ownerId: string, event: DeletionLedgerRecord) => void;
}

export interface RecoveryExpiryResult {
  readonly visited: number;
  readonly purged: number;
  readonly failed: number;
  readonly discoveryFailed: boolean;
}

export function createRecoveryExpiryService(deps: RecoveryExpiryDeps) {
  return {
    /**
     * Claims expired recovery deadlines and retries in-progress deletions.
     * A failed account remains in `deleting` for the next sweep; no failed
     * account is reported as purged.
     */
    run(at: number = Date.now(), limit = 100): RecoveryExpiryResult {
      let items: AccountLifecycle[];
      try {
        items = deps.listPurgeWork(at, limit);
      } catch {
        return { visited: 0, purged: 0, failed: 0, discoveryFailed: true };
      }
      let purged = 0;
      let failed = 0;
      for (const item of items) {
        // Record the attempt before claiming so a persistent claim exception
        // still rotates this row behind other retry work.
        try {
          deps.recordPurgeAttempt?.(item.ownerId, at);
        } catch {
          failed += 1;
          continue;
        }
        if (item.state === 'recovery_pending') {
          let claimed: AccountLifecycle | null;
          try {
            claimed = deps.beginExpiredPurge(item.ownerId, at);
          } catch {
            failed += 1;
            continue;
          }
          if (claimed === null) continue;
          try {
            deps.recordLedger?.(item.ownerId, {
              state: 'deleting',
              generation: claimed.generation,
              requestedAt: claimed.requestedAt,
              recoverUntil: claimed.recoverUntil,
              permanentDeletionAt: claimed.permanentDeletionAt,
              backupExpiresBy: claimed.backupExpiresBy,
              updatedAt: at,
            });
          } catch {
            failed += 1;
            continue;
          }
        }
        try {
          deps.revokeAccess(item.ownerId);
        } catch {
          failed += 1;
          continue;
        }
        try {
          deps.purgeAccountData(item.ownerId);
        } catch {
          failed += 1;
          continue;
        }
        try {
          const deleted = deps.markDeleted(item.ownerId);
          if (deleted === null) {
            failed += 1;
            continue;
          }
          deps.recordLedger?.(item.ownerId, {
            state: 'deleted',
            generation: deleted.generation,
            requestedAt: deleted.requestedAt,
            recoverUntil: null,
            permanentDeletionAt: null,
            backupExpiresBy: null,
            updatedAt: at,
          });
          purged += 1;
        } catch {
          failed += 1;
        }
      }
      return { visited: items.length, purged, failed, discoveryFailed: false };
    },
  };
}
