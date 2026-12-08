/**
 * OD-4 saved legal resources on screen, against the server contract in
 * docs/process/API-CONTRACT-SAVED-RESOURCES-2026-12-06.md. The server is the
 * only store: nothing here may use browser storage.
 */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import OfficialSources from './OfficialSources';
import SavedResources from './SavedResources';
import type { OfficialResponse } from './officialClient';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import { announceSessionChange } from '../session/sessionSignal';

const GA_LABOR = {
  sourceId: 'off-ga-dol',
  authority: 'Georgia Department of Labor',
  title: 'Georgia Department of Labor',
  officialUrl: 'https://dol.georgia.gov/',
  jurisdiction: 'GA',
  scenarios: ['employment'],
  savedAt: '2026-12-07T10:00:00.000Z',
  origin: 'authoritative',
  synthetic: false,
};

interface Call {
  url: string;
  method: string;
  csrf: string | null;
  body: string | null;
}

function json(status: number, body: unknown): Response {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** A stand-in for the contract: one account's saved rows. */
function fakeServer(options: { signedIn?: boolean; saved?: (typeof GA_LABOR)[]; failWrites?: boolean } = {}) {
  const calls: Call[] = [];
  let rows = [...(options.saved ?? [])];
  const signedIn = options.signedIn ?? true;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = String(input);
      const method = init.method ?? 'GET';
      const headers = new Headers(init.headers);
      calls.push({ url, method, csrf: headers.get('x-csrf-token'), body: typeof init.body === 'string' ? init.body : null });
      if (url === '/api/auth/csrf') return json(200, { csrfToken: 'csrf-1' });
      if (!signedIn) return json(401, { error: 'unauthenticated' });
      if (url === '/api/resources/saved' && method === 'GET') return json(200, { resources: rows, count: rows.length });
      if (options.failWrites) return json(503, { error: 'unavailable' });
      if (url === '/api/resources/saved' && method === 'POST') {
        rows = [GA_LABOR];
        return json(201, { resource: GA_LABOR, created: true });
      }
      if (method === 'DELETE') {
        rows = [];
        return json(204, null);
      }
      return json(404, { error: 'not-found' });
    }),
  );
  return { calls };
}

const RESULTS: OfficialResponse = {
  status: 'ok',
  reason: null,
  language: 'en',
  syntheticOnly: false,
  origin: 'authoritative',
  disclaimer: 'Not legal advice.',
  matches: [
    {
      citationId: 'c1',
      sourceId: 'off-ga-dol',
      authority: 'Georgia Department of Labor',
      title: 'Georgia Department of Labor',
      officialUrl: 'https://dol.georgia.gov/',
      jurisdiction: 'GA',
      scenarios: ['employment'],
      summary: 'Official labor department pages.',
      limitations: 'Not legal advice.',
      reviewedAt: '2026-12-06T00:00:00.000Z',
      origin: 'authoritative',
      synthetic: false,
    },
  ],
};

beforeEach(() => resetLanguageForTests());
afterEach(() => {
  vi.unstubAllGlobals();
  resetLanguageForTests();
});

