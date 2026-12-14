/** Myra's three states (owner directive 2026-12-07): standby, live and low-data. */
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

describe('Myra companion states', () => {
  it('stands by without contacting the avatar service', async () => {
    render(<MyraCompanionHost />);
    await open();

    expect(requests.filter((url) => /\/api\/(anam|avatar)/.test(url))).toEqual([]);
    expect(screen.getByRole('radio', { name: 'Video call' })).toBeChecked();
    expect(startButton()).toBeInTheDocument();
  });

  it('offers a text-only mode that takes the video call away', async () => {
    render(<MyraCompanionHost />);
    await open();

    await userEvent.click(screen.getByRole('radio', { name: 'Text only (less data)' }));

    expect(startButton()).not.toBeInTheDocument();
    expect(screen.getByText(/myra answers in writing/i)).toBeVisible();
    expect(requests.filter((url) => /\/api\/(anam|avatar)/.test(url))).toEqual([]);
  });

  it('remembers the choice and can go back to video', async () => {
    const first = render(<MyraCompanionHost />);
    await open();
    await userEvent.click(screen.getByRole('radio', { name: 'Text only (less data)' }));
    first.unmount();

    render(<MyraCompanionHost />);
    await open();
    expect(screen.getByRole('radio', { name: 'Text only (less data)' })).toBeChecked();
    expect(startButton()).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'Video call' }));
    expect(startButton()).toBeInTheDocument();
  });

  it('names both modes in Spanish', async () => {
    setLanguage('es');
    render(<MyraCompanionHost />);
    await userEvent.click(screen.getByRole('button', { name: es.companion.ask }));

    expect(screen.getByRole('radio', { name: 'Videollamada' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Solo texto (menos datos)' })).toBeInTheDocument();
  });
});

/** With "Text only", her minimised tile keeps its still picture. */
describe('text only and minimised', () => {
  it('still shows her picture on the small tile, and no picture when open', async () => {
    render(<MyraCompanionHost />);
    await open();
    await userEvent.click(screen.getByRole('radio', { name: 'Text only (less data)' }));
    const stage = () => document.querySelector('.anam-live-stage');

    expect(stage()).not.toBeVisible();

    await userEvent.click(screen.getByRole('button', { name: 'Minimise Myra' }));

    expect(stage()).toBeVisible();
  });
});
