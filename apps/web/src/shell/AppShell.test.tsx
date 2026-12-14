import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

const sdk = vi.hoisted(() => {
  const listeners = new Map<string, ((arg?: unknown) => void)[]>();
  const toolHandlers = new Map<string, { onStart?: (payload: { arguments?: Record<string, unknown> }) => Promise<string | void> }>();
  const client = {
    addListener: vi.fn((event: string, callback: (arg?: unknown) => void) => {
      const entries = listeners.get(event) ?? [];
      entries.push(callback);
      listeners.set(event, entries);
    }),
    removeListener: vi.fn(),
    streamToVideoElement: vi.fn(async (): Promise<void> => undefined),
    stopStreaming: vi.fn((): Promise<void> => Promise.resolve()),
    sendUserMessage: vi.fn(),
    addContext: vi.fn(),
    registerToolCallHandler: vi.fn((name: string, handler: { onStart?: (payload: { arguments?: Record<string, unknown> }) => Promise<string | void> }) => {
      toolHandlers.set(name, handler);
      return () => toolHandlers.delete(name);
    }),
    muteInputAudio: vi.fn(() => ({ isMuted: true })),
    unmuteInputAudio: vi.fn(() => ({ isMuted: false })),
    emit(event: string, arg?: unknown) {
      for (const callback of listeners.get(event) ?? []) callback(arg);
    },
    async tool(name: string, args: Record<string, unknown>): Promise<string | void> {
      return toolHandlers.get(name)?.onStart?.({ arguments: args });
    },
    reset() {
      listeners.clear();
      toolHandlers.clear();
    },
  };
  return {
    client,
    createClient: vi.fn((_token?: string, _options?: unknown) => client),
    AnamEvent: {
      CONNECTION_ESTABLISHED: 'CONNECTION_ESTABLISHED',
      CONNECTION_CLOSED: 'CONNECTION_CLOSED',
      MIC_PERMISSION_DENIED: 'MIC_PERMISSION_DENIED',
      MESSAGE_HISTORY_UPDATED: 'MESSAGE_HISTORY_UPDATED',
    },
  };
});

vi.mock('@anam-ai/js-sdk', () => ({
  createClient: sdk.createClient,
  AnamEvent: sdk.AnamEvent,
}));

import AppShell, { type ShellRoute } from './AppShell';
import { useCompanion } from './companionContext';
import AccountPage from '../account/AccountPage';
import type { AccountClient } from '../account/accountClient';
import MyraPage from '../myra/MyraPage';
import { announceSessionChange } from '../session/sessionSignal';
import { recordMyraIntro } from '../onboarding/myraIntroPreference';

/** Network double: counts the bootstrap and token-mint requests the real anamClient makes. */
function installNetwork(): { bootstrap: () => number; mint: () => number; fetch: ReturnType<typeof vi.fn> } {
  const urls: string[] = [];
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    urls.push(url);
    // These tests treat /account as a signed-in person's page (Phase 3: the sign-in page offers
    // no live session to a signed-out visitor, which signInPresence.test.tsx covers).
    if (url.endsWith('/api/auth/me')) {
      return new Response(JSON.stringify({ user: { id: 'usr_fictional', email: 'synthetic@example.test' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'X-PSC-Session-Ref': 'sessref-usr_fictional-abcdefgh' },
      });
    }
    if (url.endsWith('/api/avatar/bootstrap')) return json({ csrfToken: 'csrf_test' });
    if (url.endsWith('/api/anam/session-token')) return json({ token: 'st_' + 'a'.repeat(40), attemptId: 'att_shell_1' });
    return json({ ok: true });
  });
  vi.stubGlobal('fetch', fetchSpy);
  return {
    bootstrap: () => urls.filter((url) => url.endsWith('/api/avatar/bootstrap')).length,
    mint: () => urls.filter((url) => url.endsWith('/api/anam/session-token')).length,
    fetch: fetchSpy,
  };
}

