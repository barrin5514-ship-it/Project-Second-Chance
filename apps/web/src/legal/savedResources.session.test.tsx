/** Review finding 2026-12-07: writes must name the sign-in that read the list. */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SavedResources from './SavedResources';
import { resetLanguageForTests } from '../i18n/languageStore';

const row = (sourceId: string, title: string) => ({
  sourceId,
  authority: title,
  title,
  officialUrl: 'https://example.gov/',
  jurisdiction: 'GA',
  origin: 'authoritative',
  synthetic: false,
});

const server = {
  sessionRef: 'session-a',
  rows: [row('off-ga-dol', 'First account page')],
  writes: [] as (string | null)[],
};

function reply(status: number, body: unknown): Response {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'X-PSC-Session-Ref': server.sessionRef },
  });
}

async function fakeFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = String(input);
  const method = init.method ?? 'GET';
  if (url === '/api/auth/csrf') return reply(200, { csrfToken: 'token' });
  if (method === 'GET') return reply(200, { resources: server.rows });
  const sent = new Headers(init.headers).get('X-PSC-Session-Ref');
  server.writes.push(sent);
  if (sent !== server.sessionRef) return reply(409, { error: 'account-changed' });
  server.rows = [];
  return reply(204, null);
}

describe('saved resources stay with one sign-in', () => {
  beforeEach(() => {
    resetLanguageForTests();
    server.sessionRef = 'session-a';
    server.rows = [row('off-ga-dol', 'First account page')];
    server.writes = [];
    vi.stubGlobal('fetch', vi.fn(fakeFetch));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends the sign-in reference it read the list with', async () => {
    render(<SavedResources />);

    await userEvent.click(await screen.findByRole('button', { name: /remove first account page/i }));

    await waitFor(() => expect(server.writes).toEqual(['session-a']));
  });

  it('drops the old list when the account has changed underneath it', async () => {
    render(<SavedResources />);
    const remove = await screen.findByRole('button', { name: /remove first account page/i });
    server.sessionRef = 'session-b';
    server.rows = [row('off-ga-courts', 'Second account page')];

    await userEvent.click(remove);

    expect(await screen.findByRole('link', { name: /second account page/i })).toBeInTheDocument();
    expect(screen.queryByText('First account page')).not.toBeInTheDocument();
    expect(server.rows).toHaveLength(1);
  });
});
