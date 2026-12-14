/**
 * Owner-approved storyboard (2026-12-06): Myra is an integrated face on the
 * dashboard, shrinks to a small video tile on every other page, and her
 * conversation panel (consent, Start, captions) opens only when asked for.
 * See docs/presentation/design/approved-2026-12-06/.
 */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

const sdk = vi.hoisted(() => {
  const listeners = new Map<string, ((arg?: unknown) => void)[]>();
  const toolHandlers = new Map<string, { onStart?: (payload: { arguments?: Record<string, unknown> }) => Promise<unknown> }>();
  const client = {
    addListener: vi.fn((event: string, callback: (arg?: unknown) => void) => {
      listeners.set(event, [...(listeners.get(event) ?? []), callback]);
    }),
    removeListener: vi.fn(),
    streamToVideoElement: vi.fn(async (): Promise<void> => undefined),
    stopStreaming: vi.fn((): Promise<void> => Promise.resolve()),
    sendUserMessage: vi.fn(),
    addContext: vi.fn(),
    registerToolCallHandler: vi.fn((name: string, handler: { onStart?: (payload: { arguments?: Record<string, unknown> }) => Promise<unknown> }) => {
      toolHandlers.set(name, handler);
      return () => toolHandlers.delete(name);
    }),
    muteInputAudio: vi.fn(() => ({ isMuted: true })),
    unmuteInputAudio: vi.fn(() => ({ isMuted: false })),
    emit(event: string, arg?: unknown) {
      for (const callback of listeners.get(event) ?? []) callback(arg);
    },
    async tool(name: string, args: Record<string, unknown>) {
      return toolHandlers.get(name)?.onStart?.({ arguments: args });
    },
    reset() {
      listeners.clear();
      toolHandlers.clear();
    },
  };
  return {
    client,
    createClient: vi.fn(() => client),
    AnamEvent: {
      CONNECTION_ESTABLISHED: 'CONNECTION_ESTABLISHED',
      CONNECTION_CLOSED: 'CONNECTION_CLOSED',
      MIC_PERMISSION_DENIED: 'MIC_PERMISSION_DENIED',
      MESSAGE_HISTORY_UPDATED: 'MESSAGE_HISTORY_UPDATED',
    },
  };
});

vi.mock('@anam-ai/js-sdk', () => ({ createClient: sdk.createClient, AnamEvent: sdk.AnamEvent }));

import AppShell, { type ShellRoute } from './AppShell';
import { useCompanion } from './companionContext';

const CONSENT = /I agree to a live video call/i;

function installNetwork(): { mint: () => number; fetch: ReturnType<typeof vi.fn> } {
  const urls: string[] = [];
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    urls.push(url);
    if (url.endsWith('/api/avatar/bootstrap')) return json({ csrfToken: 'csrf_test' });
    if (url.endsWith('/api/anam/session-token')) return json({ token: 'st_' + 'a'.repeat(40), attemptId: 'att_story_1' });
    return json({ ok: true });
  });
  vi.stubGlobal('fetch', fetchSpy);
  return { mint: () => urls.filter((url) => url.endsWith('/api/anam/session-token')).length, fetch: fetchSpy };
}

function mockMedia({ phone = false }: { phone?: boolean } = {}): void {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: phone ? query.includes('max-width') : query.includes('min-width'),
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

function DockingPage(): JSX.Element {
  const { registerDockSlot } = useCompanion();
  return (
    <main>
      <h1>Test page dashboard</h1>
      <div ref={registerDockSlot} />
      <a href="/legal">Legal</a>
    </main>
  );
}

function pages(route: ShellRoute): ReactNode {
  if (route.key === 'dashboard') return <DockingPage />;
  return (
    <main>
      <h1>{`Test page ${route.key}`}</h1>
      <a href="/dashboard">Dashboard</a>
    </main>
  );
}

function companion(): HTMLElement {
  const host = document.querySelector<HTMLElement>('[data-myra-companion]');
  if (host === null) throw new Error('companion host missing');
  return host;
}

const video = () => companion().querySelector('video');

async function startLive(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(within(companion()).getByRole('button', { name: 'Talk with Myra' }));
  await user.click(within(companion()).getByRole('checkbox', { name: CONSENT }));
  await user.click(within(companion()).getByRole('button', { name: 'Start conversation' }));
  await waitFor(() => expect(sdk.createClient).toHaveBeenCalledTimes(1));
  act(() => sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED));
  await within(companion()).findByRole('button', { name: 'End live conversation' });
}

