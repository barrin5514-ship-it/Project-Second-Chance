/**
 * Phase 3 integration: the real shell and routes. After sign-in a new account
 * meets Myra before the dashboard; "Meet Myra" opens her panel on the dashboard
 * without starting anything; "Skip for now" leaves her minimised. Neither
 * choice requests a token, creates a session or asks for the microphone.
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => ({ createClient: vi.fn(), AnamEvent: {} }));
vi.mock('@anam-ai/js-sdk', () => ({ createClient: sdk.createClient, AnamEvent: sdk.AnamEvent }));

import AppShell from '../shell/AppShell';
import { readMyraIntro } from './myraIntroPreference';
import { installMemoryStorage } from '../i18n/memoryStorage.testutil';

let urls: string[];
let getUserMedia: ReturnType<typeof vi.fn>;

function installNetwork(signedInAs: string | null): void {
  urls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      urls.push(url);
      if (url.endsWith('/api/auth/me')) {
        if (signedInAs === null) return new Response('{}', { status: 401 });
        return new Response(JSON.stringify({ user: { id: signedInAs, email: 'synthetic@example.test' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'X-PSC-Session-Ref': `sessref-${signedInAs}-abcdefgh` },
        });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }),
  );
}

function wideScreen(): void {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('min-width'),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

const companion = () => document.querySelector<HTMLElement>('[data-myra-companion]')!;

function expectNothingBillableStarted(): void {
  expect(urls.filter((url) => /session-token|avatar\/bootstrap/.test(url))).toEqual([]);
  expect(sdk.createClient).not.toHaveBeenCalled();
  expect(getUserMedia).not.toHaveBeenCalled();
}

beforeEach(() => {
  installMemoryStorage();
  wideScreen();
  getUserMedia = vi.fn();
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  window.history.replaceState(null, '', '/dashboard');
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('after sign-in, before the dashboard', () => {
  it('meets a new account with the introduction, and the dashboard does not draw behind it', async () => {
    installNetwork('usr_new');
    render(<AppShell />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Meet Myra' }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Welcome back' })).not.toBeInTheDocument();
    // Myra stays available, and nothing live started.
    expect(companion()).toBeVisible();
    expectNothingBillableStarted();
  });

  it('Meet Myra opens her panel on the dashboard, minimised nowhere, and starts nothing', async () => {
    installNetwork('usr_new');
    const user = userEvent.setup();
    render(<AppShell />);
    await user.click(await screen.findByRole('button', { name: 'Meet Myra' }, { timeout: 5000 }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome back' }, { timeout: 5000 })).toBeInTheDocument();
    await waitFor(() => expect(companion()).toHaveAttribute('data-layout', 'docked'));
    await waitFor(() => expect(companion()).toHaveAttribute('data-state', 'expanded'));
    expect(readMyraIntro('usr_new')).toBe('meet');
    // The real consent box is still unticked, and Start is still disabled.
    // W11: the first Start reveals consent in place; nothing connects yet.
    await user.click(screen.getByRole('button', { name: 'Start conversation' }));
    const consent = screen.getByRole('checkbox', { name: /I agree to a live video call/i });
    expect(consent).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Start conversation' })).toBeDisabled();
    expectNothingBillableStarted();
  });

  it('Skip for now goes to the dashboard with Myra minimised, and starts nothing', async () => {
    installNetwork('usr_new');
    const user = userEvent.setup();
    render(<AppShell />);
    await user.click(await screen.findByRole('button', { name: /Skip for now/ }, { timeout: 5000 }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome back' }, { timeout: 5000 })).toBeInTheDocument();
    await waitFor(() => expect(companion()).toHaveAttribute('data-layout', 'docked'));
    expect(companion()).toHaveAttribute('data-state', 'minimised');
    expect(readMyraIntro('usr_new')).toBe('skip');
    expectNothingBillableStarted();
  });

  it('does not stand in front of a returning account', async () => {
    installNetwork('usr_back');
    const user = userEvent.setup();
    const { unmount } = render(<AppShell />);
    await user.click(await screen.findByRole('button', { name: /Skip for now/ }, { timeout: 5000 }));
    await screen.findByRole('heading', { level: 1, name: 'Welcome back' }, { timeout: 5000 });
    unmount();
    render(<AppShell />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome back' }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Meet Myra' })).not.toBeInTheDocument();
  });

  it('does not show the introduction to a signed-out visitor of the dashboard preview', async () => {
    installNetwork(null);
    render(<AppShell />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome back' }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Meet Myra' })).not.toBeInTheDocument();
  });
});
