/**
 * Phase 3 / owner requirement 2: Myra is on every signed-in page, but the
 * landing and sign-in pages, before anyone has signed in, offer no live session.
 * This never hides a companion that holds a live call.
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

const sdk = vi.hoisted(() => ({ createClient: vi.fn(), AnamEvent: {} }));
vi.mock('@anam-ai/js-sdk', () => ({ createClient: sdk.createClient, AnamEvent: sdk.AnamEvent }));

import AppShell, { type ShellRoute } from './AppShell';
import { announceSessionChange } from '../session/sessionSignal';
import { installMemoryStorage } from '../i18n/memoryStorage.testutil';

type Who = 'signed-in' | 'signed-out' | 'unreachable';
let who: Who;
let urls: string[];
let getUserMedia: ReturnType<typeof vi.fn>;

beforeEach(() => {
  installMemoryStorage();
  who = 'signed-out';
  urls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      urls.push(url);
      if (url.endsWith('/api/auth/me')) {
        if (who === 'unreachable') throw new TypeError('network down');
        if (who === 'signed-out') return new Response('{}', { status: 401 });
        return new Response(JSON.stringify({ user: { id: 'usr_a', email: 'synthetic@example.test' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'X-PSC-Session-Ref': 'sessref-usr_a-abcdefgh' },
        });
      }
      return new Response('{}', { status: 200 });
    }),
  );
  getUserMedia = vi.fn();
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

function pages(route: ShellRoute): ReactNode {
  return (
    <main>
      <h1>{`Test page ${route.key}`}</h1>
    </main>
  );
}

const companion = () => document.querySelector<HTMLElement>('[data-myra-companion]');

function nothingBillable(): void {
  expect(urls.filter((url) => /session-token|avatar\/bootstrap/.test(url))).toEqual([]);
  expect(sdk.createClient).not.toHaveBeenCalled();
  expect(getUserMedia).not.toHaveBeenCalled();
}

describe('before sign-in', () => {
  it('the sign-in page offers no live session to a signed-out visitor', async () => {
    window.history.replaceState(null, '', '/account');
    render(<AppShell renderPage={pages} />);
    await waitFor(() => expect(companion()).not.toBeVisible());
    expect(screen.queryByRole('checkbox', { name: /I agree to a live Anam avatar session/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start live conversation' })).not.toBeInTheDocument();
    nothingBillable();
  });

  it('the landing page offers no live session, signed in or not', async () => {
    for (const state of ['signed-out', 'signed-in'] as const) {
      who = state;
      window.history.replaceState(null, '', '/');
      const { unmount } = render(<AppShell renderPage={pages} />);
      expect(companion()).not.toBeVisible();
      expect(screen.queryByRole('button', { name: 'Start live conversation' })).not.toBeInTheDocument();
      unmount();
    }
    nothingBillable();
  });

  it('appears on the account page once the person is signed in, and goes again at sign-out', async () => {
    who = 'signed-in';
    window.history.replaceState(null, '', '/account');
    render(<AppShell renderPage={pages} />);
    await waitFor(() => expect(companion()).toBeVisible());
    expect(screen.getByRole('button', { name: 'Ask Myra' })).toBeInTheDocument();

    who = 'signed-out';
    act(() => announceSessionChange());
    await waitFor(() => expect(companion()).not.toBeVisible());
    nothingBillable();
  });

  it('shows the companion again when a signed-out visitor signs in', async () => {
    window.history.replaceState(null, '', '/account');
    render(<AppShell renderPage={pages} />);
    await waitFor(() => expect(companion()).not.toBeVisible());
    who = 'signed-in';
    act(() => announceSessionChange());
    await waitFor(() => expect(companion()).toBeVisible());
  });

  it('does not hide the companion just because the check could not be made', async () => {
    who = 'unreachable';
    window.history.replaceState(null, '', '/account');
    render(<AppShell renderPage={pages} />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(companion()).toBeVisible();
  });
});
