/**
 * Final UI/UX directive (owner-approved 2026-12-06): one integrated Myra on the
 * dashboard, no companion size controls, no repeated guided-vs-independent
 * banner, and a docked-card <-> corner picture-in-picture transition that keeps
 * the same node and session and respects reduced motion.
 */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StrictMode, type ReactNode } from 'react';

vi.mock('@anam-ai/js-sdk', () => ({ createClient: vi.fn(), AnamEvent: {} }));

import AppShell, { type ShellRoute } from './AppShell';
import { useCompanion } from './companionContext';

function installNetwork(): { fetch: ReturnType<typeof vi.fn>; mint: () => number } {
  const urls: string[] = [];
  const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
    urls.push(String(input));
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fetchSpy);
  return { fetch: fetchSpy, mint: () => urls.filter((url) => url.endsWith('/api/anam/session-token')).length };
}

/** Wide desktop (dock available) unless told otherwise; reduced motion is opt-in. */
function mockMedia({ wide = true, reducedMotion = false }: { wide?: boolean; reducedMotion?: boolean } = {}): void {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches:
        (wide && query.includes('min-width')) || (reducedMotion && query.includes('prefers-reduced-motion: reduce')),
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

/** A mutable media mock that can change without firing a change event (the race case). */
function mockMutableMedia({ wide = true }: { wide?: boolean } = {}): { wide: boolean; reduced: boolean } {
  const state = { wide, reduced: false };
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      get matches() {
        return (
          (state.wide && query.includes('min-width')) ||
          (state.reduced && query.includes('prefers-reduced-motion: reduce'))
        );
      },
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
  return state;
}

function companion(): HTMLElement {
  const host = document.querySelector<HTMLElement>('[data-myra-companion]');
  if (host === null) throw new Error('companion host missing');
  return host;
}

function DockingPage(): JSX.Element {
  const { registerDockSlot } = useCompanion();
  return (
    <main>
      <h1>Test page dashboard</h1>
      <div ref={registerDockSlot} data-testid="dock-slot" />
      <a href="/legal">Legal</a>
    </main>
  );
}

function pagesWithDock(route: ShellRoute): ReactNode {
  if (route.key === 'dashboard') return <DockingPage />;
  return (
    <main>
      <h1>{`Test page ${route.key}`}</h1>
      <a href="/dashboard">Dashboard</a>
    </main>
  );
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
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

describe('single Myra presence on /dashboard', () => {
  it('renders exactly one Myra: the docked companion card, with no hero promo, second assistant or repeated choice', async () => {
    const network = installNetwork();
    mockMedia();
    window.history.replaceState(null, '', '/dashboard');
    render(<AppShell />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome back' }, { timeout: 5000 })).toBeInTheDocument();

    expect(document.querySelectorAll('[data-myra-companion]')).toHaveLength(1);
    expect(companion()).toHaveAttribute('data-layout', 'docked');
    expect(document.querySelectorAll('section[aria-label="Live Myra avatar"]')).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: /hi, i.m myra/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^ask myra$/i })).not.toBeInTheDocument();
    // Every Myra likeness on the page belongs to the one companion card.
    const portraits = Array.from(document.querySelectorAll('img[src="/myra-avatar.png"]'));
    expect(portraits.length).toBeGreaterThan(0);
    for (const portrait of portraits) expect(companion().contains(portrait)).toBe(true);
    // The companion does not ask the guided-vs-independent question either.
    expect(within(companion()).queryByText(/would you like me to guide you/i)).not.toBeInTheDocument();
    // Nothing started: no Myra or provider call. The page reads the account's own
    // path steps (progress tracking, approved 2026-12-07) and asks who is signed
    // in for the sidebar width (collapsible sidebar, approved 2026-12-08), which
    // must be marked passive so that it never extends the sign-in.
    const requests = network.fetch.mock.calls.map((call) => {
      const init = call[1] as RequestInit | undefined;
      const passive = new Headers(init?.headers).get('X-PSC-Session-Activity') === 'passive';
      return `${init?.method ?? 'GET'} ${String(call[0])}${passive ? ' passive' : ''}`;
    });
    expect(requests.filter((request) => request !== 'GET /api/auth/me passive')).toEqual(['GET /api/progress']);
  });

  // Owner walkthrough (2026-12-07): the long disclaimer in the card became a
  // warm line and a short disclosure. The page still states what is not decided.
  it('identifies Myra as an AI guide in the docked card, and the page still says what is not decided', async () => {
    installNetwork();
    mockMedia();
    window.history.replaceState(null, '', '/dashboard');
    render(<AppShell />);
    await screen.findByRole('heading', { level: 1, name: 'Welcome back' }, { timeout: 5000 });
    const card = companion();
    expect(within(card).getByRole('img', { name: /myra, an ai guide/i })).toBeInTheDocument();
    expect(within(card).getByText(/help you understand your options, work through documents/i)).toBeInTheDocument();
    expect(within(card).getByText('AI guide · Legal information, not legal advice.')).toBeInTheDocument();
    expect(screen.getByText('No legal advice, eligibility decisions or deadlines')).toBeInTheDocument();
  });

  it('keeps the employment walkthrough reachable from the welcome view', async () => {
    installNetwork();
    mockMedia();
    window.history.replaceState(null, '', '/dashboard');
    render(<AppShell />);
    expect(await screen.findByRole('link', { name: 'Start the employment notice walkthrough' }, { timeout: 5000 })).toHaveAttribute(
      'href',
      '/dashboard/employment-notice',
    );
  });
});

