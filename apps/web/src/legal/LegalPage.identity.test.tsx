/**
 * MYRA-L1 R1: no legal result may appear under a different or later session.
 * A controllable fake server holds "who owns the cookie right now". Each login
 * gets its own session reference, including a new login by the same account.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LegalPage from './LegalPage';
import { announceSessionChange } from '../session/sessionSignal';
import { en } from '../i18n/messages/en';

const SESSION_HEADER = 'x-psc-session-ref';
const TITLE = 'Synthetic notice title';

interface Session {
  readonly account: string;
  readonly ref: string;
}
const A1: Session = { account: 'user-a', ref: 'ref-account-a-login-1-000000' };
const A2: Session = { account: 'user-a', ref: 'ref-account-a-login-2-000000' };
const B1: Session = { account: 'user-b', ref: 'ref-account-b-login-1-000000' };

function deferred() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

function fakeServer() {
  const world = {
    session: A1 as Session | null,
    /** Session that executes the next retrieval; defaults to the cookie owner. */
    retrieveAs: undefined as Session | undefined,
    meRefOmitted: false,
    retrieveRefOmitted: false,
    meFails: false,
    meGate: undefined as Promise<void> | undefined,
    retrieveGate: undefined as Promise<void> | undefined,
    retrieveSignals: [] as AbortSignal[],
    meCalls: 0,
    retrieveCalls: 0,
  };
  const json = (body: unknown, status: number, ref?: string) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json', ...(ref ? { [SESSION_HEADER]: ref } : {}) },
    });
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/api/auth/me')) {
      world.meCalls += 1;
      // The answer reflects who owned the cookie when the request arrived.
      const session = world.session;
      const gate = world.meGate;
      const fails = world.meFails;
      const omit = world.meRefOmitted;
      world.meGate = undefined;
      if (gate) await gate;
      if (fails) throw new TypeError('network down');
      if (session === null) return json({ error: 'unauthenticated' }, 401);
      return json(
        { user: { id: session.account, email: `${session.account}@example.invalid` } },
        200,
        omit ? undefined : session.ref,
      );
    }
    if (url.endsWith('/api/auth/csrf')) return json({ csrfToken: 'csrf' }, 200);
    if (url.endsWith('/api/legal/retrieve')) {
      world.retrieveCalls += 1;
      if (init?.signal) world.retrieveSignals.push(init.signal);
      const session = world.retrieveAs ?? world.session;
      world.retrieveAs = undefined;
      const gate = world.retrieveGate;
      world.retrieveGate = undefined;
      if (gate) await gate;
      if (session === null) return json({ error: 'unauthenticated' }, 401);
      const excerpt = `Synthetic excerpt produced for ${session.account}.`;
      const request = JSON.parse(String(init?.body)) as { query: string };
      return json(
        {
          status: 'ok',
          reason: null,
          syntheticOnly: true,
          syntheticOrigin: 'synthetic-fixture',
          claimSupport: 'not-evaluated',
          disclaimer: 'Synthetic demonstration only. Legal information, not legal advice.',
          query: request.query,
          jurisdiction: 'GA',
          asOf: '2026-11-28',
          uncertainty: [],
          matches: [
            {
              citationId: `cit_syn-v1_0_${excerpt.length}`,
              sourceId: 'syn',
              sourceVersionId: 'syn-v1',
              authority: 'Synthetic Georgia Authority',
              title: TITLE,
              officialUrl: 'https://example.invalid/synthetic',
              officialUrlTrusted: false,
              jurisdiction: 'GA',
              versionLabel: 'synthetic-v1',
              effectiveFrom: '2026-01-01',
              effectiveTo: null,
              excerpt,
              passageStart: 0,
              passageEnd: excerpt.length,
              synthetic: true,
            },
          ],
        },
        200,
        world.retrieveRefOmitted ? undefined : session.ref,
      );
    }
    throw new Error(`unexpected fetch ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return world;
}

const settle = async () => {
  for (let turn = 0; turn < 5; turn += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
};

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
}

function renderPage() {
  let interval: (() => void) | undefined;
  const real = window.setInterval.bind(window);
  vi.spyOn(window, 'setInterval').mockImplementation(((handler: () => void, delay?: number) => {
    if (delay === 30_000) interval = handler;
    return real(handler, delay);
  }) as typeof window.setInterval);
  const user = userEvent.setup();
  render(<LegalPage />);
  return { user, tick: () => interval!() };
}

type User = ReturnType<typeof userEvent.setup>;

async function search(user: User) {
  const box = screen.getByLabelText(/question or search phrase/i);
  if ((box as HTMLTextAreaElement).value === '') await user.type(box, 'notice');
  await user.click(screen.getByRole('button', { name: /search sample sources/i }));
}

async function showResultFor(user: User, account: string) {
  await search(user);
  expect(await screen.findByText(TITLE)).toBeInTheDocument();
  expect(screen.getByText(new RegExp(`produced for ${account}`))).toBeInTheDocument();
}

const expectNoResult = () => {
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
  expect(screen.queryByText(/produced for user-/)).not.toBeInTheDocument();
};

const triggers = {
  focus: () => fireEvent(window, new Event('focus')),
  visibility: () => {
    setVisibility('visible');
    fireEvent(document, new Event('visibilitychange'));
  },
  interval: (tick: () => void) => act(() => tick()),
} as const;

afterEach(() => {
  setVisibility('visible');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('R1: a displayed result is bound to the session that produced it', () => {
  for (const trigger of ['focus', 'visibility', 'interval'] as const) {
    it(`removes the result on the very first ${trigger} check after another account signs in`, async () => {
      const world = fakeServer();
      const { user, tick } = renderPage();
      await showResultFor(user, 'user-a');
      world.session = B1;
      triggers[trigger](tick);
      await settle();
      expectNoResult();
    });
  }

  it('removes the result when the same account signs in again as a later session', async () => {
    const world = fakeServer();
    const { user } = renderPage();
    await showResultFor(user, 'user-a');
    world.session = A2;
    triggers.focus();
    await settle();
    expectNoResult();
  });

  it('removes the result when the browser restores the page from history', async () => {
    const world = fakeServer();
    const { user } = renderPage();
    await showResultFor(user, 'user-a');
    world.session = B1;
    fireEvent(window, new Event('pageshow'));
    await settle();
    expectNoResult();
  });

  it('withholds a result while the tab is hidden and until the session is confirmed again', async () => {
    const world = fakeServer();
    const { user } = renderPage();
    await showResultFor(user, 'user-a');

    setVisibility('hidden');
    fireEvent(document, new Event('visibilitychange'));
    await settle();
    expectNoResult();

    const gate = deferred();
    world.meGate = gate.promise;
    triggers.visibility();
    await settle();
    expectNoResult();

    gate.release();
    expect(await screen.findByText(TITLE)).toBeInTheDocument();
  });

  it('does not let an older, slower check restore trust after a newer check saw a change', async () => {
    const world = fakeServer();
    const { user } = renderPage();
    await showResultFor(user, 'user-a');
    const older = deferred();
    world.meGate = older.promise;
    triggers.focus(); // answered as A, delivered late
    await settle();
    world.session = B1;
    triggers.focus();
    await settle();
    expectNoResult();
    older.release();
    await settle();
    expectNoResult();
    await showResultFor(user, 'user-b'); // the late A answer did not rebind the page
  });
});

describe('R1: a pending retrieval is bound before it can be answered', () => {
  for (const [label, next] of [
    ['another account', B1],
    ['a later session of the same account', A2],
  ] as const) {
    it(`aborts and never shows the pending result when the first check sees ${label}`, async () => {
      const world = fakeServer();
      const gate = deferred();
      world.retrieveGate = gate.promise;
      const { user } = renderPage();
      await search(user);
      await waitFor(() => expect(world.retrieveCalls).toBe(1));

      world.session = next;
      triggers.focus();
      await settle();
      expect(world.retrieveSignals[0]!.aborted).toBe(true);

      gate.release();
      await settle();
      expectNoResult();
      // The catalog's own words, so a later rewording cannot empty this check.
      expect(screen.queryByText(en.legalSearch.loading)).not.toBeInTheDocument();
    });
  }

  it('rejects a response produced under another session even when /me matches before and after', async () => {
    const world = fakeServer();
    world.retrieveAs = B1; // the cookie changed and changed back around the POST
    const { user } = renderPage();
    await search(user);
    await waitFor(() => expect(world.retrieveCalls).toBe(1));
    await settle();
    expectNoResult();
    expect(screen.getByRole('alert')).toHaveTextContent(/session changed/i);
  });

  it('withholds a response that carries no session provenance', async () => {
    const world = fakeServer();
    world.retrieveRefOmitted = true;
    const { user } = renderPage();
    await search(user);
    await waitFor(() => expect(world.retrieveCalls).toBe(1));
    await settle();
    expectNoResult();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('does not retrieve at all when the session cannot be identified', async () => {
    const world = fakeServer();
    world.meRefOmitted = true;
    const { user } = renderPage();
    await search(user);
    await settle();
    expect(world.retrieveCalls).toBe(0);
    expectNoResult();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});

describe('R1: recovery and isolation of what the earlier session typed', () => {
  it('lets the new account search after a change is detected at submit time', async () => {
    const world = fakeServer();
    const { user } = renderPage();
    triggers.focus(); // the page has verified account A once
    await settle();
    world.session = B1;
    await search(user);
    await settle();
    expectNoResult();
    expect(screen.getByRole('alert')).toHaveTextContent(/session changed/i);
    await showResultFor(user, 'user-b');
  });

  it('clears the earlier search phrase when a different session is detected', async () => {
    const world = fakeServer();
    const { user } = renderPage();
    await showResultFor(user, 'user-a');
    world.session = B1;
    triggers.focus();
    await settle();
    expect(screen.getByLabelText(/question or search phrase/i)).toHaveValue('');
  });
});

// Added after the implementation (not RED-first); each was observed failing
// with the guard it protects removed.
describe('R1: overlapping and stalled session checks', () => {
  it('ignores a signed-out answer that was already in flight before the search was bound', async () => {
    const world = fakeServer();
    const { user, tick } = renderPage();
    world.session = null;
    const stale = deferred();
    world.meGate = stale.promise;
    triggers.interval(tick); // answered signed-out, delivered late
    await settle();
    world.session = A1;
    await showResultFor(user, 'user-a');
    stale.release();
    await settle();
    expect(screen.getByText(TITLE)).toBeInTheDocument();
    expect(screen.getByLabelText(/question or search phrase/i)).toHaveValue('notice');
  });

  it('does not leave a result hidden when a focus check overlaps the start of a search', async () => {
    const world = fakeServer();
    const { user } = renderPage();
    const beforeSearch = deferred();
    world.meGate = beforeSearch.promise;
    await search(user);
    const overlapping = deferred();
    world.meGate = overlapping.promise;
    triggers.focus();
    await settle();
    beforeSearch.release();
    await settle();
    overlapping.release();
    expect(await screen.findByText(TITLE)).toBeInTheDocument();
  });

  it('does not let an older matching answer reveal the result while a newer check is pending', async () => {
    const world = fakeServer();
    const { user } = renderPage();
    await showResultFor(user, 'user-a');
    const older = deferred();
    world.meGate = older.promise;
    triggers.focus(); // answered as A, delivered late
    await settle();
    world.session = B1;
    const newer = deferred();
    world.meGate = newer.promise;
    triggers.focus();
    await settle();
    older.release();
    await settle();
    expectNoResult();
    newer.release();
    await settle();
    expectNoResult();
  });

  it('acts on an older check that saw a change even while a newer check is stalled', async () => {
    const world = fakeServer();
    const { user, tick } = renderPage();
    await showResultFor(user, 'user-a');
    world.session = B1;
    const older = deferred();
    world.meGate = older.promise;
    triggers.interval(tick);
    await settle();
    world.meGate = deferred().promise; // never answers
    triggers.interval(tick);
    await settle();
    older.release();
    await settle();
    expectNoResult();
  });
});

describe('R1 final corrections: hidden tabs and submit-time session changes', () => {
  it('does not reveal a result when a check started before the tab was hidden completes while hidden', async () => {
    const world = fakeServer();
    const { user } = renderPage();
    await showResultFor(user, 'user-a');
    const pending = deferred();
    world.meGate = pending.promise;
    triggers.focus(); // a visible-page check, answered late
    await settle();
    setVisibility('hidden');
    fireEvent(document, new Event('visibilitychange'));
    await settle();
    pending.release();
    await settle();
    expectNoResult();
    triggers.visibility(); // only a fresh visible-page check may reveal it
    expect(await screen.findByText(TITLE)).toBeInTheDocument();
  });

  it('clears the earlier phrase and needs new input when submit finds another session', async () => {
    const world = fakeServer();
    const { user } = renderPage();
    await showResultFor(user, 'user-a');
    world.session = B1;
    await search(user); // the box still holds the phrase account A typed
    await settle();
    expect(screen.getByRole('alert')).toHaveTextContent(/session changed/i);
    expect(screen.getByLabelText(/question or search phrase/i)).toHaveValue('');
    const calls = world.retrieveCalls;
    await user.click(screen.getByRole('button', { name: /search sample sources/i }));
    await settle();
    expect(world.retrieveCalls).toBe(calls);
    expect(screen.getByRole('alert')).toHaveTextContent(/enter a short question/i);
    expectNoResult();
  });

  it('clears the earlier phrase when submit finds the bound session has signed out', async () => {
    const world = fakeServer();
    const { user } = renderPage();
    await showResultFor(user, 'user-a');
    world.session = null;
    await search(user);
    await settle();
    expect(screen.getByRole('alert')).toHaveTextContent(/sign in is required/i);
    expect(screen.getByLabelText(/question or search phrase/i)).toHaveValue('');
    expectNoResult();
  });
});

describe('R1 controls: existing lifecycle behavior is preserved', () => {
  it('keeps the result and the search phrase while the same session continues', async () => {
    fakeServer();
    const { user, tick } = renderPage();
    await showResultFor(user, 'user-a');
    for (const trigger of ['focus', 'visibility', 'interval'] as const) {
      triggers[trigger](tick);
      await settle();
      expect(screen.getByText(TITLE)).toBeInTheDocument();
    }
    expect(screen.getByLabelText(/question or search phrase/i)).toHaveValue('notice');
  });

  it('removes the result after sign-out', async () => {
    const world = fakeServer();
    const { user } = renderPage();
    await showResultFor(user, 'user-a');
    world.session = null;
    triggers.focus();
    await settle();
    expectNoResult();
  });

  it('removes the result when the session check fails', async () => {
    const world = fakeServer();
    const { user } = renderPage();
    await showResultFor(user, 'user-a');
    world.meFails = true;
    triggers.focus();
    await settle();
    expectNoResult();
  });

  it('aborts a pending retrieval on a storage event', async () => {
    const world = fakeServer();
    const gate = deferred();
    world.retrieveGate = gate.promise;
    const { user } = renderPage();
    await search(user);
    await waitFor(() => expect(world.retrieveCalls).toBe(1));
    fireEvent(window, new Event('storage'));
    expect(world.retrieveSignals[0]!.aborted).toBe(true);
    gate.release();
    await settle();
    expectNoResult();
  });
});

describe('a search made right after signing out elsewhere is answered', () => {
  /** Signs out in "another tab" and holds back this page's own who-is-signed-in check. */
  async function signOutElsewhere(world: ReturnType<typeof fakeServer>) {
    const check = deferred();
    const before = world.meCalls;
    world.session = null;
    world.meGate = check.promise;
    announceSessionChange();
    await waitFor(() => expect(world.meCalls).toBe(before + 1));
    return check;
  }

  it('keeps a search that is still running when the check says nobody is signed in', async () => {
    const world = fakeServer();
    const { user } = renderPage();
    await showResultFor(user, 'user-a');
    const check = await signOutElsewhere(world);
    const searching = deferred();
    world.meGate = searching.promise;
    await search(user);
    check.release();
    await settle();
    searching.release();
    await settle();
    expect(screen.getByRole('alert')).toHaveTextContent(/sign in is required/i);
    expectNoResult();
  });

  it('keeps the sign-in message when the check answers after the search', async () => {
    const world = fakeServer();
    const { user } = renderPage();
    await showResultFor(user, 'user-a');
    const check = await signOutElsewhere(world);
    await search(user);
    expect(await screen.findByRole('alert')).toHaveTextContent(/sign in is required/i);
    check.release();
    await settle();
    expect(screen.getByRole('alert')).toHaveTextContent(/sign in is required/i);
    expectNoResult();
  });
});
