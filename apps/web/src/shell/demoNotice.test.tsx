/**
 * Owner refinement (2026-12-07): one understated demonstration notice across the
 * whole app replaces repeated fictional / preview banners.
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import AppShell from './AppShell';

const NOTICE = 'Demonstration mode — all case information is fictional.';
const AVISO = 'Modo de demostración: toda la información de casos es ficticia.';

beforeEach(() => {
  resetLanguageForTests();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({}), { status: 401, headers: { 'Content-Type': 'application/json' } })),
  );
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
});

afterEach(() => {
  cleanup();
  setLanguage('en');
  resetLanguageForTests();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

/**
 * These pages are lazy-loaded routes. Under a loaded machine (Codex verification
 * of e9719bf, CPU ~70%) their first import took longer than Testing Library's
 * 1 s default, so the page was still "Loading page". The assertions are unchanged;
 * only the wait for the route to load is longer.
 */
const LAZY_PAGE = { timeout: 10_000 };

function open(path: string): void {
  window.history.replaceState(null, '', path);
  render(<AppShell />);
}

describe('one demonstration notice', () => {
  it.each(['/', '/account', '/legal', '/cases', '/myra', '/dashboard', '/dashboard/court-records'])(
    'is shown once on %s',
    (path) => {
      open(path);
      const notices = screen.getAllByText(NOTICE);
      expect(notices).toHaveLength(1);
      expect(notices[0]).toHaveAttribute('role', 'note');
    },
  );

  it('is shown in Spanish', () => {
    setLanguage('es');
    open('/dashboard');
    expect(screen.getAllByText(AVISO)).toHaveLength(1);
    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
  });
});

describe('plain names in place of demonstration labels', () => {
  it('calls the court page Court Records and keeps it clearly simulated', async () => {
    open('/dashboard/court-records');
    expect(await screen.findByRole('heading', { name: 'Court Records' }, LAZY_PAGE)).toBeInTheDocument();
    const main = screen.getByRole('main');
    expect(within(main).getByText(/Simulated search\. These are not live court records/)).toBeInTheDocument();
    expect(main).not.toHaveTextContent(/fictional court search|\(fictional demo\)/i);
  });

  it('names the action plan examples without preview jargon', async () => {
    open('/dashboard/action-plan');
    expect(await screen.findByRole('group', { name: 'Your Action Plan' }, LAZY_PAGE)).toBeInTheDocument();
    // Wait for the step itself: the introduction check adds one async step before the page draws.
    expect(await screen.findByText('Review your sample notice', {}, LAZY_PAGE)).toBeInTheDocument();
    expect(screen.getByRole('main')).not.toHaveTextContent(/fictional preview state|fictional sample notice/i);
  });

  it('keeps the upload limit in Document Assistance in one short line', async () => {
    open('/dashboard/employment-notice');
    // Wait for the drawn page, not the loading placeholder that is also a <main>.
    const main = (await screen.findByText(/Real documents cannot be added here/, {}, LAZY_PAGE)).closest('main')!;
    expect(within(main).getByText(/Real documents cannot be added here/)).toBeInTheDocument();
    expect(main).not.toHaveTextContent(/Fictional sample only|uses an invented notice/);
  });

  it('marks each sample case without repeating the long warning', async () => {
    open('/dashboard');
    expect(await screen.findByRole('heading', { name: 'Sample cases' }, LAZY_PAGE)).toBeInTheDocument();
    expect(screen.getByText('Sample record')).toBeInTheDocument();
    expect(screen.getByRole('main')).not.toHaveTextContent(/classroom testing|synthetic cases|preview progress/i);
  });
});
