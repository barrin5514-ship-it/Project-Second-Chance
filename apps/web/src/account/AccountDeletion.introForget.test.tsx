/**
 * Phase 3: the Myra introduction acknowledgement is a per-account browser
 * preference. When an account's deletion is requested, that account's entry is
 * removed from this browser; another account's entry is left alone.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AccountPage from './AccountPage';
import type { AccountClient } from './accountClient';
import type { AccountDeletionClient, DeletionLifecycle } from './accountDeletionClient';
import { readMyraIntro, recordMyraIntro } from '../onboarding/myraIntroPreference';
import { installMemoryStorage } from '../i18n/memoryStorage.testutil';

const PASSWORD = 'correct horse battery staple';
const USER = { id: 'usr_demo', email: 'denise@example.test' };

function lifecycle(deletionRequestId: string): DeletionLifecycle {
  return {
    deletionRequestId,
    mode: 'immediate',
    state: 'deleting',
    requestedAt: '2026-12-05T15:00:00.000Z',
    recoverBy: null,
    permanentDeletionAt: '2026-12-12T15:00:00.000Z',
    backupExpiresBy: null,
    backupCleanup: 'unknown',
  };
}

const client: AccountClient = {
  csrf: vi.fn(async () => 'csrf-1'),
  me: vi.fn(async () => USER),
  register: vi.fn(async () => undefined),
  login: vi.fn(async () => ({ user: USER, csrfToken: 'csrf-2' })),
  logout: vi.fn(async () => undefined),
};

beforeEach(() => {
  installMemoryStorage();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function deleteAccount(deletionClient: AccountDeletionClient): Promise<void> {
  const user = userEvent.setup();
  render(<AccountPage client={client} deletionClient={deletionClient} />);
  await screen.findByRole('heading', { name: /you are signed in/i });
  await user.click(screen.getByRole('button', { name: /start deleting this account/i }));
  const dialog = screen.getByRole('dialog', { name: /delete this account permanently/i });
  await user.type(within(dialog).getByLabelText(/^password$/i), PASSWORD);
  await user.type(within(dialog).getByLabelText(/type delete to confirm/i), 'DELETE');
  await user.click(within(dialog).getByRole('checkbox', { name: /i understand/i }));
  await user.click(within(dialog).getByRole('button', { name: /delete my account permanently/i }));
  await screen.findByRole('heading', { name: /account deletion requested/i });
}

describe('account deletion and the Myra introduction preference', () => {
  it('removes the deleted account’s entry from this browser and leaves another account’s alone', async () => {
    recordMyraIntro('usr_demo', 'meet');
    recordMyraIntro('usr_other', 'skip');
    await deleteAccount({
      reauthenticate: vi.fn(async () => undefined),
      requestDeletion: vi.fn(async (_password: string, id: string) => lifecycle(id)),
    });
    expect(readMyraIntro('usr_demo')).toBeNull();
    expect(readMyraIntro('usr_other')).toBe('skip');
  });

  it('keeps the entry when deletion was not requested', async () => {
    recordMyraIntro('usr_demo', 'meet');
    const user = userEvent.setup();
    render(
      <AccountPage
        client={client}
        deletionClient={{ reauthenticate: vi.fn(async () => undefined), requestDeletion: vi.fn() }}
      />,
    );
    await screen.findByRole('heading', { name: /you are signed in/i });
    await user.click(screen.getByRole('button', { name: /start deleting this account/i }));
    expect(readMyraIntro('usr_demo')).toBe('meet');
  });
});
