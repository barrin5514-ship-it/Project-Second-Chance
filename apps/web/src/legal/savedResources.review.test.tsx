/** Negative paths raised by the BMAD blind review of the saved-resources screen. */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import OfficialSources from './OfficialSources';
import SavedResources from './SavedResources';
import LegalSupportCenter from '../dashboard/LegalSupportCenter';
import PrivacyControls from '../dashboard/PrivacyControls';
import type { OfficialResponse } from './officialClient';
import { resetLanguageForTests } from '../i18n/languageStore';

const resource = (sourceId: string, title: string) => ({
  sourceId,
  authority: title,
  title,
  officialUrl: `https://${sourceId}.georgia.gov/`,
  jurisdiction: 'GA',
  scenarios: [],
  savedAt: '2026-12-07T10:00:00.000Z',
  origin: 'authoritative',
  synthetic: false,
});
const LABOR = resource('off-ga-dol', 'Georgia Department of Labor');
const COURTS = resource('off-ga-courts', 'Georgia Courts');

const json = (status: number, body: unknown) =>
  new Response(body === null ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** One mutable account, plus the ability to hold or refuse writes. */
function server(initial: object[] = []) {
  const state = {
    rows: initial,
    status: 200,
    writeStatus: null as number | null,
    held: new Map<string, () => void>(),
    holdWrites: false,
    signals: [] as boolean[],
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = String(input);
      const method = init.method ?? 'GET';
      state.signals.push(init.signal instanceof AbortSignal);
      if (url === '/api/auth/csrf') return json(200, { csrfToken: 'csrf-1' });
      if (method === 'GET') {
        if (state.status !== 200) return json(state.status, { error: 'x' });
        return json(200, { resources: state.rows, count: state.rows.length });
      }
      const id = method === 'POST' ? (JSON.parse(String(init.body)) as { sourceId: string }).sourceId : url.split('/').pop()!;
      if (state.holdWrites) await new Promise<void>((resolve) => state.held.set(id, resolve));
      if (state.writeStatus !== null) return json(state.writeStatus, { error: 'x' });
      if (method === 'DELETE') return json(204, null);
      return json(201, { resource: id === LABOR.sourceId ? LABOR : COURTS, created: true });
    }),
  );
  return state;
}

const match = (item: ReturnType<typeof resource>) => ({
  citationId: `c-${item.sourceId}`,
  sourceId: item.sourceId,
  authority: item.authority,
  title: item.title,
  officialUrl: item.officialUrl,
  jurisdiction: 'GA' as const,
  scenarios: [],
  summary: 'Official pages.',
  limitations: 'Not legal advice.',
  reviewedAt: '2026-12-06T00:00:00.000Z',
  origin: 'authoritative' as const,
  synthetic: false as const,
});
const RESULTS: OfficialResponse = {
  status: 'ok',
  reason: null,
  language: 'en',
  syntheticOnly: false,
  origin: 'authoritative',
  disclaimer: 'Not legal advice.',
  matches: [match(LABOR), match(COURTS)],
};

beforeEach(() => resetLanguageForTests());
afterEach(() => vi.unstubAllGlobals());

describe('the list follows the session', () => {
  it('drops the list when the page regains focus after the session ended', async () => {
    const state = server([LABOR]);
    render(<SavedResources />);
    await screen.findByRole('listitem');
    state.status = 401;
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(screen.queryByRole('listitem')).not.toBeInTheDocument());
    expect(screen.getByRole('link', { name: /sign in/i })).toBeInTheDocument();
  });

  it('empties itself before the page is put in the back/forward cache', async () => {
    server([LABOR]);
    render(<SavedResources />);
    await screen.findByRole('listitem');
    window.dispatchEvent(new Event('pagehide'));
    await waitFor(() => expect(screen.queryByRole('listitem')).not.toBeInTheDocument());
  });

  it('clears the list when a removal finds the session gone', async () => {
    const state = server([LABOR]);
    const user = userEvent.setup();
    render(<SavedResources />);
    await screen.findByRole('listitem');
    state.writeStatus = 401;
    await user.click(screen.getByRole('button', { name: /remove georgia/i }));
    expect(await screen.findByRole('link', { name: /sign in/i })).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });

  it('shows nothing from a payload that is not an official https page', async () => {
    server([{ ...LABOR, officialUrl: 'http://insecure.example/' }]);
    render(<SavedResources />);
    expect(await screen.findByText(/unavailable right now/i)).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });

  it('can retry after the list could not be loaded, without interrupting the page', async () => {
    const state = server([LABOR]);
    state.status = 503;
    const user = userEvent.setup();
    render(<SavedResources />);
    await screen.findByText(/unavailable right now/i);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    state.status = 200;
    await user.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByRole('listitem')).toBeInTheDocument();
  });

  it('gives every request a time limit', async () => {
    const state = server([LABOR]);
    const user = userEvent.setup();
    render(<SavedResources />);
    await user.click(await screen.findByRole('button', { name: /remove georgia/i }));
    await screen.findByText(/nothing saved yet/i);
    expect(state.signals.length).toBeGreaterThanOrEqual(3);
    expect(state.signals.every(Boolean)).toBe(true);
  });
});

