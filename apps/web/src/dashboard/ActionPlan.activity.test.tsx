/**
 * Owner refinement (2026-12-07): steps the app can verify show as done; steps
 * done outside the app are only ever marked by the person.
 * Contract: docs/process/API-CONTRACT-PROGRESS-ACTIVITY-2026-12-07.md
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ActionPlan from './ActionPlan';
import { createSyntheticScenarioClient } from './extractionClient';
import { notePlanRecorded } from '../saveResume/currentPlan';

let writes: unknown[];
let plan: { done: string[]; notDone: string[]; activity: string[] };

const reply = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'X-PSC-Session-Ref': 'session-a' },
  });

beforeEach(() => {
  writes = [];
  // `send-reply` is deliberately listed: the screen must not believe it.
  plan = { done: [], notDone: [], activity: ['save-resource', 'send-reply', 'attend-court'] };
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    if (url === '/api/auth/csrf') return reply({ csrfToken: 'token-1' });
    if ((init.method ?? 'GET') === 'GET') return reply(plan);
    writes.push(JSON.parse(String(init.body)) as unknown);
    return reply(plan);
  });
});

afterEach(() => vi.unstubAllGlobals());

const renderPlan = () =>
  render(
    <ActionPlan client={createSyntheticScenarioClient('sample')} hrefFor={() => '#'} onNavigate={() => undefined} />,
  );

const box = (name: RegExp) => screen.findByRole('checkbox', { name });
const item = (control: HTMLElement) => control.closest('li') as HTMLElement;

describe('action plan progress from activity', () => {
  it('shows a verified step as done and says why', async () => {
    renderPlan();

    const saved = await box(/Save a resource/);
    await waitFor(() => expect(saved).toBeChecked());
    expect(within(item(saved)).getByText('Done from what you did in this app.')).toBeInTheDocument();
    expect(writes).toEqual([]);
  });

  it('never treats sending as done because a reply was prepared or activity says so', async () => {
    renderPlan();
    await waitFor(async () => expect(await box(/Save a resource/)).toBeChecked());

    expect(await box(/Send your reply/)).not.toBeChecked();
  });

  it('lets the person correct a verified step, and keeps their answer', async () => {
    renderPlan();
    const saved = await box(/Save a resource/);
    await waitFor(() => expect(saved).toBeChecked());

    fireEvent.click(saved);

    expect(saved).not.toBeChecked();
    expect(within(item(saved)).queryByText('Done from what you did in this app.')).not.toBeInTheDocument();
    await waitFor(() => expect(writes).toEqual([{ stepId: 'save-resource', done: false }]));
  });

  it('records an outside step only when the person marks it', async () => {
    renderPlan();
    await waitFor(async () => expect(await box(/Save a resource/)).toBeChecked());

    fireEvent.click(await box(/Send your reply/));

    await waitFor(() => expect(writes).toEqual([{ stepId: 'send-reply', done: true }]));
  });
});

describe('a step confirmed in conversation with Myra', () => {
  it('shows on the open plan at once, without writing anything again', async () => {
    renderPlan();
    await waitFor(async () => expect(await box(/Save a resource/)).toBeChecked());
    expect(await box(/Send your reply/)).not.toBeChecked();

    plan = { ...plan, done: ['send-reply'] };
    act(() => notePlanRecorded());

    await waitFor(async () => expect(await box(/Send your reply/)).toBeChecked());
    expect(writes).toEqual([]);
  });
});