describe('Saved resources section', () => {
  it('lists what the account has saved, with the official link', async () => {
    fakeServer({ saved: [GA_LABOR] });
    render(<SavedResources />);
    const item = await screen.findByRole('listitem');
    expect(within(item).getByRole('link', { name: /georgia department of labor/i })).toHaveAttribute(
      'href',
      'https://dol.georgia.gov/',
    );
  });

  it('says how to save when nothing is saved yet', async () => {
    fakeServer();
    render(<SavedResources />);
    expect(await screen.findByText(/nothing saved yet/i)).toBeInTheDocument();
  });

  it('asks a signed-out visitor to sign in, and keeps nothing in the browser', async () => {
    fakeServer({ signedIn: false });
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    render(<SavedResources />);
    expect(await screen.findByRole('link', { name: /sign in/i })).toHaveAttribute('href', '/account');
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(setItem).not.toHaveBeenCalled();
    setItem.mockRestore();
  });

  it('removes a saved resource with the CSRF token', async () => {
    const { calls } = fakeServer({ saved: [GA_LABOR] });
    const user = userEvent.setup();
    render(<SavedResources />);
    await user.click(await screen.findByRole('button', { name: /remove georgia department of labor/i }));
    expect(await screen.findByText(/nothing saved yet/i)).toBeInTheDocument();
    expect(calls.find((call) => call.method === 'DELETE')).toMatchObject({
      url: '/api/resources/saved/off-ga-dol',
      csrf: 'csrf-1',
    });
  });

  it('keeps the entry and says so when removing fails', async () => {
    fakeServer({ saved: [GA_LABOR], failWrites: true });
    const user = userEvent.setup();
    render(<SavedResources />);
    await user.click(await screen.findByRole('button', { name: /remove georgia department of labor/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be updated/i);
    expect(screen.getByRole('listitem')).toBeInTheDocument();
  });

  it('is written in Spanish when Spanish is selected', async () => {
    fakeServer();
    setLanguage('es');
    render(<SavedResources />);
    expect(await screen.findByRole('heading', { name: 'Recursos guardados' })).toBeInTheDocument();
  });
});

describe('another account taking over the browser', () => {
  it('drops the earlier account’s list as soon as the session changes elsewhere', async () => {
    fakeServer({ saved: [GA_LABOR] });
    render(<SavedResources />);
    await screen.findByRole('listitem');
    fakeServer({ signedIn: false });
    announceSessionChange();
    await waitFor(() => expect(screen.queryByRole('listitem')).not.toBeInTheDocument());
  });
});

describe('Saving from an official-source result', () => {
  async function search(): Promise<ReturnType<typeof userEvent.setup>> {
    const user = userEvent.setup();
    render(<OfficialSources query="job notice" language="en" client={async () => RESULTS} />);
    await user.click(screen.getByRole('button', { name: /find official sources/i }));
    return user;
  }

  it('saves only the catalog id, and shows that it is saved', async () => {
    const { calls } = fakeServer();
    const user = await search();
    await user.click(await screen.findByRole('button', { name: /save georgia department of labor/i }));
    expect(await screen.findByRole('button', { name: /remove georgia department of labor/i })).toBeInTheDocument();
    expect(calls.find((call) => call.method === 'POST')).toMatchObject({
      url: '/api/resources/saved',
      csrf: 'csrf-1',
      body: JSON.stringify({ sourceId: 'off-ga-dol' }),
    });
  });

  it('shows an already saved result as saved', async () => {
    fakeServer({ saved: [GA_LABOR] });
    await search();
    expect(await screen.findByRole('button', { name: /remove georgia department of labor/i })).toBeInTheDocument();
  });

  it('offers no save control to a signed-out visitor', async () => {
    const { calls } = fakeServer({ signedIn: false });
    await search();
    await screen.findByRole('link', { name: /open official page/i });
    await waitFor(() => expect(calls.some((call) => call.url === '/api/resources/saved')).toBe(true));
    expect(screen.queryByRole('button', { name: /save georgia/i })).not.toBeInTheDocument();
  });

  it('does not claim it saved when the server refused', async () => {
    fakeServer({ failWrites: true });
    const user = await search();
    await user.click(await screen.findByRole('button', { name: /save georgia department of labor/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be updated/i);
    expect(screen.getByRole('button', { name: /save georgia department of labor/i })).toBeInTheDocument();
  });
});

describe('what each saved page is and is not', () => {
  const DESCRIBED = {
    ...GA_LABOR,
    summaryEn: 'Fictional-test summary of the page.',
    summaryEs: 'Resumen de prueba de la página.',
    limitationsEn: 'Fictional-test limit: not legal advice.',
    limitationsEs: 'Límite de prueba: no es asesoría legal.',
  };

  it('shows the summary and the limits in the selected language', async () => {
    fakeServer({ saved: [DESCRIBED] });
    render(<SavedResources />);

    expect(await screen.findByText(DESCRIBED.summaryEn)).toBeInTheDocument();
    expect(screen.getByText(DESCRIBED.limitationsEn, { exact: false })).toBeInTheDocument();
    expect(screen.queryByText(DESCRIBED.summaryEs)).not.toBeInTheDocument();

    act(() => setLanguage('es'));
    expect(screen.getByText(DESCRIBED.summaryEs)).toBeInTheDocument();
    expect(screen.getByText(DESCRIBED.limitationsEs, { exact: false })).toBeInTheDocument();
    act(() => {
      setLanguage('en');
      resetLanguageForTests();
    });
  });

  it('shows no invented description when the server sends none', async () => {
    fakeServer({ saved: [GA_LABOR] });
    render(<SavedResources />);

    await screen.findByRole('link', { name: /Georgia Department of Labor/ });
    expect(document.querySelector('.saved-resources-summary')).toBeNull();
    expect(screen.queryByText(/limits/i)).not.toBeInTheDocument();
  });
});

describe('a saved directory organisation in Spanish', () => {
  it('uses the Spanish name and the Spanish page where there is one', async () => {
    const DIRECTORY = {
      ...GA_LABOR,
      sourceId: 'dir-ftc',
      title: 'English page name',
      titleEs: 'Nombre de la página en español',
      officialUrl: 'https://example.test/en',
      officialUrlEs: 'https://example.test/es',
    };
    fakeServer({ saved: [DIRECTORY] });
    render(<SavedResources />);
    expect(await screen.findByRole('link', { name: /English page name/ })).toHaveAttribute('href', DIRECTORY.officialUrl);

    act(() => setLanguage('es'));
    expect(screen.getByRole('link', { name: /Nombre de la página en español/ })).toHaveAttribute('href', DIRECTORY.officialUrlEs);
    act(() => {
      setLanguage('en');
      resetLanguageForTests();
    });
  });
});

/** Review finding B-05: a saved custody page keeps the owner's warning. */
describe('a saved custody page', () => {
  const custody = (sourceId: string) => ({ ...GA_LABOR, sourceId, title: sourceId });

  it.each(['ref-ga-custody', 'ref-ne-families'])('%s says what to do if someone is being held', async (sourceId) => {
    fakeServer({ saved: [custody(sourceId)] });
    render(<SavedResources />);

    expect(
      await screen.findByText(/These pages are about custody of children\. If someone is being held by police or immigration/),
    ).toBeVisible();
    act(() => setLanguage('es'));
    expect(screen.getByText(/Si la policía o inmigración tiene detenida a una persona/)).toBeVisible();
  });

  it('is the only kind that does', async () => {
    fakeServer({ saved: [GA_LABOR] });
    render(<SavedResources />);

    expect(await screen.findByRole('link', { name: /Georgia Department of Labor/ })).toBeInTheDocument();
    expect(screen.queryByText(/custody of children/)).not.toBeInTheDocument();
  });
});
