/**
 * Phase 3 / owner requirements 2, 3 and 4 for the persistent companion:
 *  - it is on every signed-in page (shell level), with the introduction
 *    reachable again from her panel;
 *  - her idle portrait costs nothing: no token, no SDK client, no microphone,
 *    and the idle styling only applies while she is not live;
 *  - expanding her or looking at the introduction never starts a session.
 */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

const sdk = vi.hoisted(() => {
  const listeners = new Map<string, ((arg?: unknown) => void)[]>();
  const client = {
    addListener: vi.fn((event: string, callback: (arg?: unknown) => void) => {
      listeners.set(event, [...(listeners.get(event) ?? []), callback]);
    }),
    removeListener: vi.fn(),
    streamToVideoElement: vi.fn(async (): Promise<void> => undefined),
    stopStreaming: vi.fn((): Promise<void> => Promise.resolve()),
    sendUserMessage: vi.fn(),
    addContext: vi.fn(),
    registerToolCallHandler: vi.fn(() => () => undefined),
    muteInputAudio: vi.fn(() => ({ isMuted: true })),
    unmuteInputAudio: vi.fn(() => ({ isMuted: false })),
    emit(event: string, arg?: unknown) {
      for (const callback of listeners.get(event) ?? []) callback(arg);
    },
  };
  return {
    client,
    listeners,
    createClient: vi.fn((_token?: string, _options?: unknown) => client),
    AnamEvent: {
      CONNECTION_ESTABLISHED: 'CONNECTION_ESTABLISHED',
      CONNECTION_CLOSED: 'CONNECTION_CLOSED',
      MIC_PERMISSION_DENIED: 'MIC_PERMISSION_DENIED',
      MESSAGE_HISTORY_UPDATED: 'MESSAGE_HISTORY_UPDATED',
    },
  };
});
vi.mock('@anam-ai/js-sdk', () => ({ createClient: sdk.createClient, AnamEvent: sdk.AnamEvent }));

import AppShell, { type ShellRoute } from '../shell/AppShell';
import { installMemoryStorage } from '../i18n/memoryStorage.testutil';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';

let urls: string[];
let getUserMedia: ReturnType<typeof vi.fn>;

function installNetwork(): void {
  urls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      urls.push(url);
      const json = (body: unknown) =>
        new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
      if (url.endsWith('/api/auth/me')) {
        return new Response(JSON.stringify({ user: { id: 'usr_a', email: 'synthetic@example.test' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'X-PSC-Session-Ref': 'sessref-usr_a-abcdefgh' },
        });
      }
      if (url.endsWith('/api/avatar/bootstrap')) return json({ csrfToken: 'csrf_test' });
      if (url.endsWith('/api/anam/session-token')) return json({ token: 'st_' + 'a'.repeat(40), attemptId: 'att_p3_1' });
      return json({ ok: true });
    }),
  );
}

const billable = () => urls.filter((url) => /session-token|avatar\/bootstrap/.test(url));
const companion = () => document.querySelector<HTMLElement>('[data-myra-companion]')!;
const livePanel = () => companion().querySelector<HTMLElement>('section[aria-label="Live Myra avatar"]')!;

function pages(route: ShellRoute): ReactNode {
  return (
    <main>
      <h1>{`Test page ${route.key}`}</h1>
    </main>
  );
}

beforeEach(() => {
  installMemoryStorage();
  resetLanguageForTests();
  setLanguage('en');
  sdk.listeners.clear();
  sdk.createClient.mockClear();
  getUserMedia = vi.fn();
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  installNetwork();
  window.history.replaceState(null, '', '/cases');
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
  setLanguage('en');
  resetLanguageForTests();
});

