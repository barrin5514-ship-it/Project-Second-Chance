import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetBrowserSpeechStateForTests, setMyraSpeechActive } from '../voice/browserSpeech';
import { installFakeSpeech } from '../voice/fakeSpeech.testutil';
import AccountPage from './AccountPage';
import { AccountRequestError, type AccountClient } from './accountClient';
import type { AccountDeletionClient, DeletionLifecycle } from './accountDeletionClient';

const PASSWORD = 'correct horse battery staple';
const USER = { id: 'usr_demo', email: 'denise@example.test' };
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function lifecycle(deletionRequestId: string, overrides: Partial<DeletionLifecycle> = {}): DeletionLifecycle {
  return {
    deletionRequestId,
    mode: 'immediate',
    state: 'deleting',
    requestedAt: '2026-12-05T15:00:00.000Z',
    recoverBy: null,
    permanentDeletionAt: '2026-12-12T15:00:00.000Z',
    backupExpiresBy: null,
    backupCleanup: 'unknown',
    ...overrides,
  };
}

function makeClient(overrides: Partial<AccountClient> = {}): AccountClient {
  return {
    csrf: vi.fn(async () => 'csrf-1'),
    me: vi.fn(async () => USER),
    register: vi.fn(async () => undefined),
    login: vi.fn(async () => ({ user: USER, csrfToken: 'csrf-2' })),
    logout: vi.fn(async () => undefined),
    ...overrides,
  };
}

function makeDeletionClient(overrides: Partial<AccountDeletionClient> = {}): AccountDeletionClient {
  return {
    reauthenticate: vi.fn(async () => undefined),
    requestDeletion: vi.fn(async (_password: string, id: string) => lifecycle(id)),
    ...overrides,
  };
}

async function renderSignedIn(deletionClient = makeDeletionClient()) {
  const user = userEvent.setup();
  render(<AccountPage client={makeClient()} deletionClient={deletionClient} />);
  await screen.findByRole('heading', { name: /you are signed in/i });
  return { user, deletionClient };
}

async function openDialog(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: /start deleting this account/i }));
  return screen.getByRole('dialog', { name: /delete this account permanently/i });
}

afterEach(() => {
  vi.unstubAllGlobals();
  resetBrowserSpeechStateForTests();
});

