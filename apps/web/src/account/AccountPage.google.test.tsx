import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AccountPage from './AccountPage';
import { type AccountClient } from './accountClient';
import type { AccountDeletionClient, DeletionLifecycle } from './accountDeletionClient';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';

const USER = { id: 'usr_google', email: 'person@example.test', passwordSet: false };

function makeClient(overrides: Partial<AccountClient> = {}): AccountClient {
  return {
    csrf: vi.fn(async () => 'csrf-1'),
    me: vi.fn(async () => null),
    googleStatus: vi.fn(async () => true),
    register: vi.fn(async () => undefined),
    login: vi.fn(async () => ({
      user: { id: 'usr_a', email: 'denise@example.test' },
      csrfToken: 'csrf-2',
    })),
    logout: vi.fn(async () => undefined),
    ...overrides,
  };
}

function lifecycle(): DeletionLifecycle {
  return {
    deletionRequestId: '123e4567-e89b-42d3-a456-426614174000',
    mode: 'immediate',
    state: 'deleting',
    requestedAt: new Date().toISOString(),
    recoverBy: null,
    permanentDeletionAt: new Date().toISOString(),
    backupExpiresBy: null,
    backupCleanup: 'unknown',
  };
}

function deletionClient(): AccountDeletionClient {
  return {
    reauthenticate: vi.fn(async () => undefined),
    requestDeletion: vi.fn(async () => lifecycle()),
  };
}

beforeEach(() => {
  resetLanguageForTests();
  window.history.replaceState({}, '', '/account');
});

afterEach(() => {
  setLanguage('en');
  resetLanguageForTests();
});

describe('account page Google sign-in', () => {
  it('shows a plain text Google link only when the server reports it enabled, without loading Google script', async () => {
    const client = makeClient();
    const { container } = render(<AccountPage client={client} />);
    const link = await screen.findByRole('link', { name: /continue with google/i });
    expect(link).toHaveAttribute('href', '/api/auth/google/start');
    expect(client.googleStatus).toHaveBeenCalledTimes(1);
    // The existing email/password forms are unchanged.
    expect(screen.getByRole('heading', { name: /^create account$/i })).toBeInTheDocument();
    expect(screen.getByLabelText('Email', { selector: '#create-email' })).toBeInTheDocument();
    expect(screen.getByLabelText('Password', { selector: '#signin-password' })).toBeInTheDocument();
    expect(container.querySelector('script[src*="google"]')).toBeNull();
    expect(container.querySelector('iframe')).toBeNull();
  });

  it('hides the Google link when disabled or when the status call is unavailable', async () => {
    const disabled = makeClient({ googleStatus: vi.fn(async () => false) });
    const { unmount } = render(<AccountPage client={disabled} />);
    await screen.findByRole('heading', { name: /^create account$/i });
    expect(screen.queryByRole('link', { name: /continue with google/i })).not.toBeInTheDocument();
    unmount();

    const oldClient = makeClient();
    delete oldClient.googleStatus;
    render(<AccountPage client={oldClient} />);
    await screen.findByRole('heading', { name: /^create account$/i });
    expect(screen.queryByRole('link', { name: /continue with google/i })).not.toBeInTheDocument();
  });

  it('shows the exact G-2 message in English after the callback outcome', async () => {
    window.history.replaceState({}, '', '/account?google=password-account');
    render(<AccountPage client={makeClient()} />);
    expect(
      await screen.findByText(
        'An account with this email signs in with a password. Use your password.',
      ),
    ).toBeInTheDocument();
  });

  it('shows the G-2 message in Spanish', async () => {
    setLanguage('es');
    window.history.replaceState({}, '', '/account?google=password-account');
    render(<AccountPage client={makeClient()} />);
    expect(
      await screen.findByText('Una cuenta con este correo inicia sesión con contraseña. Use su contraseña.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /continuar con google/i })).toHaveAttribute(
      'href',
      '/api/auth/google/start',
    );
  });

  it('shows a generic cancelled or failed message for a failed callback', async () => {
    window.history.replaceState({}, '', '/account?google=failed');
    render(<AccountPage client={makeClient()} />);
    expect(
      await screen.findByText('Google sign-in was cancelled or failed. Try again.'),
    ).toBeInTheDocument();
  });

  it('offers Google reauthentication only to a Google-only signed-in account and states that sign-out is local', async () => {
    const client = makeClient({ me: vi.fn(async () => USER) });
    const { unmount } = render(<AccountPage client={client} />);
    await screen.findByRole('heading', { name: /you are signed in/i });
    expect(screen.getByRole('link', { name: /reauthenticate with google/i })).toHaveAttribute(
      'href',
      '/api/auth/google/start?purpose=reauth',
    );
    expect(screen.getByText(/not your google account/i)).toBeInTheDocument();
    unmount();

    const passwordAccount = makeClient({
      me: vi.fn(async () => ({ id: 'usr_password', email: 'p@example.test', passwordSet: true })),
    });
    render(<AccountPage client={passwordAccount} />);
    await waitFor(() => expect(screen.queryByRole('link', { name: /reauthenticate with google/i })).toBeNull());
  });

  it('lets a Google-only account delete without a password field, after Google reauthentication', async () => {
    const user = userEvent.setup();
    const client = makeClient({ me: vi.fn(async () => USER) });
    const deletion = deletionClient();
    render(<AccountPage client={client} deletionClient={deletion} />);
    await screen.findByRole('heading', { name: /you are signed in/i });
    await user.click(screen.getByRole('button', { name: /start deleting this account/i }));
    expect(screen.queryByLabelText(/^password$/i)).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(/type delete to confirm/i), 'DELETE');
    await user.click(screen.getByRole('checkbox', { name: /i understand this deletion is permanent/i }));
    await user.click(screen.getByRole('button', { name: /delete my account permanently/i }));
    await waitFor(() => expect(deletion.requestDeletion).toHaveBeenCalled());
    expect(deletion.reauthenticate).not.toHaveBeenCalled();
    const [password, requestId, csrf] = (deletion.requestDeletion as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string | undefined,
      string,
      string,
    ];
    expect(password).toBeUndefined();
    expect(requestId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(csrf).toBe('csrf-1');
  });
});