describe('no "Your choice" guidance banner', () => {
  it.each(['/dashboard', '/dashboard/review', '/dashboard/privacy'])(
    'never asks the guided-vs-independent question on %s and keeps guidance one click away',
    async (path) => {
      installNetwork();
      mockMedia();
      window.history.replaceState(null, '', path);
      const user = userEvent.setup();
      render(<AppShell />);
      await screen.findByRole('heading', { level: 1 }, { timeout: 5000 });
      expect(screen.queryByText('Your choice')).not.toBeInTheDocument();
      expect(screen.queryByText(/would you like me to guide you/i)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /explore on my own/i })).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Guide me step by step' }));
      expect(screen.getByRole('heading', { name: 'Start with the sample notice' })).toBeInTheDocument();
      expect(screen.queryByText(/would you like me to guide you/i)).not.toBeInTheDocument();
    },
  );
});

describe('no companion size controls', () => {
  it('offers no Small/Medium/Large, stores no size, and keeps the simple controls and consent gate', async () => {
    installNetwork();
    mockMedia();
    window.history.replaceState(null, '', '/dashboard');
    render(<AppShell renderPage={pagesWithDock} />);
    const host = companion();
    await userEvent.setup().click(within(host).getByRole('button', { name: 'Talk with Myra' }));
    expect(host).toHaveAttribute('data-state', 'expanded');
    expect(within(host).queryByRole('group', { name: /companion size/i })).not.toBeInTheDocument();
    for (const name of ['Small', 'Medium', 'Large']) {
      expect(within(host).queryByRole('button', { name })).not.toBeInTheDocument();
    }
    expect(host).not.toHaveAttribute('data-size');
    expect(Array.from(document.body.classList).some((name) => name.startsWith('myra-companion-size-'))).toBe(false);
    expect(window.localStorage.getItem('psc.myraCompanion.size')).toBeNull();

    expect(within(host).getByRole('button', { name: /minimi[sz]e myra/i })).toBeInTheDocument();
    const consent = within(host).getByRole('checkbox', { name: /I agree to a live video call/i });
    expect(consent).not.toBeChecked();
    expect(within(host).getByRole('button', { name: 'Start conversation' })).toBeDisabled();
  });
});

