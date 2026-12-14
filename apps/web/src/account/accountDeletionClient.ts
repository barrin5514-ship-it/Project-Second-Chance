import { announceSessionChange } from '../session/sessionSignal';
import { AccountRequestError, fail, postJson, type JsonBody } from './accountClient';

/**
 * Lifecycle returned by the OD-61 deletion endpoint. It records a request and
 * its stated maximum; it is not proof that anything has been erased.
 */
export interface DeletionLifecycle {
  readonly deletionRequestId: string;
  readonly mode: string;
  readonly state: string;
  readonly requestedAt: string | null;
  readonly recoverBy: string | null;
  readonly permanentDeletionAt: string | null;
  readonly backupExpiresBy: string | null;
  readonly backupCleanup: string;
}

/**
 * Immediate, irreversible account deletion. There is deliberately no
 * recovery, undo or cancellation method: OD-61 removed that path.
 */
export interface AccountDeletionClient {
  reauthenticate(password: string, csrfToken: string): Promise<void>;
  /** Password is omitted for an identity-provider-only account. */
  requestDeletion(
    password: string | undefined,
    deletionRequestId: string,
    csrfToken: string,
  ): Promise<DeletionLifecycle>;
}

function nullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function parseLifecycle(response: Response, body: JsonBody): DeletionLifecycle {
  const {
    deletionRequestId,
    mode,
    state,
    requestedAt,
    recoverBy,
    permanentDeletionAt,
    backupExpiresBy,
    backupCleanup,
  } = body;
  if (
    typeof deletionRequestId !== 'string' ||
    typeof mode !== 'string' ||
    typeof state !== 'string' ||
    !nullableString(requestedAt) ||
    !nullableString(recoverBy) ||
    !nullableString(permanentDeletionAt) ||
    !nullableString(backupExpiresBy) ||
    typeof backupCleanup !== 'string'
  ) {
    throw new AccountRequestError(response.status, 'invalid-deletion-response');
  }
  return { deletionRequestId, mode, state, requestedAt, recoverBy, permanentDeletionAt, backupExpiresBy, backupCleanup };
}

async function reauthenticate(password: string, csrfToken: string): Promise<void> {
  const { response, body } = await postJson('/api/auth/reauthenticate', { password }, csrfToken);
  if (!response.ok) fail(response, body);
}

async function requestDeletion(
  password: string | undefined,
  deletionRequestId: string,
  csrfToken: string,
): Promise<DeletionLifecycle> {
  try {
    const { response, body } = await postJson(
      '/api/account/deletion',
      {
        ...(password === undefined ? {} : { password }),
        confirmText: 'DELETE',
        mode: 'immediate',
        acknowledgeConsequences: true,
        deletionRequestId,
      },
      csrfToken,
    );
    if (!response.ok) fail(response, body);
    return parseLifecycle(response, body);
  } finally {
    // Any deletion attempt may have removed access; other tabs re-check.
    announceSessionChange();
  }
}

export const accountDeletionClient: AccountDeletionClient = {
  reauthenticate,
  requestDeletion,
};
