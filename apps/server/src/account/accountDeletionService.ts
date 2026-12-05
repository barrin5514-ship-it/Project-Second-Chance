import type { AccountLifecycle } from './accountLifecycleStore';
import type { DeletionLedgerRecord } from './deletionLedger';

export interface AccountDeletionDeps {
  readonly beginDeletion: (input: {
    ownerId: string;
    deletionRequestId: string;
    mode: 'recovery' | 'immediate';
    secretVerifier?: string | null;
  }) => AccountLifecycle | null;
  readonly markDeleted: (ownerId: string) => AccountLifecycle | null;
  readonly disableAccount: (ownerId: string) => void;
  readonly markRevocationComplete: (ownerId: string) => void;
  readonly destroyAllSessions: (ownerId: string) => number;
  readonly revokeMyraPermission: (ownerId: string) => void;
  readonly cancelPendingOperations: (ownerId: string) => void;
  readonly purgeAccountData: (ownerId: string) => void;
  readonly recordLedger?: (ownerId: string, event: DeletionLedgerRecord) => void;
}

export interface DeletionRequest {
  readonly ownerId: string;
  readonly deletionRequestId: string;
  readonly mode: 'recovery' | 'immediate';
  readonly secretVerifier?: string | null;
}

export type DeletionResult =
  | { readonly status: 'recovery_pending' | 'deleting'; readonly lifecycle: AccountLifecycle }
  | { readonly status: 'deleted'; readonly lifecycle: AccountLifecycle }
  | { readonly status: 'conflict' | 'revocation-failed' | 'purge-failed' | 'unavailable' }
  | { readonly status: 'recovery-not-supported' };

export function createAccountDeletionService(deps: AccountDeletionDeps) {
  return {
    requestDeletion(request: DeletionRequest): DeletionResult {
      // OD-61 removes the undo path. Refuse recovery before any side effect,
      // including beginDeletion, so no recoverable account can be created.
      if (request.mode === 'recovery') return { status: 'recovery-not-supported' };
      let lifecycle;
      try {
        lifecycle = deps.beginDeletion({
          ownerId: request.ownerId,
          deletionRequestId: request.deletionRequestId,
          mode: request.mode,
        });
      } catch {
        return { status: 'unavailable' };
      }
      if (lifecycle === null) return { status: 'conflict' };
      try {
        deps.recordLedger?.(request.ownerId, {
          state: lifecycle.state === 'recovery_pending' ? 'recovery_pending' : 'deleting',
          generation: lifecycle.generation,
          requestedAt: lifecycle.requestedAt,
          recoverUntil: lifecycle.recoverUntil,
          permanentDeletionAt: lifecycle.permanentDeletionAt,
          backupExpiresBy: lifecycle.backupExpiresBy,
          updatedAt: Date.now(),
        });
      } catch {
        return { status: 'unavailable' };
      }
      try {
        deps.disableAccount(request.ownerId);
        deps.destroyAllSessions(request.ownerId);
        deps.revokeMyraPermission(request.ownerId);
        deps.cancelPendingOperations(request.ownerId);
      } catch {
        return { status: 'revocation-failed' };
      }
      try {
        deps.purgeAccountData(request.ownerId);
      } catch {
        return { status: 'purge-failed' };
      }
      try {
        const deleted = deps.markDeleted(request.ownerId);
        if (deleted === null) return { status: 'unavailable' };
        try {
          deps.recordLedger?.(request.ownerId, {
            state: 'deleted',
            generation: deleted.generation,
            requestedAt: deleted.requestedAt,
            recoverUntil: null,
            permanentDeletionAt: null,
            backupExpiresBy: null,
            updatedAt: Date.now(),
          });
        } catch {
          return { status: 'unavailable' };
        }
        return { status: 'deleted', lifecycle: deleted };
      } catch {
        return { status: 'unavailable' };
      }
    },
  };
}