describe('docked card <-> picture-in-picture transition', () => {
  const RECTS: Record<string, DOMRect> = {
    docked: { x: 1000, y: 140, top: 140, left: 1000, width: 400, height: 720, right: 1400, bottom: 860 } as DOMRect,
    pip: { x: 1100, y: 820, top: 820, left: 1100, width: 320, height: 56, right: 1420, bottom: 876 } as DOMRect,
  };
  let animate: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    animate = vi.fn(() => ({ cancel: vi.fn(), finished: Promise.resolve() }));
    Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, writable: true, value: animate });
    const original = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.hasAttribute('data-myra-companion')) return RECTS[this.dataset.layout ?? ''] ?? original.call(this);
      return original.call(this);
    });
  });

  afterEach(() => {
    delete (HTMLElement.prototype as { animate?: unknown }).animate;
  });

  it('shrinks the same node into the corner and grows it back with a short transform animation', async () => {
    const network = installNetwork();
    mockMedia();
    window.history.replaceState(null, '', '/dashboard');
    const user = userEvent.setup();
    render(<AppShell renderPage={pagesWithDock} />);
    const host = companion();
    animate.mockClear();

    await user.click(screen.getByRole('link', { name: 'Legal' }));
    expect(companion()).toBe(host);
    expect(host).toHaveAttribute('data-layout', 'pip');
    expect(animate).toHaveBeenCalledTimes(1);
    const [keyframes, options] = animate.mock.calls[0] as [Keyframe[], KeyframeAnimationOptions];
    expect(animate.mock.contexts[0]).toBe(host);
    expect(String(keyframes[0]!.transform)).toMatch(/translate/);
    expect(keyframes[keyframes.length - 1]!.transform).toBe('none');
    expect(options.duration).toBeGreaterThanOrEqual(250);
    expect(options.duration).toBeLessThanOrEqual(350);

    await user.click(screen.getByRole('link', { name: 'Dashboard' }));
    expect(companion()).toBe(host);
    expect(host).toHaveAttribute('data-layout', 'docked');
    expect(animate).toHaveBeenCalledTimes(2);
    expect(network.mint()).toBe(0);
    expect(
      network.fetch.mock.calls.filter(([input]) => !String(input).endsWith('/api/auth/me')),
    ).toHaveLength(0);
  });

  it('folds an idle docked card to the compact corner control under StrictMode too', async () => {
    installNetwork();
    mockMedia();
    window.history.replaceState(null, '', '/dashboard');
    const user = userEvent.setup();
    render(
      <StrictMode>
        <AppShell renderPage={pagesWithDock} />
      </StrictMode>,
    );
    const host = companion();
    expect(host).toHaveAttribute('data-layout', 'docked');
    await user.click(screen.getByRole('link', { name: 'Legal' }));
    expect(companion()).toBe(host);
    expect(host).toHaveAttribute('data-layout', 'pip');
    expect(host).toHaveAttribute('data-state', 'minimised');
    await user.click(screen.getByRole('link', { name: 'Dashboard' }));
    expect(host).toHaveAttribute('data-layout', 'docked');
    expect(host).toHaveAttribute('data-state', 'minimised');
  });

  it('switches immediately with no animation under prefers-reduced-motion, without remounting', async () => {
    installNetwork();
    mockMedia({ reducedMotion: true });
    window.history.replaceState(null, '', '/dashboard');
    const user = userEvent.setup();
    render(<AppShell renderPage={pagesWithDock} />);
    const host = companion();
    const panel = host.querySelector('section[aria-label="Live Myra avatar"]');

    await user.click(screen.getByRole('link', { name: 'Legal' }));
    expect(companion()).toBe(host);
    expect(host).toHaveAttribute('data-layout', 'pip');
    await user.click(screen.getByRole('link', { name: 'Dashboard' }));
    await waitFor(() => expect(host).toHaveAttribute('data-layout', 'docked'));
    expect(host.querySelector('section[aria-label="Live Myra avatar"]')).toBe(panel);
    act(() => undefined);
    expect(animate).not.toHaveBeenCalled();
  });

  it('reads the current reduced-motion preference even before the change re-renders', async () => {
    installNetwork();
    const media = mockMutableMedia();
    window.history.replaceState(null, '', '/dashboard');
    const user = userEvent.setup();
    render(<AppShell renderPage={pagesWithDock} />);
    const host = companion();
    expect(host).toHaveAttribute('data-layout', 'docked');
    animate.mockClear();

    // The preference flips to reduce but no change event is delivered before
    // the navigation, so React state still says "not reduced".
    media.reduced = true;
    await user.click(screen.getByRole('link', { name: 'Legal' }));

    expect(host).toHaveAttribute('data-layout', 'pip');
    expect(animate).not.toHaveBeenCalled();
  });
});
