/**
 * Phase 2 stage 2: adding the person's confirmed words to the response draft.
 * The page saves drafts by itself, so the result reports the page's own save
 * status and never claims more. Fictional text; the draft API is a fake fetch.
 */
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ResponseDraft } from '../../dashboard/EmploymentJourney';
import type { FieldView } from '../../dashboard/extractionTypes';
import { createAssistExecutor, type AssistExecutor } from './executor';
import { createHighlightController, type HighlightController } from './highlight';

const DRAFT = '/api/drafts/employment-notice';
const FIELDS = [
  {
    id: 'field-1',
    key: 'organization-name',
    state: 'confirmed',
    originalValue: 'Example Widgets Co. (fictional)',
    correctedValue: null,
    source: { page: 1, excerpt: 'Example Widgets Co.' },
  },
] as unknown as FieldView[];

const server = { signedIn: true, draft: null as { text: string; version: number } | null, puts: 0 };

const reply = (status: number, body?: unknown): Response =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'X-PSC-Session-Ref': 'session-a' },
  });
const payload = () =>
  server.draft === null
    ? { draft: null }
    : {
        draft: {
          text: server.draft.text,
          version: server.draft.version,
          updatedAt: '2026-12-09T10:00:00.000Z',
          approval: { approved: false, approvedAt: null, revision: 1 },
        },
      };

async function fakeFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = String(input);
  const method = init.method ?? 'GET';
  if (!server.signedIn) return reply(401, { error: 'unauthenticated' });
  if (url === '/api/auth/csrf') return reply(200, { csrfToken: 'token' });
  if (url === DRAFT && method === 'GET') return reply(200, payload());
  if (url === DRAFT && method === 'PUT') {
    const { text } = JSON.parse(String(init.body)) as { text: string };
    server.puts += 1;
    server.draft = { text, version: (server.draft?.version ?? 0) + 1 };
    return reply(200, payload());
  }
  return reply(404, { error: 'not-found' });
}

let highlight: HighlightController;
let executor: AssistExecutor;
const DRAFT_FIELD = 'employment.draft-response';
const box = () => screen.getByRole('textbox', { name: /draft response/i }) as HTMLTextAreaElement;
const status = () => document.querySelector('[data-myra-control="employment.draft-status"]')?.getAttribute('data-myra-state');

beforeEach(() => {
  server.signedIn = true;
  server.draft = null;
  server.puts = 0;
  vi.stubGlobal('fetch', vi.fn(fakeFetch));
  highlight = createHighlightController({ reducedMotion: () => true });
  executor = createAssistExecutor({
    doc: document,
    pathname: () => window.location.pathname,
    navigate: () => false,
    language: () => 'en',
    highlight,
    timeoutMs: 2500,
    pollMs: 10,
  });
  window.history.pushState(null, '', '/dashboard/employment-notice');
});
afterEach(() => {
  highlight.dispose();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('adding words to the response draft', () => {
  it('prepares a card with the exact words and outlines the draft box', async () => {
    render(<ResponseDraft fields={FIELDS} />);
    await screen.findByText(/not saved yet/i);
    const prepared = executor.prepare({ kind: 'propose-field', field: DRAFT_FIELD, text: ' I can start on Monday. ' }, true);
    expect(prepared).toEqual({ kind: 'card', card: { kind: 'propose-field', field: DRAFT_FIELD, text: 'I can start on Monday.', bind: expect.any(String) } });
    expect(box()).toHaveAttribute('data-myra-pointing');
  });

  it('appends the confirmed words, keeps what was there, and reports the saved status the page showed', async () => {
    // The box is no longer pre-filled, so there are saved words to keep.
    server.draft = { text: 'Hello,\n\n[Your name]', version: 1, approved: false };
    render(<ResponseDraft fields={FIELDS} />);
    await waitFor(() => expect(box().value).toContain('Hello,'));
    const before = box().value;

    const result = await executor.run(
      { kind: 'propose-field', field: DRAFT_FIELD, text: 'I can start on Monday.' },
      { granted: true, confirmed: true },
    );

    expect(result).toMatchObject({ status: 'done', action: 'propose_field_value', verifiedBy: 'field-value' });
    expect(box().value).toContain('I can start on Monday.');
    expect(box().value).toContain('Hello,');
    expect(box().value.length).toBeGreaterThan(before.length);
    expect(result.data).toEqual({ saveStatus: 'saved' });
    expect(status()).toBe('saved');
    expect(server.draft?.text).toContain('I can start on Monday.');
  });

  it('says the draft is not saved when nobody is signed in, and does not call it saved', async () => {
    server.signedIn = false;
    render(<ResponseDraft fields={FIELDS} />);
    await waitFor(() => expect(status()).toBe('signed-out'));

    const result = await executor.run(
      { kind: 'propose-field', field: DRAFT_FIELD, text: 'I can start on Monday.' },
      { granted: true, confirmed: true },
    );

    expect(result.status).toBe('done');
    expect(result.data).toEqual({ saveStatus: 'signed-out' });
    expect(result.detail).toMatch(/only say it is saved if that status is "saved"/i);
    expect(server.puts).toBe(0);
  });

  it('adds nothing until Confirm, and nothing without authorised assistance', async () => {
    render(<ResponseDraft fields={FIELDS} />);
    await screen.findByText(/not saved yet/i);
    const before = box().value;
    const request = { kind: 'propose-field', field: DRAFT_FIELD, text: 'Extra words.' } as const;
    expect((await executor.run(request, { granted: true, confirmed: false })).status).toBe('needs_confirmation');
    expect((await executor.run(request, { granted: false, confirmed: true })).status).toBe('rejected');
    expect(box().value).toBe(before);
  });

  it('fails, and says nothing was added, when the draft would grow past its limit', async () => {
    render(<ResponseDraft fields={FIELDS} />);
    await screen.findByText(/not saved yet/i);
    const before = box().value;
    const request = { kind: 'propose-field', field: DRAFT_FIELD, text: 'x'.repeat(4000) } as const;
    await executor.run(request, { granted: true, confirmed: true });
    const result = await executor.run(request, { granted: true, confirmed: true });
    expect(result.status).toBe('failed');
    expect(result.detail).toMatch(/could not confirm|nothing is confirmed/i);
    expect(box().value.length).toBeLessThanOrEqual(8000);
    expect(before.length).toBeLessThan(box().value.length);
  });

  it('fails when the draft box is not open', () => {
    document.body.innerHTML = '<main><h1>Document assistance</h1></main>';
    const prepared = executor.prepare({ kind: 'propose-field', field: DRAFT_FIELD, text: 'Words.' }, true);
    expect(prepared).toMatchObject({ kind: 'result', result: { status: 'failed' } });
    document.body.innerHTML = '';
  });
});
