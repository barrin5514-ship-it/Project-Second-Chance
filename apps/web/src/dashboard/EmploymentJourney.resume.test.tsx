import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EmploymentJourney from './EmploymentJourney';
import { createSyntheticExtractionClient } from './extractionClient';

const IDS = ['get-started', 'review-documents', 'build-plan', 'address-records', 'next-steps'] as const;

const server = {
  signedIn: true,
  resume: null as number | null,
  states: {} as Record<string, string>,
  writes: [] as unknown[],
};

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'X-PSC-Session-Ref': 'session-a' },
  });
}

const snapshot = () => ({
  progress: {
    steps: IDS.map((stepId) => ({ stepId, state: server.states[stepId] ?? 'not-started' })),
    resume: server.resume === null ? null : { walkthrough: 'employment-notice', step: server.resume, documentId: 'fictional-notice-001' },
  },
});

async function fakeFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = String(input);
  if (!server.signedIn) return reply(401, { error: 'unauthenticated' });
  if (url === '/api/auth/csrf') return reply(200, { csrfToken: 'token' });
  if (url === '/api/drafts/employment-notice') return reply(200, { draft: null });
  if ((init.method ?? 'GET') === 'GET') return reply(200, snapshot());
  const body = JSON.parse(String(init.body)) as { stepId?: string; state?: string; resume?: { step: number } };
  server.writes.push(body);
  if (body.resume !== undefined) server.resume = body.resume.step;
  if (body.stepId !== undefined) server.states[body.stepId] = body.state!;
  return reply(200, snapshot());
}

describe('employment walkthrough save and resume', () => {
  beforeEach(() => {
    server.signedIn = true;
    server.resume = null;
    server.states = {};
    server.writes = [];
    vi.stubGlobal('fetch', vi.fn(fakeFetch));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('remembers the step reached and marks document review as in progress, never done', async () => {
    render(<EmploymentJourney client={createSyntheticExtractionClient()} />);

    await userEvent.click(screen.getByRole('button', { name: /use the fictional sample notice/i }));
    await screen.findByRole('heading', { name: /step 3 of 5/i });
    await userEvent.click(screen.getByRole('button', { name: /continue to check and correct/i }));

    await waitFor(() => expect(server.resume).toBe(4));
    await waitFor(() => expect(server.states['review-documents']).toBe('in-progress'));
    expect(Object.values(server.states)).not.toContain('completed');
  });

  it('offers to continue where the account stopped', async () => {
    server.resume = 4;
    render(<EmploymentJourney client={createSyntheticExtractionClient()} />);

    await userEvent.click(await screen.findByRole('button', { name: /continue where you stopped/i }));

    expect(await screen.findByRole('heading', { name: /step 4 of 5/i })).toBeInTheDocument();
  });

  it('does not overwrite the saved place just by opening the page', async () => {
    server.resume = 5;
    render(<EmploymentJourney client={createSyntheticExtractionClient()} />);

    await screen.findByRole('button', { name: /continue where you stopped/i });

    expect(server.writes).toEqual([]);
    expect(server.resume).toBe(5);
  });

  it('leaves a finished review step as done', async () => {
    server.states = { 'review-documents': 'completed' };
    render(<EmploymentJourney client={createSyntheticExtractionClient()} />);

    await userEvent.click(screen.getByRole('button', { name: /use the fictional sample notice/i }));
    await screen.findByRole('heading', { name: /step 3 of 5/i });

    await waitFor(() => expect(server.resume).toBe(3));
    expect(server.states['review-documents']).toBe('completed');
  });

  it('offers and saves nothing when signed out', async () => {
    server.signedIn = false;
    render(<EmploymentJourney client={createSyntheticExtractionClient()} />);

    await userEvent.click(screen.getByRole('button', { name: /use the fictional sample notice/i }));
    await screen.findByRole('heading', { name: /step 3 of 5/i });

    expect(screen.queryByRole('button', { name: /continue where you stopped/i })).not.toBeInTheDocument();
    expect(server.writes).toEqual([]);
  });
});