describe('feedback and keyboard use', () => {
  it('announces a removal and moves focus to the section heading', async () => {
    server([LABOR]);
    const user = userEvent.setup();
    render(<SavedResources />);
    await user.click(await screen.findByRole('button', { name: /remove georgia/i }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Saved resources' })).toHaveFocus());
    expect(screen.getByText('Removed from your saved resources.')).toBeInTheDocument();
  });

  it('names the place in words and says the link opens a new tab', async () => {
    server([LABOR]);
    render(<SavedResources />);
    const item = await screen.findByRole('listitem');
    expect(within(item).getByText(/\(Georgia\)/)).toBeInTheDocument();
    expect(within(item).getByRole('link')).toHaveAccessibleName(/opens in a new tab/i);
  });

  it('links an empty list to the page where saving happens', async () => {
    server();
    render(<SavedResources />);
    expect(await screen.findByRole('link', { name: 'Legal information research' })).toHaveAttribute('href', '/legal');
  });

  it('keeps each button busy until its own request finishes', async () => {
    const state = server();
    state.holdWrites = true;
    const user = userEvent.setup();
    render(<OfficialSources query="job" language="en" client={async () => RESULTS} />);
    await user.click(screen.getByRole('button', { name: /find official sources/i }));
    const labor = await screen.findByRole('button', { name: 'Save Georgia Department of Labor' });
    const courts = screen.getByRole('button', { name: 'Save Georgia Courts' });
    await user.click(labor);
    await user.click(courts);
    await waitFor(() => expect(state.held.size).toBe(2));
    state.held.get(COURTS.sourceId)!();
    await screen.findByRole('button', { name: 'Remove Georgia Courts' });
    expect(labor).toHaveAttribute('aria-disabled', 'true');
  });

  it('does not carry an earlier failure into a new search', async () => {
    const state = server();
    state.writeStatus = 503;
    const user = userEvent.setup();
    let release!: (value: OfficialResponse) => void;
    let searches = 0;
    const client = async () => {
      searches += 1;
      if (searches === 1) return RESULTS;
      return new Promise<OfficialResponse>((resolve) => {
        release = resolve;
      });
    };
    render(<OfficialSources query="job" language="en" client={client} />);
    await user.click(screen.getByRole('button', { name: /find official sources/i }));
    await user.click(await screen.findByRole('button', { name: 'Save Georgia Courts' }));
    await screen.findByRole('alert');
    await user.click(screen.getByRole('button', { name: /find official sources/i }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    release(RESULTS);
  });
});

describe('where it sits and what the privacy page says', () => {
  it('sits after the directories on the Legal Support page, so they are not filed under it', async () => {
    server();
    render(<LegalSupportCenter />);
    const saved = screen.getByRole('heading', { name: 'Saved resources' });
    const lastDirectory = screen.getByRole('heading', { name: /NLADA/ });
    expect(lastDirectory.compareDocumentPosition(saved) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await screen.findByText(/nothing saved yet/i);
  });

  it('tells people that saved resources are kept with the account', () => {
    render(<PrivacyControls />);
    expect(screen.getByText(/saved legal resources are stored with your account/i)).toBeInTheDocument();
  });
});
