/**
 * The collapsible desktop navigation (owner approval, 2026-12-08): wide by
 * default, icons only on request, remembered for each account separately.
 * Widths, tooltip placement and motion are checked in tests/e2e/sidebar.spec.ts.
 */
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DashboardApp from './DashboardApp';
import { forgetSidebarChoiceForTests, loadSidebarChoice } from './sidebarPreference';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import { installMemoryStorage, type MemoryStorage } from '../i18n/memoryStorage.testutil';
import { announceSessionChange } from '../session/sessionSignal';
import { recordMyraIntro } from '../onboarding/myraIntroPreference';
import { renderAppPage } from '../shell/appRoutes';

vi.mock('./DashboardLivePage', async () => {
  const { default: Page } = await import('./DashboardApp');
  return { default: () => <Page /> };
});

/** Who the server says is signed in: an account id, nobody, or no answer. */
let signedIn: string | null | 'unreachable' = null;
let lookups: Headers[] = [];
let storage: MemoryStorage;
let written: string[] = [];
/** Holds replies back; each answers for whoever was signed in when it was asked. */
let holding = false;
let held: Array<() => void> = [];
/** How long the server takes to say who is signed in. */
let slowness = 0;

function server(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (String(input) !== '/api/auth/me') return Promise.resolve(new Response('{}', { status: 401 }));
  lookups.push(new Headers(init?.headers));
  const who = signedIn;
  if (!holding) {
    return slowness === 0 ? reply(who) : new Promise((done) => setTimeout(done, slowness)).then(() => reply(who));
  }
  return new Promise((resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    held.push(() => void reply(who).then(resolve, reject));
  });
}

function reply(who: string | null): Promise<Response> {
  if (who === 'unreachable') return Promise.reject(new TypeError('no server'));
  if (who === null) return Promise.resolve(new Response('{}', { status: 401 }));
  return Promise.resolve(
    new Response(JSON.stringify({ user: { id: who, email: 'person@example.test' } }), {
      status: 200,
      headers: { 'x-psc-session-ref': `ref-${who}-0123456789abcdef` },
    }),
  );
}

beforeEach(() => {
  resetLanguageForTests();
  signedIn = null;
  lookups = [];
  written = [];
  holding = false;
  held = [];
  slowness = 0;
  storage = installMemoryStorage();
  const set = storage.setItem;
  storage.setItem = (key, value) => {
    written.push(key);
    set(key, value);
  };
  forgetSidebarChoiceForTests();
  window.history.pushState(null, '', '/dashboard');
  vi.stubGlobal('fetch', vi.fn(server));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  setLanguage('en');
  resetLanguageForTests();
});

const layout = () => document.querySelector('.dash')!;
const isCollapsed = () => layout().classList.contains('sidebar-collapsed');
const nav = () => screen.getByRole('navigation', { name: 'Main' });
const collapse = () => within(nav()).getByRole('button', { name: 'Collapse sidebar' });
const expand = () => within(nav()).getByRole('button', { name: 'Expand sidebar' });

/** Waits until the page has asked who is signed in and used the answer. */
const settled = () => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));

async function open(): Promise<void> {
  render(<DashboardApp />);
  await settled();
}

describe('the navigation can be narrowed to icons', () => {
  it('is wide to begin with, with a button that says it can be collapsed', async () => {
    await open();

    expect(isCollapsed()).toBe(false);
    expect(collapse()).toHaveAttribute('aria-expanded', 'true');
  });

  it('collapses and expands again, keeping every entry named for screen readers', async () => {
    await open();
    const names = () => within(nav()).getAllByRole('link').map((link) => link.textContent);
    const before = names();

    await userEvent.click(collapse());

    expect(isCollapsed()).toBe(true);
    expect(expand()).toHaveAttribute('aria-expanded', 'false');
    expect(names()).toEqual(before);
    expect(within(nav()).getByRole('link', { name: 'Court records' })).toBeInTheDocument();

    await userEvent.click(expand());
    expect(isCollapsed()).toBe(false);
  });

  it('is worked from the keyboard', async () => {
    await open();
    collapse().focus();

    await userEvent.keyboard('{Enter}');

    expect(isCollapsed()).toBe(true);
    expect(expand()).toHaveFocus();
  });

  it('gives each icon a label element that can be shown as its tooltip', async () => {
    await open();
    await userEvent.click(collapse());

    for (const link of within(nav()).getAllByRole('link')) {
      expect(link.querySelector('.dash-nav-label')).toHaveTextContent(link.textContent!);
    }
  });

  it('puts the tooltips away on Escape until the person moves on', async () => {
    await open();
    await userEvent.click(collapse());

    await userEvent.keyboard('{Escape}');
    expect(layout()).toHaveClass('tips-off');

    await userEvent.tab();
    expect(layout()).not.toHaveClass('tips-off');
  });

  it('names the button in Spanish', async () => {
    act(() => setLanguage('es'));
    await open();

    await userEvent.click(screen.getByRole('button', { name: 'Contraer la barra lateral' }));

    expect(screen.getByRole('button', { name: 'Ampliar la barra lateral' })).toBeInTheDocument();
  });
});

