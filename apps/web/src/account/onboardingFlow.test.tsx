/**
 * Owner directive 2026-12-06: new users go Landing → account creation →
 * Dashboard, returning users go sign in → Dashboard, a signed-in visitor's
 * "Get Started" goes straight to the Dashboard, and the "Where would you like
 * to start?" screen is gone. Authentication itself is unchanged: registration
 * still creates no session, so the page signs in with the credentials just
 * typed and falls back to manual sign-in if the server refuses them.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AccountPage from './AccountPage';
import { AccountRequestError, type AccountClient } from './accountClient';
import { renderAppPage } from '../shell/appRoutes';
import { setAppNavigator } from '../shell/appNavigation';

const PASSWORD = 'correct horse battery staple';
const USER = { id: 'usr_a', email: 'denise@example.test' };

function makeClient(overrides: Partial<AccountClient> = {}): AccountClient {
  return {
    csrf: vi.fn(async () => 'csrf-1'),
    me: vi.fn(async () => null),
    register: vi.fn(async () => undefined),
    login: vi.fn(async () => ({ user: USER, csrfToken: 'csrf-2' })),
    logout: vi.fn(async () => undefined),
    ...overrides,
  };
}

async function fill(user: ReturnType<typeof userEvent.setup>, form: 'create' | 'signin'): Promise<void> {
  await user.type(screen.getByLabelText('Email', { selector: `#${form}-email` }), USER.email);
  await user.type(screen.getByLabelText('Password', { selector: `#${form}-password` }), PASSWORD);
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('onboarding goes to the dashboard', () => {
  it('continues into the app after a returning user signs in', async () => {
    const continueIntoApp = vi.fn();
    const user = userEvent.setup();
    render(<AccountPage client={makeClient()} continueIntoApp={continueIntoApp} />);
    await screen.findByRole('heading', { name: /^sign in$/i });

    await fill(user, 'signin');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => expect(continueIntoApp).toHaveBeenCalledTimes(1));
  });

  it('signs a new user in with the credentials just typed and continues', async () => {
    const continueIntoApp = vi.fn();
    const client = makeClient();
    const user = userEvent.setup();
    render(<AccountPage client={client} continueIntoApp={continueIntoApp} />);
    await screen.findByRole('heading', { name: /^create account$/i });

    await fill(user, 'create');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => expect(continueIntoApp).toHaveBeenCalledTimes(1));
    expect(client.register).toHaveBeenCalledWith(USER.email, PASSWORD, 'csrf-1');
    expect(client.login).toHaveBeenCalledWith(USER.email, PASSWORD, 'csrf-1');
  });

  it('falls back to manual sign-in, revealing nothing, when the automatic sign-in is refused', async () => {
    const continueIntoApp = vi.fn();
    const client = makeClient({
      login: vi.fn(async () => {
        throw new AccountRequestError(401, 'invalid-credentials');
      }),
    });
    const user = userEvent.setup();
    render(<AccountPage client={client} continueIntoApp={continueIntoApp} />);
    await screen.findByRole('heading', { name: /^create account$/i });

    await fill(user, 'create');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByRole('status')).toHaveTextContent(/account request accepted/i);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Email', { selector: '#signin-email' })).toHaveValue(USER.email);
    expect(screen.getByLabelText('Password', { selector: '#create-password' })).toHaveValue('');
    expect(continueIntoApp).not.toHaveBeenCalled();
  });

  it('sends a signed-in visitor who chose Get Started straight on, replacing the history entry', async () => {
    window.history.replaceState(null, '', '/account?next=dashboard');
    const continueIntoApp = vi.fn();
    render(<AccountPage client={makeClient({ me: vi.fn(async () => USER) })} continueIntoApp={continueIntoApp} />);

    await waitFor(() => expect(continueIntoApp).toHaveBeenCalledWith({ replace: true }));
  });

  it('keeps the account page for a signed-in visitor who came to manage the account', async () => {
    window.history.replaceState(null, '', '/account');
    const continueIntoApp = vi.fn();
    render(<AccountPage client={makeClient({ me: vi.fn(async () => USER) })} continueIntoApp={continueIntoApp} />);

    expect(await screen.findByRole('heading', { name: /you are signed in/i })).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Open your dashboard' })).toHaveAttribute('href', '/dashboard');
    expect(screen.queryByRole('heading', { name: /where would you like to start/i })).not.toBeInTheDocument();
    expect(continueIntoApp).not.toHaveBeenCalled();
  });

  it('is wired to the dashboard route inside the app', async () => {
    window.history.replaceState(null, '', '/account?next=dashboard');
    const navigator = vi.fn(() => true);
    const release = setAppNavigator(navigator);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const body = String(input).endsWith('/api/auth/csrf') ? { csrfToken: 'csrf-1' } : { user: USER };
        return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }),
    );
    try {
      render(<>{renderAppPage({ key: 'account', path: '/account' })}</>);
      await waitFor(() => expect(navigator).toHaveBeenCalledWith('/dashboard', { replace: true }));
    } finally {
      release();
    }
  });
});