describe('account deletion (OD-61)', () => {
  it('offers deletion only on explicit action and opens a labelled modal confirmation with focus inside', async () => {
    const { user, deletionClient } = await renderSignedIn();

    expect(screen.getByRole('heading', { name: /delete this account/i })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(deletionClient.reauthenticate).not.toHaveBeenCalled();
    expect(deletionClient.requestDeletion).not.toHaveBeenCalled();

    const dialog = await openDialog(user);
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription(/cannot be undone/i);
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(within(dialog).getByLabelText(/^password$/i)).toHaveAttribute('type', 'password');
    expect(within(dialog).getByLabelText(/type delete to confirm/i)).toBeInTheDocument();
  });

  it('refuses to send anything until DELETE is typed exactly, consequences are acknowledged and a password is entered', async () => {
    const { user, deletionClient } = await renderSignedIn();
    const dialog = await openDialog(user);
    const confirm = within(dialog).getByRole('button', { name: /delete my account permanently/i });

    await user.type(within(dialog).getByLabelText(/^password$/i), PASSWORD);
    await user.type(within(dialog).getByLabelText(/type delete to confirm/i), 'delete');
    await user.click(within(dialog).getByRole('checkbox', { name: /i understand/i }));
    await user.click(confirm);

    const alert = within(dialog).getByRole('alert');
    expect(alert).toHaveTextContent(/type DELETE in capital letters/i);
    expect(alert).not.toHaveTextContent(PASSWORD);
    expect(within(dialog).getByLabelText(/type delete to confirm/i)).toHaveAttribute('aria-invalid', 'true');

    await user.clear(within(dialog).getByLabelText(/type delete to confirm/i));
    await user.type(within(dialog).getByLabelText(/type delete to confirm/i), 'DELETE');
    await user.click(within(dialog).getByRole('checkbox', { name: /i understand/i }));
    await user.click(confirm);
    expect(within(dialog).getByRole('alert')).toHaveTextContent(/confirm that you understand/i);

    expect(deletionClient.reauthenticate).not.toHaveBeenCalled();
    expect(deletionClient.requestDeletion).not.toHaveBeenCalled();
  });

  it('reauthenticates, requests deletion, announces progress and shows the honest requested state with returned timestamps', async () => {
    let releaseDeletion: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      releaseDeletion = resolve;
    });
    const deletionClient = makeDeletionClient({
      requestDeletion: vi.fn(async (_password: string, id: string) => {
        await gate;
        return lifecycle(id);
      }),
    });
    const { user } = await renderSignedIn(deletionClient);
    const dialog = await openDialog(user);

    await user.type(within(dialog).getByLabelText(/^password$/i), PASSWORD);
    await user.type(within(dialog).getByLabelText(/type delete to confirm/i), 'DELETE');
    await user.click(within(dialog).getByRole('checkbox', { name: /i understand/i }));
    await user.click(within(dialog).getByRole('button', { name: /delete my account permanently/i }));

    expect(await within(dialog).findByRole('status')).toHaveTextContent(/sending the deletion request/i);
    expect(within(dialog).getByRole('button', { name: /deleting/i })).toBeDisabled();
    expect(deletionClient.reauthenticate).toHaveBeenCalledWith(PASSWORD, 'csrf-1');
    const [sentPassword, sentId, sentToken] = vi.mocked(deletionClient.requestDeletion).mock.calls[0]!;
    expect(sentPassword).toBe(PASSWORD);
    expect(sentId).toMatch(UUID_V4);
    expect(sentToken).toBe('csrf-1');
    expect(vi.mocked(deletionClient.reauthenticate).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(deletionClient.requestDeletion).mock.invocationCallOrder[0]!,
    );

    releaseDeletion();

    const heading = await screen.findByRole('heading', { name: /account deletion requested/i });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /you are signed in/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^password$/i)).not.toBeInTheDocument();

    const result = heading.closest('section')!;
    expect(within(result).getByText(/requested, not yet completed/i)).toBeInTheDocument();
    expect(result).toHaveTextContent(/within seven calendar days at most/i);
    expect(result).toHaveTextContent(/no recovery, undo or cancellation/i);
    expect(result).toHaveTextContent(/backup retention limits have not been verified/i);
    expect(result.querySelector('time[datetime="2026-12-05T15:00:00.000Z"]')).not.toBeNull();
    expect(result.querySelector('time[datetime="2026-12-12T15:00:00.000Z"]')).not.toBeNull();
    expect(result).toHaveTextContent(sentId);
    expect(result).not.toHaveTextContent(/\b(erased|compliant|compliance verified|deletion complete)\b/i);
    expect(
      screen.getAllByRole('status').some((region) => /account deletion requested/i.test(region.textContent ?? '')),
    ).toBe(true);
  });

  it('does not present the backend immediate-mode purge target as the seven-day maximum', async () => {
    // Integrated backend 0e074c4 returns permanentDeletionAt equal to requestedAt
    // for mode=immediate (contract: "current/queued purge target for immediate").
    const requestedAt = '2026-12-05T15:00:00.000Z';
    const deletionClient = makeDeletionClient({
      requestDeletion: vi.fn(async (_password: string, id: string) =>
        lifecycle(id, { requestedAt, permanentDeletionAt: requestedAt }),
      ),
    });
    const { user } = await renderSignedIn(deletionClient);
    const dialog = await openDialog(user);

    await confirmInDialog(user, dialog);

    const heading = await screen.findByRole('heading', { name: /account deletion requested/i });
    const result = heading.closest('section')!;
    const terms = Array.from(result.querySelectorAll('dt')).map((term) => term.textContent ?? '');
    expect(terms.some((term) => /due by|maximum/i.test(term))).toBe(false);
    const purgeTerm = terms.find((term) => /purge target reported by the service/i.test(term));
    expect(purgeTerm).toBeDefined();
    expect(purgeTerm).toMatch(/not a completion confirmation/i);
    expect(result).toHaveTextContent(/requested, not yet completed/i);
    expect(result).toHaveTextContent(/within seven calendar days at most/i);
    expect(result).not.toHaveTextContent(/\b(erased|compliant|compliance verified|deletion complete)\b/i);
  });

  async function confirmInDialog(user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement): Promise<void> {
    await user.type(within(dialog).getByLabelText(/^password$/i), PASSWORD);
    const confirmText = within(dialog).getByLabelText(/type delete to confirm/i);
    if ((confirmText as HTMLInputElement).value !== 'DELETE') await user.type(confirmText, 'DELETE');
    const ack = within(dialog).getByRole('checkbox', { name: /i understand/i });
    if (!(ack as HTMLInputElement).checked) await user.click(ack);
    await user.click(within(dialog).getByRole('button', { name: /delete my account permanently/i }));
  }

  it('reports a rejected password truthfully without echoing it and sends no deletion request', async () => {
    const deletionClient = makeDeletionClient({
      reauthenticate: vi.fn(async () => {
        throw new AccountRequestError(403, 'forbidden');
      }),
    });
    const { user } = await renderSignedIn(deletionClient);
    const dialog = await openDialog(user);

    await confirmInDialog(user, dialog);

    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent(/password was not accepted/i);
    expect(alert).toHaveTextContent(/nothing was deleted/i);
    expect(dialog).not.toHaveTextContent(PASSWORD);
    expect(within(dialog).getByLabelText(/^password$/i)).toHaveValue('');
    expect(within(dialog).getByLabelText(/^password$/i)).toHaveFocus();
    expect(deletionClient.requestDeletion).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: /you are signed in/i })).toBeInTheDocument();
  });

  it('says the outcome is unconfirmed after a lost answer and retries with the same deletion request ID', async () => {
    const requestDeletion = vi
      .fn<AccountDeletionClient['requestDeletion']>()
      .mockRejectedValueOnce(new AccountRequestError(0, 'timeout'))
      .mockImplementationOnce(async (_password, id) => lifecycle(id));
    const { user } = await renderSignedIn(makeDeletionClient({ requestDeletion }));
    const dialog = await openDialog(user);

    await confirmInDialog(user, dialog);

    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent(/could not confirm whether the deletion request was received/i);
    expect(alert).not.toHaveTextContent(PASSWORD);

    await confirmInDialog(user, dialog);

    await screen.findByRole('heading', { name: /account deletion requested/i });
    expect(requestDeletion).toHaveBeenCalledTimes(2);
    expect(requestDeletion.mock.calls[1]![1]).toBe(requestDeletion.mock.calls[0]![1]);
  });

  const LOST_ANSWER = new AccountRequestError(0, 'timeout');

  it.each([
    {
      name: 'reauthentication rejects the password',
      reauthenticate: () => Promise.reject(new AccountRequestError(403, 'forbidden')),
      retryDeletion: null,
    },
    {
      name: 'reauthentication cannot reach the service',
      reauthenticate: () => Promise.reject(new AccountRequestError(0, 'network')),
      retryDeletion: null,
    },
    {
      name: 'reauthentication is rate limited',
      reauthenticate: () => Promise.reject(new AccountRequestError(429, 'too many')),
      retryDeletion: null,
    },
    { name: 'the deletion response is 429', reauthenticate: null, retryDeletion: new AccountRequestError(429, 'x') },
    { name: 'the deletion response is 400', reauthenticate: null, retryDeletion: new AccountRequestError(400, 'x') },
    { name: 'the deletion response is 403', reauthenticate: null, retryDeletion: new AccountRequestError(403, 'x') },
    { name: 'the deletion response is 409', reauthenticate: null, retryDeletion: new AccountRequestError(409, 'x') },
    { name: 'the deletion retry is unreachable', reauthenticate: null, retryDeletion: new AccountRequestError(0, 'x') },
  ])('keeps the outcome uncertain when a retry after a lost answer fails because $name', async (scenario) => {
    const reauthenticate = vi.fn<AccountDeletionClient['reauthenticate']>().mockResolvedValueOnce(undefined);
    if (scenario.reauthenticate !== null) reauthenticate.mockImplementationOnce(scenario.reauthenticate);
    else reauthenticate.mockResolvedValueOnce(undefined);
    const requestDeletion = vi.fn<AccountDeletionClient['requestDeletion']>().mockRejectedValueOnce(LOST_ANSWER);
    if (scenario.retryDeletion !== null) requestDeletion.mockRejectedValueOnce(scenario.retryDeletion);
    const { user } = await renderSignedIn(makeDeletionClient({ reauthenticate, requestDeletion }));
    const dialog = await openDialog(user);

    await confirmInDialog(user, dialog);
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/could not confirm whether/i);

    await confirmInDialog(user, dialog);
    await waitFor(() => expect(reauthenticate).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(within(dialog).getByRole('button', { name: /delete my account permanently/i })).toBeEnabled(),
    );

    const alert = within(dialog).getByRole('alert');
    expect(alert).not.toHaveTextContent(/nothing was deleted/i);
    expect(alert).not.toHaveTextContent(/not deleted/i);
    expect(alert).toHaveTextContent(/access may already be removed/i);
    expect(alert).toHaveTextContent(/refresh the page/i);
    expect(alert).not.toHaveTextContent(PASSWORD);
    expect(dialog).not.toHaveTextContent(/keep my account/i);
    expect(within(dialog).getByRole('button', { name: /close this dialog/i })).toBeInTheDocument();
    if (scenario.retryDeletion !== null) {
      expect(requestDeletion.mock.calls[1]![1]).toBe(requestDeletion.mock.calls[0]![1]);
    } else {
      expect(requestDeletion).toHaveBeenCalledTimes(1);
    }
  });

  it('offers only a truthful close control after a lost answer and still reads no promise to keep the account', async () => {
    const speech = installFakeSpeech();
    try {
      const requestDeletion = vi
        .fn<AccountDeletionClient['requestDeletion']>()
        .mockRejectedValueOnce(LOST_ANSWER)
        .mockImplementationOnce(async (_password, id) => lifecycle(id));
      const { user } = await renderSignedIn(makeDeletionClient({ requestDeletion }));
      const opener = screen.getByRole('button', { name: /start deleting this account/i });
      let dialog = await openDialog(user);

      await confirmInDialog(user, dialog);
      await within(dialog).findByRole('alert');

      expect(within(dialog).queryByRole('button', { name: /cancel and keep my account/i })).not.toBeInTheDocument();
      await user.click(
        within(dialog).getByRole('button', { name: /read this confirmation aloud with the browser voice/i }),
      );
      expect(speech.spoken()[0]).not.toMatch(/keep your account|keep my account/i);
      await user.click(within(dialog).getByRole('button', { name: /stop reading/i }));

      await user.click(within(dialog).getByRole('button', { name: /close this dialog/i }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(opener).toHaveFocus();
      expect(screen.getByText(/could not confirm whether the deletion request was received/i)).toBeInTheDocument();

      // Reopening after an uncertain attempt stays uncertain and resends the same request.
      dialog = await openDialog(user);
      expect(within(dialog).getByRole('button', { name: /close this dialog/i })).toBeInTheDocument();
      expect(dialog).not.toHaveTextContent(/keep my account/i);
      await confirmInDialog(user, dialog);
      await screen.findByRole('heading', { name: /account deletion requested/i });
      expect(requestDeletion.mock.calls[1]![1]).toBe(requestDeletion.mock.calls[0]![1]);
    } finally {
      speech.uninstall();
    }
  });

  it('may say nothing was deleted when the first attempt fails before any deletion request is sent', async () => {
    const deletionClient = makeDeletionClient({
      reauthenticate: vi.fn(async () => {
        throw new AccountRequestError(0, 'network');
      }),
    });
    const { user } = await renderSignedIn(deletionClient);
    const dialog = await openDialog(user);

    await confirmInDialog(user, dialog);

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/nothing was deleted/i);
    expect(deletionClient.requestDeletion).not.toHaveBeenCalled();
    expect(within(dialog).getByRole('button', { name: /cancel and keep my account/i })).toBeInTheDocument();
  });

  it('does not claim nothing was deleted when the first deletion request itself is refused', async () => {
    const deletionClient = makeDeletionClient({
      requestDeletion: vi.fn(async () => {
        throw new AccountRequestError(403, 'forbidden');
      }),
    });
    const { user } = await renderSignedIn(deletionClient);
    const dialog = await openDialog(user);

    await confirmInDialog(user, dialog);

    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent(/refused/i);
    expect(alert).not.toHaveTextContent(/nothing was deleted/i);
  });

  it('keeps keyboard focus inside the dialog and restores it to the opener on Escape or Cancel', async () => {
    const { user, deletionClient } = await renderSignedIn();
    const opener = screen.getByRole('button', { name: /start deleting this account/i });

    let dialog = await openDialog(user);
    for (let index = 0; index < 12; index += 1) {
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
    for (let index = 0; index < 12; index += 1) {
      await user.tab({ shift: true });
      expect(dialog.contains(document.activeElement)).toBe(true);
    }

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();

    dialog = await openDialog(user);
    await user.click(within(dialog).getByRole('button', { name: /cancel and keep my account/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
    expect(deletionClient.reauthenticate).not.toHaveBeenCalled();
    expect(deletionClient.requestDeletion).not.toHaveBeenCalled();
  });

  it('reads the full confirmation aloud with the labelled browser voice, never as Myra, never with the password', async () => {
    const speech = installFakeSpeech();
    try {
      const { user, deletionClient } = await renderSignedIn();
      const dialog = await openDialog(user);
      await user.type(within(dialog).getByLabelText(/^password$/i), PASSWORD);
      expect(speech.speak).not.toHaveBeenCalled();

      const readButton = within(dialog).getByRole('button', {
        name: /read this confirmation aloud with the browser voice/i,
      });
      expect(readButton).toHaveAccessibleDescription(/local browser read-aloud, not myra/i);
      await user.click(readButton);

      const spoken = speech.spoken();
      expect(spoken).toHaveLength(1);
      expect(spoken[0]).toMatch(/cannot be undone/i);
      expect(spoken[0]).toMatch(/no recovery, undo or cancellation/i);
      expect(spoken[0]).toMatch(/seven calendar days at most/i);
      expect(spoken[0]).toMatch(/backup retention limits have not been verified/i);
      expect(spoken[0]).toMatch(/type the word DELETE/i);
      expect(spoken[0]).not.toMatch(/\bMyra (says|here)\b/i);
      expect(spoken[0]).not.toContain(PASSWORD);
      expect(within(dialog).getByRole('button', { name: /stop reading/i })).toBeInTheDocument();
      expect(deletionClient.requestDeletion).not.toHaveBeenCalled();

      await user.click(within(dialog).getByRole('button', { name: /stop reading/i }));
      act(() => setMyraSpeechActive('test-myra', true));
      const blocked = within(dialog).getByRole('button', {
        name: /read this confirmation aloud with the browser voice/i,
      });
      expect(blocked).toBeDisabled();
      expect(dialog).toHaveTextContent(/browser read-aloud is unavailable while myra is speaking/i);
    } finally {
      speech.uninstall();
    }
  });

  it('stops its own read-aloud when the confirmation is closed', async () => {
    const speech = installFakeSpeech();
    try {
      const { user } = await renderSignedIn();
      const dialog = await openDialog(user);
      await user.click(
        within(dialog).getByRole('button', { name: /read this confirmation aloud with the browser voice/i }),
      );
      speech.cancel.mockClear();

      await user.keyboard('{Escape}');

      expect(speech.cancel).toHaveBeenCalled();
    } finally {
      speech.uninstall();
    }
  });
});