/** Small synthetic pages so the test exercises the shell, not page data loading. */
function testPages(route: ShellRoute): ReactNode {
  const links = (
    <nav aria-label="Test pages">
      <a href="/account">Account</a> <a href="/legal">Legal</a> <a href="/cases">Cases</a>{' '}
      <a href="/myra">Myra page</a> <a href="/legal" target="_blank" rel="noreferrer">Legal in new tab</a>
    </nav>
  );
  return (
    <main>
      <h1>{`Test page ${route.key}`}</h1>
      <p>{`Path ${route.path}`}</p>
      {links}
    </main>
  );
}

/** A page that offers the companion a dock slot, like the dashboard welcome column. */
function DockingPage({ label }: { label: string }): JSX.Element {
  const { registerDockSlot } = useCompanion();
  return (
    <main>
      <h1>{`Test page ${label}`}</h1>
      <div ref={registerDockSlot} data-testid="dock-slot" />
      <a href="/legal">Legal</a>
    </main>
  );
}

function pagesWithDock(route: ShellRoute): ReactNode {
  return route.key === 'dashboard' ? <DockingPage label={route.key} /> : testPages(route);
}

function companion(): HTMLElement {
  const host = document.querySelector<HTMLElement>('[data-myra-companion]');
  if (host === null) throw new Error('companion host missing');
  return host;
}

function livePanel(): HTMLElement {
  const panel = companion().querySelector<HTMLElement>('section[aria-label="Live Myra avatar"]');
  if (panel === null) throw new Error('live panel missing');
  return panel;
}

async function expand(user = userEvent.setup()): Promise<void> {
  // The corner tile offers "Ask Myra"; the dashboard pre-call card offers
  // "Start conversation", which reveals consent in place (FW-1 W11).
  await user.click(screen.getByRole('button', { name: /ask myra|start conversation/i }));
}

async function startLiveSession(user = userEvent.setup()): Promise<void> {
  await expand(user);
  // W11/W12: the first Start reveals consent in place; the second connects.
  await user.click(within(companion()).getByRole('button', { name: 'Start conversation' }));
  await user.click(within(companion()).getByRole('checkbox', { name: /I agree to a live video call/i }));
  await user.click(within(companion()).getByRole('button', { name: 'Start conversation' }));
  await waitFor(() => expect(sdk.createClient).toHaveBeenCalledTimes(1));
  act(() => sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED));
  await waitFor(() => expect(livePanel()).toHaveAttribute('data-anam-phase', 'live'));
}