describe('the choice is remembered, and kept to whoever made it', () => {
  const choose = async () => {
    await userEvent.click(collapse());
    await settled();
  };

  it('is still collapsed on a later visit', async () => {
    signedIn = 'usr_alpha';
    await open();
    await choose();
    cleanup();
    forgetSidebarChoiceForTests();

    await open();

    expect(isCollapsed()).toBe(true);
  });

  it('is right from the first paint once loaded, so the page does not jump', async () => {
    signedIn = 'usr_alpha';
    await open();
    await choose();
    cleanup();
    forgetSidebarChoiceForTests();

    await loadSidebarChoice();
    render(<DashboardApp />);

    expect(isCollapsed()).toBe(true);
    await settled();
  });

  it('is not shared between two accounts, or with someone signed out', async () => {
    signedIn = 'usr_alpha';
    await open();
    await choose();
    cleanup();

    for (const other of ['usr_beta', null]) {
      signedIn = other;
      forgetSidebarChoiceForTests();
      await open();
      expect(isCollapsed(), String(other)).toBe(false);
      cleanup();
    }

    signedIn = 'usr_alpha';
    forgetSidebarChoiceForTests();
    await open();
    expect(isCollapsed()).toBe(true);
  });

  it('follows a change of sign-in while the page is open', async () => {
    signedIn = 'usr_alpha';
    await open();
    await choose();

    signedIn = 'usr_beta';
    await act(async () => announceSessionChange());

    await waitFor(() => expect(isCollapsed()).toBe(false));
  });

  it('files nothing when another account has signed in unnoticed, then saves the next choice to it', async () => {
    signedIn = 'usr_alpha';
    await open();
    signedIn = 'usr_beta';

    await choose();
    expect(written).toEqual([]);

    await userEvent.click(expand());
    await settled();
    await choose();
    expect(written).toEqual(['psc.sidebar.collapsed.account.usr_beta']);
  });

  it('stores an opaque account id and nothing that names the person', async () => {
    signedIn = 'usr_alpha';
    await open();
    await choose();

    expect(written.join()).not.toContain('example.test');
    expect(storage.getItem('psc.sidebar.collapsed.account.usr_alpha')).toBe('1');
  });

  it('leaves nothing behind once expanded again', async () => {
    signedIn = 'usr_alpha';
    await open();
    await choose();

    await userEvent.click(expand());
    await settled();

    expect(storage.getItem('psc.sidebar.collapsed.account.usr_alpha')).toBeNull();
  });

  it('works but stores nothing when it cannot tell who is signed in', async () => {
    signedIn = 'unreachable';
    await open();

    await choose();

    expect(isCollapsed()).toBe(true);
    expect(written).toEqual([]);
  });

  it('asks who is signed in without keeping an idle sign-in alive', async () => {
    signedIn = 'usr_alpha';
    await open();
    await choose();

    expect(lookups.length).toBeGreaterThan(0);
    for (const headers of lookups) expect(headers.get('X-PSC-Session-Activity')).toBe('passive');
  });
});

