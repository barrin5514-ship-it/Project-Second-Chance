/**
 * Action plan ticks saved to the signed-in account. The server is a fetch double
 * following docs/process (plan progress contract).
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ActionPlan from './ActionPlan';
import { createSyntheticScenarioClient } from './extractionClient';
import { announceSessionChange } from '../session/sessionSignal';

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

let calls: Call[];
let account: { session: string; done: string[] } | null;
let failWrites: boolean;

const reply = (status: number, body: unknown, session?: string) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...(session ? { 'X-PSC-Session-Ref': session } : {}) },
  });

beforeEach(() => {
  calls = [];
  account = { session: 'session-a', done: ['keep-original'] };
  failWrites = false;
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const body = typeof init.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
    calls.push({ url, method, headers: (init.headers ?? {}) as Record<string, string>, body });
    if (account === null) return reply(401, { error: 'unauthenticated' });
    if (url === '/api/auth/csrf') return reply(200, { csrfToken: 'token-1' });
    if (method === 'GET') return reply(200, { done: account.done }, account.session);
    if (failWrites) return reply(500, { error: 'x' });
    const change = body as { stepId: string; done: boolean };
    account.done = change.done
      ? [...account.done, change.stepId]
      : account.done.filter((id) => id !== change.stepId);
    return reply(200, { done: account.done }, account.session);
  });
});

afterEach(() => vi.unstubAllGlobals());

function renderPlan() {
  return render(
    <ActionPlan client={createSyntheticScenarioClient('sample')} hrefFor={() => '#'} onNavigate={() => undefined} />,
  );
}

const keep = () => screen.findByRole('checkbox', { name: /Keep the original notice/ });
const writes = () => calls.filter((call) => call.method === 'PUT');

describe('action plan ticks saved to the account', () => {
  it('shows the ticks the account holds and says they are saved', async () => {
    renderPlan();

    const box = await keep();
    await waitFor(() => expect(box).toBeChecked());
    expect(screen.getByText('Ticks are saved to your account.')).toBeInTheDocument();
  });

  it('saves a tick and its removal, naming the sign-in that read the plan', async () => {
    renderPlan();
    const box = await keep();
    await waitFor(() => expect(box).toBeChecked());

    fireEvent.click(box);

    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({
      url: '/api/progress/plan/sample',
      body: { stepId: 'keep-original', done: false },
      headers: { 'x-csrf-token': 'token-1', 'X-PSC-Session-Ref': 'session-a' },
    });
    expect(box).not.toBeChecked();
  });

  it('keeps ticks on the screen only when signed out, and says so', async () => {
    account = null;
    renderPlan();
    const box = await keep();
    expect(await screen.findByText(/Sign in to keep your ticks/)).toBeInTheDocument();

    fireEvent.click(box);

    expect(box).toBeChecked();
    expect(writes()).toHaveLength(0);
  });

  it('says when a tick could not be saved, without claiming it was', async () => {
    failWrites = true;
    renderPlan();
    const box = await keep();
    await waitFor(() => expect(box).toBeChecked());

    fireEvent.click(box);

    expect(await screen.findByText(/could not be saved/)).toBeInTheDocument();
    expect(screen.queryByText('Ticks are saved to your account.')).not.toBeInTheDocument();
  });

  it('drops one account’s ticks when the sign-in changes', async () => {
    renderPlan();
    const box = await keep();
    await waitFor(() => expect(box).toBeChecked());

    account = { session: 'session-b', done: [] };
    act(() => announceSessionChange());

    await waitFor(() => expect(screen.getByRole('checkbox', { name: /Keep the original notice/ })).not.toBeChecked());
  });

  it('does not save ticks made in the other preview state', async () => {
    renderPlan();
    await keep();
    fireEvent.click(screen.getByRole('radio', { name: 'No readable text' }));
    const box = await screen.findByRole('checkbox', { name: /Read the notice yourself/ });

    fireEvent.click(box);

    expect(box).toBeChecked();
    expect(writes()).toHaveLength(0);
  });
});