function mockMatchMedia(sheet: boolean, dock = false): void {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: (sheet && query.includes('max-width')) || (dock && query.includes('min-width')),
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

beforeEach(() => {
  window.history.replaceState(null, '', '/account');
  // Node's experimental global storage shadows jsdom's; use a per-test double.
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
  // The signed-in person in these tests has already met Myra; the first-visit
  // introduction has its own tests in onboarding/.
  recordMyraIntro('usr_fictional', 'skip');
  sdk.client.reset();
  sdk.createClient.mockClear();
  sdk.client.stopStreaming.mockClear();
  sdk.client.addContext.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('persistent application shell', () => {
  it('keeps the same companion host and live panel nodes mounted across a page swap', async () => {
    installNetwork();
    const user = userEvent.setup();
    render(<AppShell renderPage={testPages} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Test page account' })).toBeInTheDocument();
    const host = companion();
    const panel = livePanel();

    await user.click(screen.getByRole('link', { name: 'Legal' }));

    expect(window.location.pathname).toBe('/legal');
    expect(screen.getByRole('heading', { level: 1, name: 'Test page legal' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Test page account' })).not.toBeInTheDocument();
    expect(companion()).toBe(host);
    expect(livePanel()).toBe(panel);
  });

  it('hides a frozen page and remounts it when the browser restores it from bfcache', () => {
    installNetwork();
    render(<AppShell renderPage={testPages} />);
    const before = screen.getByRole('heading', { level: 1, name: 'Test page account' });

    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    // The browser is about to freeze the document: nothing from the old page may
    // be painted while it is restored under a possibly different account.
    expect(document.body).toHaveAttribute('data-session-suspended', 'true');

    const restored = new Event('pageshow');
    Object.defineProperty(restored, 'persisted', { value: true });
    act(() => {
      window.dispatchEvent(restored);
    });

    // A restored document keeps its DOM and React state unless the shell throws
    // the page away. Verify this is a real remount, not the old A-account tree.
    const after = screen.getByRole('heading', { level: 1, name: 'Test page account' });
    expect(after).not.toBe(before);
    expect(document.body).not.toHaveAttribute('data-session-suspended');
  });

  /** Resolves once a session-change message posted just now has been delivered. */
  async function delivered(post: () => void): Promise<void> {
    const witness = new BroadcastChannel('psc-session-lifecycle');
    const arrived = new Promise<void>((resolve) => {
      witness.onmessage = () => setTimeout(resolve, 20);
    });
    await act(async () => {
      post();
      await arrived;
    });
    witness.close();
  }
  const fromAnotherTab = (): void => {
    const channel = new BroadcastChannel('psc-session-lifecycle');
    channel.postMessage('session-changed:another-tab');
    channel.close();
  };
  const pageHeading = (key: string) => screen.getByRole('heading', { level: 1, name: `Test page ${key}` });

  it("keeps the page in place when this tab itself signs in, out or deletes the account", async () => {
    installNetwork();
    render(<AppShell renderPage={testPages} />);
    const before = pageHeading('account');

    await delivered(announceSessionChange);

    // A remount would wipe messages such as "you have signed out".
    expect(pageHeading('account')).toBe(before);
  });

  it('reloads a page with no check of its own when another tab changes who is signed in', async () => {
    installNetwork();
    window.history.replaceState(null, '', '/cases');
    render(<AppShell renderPage={testPages} />);
    const before = pageHeading('cases');
    const panel = livePanel();

    await delivered(fromAnotherTab);

    expect(pageHeading('cases')).not.toBe(before);
    // The live panel ends its own session and clears itself; it is not replaced.
    expect(livePanel()).toBe(panel);
  });

  it.each([
    ['/dashboard', 'dashboard'],
    ['/myra', 'myra'],
  ])('reloads %s, which holds typed and reviewed details, for a change in another tab', async (path, key) => {
    installNetwork();
    window.history.replaceState(null, '', path);
    render(<AppShell renderPage={testPages} />);
    const before = pageHeading(key);

    await delivered(fromAnotherTab);

    expect(pageHeading(key)).not.toBe(before);
  });

  it('keeps the dashboard view the person is on when it reloads the dashboard', async () => {
    installNetwork();
    window.history.replaceState(null, '', '/dashboard');
    const user = userEvent.setup();
    render(<AppShell />);
    await user.click(await screen.findByRole('link', { name: 'Privacy and security' }, { timeout: 10_000 }));
    const before = await screen.findByRole('heading', { level: 1, name: 'Privacy and your data' });

    await delivered(fromAnotherTab);

    const after = await screen.findByRole('heading', { level: 1, name: 'Privacy and your data' });
    expect(after).not.toBe(before);
  }, 30_000);

  it('leaves the legal page, which checks the account itself, in place', async () => {
    installNetwork();
    window.history.replaceState(null, '', '/legal');
    render(<AppShell renderPage={testPages} />);
    const before = pageHeading('legal');

    await delivered(fromAnotherTab);
    const restored = new Event('pageshow');
    Object.defineProperty(restored, 'persisted', { value: true });
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
      window.dispatchEvent(restored);
    });

    expect(pageHeading('legal')).toBe(before);
    expect(document.body).not.toHaveAttribute('data-session-suspended');
  });

  it('moves focus to the new main heading and announces the page change', async () => {
    installNetwork();
    const user = userEvent.setup();
    render(<AppShell renderPage={testPages} />);

    await user.click(screen.getByRole('link', { name: 'Cases' }));

    const heading = screen.getByRole('heading', { level: 1, name: 'Test page cases' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.getByTestId('shell-route-announcer')).toHaveTextContent(/Test page cases/);
  });

  it('follows browser back/forward through popstate and leaves new-tab links to the browser', async () => {
    installNetwork();
    const user = userEvent.setup();
    render(<AppShell renderPage={testPages} />);
    const host = companion();
    await user.click(screen.getByRole('link', { name: 'Legal' }));
    expect(window.location.pathname).toBe('/legal');

    act(() => {
      window.history.replaceState(null, '', '/cases');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByRole('heading', { level: 1, name: 'Test page cases' })).toBeInTheDocument();
    expect(companion()).toBe(host);

    const newTab = screen.getByRole('link', { name: 'Legal in new tab' });
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    newTab.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(window.location.pathname).toBe('/cases');
  });

  it('does not mint another provider token or restart the session because of navigation', async () => {
    const network = installNetwork();
    const user = userEvent.setup();
    render(<AppShell renderPage={testPages} />);
    await startLiveSession(user);
    act(() =>
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [
        { id: 'm1', role: 'persona', content: 'Fictional caption kept across pages.' },
      ]),
    );
    expect(network.bootstrap()).toBe(1);
    expect(network.mint()).toBe(1);

    await user.click(screen.getByRole('link', { name: 'Legal' }));
    await user.click(screen.getByRole('link', { name: 'Cases' }));
    act(() => {
      window.history.replaceState(null, '', '/account');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(screen.getByRole('heading', { level: 1, name: 'Test page account' })).toBeInTheDocument();
    expect(network.bootstrap()).toBe(1);
    expect(network.mint()).toBe(1);
    expect(sdk.createClient).toHaveBeenCalledTimes(1);
    expect(sdk.client.stopStreaming).not.toHaveBeenCalled();
    expect(livePanel()).toHaveAttribute('data-anam-phase', 'live');
    expect(within(companion()).getByLabelText('Live Myra captions')).toHaveTextContent('Fictional caption kept across pages.');
  });

  it('routes a confirmed navigate_to_section action through the shell without a document reload', async () => {
    const network = installNetwork();
    const user = userEvent.setup();
    render(<AppShell renderPage={testPages} />);
    await startLiveSession(user);
    const host = companion();

    await act(async () => {
      await sdk.client.tool('navigate_to_section', { section: 'legal_support' });
    });
    // The existing explicit user confirmation step is still required.
    expect(window.location.pathname).toBe('/account');
    await user.click(within(companion()).getByRole('button', { name: 'Confirm change' }));

    expect(window.location.pathname).toBe('/dashboard/legal-support');
    expect(screen.getByRole('heading', { level: 1, name: 'Test page dashboard' })).toBeInTheDocument();
    expect(companion()).toBe(host);
    expect(livePanel()).toHaveAttribute('data-anam-phase', 'live');
    expect(network.mint()).toBe(1);
    // Deliberate change (Phase 2 stage 1): Myra is told it was applied only after the app reads the new page back.
    await waitFor(() =>
      expect(sdk.client.addContext).toHaveBeenCalledWith(expect.stringContaining('It was applied in the application')),
    );
    expect(sdk.client.addContext).toHaveBeenCalledWith(expect.stringContaining('The app confirmed the page changed'));
  });
});

function signedInAccountClient(): AccountClient {
  return {
    csrf: vi.fn(async () => 'csrf-1'),
    me: vi.fn(async () => ({ id: 'usr_fictional', email: 'synthetic@example.test' })),
    register: vi.fn(async () => undefined),
    login: vi.fn(async () => ({ user: { id: 'usr_fictional', email: 'synthetic@example.test' }, csrfToken: 'csrf-2' })),
    logout: vi.fn(async () => undefined),
  };
}

/** Synthetic pages, except that /account and /myra render the real pages with fake clients. */
function pagesWithReal(route: ShellRoute): ReactNode {
  if (route.key === 'account') return <AccountPage client={signedInAccountClient()} />;
  if (route.key === 'myra') {
    return (
      <MyraPage
        account={{ me: async () => ({ id: 'usr_fictional', email: 'synthetic@example.test' }) }}
        cases={{ listCases: async () => [] }}
        client={{
          getConsent: vi.fn(async () => false),
          grantConsent: vi.fn(async () => true),
          revokeConsent: vi.fn(async () => true),
          guidance: vi.fn(),
          sessionReference: vi.fn(async () => 'sessref-test'),
        }}
      />
    );
  }
  return testPages(route);
}

describe('page focus after shell navigation', () => {
  it('settles focus on the new page H1 even after the account page finishes loading a signed-in user', async () => {
    installNetwork();
    window.history.replaceState(null, '', '/legal');
    const user = userEvent.setup();
    render(<AppShell renderPage={pagesWithReal} />);

    await user.click(screen.getByRole('link', { name: 'Account' }));

    // Wait until the signed-in content has rendered.
    await screen.findByRole('heading', { name: /you are signed in/i });
    await waitFor(() => expect(screen.getByTestId('shell-route-announcer')).toHaveTextContent('Page changed: Account'));
    expect(screen.getByRole('heading', { level: 1, name: 'Account' })).toHaveFocus();
  });
});

describe('the /myra page inside the shell', () => {
  it('uses the shell companion as the only live panel and keeps a session started there across navigation', async () => {
    const network = installNetwork();
    window.history.replaceState(null, '', '/myra');
    const user = userEvent.setup();
    render(<AppShell renderPage={pagesWithReal} />);

    expect(await screen.findByRole('heading', { name: 'Talk with Myra' })).toBeInTheDocument();
    // One live panel in the whole document, and it belongs to the companion.
    expect(document.querySelectorAll('section[aria-label="Live Myra avatar"]')).toHaveLength(1);
    expect(companion()).toBeVisible();

    await user.click(screen.getByRole('button', { name: /open the myra video companion/i }));
    expect(companion()).toHaveAttribute('data-state', 'expanded');
    expect(companion().contains(document.activeElement)).toBe(true);

    await user.click(within(companion()).getByRole('button', { name: 'Start conversation' }));
    await user.click(within(companion()).getByRole('checkbox', { name: /I agree to a live video call/i }));
    await user.click(within(companion()).getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.createClient).toHaveBeenCalledTimes(1));
    act(() => sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED));
    await waitFor(() => expect(livePanel()).toHaveAttribute('data-anam-phase', 'live'));

    act(() => {
      window.history.pushState(null, '', '/legal');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByRole('heading', { level: 1, name: 'Test page legal' })).toBeInTheDocument();
    expect(livePanel()).toHaveAttribute('data-anam-phase', 'live');
    expect(sdk.client.stopStreaming).not.toHaveBeenCalled();
    expect(network.mint()).toBe(1);
  });
});

describe('production routes inside the shell', () => {
  it('an idle companion on a direct landing load contributes no form controls', () => {
    installNetwork();
    window.history.replaceState(null, '', '/');
    render(<AppShell renderPage={testPages} />);
    expect(companion()).not.toBeVisible();
    expect(document.querySelectorAll('form, input:not([type="range"]), textarea, select')).toHaveLength(0);
  });

  it('a direct /dashboard deep link renders the real dashboard with exactly one live Myra panel', async () => {
    installNetwork();
    window.history.replaceState(null, '', '/dashboard/privacy');
    render(<AppShell />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Privacy and your data' })).toBeInTheDocument();
    expect(document.querySelectorAll('section[aria-label="Live Myra avatar"]')).toHaveLength(1);
    expect(livePanel()).toBeInTheDocument();
  });

  it('an old /mira bookmark is replaced with /myra in-document', () => {
    installNetwork();
    window.history.replaceState(null, '', '/mira');
    render(<AppShell renderPage={testPages} />);
    expect(window.location.pathname).toBe('/myra');
    expect(screen.getByRole('heading', { level: 1, name: 'Test page myra' })).toBeInTheDocument();
  });
});

describe('Myra video companion presentation', () => {
  it('starts minimised and never auto-starts a session or contacts the network', () => {
    const network = installNetwork();
    render(<AppShell renderPage={testPages} />);
    expect(companion()).toHaveAttribute('data-state', 'minimised');
    expect(screen.getByRole('button', { name: 'Ask Myra' })).toHaveAttribute('aria-expanded', 'false');
    // Phase 3: the shell asks the server, passively, whether anyone is signed in so the sign-in
    // page can offer no live session. That read is the only request; nothing provider-facing.
    expect(network.fetch.mock.calls.map((call) => String(call[0]))).toEqual(
      network.fetch.mock.calls.map(() => '/api/auth/me'),
    );
    expect(network.bootstrap()).toBe(0);
    expect(network.mint()).toBe(0);
    expect(sdk.createClient).not.toHaveBeenCalled();
  });

  it('minimise then expand preserves the same element and its state', async () => {
    installNetwork();
    const user = userEvent.setup();
    render(<AppShell renderPage={testPages} />);
    await expand(user);
    const panel = livePanel();
    await user.click(within(companion()).getByRole('button', { name: 'Start conversation' }));
    const consent = within(companion()).getByRole('checkbox', { name: /I agree to a live video call/i });
    await user.click(consent);
    expect(consent).toBeChecked();

    await user.click(screen.getByRole('button', { name: /minimi[sz]e myra/i }));
    expect(companion()).toHaveAttribute('data-state', 'minimised');
    await expand(user);

    expect(companion()).toHaveAttribute('data-state', 'expanded');
    expect(livePanel()).toBe(panel);
    // W12: the card is the expanded view; the panel keeps the checked state.
    expect(within(companion()).getByRole('checkbox', { name: /I agree to a live video call/i })).toBeChecked();
  });

  it('ignores a size left in storage by the removed size control', async () => {
    installNetwork();
    window.localStorage.setItem('psc.myraCompanion.size', 'huge;position:static');
    const user = userEvent.setup();
    render(<AppShell renderPage={testPages} />);
    await expand(user);
    expect(companion()).not.toHaveAttribute('data-size');
    expect(within(companion()).queryByRole('group', { name: /companion size/i })).not.toBeInTheDocument();
    expect(Array.from(document.body.classList).some((name) => name.startsWith('myra-companion-size-'))).toBe(false);
  });

  it('uses a collapsed bottom bar and an expanded sheet on a narrow viewport, padding the page to match', async () => {
    installNetwork();
    mockMatchMedia(true);
    const user = userEvent.setup();
    render(<AppShell renderPage={testPages} />);
    const host = companion();
    expect(host).toHaveAttribute('data-layout', 'sheet');
    expect(host).toHaveAttribute('data-state', 'minimised');
    expect(document.body).toHaveClass('has-myra-companion', 'myra-companion-sheet');
    expect(document.body).not.toHaveClass('myra-companion-expanded');
    // There is no size control in any layout.
    expect(within(host).queryByRole('group', { name: /companion size/i })).not.toBeInTheDocument();

    await expand(user);
    expect(host).toHaveAttribute('data-state', 'expanded');
    expect(document.body).toHaveClass('myra-companion-expanded');
    expect(companion()).toBe(host);
  });

  it('uses picture-in-picture on a wide viewport', () => {
    installNetwork();
    mockMatchMedia(false);
    render(<AppShell renderPage={testPages} />);
    expect(companion()).toHaveAttribute('data-layout', 'pip');
    expect(document.body).toHaveClass('myra-companion-pip');
  });

  it('docks over a page slot on a wide screen, folds to a compact corner control elsewhere, and returns without remounting', async () => {
    const network = installNetwork();
    mockMatchMedia(false, true);
    window.history.replaceState(null, '', '/dashboard');
    const user = userEvent.setup();
    render(<AppShell renderPage={pagesWithDock} />);
    const host = companion();
    const panel = livePanel();
    expect(host).toHaveAttribute('data-layout', 'docked');
    // Her face is integrated; the conversation opens only on request.
    expect(host).toHaveAttribute('data-state', 'minimised');
    expect(document.body).toHaveClass('myra-companion-docked');
    expect(within(host).queryByRole('group', { name: /companion size/i })).not.toBeInTheDocument();
    expect(within(host).getByRole('button', { name: 'Start conversation' })).toBeInTheDocument();
    // Docking is presentation only: no token, bootstrap or provider call.
    expect(network.mint()).toBe(0);
    expect(network.bootstrap()).toBe(0);
    expect(sdk.createClient).not.toHaveBeenCalled();

    await user.click(screen.getByRole('link', { name: 'Legal' }));
    expect(companion()).toBe(host);
    expect(host).toHaveAttribute('data-layout', 'pip');
    expect(host).toHaveAttribute('data-state', 'minimised');

    act(() => {
      window.history.replaceState(null, '', '/dashboard');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(companion()).toBe(host);
    expect(livePanel()).toBe(panel);
    expect(host).toHaveAttribute('data-layout', 'docked');
    expect(network.mint()).toBe(0);
    expect(network.bootstrap()).toBe(0);
  });

  it('shrinks a live docked session to the corner tile after leaving the page, without a new token', async () => {
    const network = installNetwork();
    mockMatchMedia(false, true);
    window.history.replaceState(null, '', '/dashboard');
    const user = userEvent.setup();
    render(<AppShell renderPage={pagesWithDock} />);
    await expand(user);
    await user.click(within(companion()).getByRole('checkbox', { name: /I agree to a live video call/i }));
    await user.click(within(companion()).getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.createClient).toHaveBeenCalledTimes(1));
    act(() => sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED));
    await waitFor(() => expect(livePanel()).toHaveAttribute('data-anam-phase', 'live'));
    expect(network.mint()).toBe(1);

    await user.click(screen.getByRole('link', { name: 'Legal' }));
    expect(companion()).toHaveAttribute('data-layout', 'pip');
    expect(companion()).toHaveAttribute('data-state', 'minimised');
    expect(livePanel()).toHaveAttribute('data-anam-phase', 'live');

    act(() => {
      window.history.replaceState(null, '', '/dashboard');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(companion()).toHaveAttribute('data-layout', 'docked');
    expect(livePanel()).toHaveAttribute('data-anam-phase', 'live');
    expect(network.mint()).toBe(1);
    expect(sdk.createClient).toHaveBeenCalledTimes(1);
    expect(sdk.client.stopStreaming).not.toHaveBeenCalled();
  });

  it('operates minimise and expand by keyboard and exposes the captions region', async () => {
    installNetwork();
    const user = userEvent.setup();
    render(<AppShell renderPage={testPages} />);
    const toggle = screen.getByRole('button', { name: 'Ask Myra' });
    toggle.focus();
    await user.keyboard('{Enter}');
    expect(companion()).toHaveAttribute('data-state', 'expanded');
    const expandedToggle = screen.getByRole('button', { name: /minimi[sz]e myra/i });
    expect(expandedToggle).toHaveAttribute('aria-expanded', 'true');

    // Escape minimises from inside the companion and returns focus to the tile.
    await user.click(within(companion()).getByRole('button', { name: 'Start conversation' }));
    within(companion()).getByRole('checkbox', { name: /I agree to a live video call/i }).focus();
    await user.keyboard('{Escape}');
    expect(companion()).toHaveAttribute('data-state', 'minimised');
    expect(screen.getByRole('button', { name: 'Ask Myra' })).toHaveFocus();

    await user.keyboard('{Enter}');
    await user.click(within(companion()).getByRole('button', { name: 'Start conversation' }));
    await user.click(within(companion()).getByRole('checkbox', { name: /I agree to a live video call/i }));
    await user.click(within(companion()).getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.createClient).toHaveBeenCalledTimes(1));
    act(() => sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED));
    act(() =>
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [{ id: 'm1', role: 'persona', content: 'Fictional hello.' }]),
    );
    const captions = within(companion()).getByLabelText('Live Myra captions');
    expect(captions).toHaveAttribute('aria-live', 'polite');
  });

  it('shows the idle shell companion on the dedicated /myra page, which owns no live panel of its own', async () => {
    installNetwork();
    const user = userEvent.setup();
    render(<AppShell renderPage={testPages} />);
    await user.click(screen.getByRole('link', { name: 'Myra page' }));
    expect(window.location.pathname).toBe('/myra');
    expect(companion()).toBeVisible();
    expect(document.querySelectorAll('section[aria-label="Live Myra avatar"]')).toHaveLength(1);
  });

  it('keeps an active shell session visible on /myra instead of hiding a live microphone', async () => {
    installNetwork();
    const user = userEvent.setup();
    render(<AppShell renderPage={testPages} />);
    await startLiveSession(user);
    await user.click(screen.getByRole('link', { name: 'Myra page' }));
    expect(companion()).toBeVisible();
    expect(livePanel()).toHaveAttribute('data-anam-phase', 'live');
  });
});

describe('urgent help on every screen', () => {
  it.each(['/', '/account', '/cases', '/legal', '/myra', '/dashboard'])('is on %s before anything is started', (path) => {
    window.history.replaceState(null, '', path);
    render(<AppShell renderPage={testPages} />);

    expect(screen.getByRole('button', { name: 'Urgent help' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Leave quickly' })).toBeInTheDocument();
  });
});