describe('Myra on every signed-in page', () => {
  it.each([
    '/account',
    '/cases',
    '/legal',
    '/myra',
    '/dashboard',
    '/dashboard/review',
    '/dashboard/employment-notice',
    '/dashboard/action-plan',
    '/dashboard/court-records',
    '/dashboard/legal-support',
    '/dashboard/privacy',
    '/dashboard/assistant',
    '/dashboard/settings',
    '/dashboard/live',
  ])('is present, visible and the only one on %s', async (path) => {
    window.history.replaceState(null, '', path);
    render(<AppShell renderPage={pages} />);
    await waitFor(() => expect(companion()).toBeVisible());
    expect(document.querySelectorAll('[data-myra-companion]')).toHaveLength(1);
    expect(screen.getByRole('button', { name: /ask myra|talk with myra/i })).toBeInTheDocument();
    expect(billable()).toEqual([]);
  });
});

describe('seeing the introduction again', () => {
  it('her panel links to the introduction, in the selected language', async () => {
    const user = userEvent.setup();
    render(<AppShell renderPage={pages} />);
    await user.click(screen.getByRole('button', { name: 'Ask Myra' }));
    const link = within(companion()).getByRole('link', { name: 'Show the Myra introduction again' });
    expect(link).toHaveAttribute('href', '/dashboard?welcome=1');
    act(() => setLanguage('es'));
    expect(within(companion()).getByRole('link', { name: 'Mostrar de nuevo la presentación de Myra' })).toHaveAttribute(
      'href',
      '/dashboard?welcome=1',
    );
  });

  it('following the link moves to the dashboard introduction and starts nothing', async () => {
    const user = userEvent.setup();
    render(<AppShell renderPage={pages} />);
    await user.click(screen.getByRole('button', { name: 'Ask Myra' }));
    await user.click(within(companion()).getByRole('link', { name: 'Show the Myra introduction again' }));
    expect(window.location.pathname).toBe('/dashboard');
    expect(window.location.search).toBe('?welcome=1');
    expect(billable()).toEqual([]);
    expect(sdk.createClient).not.toHaveBeenCalled();
    expect(getUserMedia).not.toHaveBeenCalled();
  });
});

describe('the idle presence costs nothing', () => {
  it('shows her still portrait in the idle panel and makes no token request, SDK client or microphone request, even when expanded', async () => {
    const user = userEvent.setup();
    render(<AppShell renderPage={pages} />);
    expect(livePanel()).toHaveAttribute('data-anam-phase', 'idle');
    expect(livePanel().querySelector('img.anam-live-placeholder-portrait')).not.toBeNull();
    await user.click(screen.getByRole('button', { name: 'Ask Myra' }));
    expect(livePanel()).toHaveAttribute('data-anam-phase', 'idle');
    expect(billable()).toEqual([]);
    expect(sdk.createClient).not.toHaveBeenCalled();
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('only asks the server who is signed in: nothing else is requested by the idle companion', async () => {
    render(<AppShell renderPage={pages} />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(urls.every((url) => url.endsWith('/api/auth/me'))).toBe(true);
  });

  it('drops the still portrait, and with it the idle animation, as soon as the live video is on', async () => {
    const user = userEvent.setup();
    render(<AppShell renderPage={pages} />);
    await user.click(screen.getByRole('button', { name: 'Ask Myra' }));
    // W11: the first press reveals consent in place; the second connects.
    await user.click(within(companion()).getByRole('button', { name: 'Start conversation' }));
    await user.click(within(companion()).getByRole('checkbox', { name: /I agree to a live video call/i }));
    await user.click(within(companion()).getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.createClient).toHaveBeenCalledTimes(1));
    act(() => sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED));
    await waitFor(() => expect(livePanel()).toHaveAttribute('data-anam-phase', 'live'));
    expect(livePanel().querySelector('.anam-live-placeholder-portrait')).toBeNull();
    expect(livePanel().querySelector('.anam-live-placeholder')).toBeNull();
  });

  it('marks the page hidden for the stylesheet while hidden, and clears it again', () => {
    render(<AppShell renderPage={pages} />);
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(document.documentElement).toHaveAttribute('data-psc-page-hidden');
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(document.documentElement).not.toHaveAttribute('data-psc-page-hidden');
  });
});
