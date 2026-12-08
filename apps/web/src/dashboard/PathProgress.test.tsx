import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import PathProgress from './PathProgress';
import { notePlanRecorded } from '../saveResume/currentPlan';

/** Follows docs/process/API-CONTRACT-SAVE-RESUME-2026-12-07.md and its review amendment. */
const IDS = ['get-started', 'review-documents', 'build-plan', 'address-records', 'next-steps'] as const;

const server = {
  signedIn: true,
  down: false,
  refuse: false,
  sessionRef: 'session-a',
  states: {} as Record<string, string>,
  sources: {} as Record<string, string>,
  writes: [] as { body: unknown; sessionRef: string | null }[],
};

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'X-PSC-Session-Ref': server.sessionRef },
  });
}

const snapshot = () => ({
  progress: {
    steps: IDS.map((stepId) => ({
      stepId,
      state: server.states[stepId] ?? 'not-started',
      source: server.sources[stepId] ?? null,
    })),
    resume: null,
  },
});

async function fakeFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = String(input);
  if (server.down) return reply(503, { error: 'unavailable' });
  if (!server.signedIn) return reply(401, { error: 'unauthenticated' });
  if (url === '/api/auth/csrf') return reply(200, { csrfToken: 'token' });
  if ((init.method ?? 'GET') === 'GET') return reply(200, snapshot());
  const body = JSON.parse(String(init.body)) as { stepId: string; state: string };
  server.writes.push({ body, sessionRef: new Headers(init.headers).get('X-PSC-Session-Ref') });
  if (server.refuse) return reply(503, { error: 'unavailable' });
  server.states[body.stepId] = body.state;
  return reply(200, snapshot());
}

const show = () => render(<PathProgress hrefFor={(view) => `/dashboard/${view}`} go={() => () => undefined} />);
const path = () => screen.getByRole('navigation', { name: 'Your path' });
const step = (name: string) => within(path()).getByRole('link', { name }).closest('li') as HTMLElement;
const NAMES = ['Get started', 'Review documents', 'Build your plan', 'Address records', 'Next steps'];

describe('dashboard path progress', () => {
  beforeEach(() => {
    resetLanguageForTests();
    server.signedIn = true;
    server.down = false;
    server.refuse = false;
    server.states = {};
    server.sources = {};
    server.writes = [];
    vi.stubGlobal('fetch', vi.fn(fakeFetch));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads the account again after Myra has marked a step', async () => {
    show();
    await waitFor(() => expect(step('Build your plan')).toHaveTextContent('Not started'));

    server.states['build-plan'] = 'completed';
    server.sources['build-plan'] = 'activity';
    act(() => notePlanRecorded());

    await waitFor(() => expect(step('Build your plan')).toHaveTextContent('Done from your activity'));
    expect(server.writes).toEqual([]);
  });

  it('does not let a late read undo a step the person has just marked', async () => {
    show();
    await waitFor(() => expect(step('Build your plan')).toHaveTextContent('Not started'));
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let asked = false;
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init: RequestInit = {}) => {
      if ((init.method ?? 'GET') !== 'GET' || String(input) === '/api/auth/csrf' || asked) return fakeFetch(input, init);
      asked = true;
      const old = await fakeFetch(input, init);
      await held;
      return old;
    });
    act(() => notePlanRecorded());
    await waitFor(() => expect(asked).toBe(true));

    await userEvent.click(within(path()).getByRole('button', { name: 'Mark done: Build your plan' }));
    await waitFor(() => expect(step('Build your plan')).toHaveTextContent('Done'));
    await act(async () => {
      release();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(step('Build your plan')).toHaveTextContent('Done');
  });

  it('says when a step is done because of what the person did in the app', async () => {
    server.states = { 'get-started': 'completed', 'review-documents': 'completed' };
    server.sources = { 'get-started': 'activity', 'review-documents': 'you' };
    show();

    await waitFor(() => expect(step('Get started')).toHaveTextContent('Done from your activity'));
    expect(step('Review documents')).toHaveTextContent('Done');
    expect(step('Review documents')).not.toHaveTextContent('from your activity');
  });

  it('shows the five approved steps in order with the states the account saved', async () => {
    server.states = { 'get-started': 'completed', 'review-documents': 'in-progress' };
    show();

    await waitFor(() => expect(step('Get started')).toHaveTextContent('Done'));
    const links = within(path()).getAllByRole('link');
    expect(links).toHaveLength(NAMES.length);
    links.forEach((link, index) => expect(link).toHaveAccessibleName(NAMES[index]!));
    expect(step('Review documents')).toHaveTextContent('In progress');
    expect(step('Build your plan')).toHaveTextContent('Not started');
    expect(step('Review documents')).toHaveAttribute('aria-current', 'step');
    expect(server.writes).toEqual([]);
  });

  it('marks a step done only when the user says so', async () => {
    show();
    await screen.findByRole('button', { name: 'Mark done: Build your plan' });

    await userEvent.click(screen.getByRole('link', { name: 'Build your plan' }));
    expect(server.writes).toEqual([]);

    await userEvent.click(screen.getByRole('button', { name: 'Mark done: Build your plan' }));

    await waitFor(() => expect(step('Build your plan')).toHaveTextContent('Done'));
    expect(server.writes).toEqual([
      { body: { stepId: 'build-plan', state: 'completed' }, sessionRef: 'session-a' },
    ]);
    expect(step('Get started')).toHaveTextContent('Not started');
  });

  it('lets a finished step be reopened', async () => {
    server.states = { 'build-plan': 'completed' };
    show();

    await userEvent.click(await screen.findByRole('button', { name: 'Undo: Build your plan' }));

    await waitFor(() => expect(server.states['build-plan']).toBe('not-started'));
  });

  it('keeps the old state and says so when a change cannot be saved', async () => {
    server.refuse = true;
    show();

    await userEvent.click(await screen.findByRole('button', { name: 'Mark done: Build your plan' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be saved/i);
    expect(step('Build your plan')).toHaveTextContent('Not started');
  });

  it('claims no progress and offers sign in when signed out', async () => {
    server.signedIn = false;
    show();

    expect(await screen.findByRole('link', { name: /sign in/i })).toHaveAttribute('href', '/account');
    expect(screen.queryByRole('button', { name: /mark/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/^done$/i)).not.toBeInTheDocument();
  });

  it('says progress is unavailable without inventing states', async () => {
    server.down = true;
    show();

    expect(await screen.findByText(/progress is unavailable/i)).toBeInTheDocument();
    expect(screen.queryByText(/not started/i)).not.toBeInTheDocument();
  });

  it('is written in Spanish when Spanish is chosen', async () => {
    setLanguage('es');
    show();

    expect(await screen.findByRole('button', { name: 'Marcar terminado: Crear su plan' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Su recorrido' })).toBeInTheDocument();
  });
});
