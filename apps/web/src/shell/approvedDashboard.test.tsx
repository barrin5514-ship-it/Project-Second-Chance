/**
 * The dashboard design the owner supplied on 2026-12-10: a welcome back, one
 * large Myra panel offering "Talk with Myra" and "Type a message", three
 * next-step cards beneath it, and a way back to the landing page.
 * Every control opens something the app already does; none starts a session.
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@anam-ai/js-sdk', () => ({ createClient: vi.fn(), AnamEvent: {} }));

import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import AppShell from './AppShell';

let urls: string[] = [];

beforeEach(() => {
  resetLanguageForTests();
  urls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      urls.push(String(input));
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }),
  );
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('min-width'),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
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
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

const companion = (): HTMLElement => {
  const host = document.querySelector<HTMLElement>('[data-myra-companion]');
  if (host === null) throw new Error('companion host missing');
  return host;
};

const minted = () => urls.filter((url) => url.endsWith('/api/anam/session-token')).length;

async function openDashboard(): Promise<void> {
  render(<AppShell />);
  // The route loads lazily behind a fallback with its own heading, so wait for the dashboard's.
  await screen.findByRole('heading', { level: 1, name: /^(Welcome|Le damos)/ }, { timeout: 10000 });
}

describe('approved dashboard layout', () => {
  it('welcomes the person back and says they can pick up where they left off', async () => {
    await openDashboard();
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.getByText('Let’s pick up where you left off.')).toBeInTheDocument();
  });

  it('introduces Myra on her panel with a talk button and a type button', async () => {
    await openDashboard();
    const host = companion();
    expect(within(host).getByText('Hi, I’m Myra.')).toBeInTheDocument();
    expect(within(host).getByRole('button', { name: 'Talk with Myra' })).toBeInTheDocument();
    expect(within(host).getByRole('button', { name: 'Type a message' })).toBeInTheDocument();
  });

  it('opens the video call choices from "Talk with Myra" without starting anything', async () => {
    window.localStorage.setItem('psc.myraCompanion.textOnly', '1');
    await openDashboard();
    const host = companion();
    await userEvent.setup().click(within(host).getByRole('button', { name: 'Talk with Myra' }));
    expect(host).toHaveAttribute('data-state', 'expanded');
    expect(within(host).getByRole('radio', { name: 'Video call' })).toBeChecked();
    expect(within(host).getByRole('checkbox', { name: /I agree to a live Anam avatar session/i })).not.toBeChecked();
    expect(within(host).getByRole('button', { name: 'Start live conversation' })).toBeDisabled();
    expect(minted()).toBe(0);
  });

  it('opens the written question box from "Type a message" and puts the cursor in it', async () => {
    await openDashboard();
    const host = companion();
    await userEvent.setup().click(within(host).getByRole('button', { name: 'Type a message' }));
    expect(host).toHaveAttribute('data-state', 'expanded');
    await waitFor(() => expect(host.querySelector('.assistant-chat input')).toHaveFocus());
    expect(minted()).toBe(0);
  });

  it('offers three next steps beneath Myra, leading to pages the app already has', async () => {
    await openDashboard();
    const section = screen.getByRole('region', { name: 'Your next steps' });
    const links = within(section).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/dashboard/review',
      '/dashboard/action-plan',
      '/dashboard/legal-support',
    ]);
    expect(links[0]).toHaveTextContent('Continue a document');
    expect(links[1]).toHaveTextContent('View your action plan');
    expect(links[2]).toHaveTextContent('Explore resources');
  });

  it('shows the same layout in Spanish', async () => {
    setLanguage('es');
    await openDashboard();
    expect(screen.getByRole('heading', { level: 1, name: 'Le damos la bienvenida de nuevo' })).toBeInTheDocument();
    const host = companion();
    expect(within(host).getByRole('button', { name: 'Hablar con Myra' })).toBeInTheDocument();
    expect(within(host).getByRole('button', { name: 'Escribir un mensaje' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Sus próximos pasos' })).toBeInTheDocument();
  });

  it('links the name in the header back to the landing page', async () => {
    await openDashboard();
    // The spoken name carries every visible word, so voice control can say what it sees.
    const home = screen.getByRole('link', { name: /^Project Second Chance Legal information ?, home page$/ });
    expect(home).toHaveAttribute('href', '/');
    expect(home.textContent).toBe('Project Second Chance Legal information, home page');
    await userEvent.setup().click(home);
    expect(
      await screen.findByRole('heading', { level: 1, name: /Navigate life/ }, { timeout: 5000 }),
    ).toBeInTheDocument();
  });
});
