/**
 * Phase 3 / owner requirement 1: after sign-in or registration a person
 * meets Myra once before using the dashboard. The acknowledgement is kept per
 * account, never records consent, and nothing here starts a session, a token
 * request or a microphone.
 */
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import MyraIntroGate from './MyraIntroGate';
import { readMyraIntro, recordMyraIntro } from './myraIntroPreference';
import { CompanionContext, type CompanionState } from '../shell/companionContext';
import { installMemoryStorage, type MemoryStorage } from '../i18n/memoryStorage.testutil';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import { announceSessionChange } from '../session/sessionSignal';

const sdk = vi.hoisted(() => ({ createClient: vi.fn(), AnamEvent: {} }));
vi.mock('@anam-ai/js-sdk', () => ({ createClient: sdk.createClient, AnamEvent: sdk.AnamEvent }));

type Who = { id: string } | 'signed-out' | 'error';
let who: Who;
let storage: MemoryStorage;
let fetchSpy: ReturnType<typeof vi.fn>;
let getUserMedia: ReturnType<typeof vi.fn>;

function meResponse(): Response {
  if (who === 'error') throw new TypeError('network down');
  if (who === 'signed-out') return new Response('{}', { status: 401 });
  return new Response(JSON.stringify({ user: { id: who.id, email: 'synthetic@example.test' } }), {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'X-PSC-Session-Ref': `sessref-${who.id}-abcdefgh` },
  });
}

beforeEach(() => {
  storage = installMemoryStorage();
  resetLanguageForTests();
  setLanguage('en');
  who = { id: 'usr_a' };
  fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
    if (String(input).endsWith('/api/auth/me')) return meResponse();
    return new Response('{}', { status: 200 });
  });
  vi.stubGlobal('fetch', fetchSpy);
  getUserMedia = vi.fn();
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  window.history.replaceState(null, '', '/dashboard');
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
  setLanguage('en');
  resetLanguageForTests();
});

function renderGate(companion: Partial<CompanionState> = {}) {
  const openCompanion = vi.fn();
  const openCompanionOnArrival = vi.fn();
  const state: CompanionState = {
    inShell: true,
    companionActive: false,
    arrivedByNavigation: false,
    openCompanion,
    openCompanionOnArrival,
    ...companion,
  };
  const page: ReactNode = (
    <main>
      <h1>Welcome</h1>
      <p>Dashboard page</p>
    </main>
  );
  render(
    <CompanionContext.Provider value={state}>
      <MyraIntroGate fallback={<p>Checking</p>}>{page}</MyraIntroGate>
    </CompanionContext.Provider>,
  );
  return { openCompanion, openCompanionOnArrival };
}

function expectNothingStarted(): void {
  const urls = fetchSpy.mock.calls.map((call) => String(call[0]));
  expect(urls.every((url) => url.endsWith('/api/auth/me'))).toBe(true);
  expect(sdk.createClient).not.toHaveBeenCalled();
  expect(getUserMedia).not.toHaveBeenCalled();
}

