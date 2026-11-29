/**
 * MYRA-L1 A7: remaining R1 limitations. Cross-tab session changes, bounded
 * session checks and retrieval, passive background checks, page-history
 * clearing and claim/excerpt integrity. The real-browser counterparts are in
 * tests/e2e/legal.spec.ts.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { announceSessionChange } from '../session/sessionSignal';
import LegalPage from './LegalPage';

const SESSION_HEADER = 'x-psc-session-ref';
const ACTIVITY_HEADER = 'x-psc-session-activity';
const TITLE = 'Synthetic notice title';
const CLAIM = 'A fictional claim.';
const REF_A = 'ref-account-a-login-1-000000';
const REF_B = 'ref-account-b-login-1-000000';

function deferred() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

function fakeServer() {
  const world = {
    session: { account: 'user-a', ref: REF_A } as { account: string; ref: string } | null,
    meGate: undefined as Promise<void> | undefined,
    retrieveGate: undefined as Promise<void> | undefined,
    retrieveSignals: [] as AbortSignal[],
    meActivity: [] as Array<string | null>,
    claimText: undefined as string | undefined,
  };
  const json = (body: unknown, status: number, ref?: string) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json', ...(ref ? { [SESSION_HEADER]: ref } : {}) },
    });
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/api/auth/me')) {
      world.meActivity.push(new Headers(init?.headers).get(ACTIVITY_HEADER));
      const session = world.session;
      const gate = world.meGate;
      world.meGate = undefined;
      if (gate) {
        await new Promise<void>((resolve, reject) => {
          void gate.then(resolve);
          init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        });
      }
      if (session === null) return json({ error: 'unauthenticated' }, 401);
      return json({ user: { id: session.account, email: `${session.account}@example.invalid` } }, 200, session.ref);
    }
    if (url.endsWith('/api/auth/csrf')) return json({ csrfToken: 'csrf' }, 200);
    if (url.endsWith('/api/legal/retrieve')) {
      if (init?.signal) world.retrieveSignals.push(init.signal);
      const session = world.session;
      const gate = world.retrieveGate;
      world.retrieveGate = undefined;
      if (gate) {
        await new Promise<void>((resolve, reject) => {
          void gate.then(resolve);
          init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        });
      }
      if (session === null) return json({ error: 'unauthenticated' }, 401);
      const excerpt = `Synthetic excerpt produced for ${session.account}. ${CLAIM}`;
      const request = JSON.parse(String(init?.body)) as { query: string };
      const claimText = world.claimText ?? CLAIM;
      return json(
        {
          status: 'ok',
          reason: null,
          syntheticOnly: true,
          syntheticOrigin: 'synthetic-fixture',
          claimSupport: 'evaluated',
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
              claimStatus: 'supported',
              claim: { claimId: 'syn-claim', text: claimText, status: 'supported' },
            },
          ],
        },
        200,
        session.ref,
      );
    }
    throw new Error(`unexpected fetch ${url}`);
  }));
  return world;
}

const settle = async () => {
  for (let turn = 0; turn < 5; turn += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
};

function renderPage(props: { sessionCheckTimeoutMs?: number; retrievalTimeoutMs?: number } = {}) {
  let interval: (() => void) | undefined;
  const real = window.setInterval.bind(window);
  vi.spyOn(window, 'setInterval').mockImplementation(((handler: () => void, delay?: number) => {
    if (delay === 30_000) interval = handler;
    return real(handler, delay);
  }) as typeof window.setInterval);
  const user = userEvent.setup();
  render(<LegalPage {...props} />);
  return { user, tick: () => act(() => interval!()) };
}

type User = ReturnType<typeof userEvent.setup>;
const box = () => screen.getByLabelText(/question or search phrase/i) as HTMLTextAreaElement;

async function search(user: User) {
  if (box().value === '') await user.type(box(), 'notice');
  await user.click(screen.getByRole('button', { name: /search synthetic sources/i }));
}

async function showResult(user: User) {
  await search(user);
  expect(await screen.findByText(TITLE)).toBeInTheDocument();
  expect(screen.getByText('Verified synthetic claim:')).toBeInTheDocument();
}

const expectNoResult = () => {
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
  expect(screen.queryByText(/produced for user-/)).not.toBeInTheDocument();
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('A7: cross-tab session changes', () => {
  it('clears the result and phrase when another tab signals a session change, without focus', async () => {
    fakeServer();
    const { user } = renderPage();
    await showResult(user);
    act(() => announceSessionChange());
    await waitFor(expectNoResult);
    expect(box().value).toBe('');
  });

  it('aborts a pending retrieval when another tab signals a session change', async () => {
    const world = fakeServer();
    const { user } = renderPage();
    world.retrieveGate = deferred().promise;
    await search(user);
    await waitFor(() => expect(world.retrieveSignals).toHaveLength(1));
    act(() => announceSessionChange());
    await waitFor(() => expect(world.retrieveSignals[0]!.aborted).toBe(true));
    expectNoResult();
    expect(box().value).toBe('');
  });

  it('lets the new session search after a signalled change', async () => {
    const world = fakeServer();
    const { user } = renderPage();
    await showResult(user);
    world.session = { account: 'user-b', ref: REF_B };
    act(() => announceSessionChange());
    await waitFor(expectNoResult);
    await showResult(user);
    expect(screen.getByText(/produced for user-b/)).toBeInTheDocument();
  });

  it('lets the new session search at once, before the signalled re-check answers', async () => {
    const world = fakeServer();
    const { user } = renderPage();
    await showResult(user);
    world.session = { account: 'user-b', ref: REF_B };
    // The re-check started by the signal stalls; the earlier account must not
    // stay bound and turn the new account's search into a session-change error.
    world.meGate = deferred().promise;
    act(() => announceSessionChange());
    await waitFor(expectNoResult);
    await showResult(user);
    expect(screen.getByText(/produced for user-b/)).toBeInTheDocument();
    expect(screen.queryByText(/sign-in session changed/i)).not.toBeInTheDocument();
  });
});

describe('A7: bounded checks', () => {
  it('clears the result when a background session check stalls past its bound', async () => {
    const world = fakeServer();
    const { user, tick } = renderPage({ sessionCheckTimeoutMs: 50 });
    await showResult(user);
    world.meGate = deferred().promise;
    tick();
    await waitFor(expectNoResult, { timeout: 2_000 });
    expect(screen.getByRole('alert')).toHaveTextContent(/could not confirm your sign-in session/i);
  });

  it('does not clear a result when a background check answers within its bound', async () => {
    const world = fakeServer();
    const { user, tick } = renderPage({ sessionCheckTimeoutMs: 1_000 });
    await showResult(user);
    const gate = deferred();
    world.meGate = gate.promise;
    tick();
    await new Promise((resolve) => setTimeout(resolve, 20));
    gate.release();
    await settle();
    await new Promise((resolve) => setTimeout(resolve, 1_100));
    expect(screen.getByText(TITLE)).toBeInTheDocument();
  });

  it('keeps a result a newer check confirmed when an older, superseded check later times out', async () => {
    const world = fakeServer();
    const { user, tick } = renderPage({ sessionCheckTimeoutMs: 300 });
    await showResult(user);
    world.meGate = deferred().promise;
    tick();
    // A newer check (window focus) answers at once and confirms the same session.
    fireEvent.focus(window);
    expect(await screen.findByText(TITLE)).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 450));
    await settle();
    expect(screen.getByText(TITLE)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('still clears the result when the newest check is the one that stalls', async () => {
    const world = fakeServer();
    const { user, tick } = renderPage({ sessionCheckTimeoutMs: 300 });
    await showResult(user);
    tick();
    await settle();
    world.meGate = deferred().promise;
    fireEvent.focus(window);
    expect(await screen.findByRole('alert', {}, { timeout: 2_000 })).toHaveTextContent(
      /could not confirm your sign-in session/i,
    );
    expectNoResult();
  });

  it('reports a stalled retrieval as unavailable and re-enables searching', async () => {
    const world = fakeServer();
    const { user } = renderPage({ retrievalTimeoutMs: 50 });
    world.retrieveGate = deferred().promise;
    await search(user);
    expect(await screen.findByRole('alert', {}, { timeout: 2_000 })).toHaveTextContent(/legal retrieval is unavailable/i);
    expect(world.retrieveSignals[0]!.aborted).toBe(true);
    expect(screen.getByRole('button', { name: /search synthetic sources/i })).toBeEnabled();
    expectNoResult();
  });
});

describe('A7: passive background checks', () => {
  it('marks lifecycle checks passive and leaves the search’s own checks active', async () => {
    const world = fakeServer();
    const { user, tick } = renderPage();
    await showResult(user);
    expect(world.meActivity.length).toBeGreaterThan(0);
    expect(world.meActivity.every((value) => value !== 'passive')).toBe(true);
    const searchChecks = world.meActivity.length;
    tick();
    fireEvent(window, new Event('focus'));
    await settle();
    const background = world.meActivity.slice(searchChecks);
    expect(background.length).toBe(2);
    expect(background).toEqual(['passive', 'passive']);
  });
});

describe('A7: page history', () => {
  it('clears the result and the phrase synchronously when the page is hidden for navigation', async () => {
    fakeServer();
    const { user } = renderPage();
    await showResult(user);
    fireEvent(window, new Event('pagehide'));
    // No settle: the DOM must already be clear before the page can be frozen.
    expectNoResult();
    expect(box().value).toBe('');
  });
});

describe('A7: citation and excerpt integrity', () => {
  it('refuses a supported claim whose text is not in the cited excerpt', async () => {
    const world = fakeServer();
    world.claimText = 'A forged claim that the passage never states.';
    const { user } = renderPage();
    await search(user);
    expect(await screen.findByRole('alert')).toHaveTextContent(/legal retrieval is unavailable/i);
    expect(screen.queryByText(/forged claim/)).not.toBeInTheDocument();
    expect(screen.queryByText('Verified synthetic claim:')).not.toBeInTheDocument();
  });
});