/** Replies that arrive late (independent review SIDEBAR-01 and -02, 2026-12-08). */
describe('a late answer never moves a choice between accounts', () => {
  const ALPHA = 'psc.sidebar.collapsed.account.usr_alpha';
  const BETA = 'psc.sidebar.collapsed.account.usr_beta';

  /** Lets one held reply through. */
  const answer = async (index: number) => {
    await act(async () => held[index]!());
    await settled();
  };
  const signInChanges = async (to: string | null) => {
    signedIn = to;
    await act(async () => announceSessionChange());
    await settled();
  };
  /** Both start collapsed, so a copied choice shows up as a write. */
  const bothCollapsed = () => {
    storage.setItem(ALPHA, '1');
    storage.setItem(BETA, '1');
    written = [];
  };

  it.each([
    ['another account signs in', 'usr_beta'],
    ['the person signs out', null],
  ])('drops a save still waiting when %s', async (_what, next) => {
    bothCollapsed();
    if (next === null) storage.setItem('psc.sidebar.collapsed.visitor', '1');
    written = [];
    signedIn = 'usr_alpha';
    await open();
    holding = true;
    await userEvent.click(expand());

    await signInChanges(next);
    await answer(1);
    await answer(0);

    expect(written).toEqual([]);
  });

  it('drops a save still waiting when the page is left', async () => {
    bothCollapsed();
    signedIn = 'usr_alpha';
    await open();
    holding = true;
    await userEvent.click(expand());
    cleanup();

    signedIn = 'usr_beta';
    await open();
    await answer(1);
    await answer(0);

    expect(written).toEqual([]);
  });

  it.each([
    ['had failed', 'unreachable' as const],
    ['was still waiting', 'pending' as const],
  ])('saves nothing for a press made when the first lookup %s', async (_how, first) => {
    if (first === 'pending') holding = true;
    signedIn = first === 'pending' ? 'usr_alpha' : first;
    render(<DashboardApp />);
    await settled();

    signedIn = 'usr_beta';
    await userEvent.click(collapse());
    if (first === 'pending') await answer(1);
    await settled();

    expect(isCollapsed()).toBe(true);
    expect(written).toEqual([]);
  });

  it('keeps only the later of two presses, whichever reply comes back first', async () => {
    signedIn = 'usr_alpha';
    await open();
    holding = true;
    await userEvent.click(collapse());
    await userEvent.click(expand());

    await answer(1);
    await answer(0);

    expect(storage.getItem(ALPHA)).toBeNull();
  });

  it('is wide at once when the sign-in changes, before the new account is known', async () => {
    storage.setItem(ALPHA, '1');
    signedIn = 'usr_alpha';
    await open();
    expect(isCollapsed()).toBe(true);
    holding = true;

    await signInChanges('usr_beta');

    expect(isCollapsed()).toBe(false);
  });

  it('ignores a first lookup that was asked before the sign-in changed', async () => {
    storage.setItem(ALPHA, '1');
    signedIn = 'usr_alpha';
    holding = true;
    const loading = loadSidebarChoice();

    await signInChanges('usr_beta');
    await answer(0);
    if (held.length > 1) await answer(1);
    await loading;
    render(<DashboardApp />);

    expect(isCollapsed()).toBe(false);
    await settled();
  });

  it('asks again when the sign-in changes while the first lookup is waiting', async () => {
    storage.setItem(BETA, '1');
    signedIn = 'usr_alpha';
    holding = true;
    const loading = loadSidebarChoice();

    await signInChanges('usr_beta');
    await answer(0);
    if (held.length > 1) await answer(1);
    await loading;
    render(<DashboardApp />);

    expect(isCollapsed()).toBe(true);
  });

  it.each([
    ['fails', async () => answer(0)],
    ['is given up on', async () => undefined],
  ])('shows the wide navigation when the first lookup %s', async (_how, finish) => {
    storage.setItem(ALPHA, '1');
    signedIn = 'unreachable';
    holding = true;
    const loading = loadSidebarChoice();

    await finish();
    await loading;
    render(<DashboardApp />);

    expect(isCollapsed()).toBe(false);
  });
});

/** An unread reply stays open in the browser and holds one of its few connections. */
describe('looking up who is signed in', () => {
  it.each([
    ['nobody', 401],
    ['a refused request', 403],
    ['a server fault', 500],
  ])('reads the whole reply for %s', async (_who, status) => {
    const replies: Response[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        const reply = new Response('{"error":"x"}', { status });
        replies.push(reply);
        return reply;
      }),
    );

    await loadSidebarChoice();

    expect(replies.length).toBeGreaterThan(0);
    for (const reply of replies) expect(reply.bodyUsed).toBe(true);
  });
});

/** Second review (SIDEBAR-04): every way to a page with the sidebar, however slow the answer. */
describe('a page with the sidebar is first drawn at the chosen width', () => {
  const ADDRESSES = {
    dashboard: '/dashboard',
    'dashboard-live': '/dashboard/live',
  } as const;

  /** Opens an address the way the app does, and returns the layout as first drawn. */
  async function firstDrawn(key: keyof typeof ADDRESSES): Promise<string> {
    window.history.pushState(null, '', ADDRESSES[key]);
    let seen: string | null = null;
    const watch = new MutationObserver(() => {
      const found = document.querySelector('.dash');
      if (found !== null && seen === null) seen = found.className;
    });
    watch.observe(document.body, { childList: true, subtree: true });

    render(<>{renderAppPage({ key, path: ADDRESSES[key] })}</>);
    await waitFor(() => expect(seen).not.toBeNull(), { timeout: 15_000 });
    watch.disconnect();
    return seen!;
  }

  it.each(['dashboard', 'dashboard-live'] as const)('at the %s address', async (key) => {
    signedIn = 'usr_alpha';
    slowness = 60;
    storage.setItem('psc.sidebar.collapsed.account.usr_alpha', '1');
    // This account has already met Myra; the introduction is covered in onboarding/.
    recordMyraIntro('usr_alpha', 'skip');

    expect(await firstDrawn(key)).toContain('sidebar-collapsed');
    await settled();
  }, 30_000);

  it('when it is opened again after signing in', async () => {
    storage.setItem('psc.sidebar.collapsed.account.usr_alpha', '1');
    expect(await firstDrawn('dashboard')).not.toContain('sidebar-collapsed');
    await settled();
    cleanup();

    signedIn = 'usr_alpha';
    slowness = 60;
    recordMyraIntro('usr_alpha', 'skip');
    await act(async () => announceSessionChange());
    await settled();

    expect(await firstDrawn('dashboard')).toContain('sidebar-collapsed');
    await settled();
  }, 30_000);
});