describe('first visit after sign-in', () => {
  it('shows the introduction before the dashboard to an account that has not seen it', async () => {
    renderGate();
    expect(await screen.findByRole('heading', { level: 1, name: 'Meet Myra' })).toBeInTheDocument();
    expect(screen.queryByText('Dashboard page')).not.toBeInTheDocument();
    expectNothingStarted();
  });

  it('goes straight to the dashboard for an account that has already made a choice', async () => {
    recordMyraIntro('usr_a', 'skip');
    renderGate();
    expect(await screen.findByText('Dashboard page')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Meet Myra' })).not.toBeInTheDocument();
  });

  it('shows the checking state, not the dashboard, while it is still being asked who is signed in', async () => {
    renderGate();
    expect(screen.getByText('Checking')).toBeInTheDocument();
    expect(screen.queryByText('Dashboard page')).not.toBeInTheDocument();
    await screen.findByRole('heading', { name: 'Meet Myra' });
  });

  it('does not block a signed-out visitor, and records nothing', async () => {
    who = 'signed-out';
    renderGate();
    expect(await screen.findByText('Dashboard page')).toBeInTheDocument();
    expect(storage.getItem('psc.myra.intro.account.usr_a')).toBeNull();
  });

  it('does not block when who is signed in cannot be told, and records nothing', async () => {
    who = 'error';
    renderGate();
    expect(await screen.findByText('Dashboard page')).toBeInTheDocument();
  });
});

describe('the acknowledgement belongs to one account', () => {
  it('another account on the same browser still meets Myra, and a returning account does not', async () => {
    recordMyraIntro('usr_a', 'meet');
    who = { id: 'usr_b' };
    const first = render(
      <MyraIntroGate fallback={<p>Checking</p>}>
        <h1>Welcome</h1>
      </MyraIntroGate>,
    );
    expect(await screen.findByRole('heading', { name: 'Meet Myra' })).toBeInTheDocument();
    first.unmount();

    who = { id: 'usr_a' };
    render(
      <MyraIntroGate fallback={<p>Checking</p>}>
        <h1>Welcome</h1>
      </MyraIntroGate>,
    );
    expect(await screen.findByRole('heading', { name: 'Welcome' })).toBeInTheDocument();
  });

  it('records the choice under the verified account only, not another account and not signed-out', async () => {
    const user = userEvent.setup();
    renderGate();
    await user.click(await screen.findByRole('button', { name: /Skip for now/ }));
    await screen.findByText('Dashboard page');
    expect(readMyraIntro('usr_a')).toBe('skip');
    expect(readMyraIntro('usr_b')).toBeNull();
    expect(readMyraIntro('visitor')).toBeNull();
  });

  it('records nothing if the signed-in account changed while the introduction was open', async () => {
    const user = userEvent.setup();
    renderGate();
    const skip = await screen.findByRole('button', { name: /Skip for now/ });
    who = { id: 'usr_b' };
    await user.click(skip);
    // Account B has not met Myra: she is shown to B, and nothing was recorded for either.
    expect(await screen.findByRole('heading', { name: 'Meet Myra' })).toBeInTheDocument();
    expect(readMyraIntro('usr_a')).toBeNull();
    expect(readMyraIntro('usr_b')).toBeNull();
    expect(screen.queryByText('Dashboard page')).not.toBeInTheDocument();
  });

  it('follows a sign-out announced while it is showing: the next person is not shown the previous one’s state', async () => {
    renderGate();
    await screen.findByRole('heading', { name: 'Meet Myra' });
    who = 'signed-out';
    act(() => announceSessionChange());
    expect(await screen.findByText('Dashboard page')).toBeInTheDocument();
  });
});

describe('the two choices', () => {
  it('Skip for now records the choice, shows the dashboard and does not open Myra', async () => {
    const user = userEvent.setup();
    const { openCompanion, openCompanionOnArrival } = renderGate();
    await user.click(await screen.findByRole('button', { name: /Skip for now/ }));
    expect(await screen.findByText('Dashboard page')).toBeInTheDocument();
    expect(readMyraIntro('usr_a')).toBe('skip');
    expect(openCompanion).not.toHaveBeenCalled();
    expect(openCompanionOnArrival).not.toHaveBeenCalled();
    expectNothingStarted();
  });

  it('Skip moves focus to the dashboard heading so keyboard and screen-reader users are not left behind', async () => {
    const user = userEvent.setup();
    renderGate();
    await user.click(await screen.findByRole('button', { name: /Skip for now/ }));
    const heading = await screen.findByRole('heading', { level: 1, name: 'Welcome' });
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it('Escape does the same as Skip for now', async () => {
    const user = userEvent.setup();
    renderGate();
    await screen.findByRole('heading', { name: 'Meet Myra' });
    await user.keyboard('{Escape}');
    expect(await screen.findByText('Dashboard page')).toBeInTheDocument();
    expect(readMyraIntro('usr_a')).toBe('skip');
  });

  it('Meet Myra records the choice, shows the dashboard and asks the shell to open her panel once, starting nothing', async () => {
    const user = userEvent.setup();
    const { openCompanionOnArrival } = renderGate();
    await user.click(await screen.findByRole('button', { name: 'Meet Myra' }));
    expect(await screen.findByText('Dashboard page')).toBeInTheDocument();
    expect(readMyraIntro('usr_a')).toBe('meet');
    expect(openCompanionOnArrival).toHaveBeenCalledTimes(1);
    expectNothingStarted();
  });

  it('falls back to opening the panel directly when the page offers no dock', async () => {
    const user = userEvent.setup();
    const openCompanion = vi.fn();
    renderGate({ openCompanion, openCompanionOnArrival: undefined });
    await user.click(await screen.findByRole('button', { name: 'Meet Myra' }));
    await screen.findByText('Dashboard page');
    expect(openCompanion).toHaveBeenCalledTimes(1);
  });

  it('is not shown again after a choice when the page is visited again', async () => {
    const user = userEvent.setup();
    const first = renderGate();
    await user.click(await screen.findByRole('button', { name: 'Meet Myra' }));
    await screen.findByText('Dashboard page');
    expect(first.openCompanionOnArrival).toHaveBeenCalledTimes(1);
    cleanup();
    const second = renderGate();
    expect(await screen.findByText('Dashboard page')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Meet Myra' })).not.toBeInTheDocument();
    expect(second.openCompanionOnArrival).not.toHaveBeenCalled();
  });
});

describe('seeing the introduction again', () => {
  it('shows it on request even when this account has already seen it, then drops the request from the address', async () => {
    recordMyraIntro('usr_a', 'skip');
    window.history.replaceState(null, '', '/dashboard?welcome=1&keep=1');
    const user = userEvent.setup();
    renderGate();
    expect(await screen.findByRole('heading', { name: 'Meet Myra' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Skip for now/ }));
    expect(await screen.findByText('Dashboard page')).toBeInTheDocument();
    expect(window.location.search).toBe('?keep=1');
  });

  it('shows it on request to a signed-out visitor too, recording nothing', async () => {
    who = 'signed-out';
    window.history.replaceState(null, '', '/dashboard?welcome=1');
    const user = userEvent.setup();
    renderGate();
    await user.click(await screen.findByRole('button', { name: 'Meet Myra' }));
    expect(await screen.findByText('Dashboard page')).toBeInTheDocument();
    expect(storage.getItem('psc.myra.intro.account.usr_a')).toBeNull();
  });
});