beforeEach(() => {
  const store = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear(),
    },
  });
  window.history.replaceState(null, '', '/dashboard');
  sdk.client.reset();
  sdk.createClient.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('dashboard: Myra is an integrated face, not a settings form', () => {
  it('shows her video face and one invitation, with no consent form until asked', () => {
    const network = installNetwork();
    mockMedia();
    render(<AppShell renderPage={pages} />);

    expect(companion()).toHaveAttribute('data-layout', 'docked');
    expect(companion()).toHaveAttribute('data-state', 'minimised');
    expect(video()).toBeVisible();
    expect(within(companion()).getByRole('button', { name: 'Talk with Myra' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    // Owner walkthrough wording (2026-12-07): a warm line plus a short disclosure.
    expect(
      within(companion()).getByText(
        'I’m here to help you understand your options, work through documents and plan your next steps. How would you like to get started today?',
      ),
    ).toBeVisible();
    expect(within(companion()).getByText('AI guide · Legal information, not legal advice.')).toBeVisible();
    expect(within(companion()).queryByRole('checkbox', { name: CONSENT })).not.toBeInTheDocument();
    expect(within(companion()).queryByRole('button', { name: 'Start conversation' })).not.toBeInTheDocument();
    expect(
      network.fetch.mock.calls.filter(([input]) => !String(input).endsWith('/api/auth/me')),
    ).toHaveLength(0);
  });

  it('opens the conversation beside her face only when invited, still unconsented', async () => {
    const network = installNetwork();
    mockMedia();
    const user = userEvent.setup();
    render(<AppShell renderPage={pages} />);
    const face = video();

    await user.click(within(companion()).getByRole('button', { name: 'Talk with Myra' }));

    expect(companion()).toHaveAttribute('data-state', 'expanded');
    expect(within(companion()).getByRole('checkbox', { name: CONSENT })).not.toBeChecked();
    expect(within(companion()).getByRole('button', { name: 'Start conversation' })).toBeDisabled();
    expect(video()).toBe(face);
    expect(
      network.fetch.mock.calls.filter(([input]) => !String(input).endsWith('/api/auth/me')),
    ).toHaveLength(0);
  });

  it('is integrated on a phone-width dashboard too', () => {
    installNetwork();
    mockMedia({ phone: true });
    render(<AppShell renderPage={pages} />);
    expect(companion()).toHaveAttribute('data-layout', 'docked');
  });
});

describe('other pages: a small video tile', () => {
  it('keeps the same video face with an Ask Myra bar and a close button', async () => {
    installNetwork();
    mockMedia();
    const user = userEvent.setup();
    render(<AppShell renderPage={pages} />);
    const face = video();

    await user.click(screen.getByRole('link', { name: 'Legal' }));

    expect(companion()).toHaveAttribute('data-layout', 'pip');
    expect(companion()).toHaveAttribute('data-state', 'minimised');
    expect(video()).toBe(face);
    expect(video()).toBeVisible();
    expect(within(companion()).getByRole('button', { name: 'Ask Myra' })).toBeInTheDocument();
    expect(within(companion()).getByRole('button', { name: 'Close Myra' })).toBeInTheDocument();
    expect(within(companion()).queryByRole('checkbox', { name: CONSENT })).not.toBeInTheDocument();
  });

  it('can be closed and reopened, and returns to the dashboard integrated', async () => {
    installNetwork();
    mockMedia();
    const user = userEvent.setup();
    render(<AppShell renderPage={pages} />);
    const face = video();
    await user.click(screen.getByRole('link', { name: 'Legal' }));

    await user.click(within(companion()).getByRole('button', { name: 'Close Myra' }));
    expect(companion()).toHaveAttribute('data-dismissed', 'true');
    expect(within(companion()).queryByRole('button', { name: 'Ask Myra' })).not.toBeInTheDocument();
    const reopen = within(companion()).getByRole('button', { name: 'Show Myra' });
    expect(reopen).toHaveFocus();

    await user.click(reopen);
    expect(companion()).not.toHaveAttribute('data-dismissed');
    expect(within(companion()).getByRole('button', { name: 'Ask Myra' })).toHaveFocus();

    await user.click(within(companion()).getByRole('button', { name: 'Close Myra' }));
    await user.click(screen.getByRole('link', { name: 'Dashboard' }));
    expect(companion()).toHaveAttribute('data-layout', 'docked');
    expect(companion()).not.toHaveAttribute('data-dismissed');
    expect(video()).toBe(face);
  });

  it('shrinks a live conversation to the tile with mute and end, and never offers to hide an open microphone', async () => {
    const network = installNetwork();
    mockMedia();
    const user = userEvent.setup();
    render(<AppShell renderPage={pages} />);
    await startLive(user);
    const face = video();

    await user.click(screen.getByRole('link', { name: 'Legal' }));

    expect(companion()).toHaveAttribute('data-state', 'minimised');
    expect(video()).toBe(face);
    expect(within(companion()).getByRole('button', { name: 'Mute microphone' })).toBeInTheDocument();
    expect(within(companion()).getByRole('button', { name: 'End live conversation' })).toBeInTheDocument();
    expect(within(companion()).queryByRole('button', { name: 'Close Myra' })).not.toBeInTheDocument();
    expect(network.mint()).toBe(1);
    expect(sdk.client.stopStreaming).not.toHaveBeenCalled();
  });

  it('keeps an unresolved "session may still be open" warning on screen across a page change', async () => {
    installNetwork();
    mockMedia();
    const user = userEvent.setup();
    render(<AppShell renderPage={pages} />);
    await startLive(user);
    sdk.client.stopStreaming.mockImplementationOnce(() => Promise.reject(new Error('stop failed')));
    await user.click(within(companion()).getByRole('button', { name: 'End live conversation' }));
    const warning = await within(companion()).findByRole('alert');

    await user.click(screen.getByRole('link', { name: 'Legal' }));

    expect(companion()).toHaveAttribute('data-state', 'expanded');
    expect(warning).toBeVisible();
    // Even if the person shrinks her again, the warning itself stays on screen.
    await user.click(within(companion()).getByRole('button', { name: 'Minimise Myra' }));
    expect(companion()).toHaveAttribute('data-state', 'minimised');
    expect(warning).toBeVisible();
  });

  it('keeps live captions available on the tile', async () => {
    installNetwork();
    mockMedia();
    const user = userEvent.setup();
    render(<AppShell renderPage={pages} />);
    await startLive(user);
    act(() =>
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [
        { id: 'm1', role: 'persona', content: 'Here is the newest line.' },
      ]),
    );

    await user.click(screen.getByRole('link', { name: 'Legal' }));

    expect(companion()).toHaveAttribute('data-state', 'minimised');
    expect(within(companion()).getByText('Here is the newest line.')).toBeVisible();
  });

  it('opens the conversation when Myra proposes a change while only her tile is showing', async () => {
    installNetwork();
    mockMedia();
    const user = userEvent.setup();
    render(<AppShell renderPage={pages} />);
    await startLive(user);
    await user.click(screen.getByRole('link', { name: 'Legal' }));
    expect(companion()).toHaveAttribute('data-state', 'minimised');

    await act(async () => {
      await sdk.client.tool('navigate_to_section', { section: 'legal_support' });
    });

    expect(companion()).toHaveAttribute('data-state', 'expanded');
    expect(within(companion()).getByRole('button', { name: 'Confirm change' })).toBeInTheDocument();
  });
});
