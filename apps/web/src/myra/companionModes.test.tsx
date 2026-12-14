/** Myra's pre-call states (owner directives 2026-12-07 and 2026-12-13): standby and low-data. */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MyraCompanionHost from './MyraCompanionHost';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import { es } from '../i18n/messages/es';

const requests: string[] = [];

beforeEach(() => {
  resetLanguageForTests();
  requests.length = 0;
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
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      requests.push(String(input));
      return String(input) === '/api/auth/me'
        ? new Response(JSON.stringify({ user: { id: 'u_fictional' } }), {
            status: 200,
            headers: { 'X-PSC-Session-Ref': 'abcdefghijklmnop1234' },
          })
        : new Response('{}', { status: 401 });
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  setLanguage('en');
  resetLanguageForTests();
});

const open = () => userEvent.click(screen.getByRole('button', { name: 'Ask Myra' }));
const startButton = () => screen.queryByRole('button', { name: 'Start conversation' });
const openPrivacy = () => userEvent.click(screen.getByRole('button', { name: /Privacy and details/i }));
const lowDataCheckbox = () => screen.getByRole('checkbox', { name: /Use less data: no video/i });

describe('Myra companion states', () => {
  it('stands by without contacting the avatar service', async () => {
    render(<MyraCompanionHost />);
    await open();

    expect(requests.filter((url) => /\/api\/(anam|avatar)/.test(url))).toEqual([]);
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(startButton()).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Type instead' })).toBeInTheDocument();
  });

  it('offers the low-data choice inside Privacy and details, with the old text-only effect', async () => {
    render(<MyraCompanionHost />);
    await open();
    await openPrivacy();
    await userEvent.click(lowDataCheckbox());

    expect(startButton()).not.toBeInTheDocument();
    expect(screen.getByText(/myra answers in writing/i)).toBeVisible();
    expect(requests.filter((url) => /\/api\/(anam|avatar)/.test(url))).toEqual([]);
  });

  it('remembers the choice and can go back to video', async () => {
    const first = render(<MyraCompanionHost />);
    await open();
    await openPrivacy();
    await userEvent.click(lowDataCheckbox());
    first.unmount();

    render(<MyraCompanionHost />);
    await open();
    await openPrivacy();
    expect(lowDataCheckbox()).toBeChecked();
    expect(startButton()).not.toBeInTheDocument();

    await userEvent.click(lowDataCheckbox());
    expect(startButton()).toBeInTheDocument();
  });

  it('names the pre-call actions and Voice help in Spanish', async () => {
    setLanguage('es');
    render(<MyraCompanionHost />);
    await userEvent.click(screen.getByRole('button', { name: es.companion.ask }));

    expect(screen.getByRole('button', { name: es.live.start })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: es.live.typeInstead })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: new RegExp(es.companion.precallVoiceHelp, 'i') })).toBeInTheDocument();
  });
});

/** With low data chosen, her minimised tile still keeps its still picture. */
describe('low data and minimised', () => {
  it('shows no video stage in the card, but keeps her picture on the small tile', async () => {
    const user = userEvent.setup();
    render(<MyraCompanionHost />);
    await open();
    await openPrivacy();
    await user.click(lowDataCheckbox());

    // The card keeps a hidden video anchor for the SDK, never a drawn stage.
    expect(document.querySelector('.anam-live-stage')).not.toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Minimise Myra' }));

    expect(document.querySelector('.anam-live-stage')).toBeVisible();
  });
});
