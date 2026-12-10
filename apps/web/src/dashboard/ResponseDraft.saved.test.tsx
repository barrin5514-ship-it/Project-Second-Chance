import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { announceSessionChange } from '../session/sessionSignal';
import { ResponseDraft } from './EmploymentJourney';
import type { FieldView } from './extractionTypes';

/** Follows docs/process/API-CONTRACT-SAVE-RESUME-2026-12-07.md and its review amendment. */
const DRAFT = '/api/drafts/employment-notice';

interface Stored {
  text: string;
  version: number;
  approved: boolean;
}

const server = {
  signedIn: true,
  down: false,
  sessionRef: 'session-a',
  draft: null as Stored | null,
  writes: [] as { method: string; url: string; body: unknown; sessionRef: string | null }[],
  /** While set, an approval request is not answered until it resolves. */
  holdApproval: null as Promise<void> | null,
  /** The approval is recorded but the answer never reaches the page. */
  loseApprovalReply: false,
  /** Requests that were told to survive the page being left. */
  keptAlive: [] as string[],
  /** While set, the saved draft is not returned until it resolves. */
  holdRead: null as Promise<void> | null,
  /** Advances on every withdrawal; an approval must name the current value. */
  revision: 100,
  /** An approval answer that the page never receives, as if it had been closed. */
  swallowApprovalReply: false,
};

function reply(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'X-PSC-Session-Ref': server.sessionRef },
  });
}

function payload(draft: Stored | null): unknown {
  if (draft === null) return { draft: null };
  return {
    draft: {
      text: draft.text,
      version: draft.version,
      updatedAt: '2026-12-07T18:00:00.000Z',
      approval: {
        approved: draft.approved,
        approvedAt: draft.approved ? '2026-12-07T18:00:00.000Z' : null,
        revision: server.revision,
      },
    },
  };
}

async function fakeFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = String(input);
  const method = init.method ?? 'GET';
  if (init.keepalive === true) server.keptAlive.push(method);
  if (server.down) return reply(503, { error: 'unavailable' });
  if (!server.signedIn) return reply(401, { error: 'unauthenticated' });
  if (url === '/api/auth/csrf') return reply(200, { csrfToken: 'token' });
  const headers = new Headers(init.headers);
  const body: unknown = typeof init.body === 'string' ? JSON.parse(init.body) : null;
  if (method !== 'GET') {
    server.writes.push({ method, url, body, sessionRef: headers.get('X-PSC-Session-Ref') });
    if (headers.get('X-PSC-Session-Ref') !== server.sessionRef) return reply(409, { error: 'account-changed' });
  }
  if (url === DRAFT && method === 'GET') {
    if (server.holdRead !== null) await server.holdRead;
    return reply(200, payload(server.draft));
  }
  if (url === DRAFT && method === 'PUT') {
    const { text, expectedVersion } = body as { text: string; expectedVersion: number | null };
    if (expectedVersion !== (server.draft?.version ?? null)) return reply(409, { error: 'conflict' });
    const unchanged = server.draft?.text === text;
    server.draft = { text, version: (server.draft?.version ?? 0) + 1, approved: unchanged && !!server.draft?.approved };
    return reply(200, payload(server.draft));
  }
  if (url === `${DRAFT}/approval` && server.draft !== null) {
    if (method === 'POST' && server.holdApproval !== null) await server.holdApproval;
    const approving = body as { version: number; revision: number };
    const stale = method === 'POST' && (approving.version !== server.draft.version || approving.revision !== server.revision);
    if (method === 'POST' && server.swallowApprovalReply) {
      if (!stale) server.draft = { ...server.draft, approved: true };
      return new Promise<Response>(() => {});
    }
    if (stale) return reply(409, { error: 'conflict' });
    if (method === 'DELETE') server.revision += 1;
    server.draft = { ...server.draft, approved: method === 'POST' };
    if (method === 'POST' && server.loseApprovalReply) throw new TypeError('network');
    return reply(200, payload(server.draft));
  }
  if (url === DRAFT && method === 'DELETE') {
    server.draft = null;
    return reply(204);
  }
  return reply(404, { error: 'not-found' });
}

const FIELDS: FieldView[] = [
  {
    id: 'field-1',
    key: 'organization-name',
    state: 'confirmed',
    originalValue: 'Example Widgets Co. (fictional)',
    correctedValue: null,
    source: { page: 1, excerpt: 'Example Widgets Co.' },
  } as FieldView,
];

/** The letter is written once the person says what they want from it. */
async function writeLetter() {
  await userEvent.click(screen.getByRole('radio', { name: 'Just let them know' }));
  await userEvent.click(screen.getByRole('button', { name: 'Write my draft' }));
}

const textbox = () => screen.getByRole('textbox', { name: /draft response/i });
const approval = () => screen.getByRole('checkbox', { name: /i have reviewed this draft/i });
const copyButton = () => screen.getByRole('button', { name: /copy draft/i });
const savedNote = () => screen.findByText(/saved to your account/i, undefined, { timeout: 4000 });

describe('response draft saved to the account', () => {
  const writeText = vi.fn(async () => undefined);

  beforeEach(() => {
    server.signedIn = true;
    server.down = false;
    server.sessionRef = 'session-a';
    server.draft = null;
    server.writes = [];
    server.holdApproval = null;
    server.loseApprovalReply = false;
    server.keptAlive = [];
    server.holdRead = null;
    server.revision = 100;
    server.swallowApprovalReply = false;
    writeText.mockClear();
    vi.stubGlobal('fetch', vi.fn(fakeFetch));
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('brings back the saved text and its approval after a reload', async () => {
    server.draft = { text: 'My saved fictional reply', version: 3, approved: true };
    render(<ResponseDraft fields={FIELDS} />);

    await waitFor(() => expect(textbox()).toHaveValue('My saved fictional reply'));
    expect(approval()).toBeChecked();
    expect(copyButton()).toBeEnabled();
    expect(server.writes).toEqual([]);
  });

  it('does not save the suggested draft just because it was shown', async () => {
    render(<ResponseDraft fields={FIELDS} />);

    expect(await screen.findByText(/not saved yet/i)).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(server.writes).toEqual([]);
  });

  it('saves edits by itself, bound to the version and sign-in it read', async () => {
    server.draft = { text: 'Start', version: 1, approved: false };
    render(<ResponseDraft fields={FIELDS} />);
    await waitFor(() => expect(textbox()).toHaveValue('Start'));

    await userEvent.type(textbox(), ' more');
    await savedNote();

    expect(server.draft?.text).toBe('Start more');
    expect(server.writes).toEqual([
      { method: 'PUT', url: DRAFT, body: { text: 'Start more', expectedVersion: 1 }, sessionRef: 'session-a' },
    ]);
  });

  it('saves the exact text before recording approval, and copies only that text', async () => {
    render(<ResponseDraft fields={FIELDS} />);
    await writeLetter();
    await screen.findByText(/not saved yet/i);

    await userEvent.click(approval());
    await waitFor(() => expect(copyButton()).toBeEnabled());

    expect(server.writes.map((write) => write.method)).toEqual(['PUT', 'POST']);
    expect(server.draft).toMatchObject({ version: 1, approved: true });
    await userEvent.click(copyButton());
    expect(writeText).toHaveBeenCalledWith(server.draft?.text);
    expect(await screen.findByText(/nothing was sent or filed/i)).toBeInTheDocument();
  });

  it('withdraws approval as soon as an approved draft is edited', async () => {
    server.draft = { text: 'Approved', version: 2, approved: true };
    render(<ResponseDraft fields={FIELDS} />);
    await waitFor(() => expect(approval()).toBeChecked());

    await userEvent.type(textbox(), '!');

    expect(approval()).not.toBeChecked();
    expect(copyButton()).toBeDisabled();
    await savedNote();
    expect(server.draft).toMatchObject({ text: 'Approved!', approved: false });
  });

  it('records on the server that approval was withdrawn', async () => {
    server.draft = { text: 'Approved', version: 2, approved: true };
    render(<ResponseDraft fields={FIELDS} />);
    await waitFor(() => expect(approval()).toBeChecked());

    await userEvent.click(approval());

    await waitFor(() => expect(server.draft?.approved).toBe(false));
    expect(copyButton()).toBeDisabled();
  });

  it('never brings a cleared draft back as approved', async () => {
    server.draft = { text: 'Approved', version: 2, approved: true };
    const first = render(<ResponseDraft fields={FIELDS} />);
    await waitFor(() => expect(approval()).toBeChecked());

    await userEvent.clear(textbox());
    // Leaving at once, before any autosave delay has passed.
    first.unmount();

    await waitFor(() => expect(server.draft?.approved).toBe(false));
    render(<ResponseDraft fields={FIELDS} />);
    await waitFor(() => expect(textbox()).toHaveValue('Approved'));
    expect(approval()).not.toBeChecked();
    expect(copyButton()).toBeDisabled();
  });

  it.each([
    ['clearing', () => userEvent.clear(textbox())],
    ['changing', () => userEvent.type(textbox(), ' more')],
  ])('withdraws an approval still being saved after %s the draft and leaving', async (_name, change) => {
    server.draft = { text: 'Waiting', version: 2, approved: false };
    let release = () => {};
    server.holdApproval = new Promise<void>((resolve) => (release = resolve));
    const first = render(<ResponseDraft fields={FIELDS} />);
    await waitFor(() => expect(textbox()).toHaveValue('Waiting'));
    await userEvent.click(approval());
    await waitFor(() => expect(server.writes.map((write) => write.method)).toEqual(['POST']));

    await change();
    first.unmount();
    release();

    await waitFor(() => expect(server.writes.map((write) => write.method)).toEqual(['POST', 'DELETE']));
    expect(server.draft?.approved).toBe(false);
  });

  /** Renders a saved, unapproved draft and ticks approval while the server holds its answer. */
  async function approveSlowly(): Promise<{ release: () => void; unmount: () => void }> {
    server.draft = { text: 'Waiting', version: 2, approved: false };
    let release = () => {};
    server.holdApproval = new Promise<void>((resolve) => (release = resolve));
    const view = render(<ResponseDraft fields={FIELDS} />);
    await waitFor(() => expect(textbox()).toHaveValue('Waiting'));
    await userEvent.click(approval());
    await waitFor(() => expect(server.writes.map((write) => write.method)).toEqual(['POST']));
    return { release, unmount: view.unmount };
  }

  it('does not keep an approval that was unticked before it was saved, even after leaving', async () => {
    const { release, unmount } = await approveSlowly();

    await userEvent.click(approval());
    unmount();
    release();

    await waitFor(() => expect(server.writes.map((write) => write.method)).toEqual(['POST', 'DELETE', 'DELETE']));
    expect(server.draft?.approved).toBe(false);
  });

  it('asks for approval again when the draft was cleared and brought back before it was saved', async () => {
    const { release } = await approveSlowly();

    await userEvent.clear(textbox());
    await userEvent.click(screen.getByRole('button', { name: /bring back saved text/i }));
    release();

    await waitFor(() => expect(server.writes.map((write) => write.method)).toEqual(['POST', 'DELETE', 'DELETE']));
    expect(server.draft?.approved).toBe(false);
    expect(approval()).not.toBeChecked();
    expect(copyButton()).toBeDisabled();
  });

  it('takes the approval back at once when unticked before the answer, in a way that outlives the page', async () => {
    const { release } = await approveSlowly();

    await userEvent.click(approval());

    // Sent while the approval is still unanswered: a reload now would not lose it.
    expect(server.writes.map((write) => write.method)).toEqual(['POST', 'DELETE']);
    expect(server.keptAlive).toEqual(['DELETE']);
    release();
    await waitFor(() => expect(server.writes.map((write) => write.method)).toEqual(['POST', 'DELETE', 'DELETE']));
    expect(server.draft?.approved).toBe(false);
  });

  it('does not leave an approval on the account when its answer is lost', async () => {
    server.draft = { text: 'Waiting', version: 2, approved: false };
    server.loseApprovalReply = true;
    render(<ResponseDraft fields={FIELDS} />);
    await waitFor(() => expect(textbox()).toHaveValue('Waiting'));

    await userEvent.click(approval());

    expect(await screen.findByText(/latest changes were not saved/i)).toBeInTheDocument();
    await waitFor(() => expect(server.draft?.approved).toBe(false));
    expect(approval()).not.toBeChecked();
  });

  /** Types into the suggested draft while the account has not answered yet. */
  async function typeBeforeTheAccountAnswers(): Promise<() => void> {
    let release = () => {};
    server.holdRead = new Promise<void>((resolve) => (release = resolve));
    render(<ResponseDraft fields={FIELDS} />);
    await userEvent.clear(textbox());
    await userEvent.type(textbox(), 'Typed early');
    return release;
  }

  it('saves words typed before the account answered', async () => {
    const release = await typeBeforeTheAccountAnswers();

    release();

    await savedNote();
    expect(server.draft?.text).toBe('Typed early');
  });

  it('asks before replacing a saved draft with words typed before it loaded', async () => {
    server.draft = { text: 'Written last week', version: 5, approved: true };
    const release = await typeBeforeTheAccountAnswers();

    release();

    expect(await screen.findByRole('button', { name: /use the saved version/i })).toBeInTheDocument();
    expect(textbox()).toHaveValue('Typed early');
    expect(approval()).not.toBeChecked();
    await userEvent.type(textbox(), '!');
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(server.draft?.text).toBe('Written last week');
  });

  it('stays unapproved when the withdrawal reaches the server before the approval does', async () => {
    server.swallowApprovalReply = true;
    const { release, unmount } = await approveSlowly();

    await userEvent.click(approval());
    await waitFor(() => expect(server.revision).toBe(101));
    release();
    await new Promise((resolve) => setTimeout(resolve, 20));
    unmount();

    expect(server.writes.find((write) => write.method === 'POST')?.body).toEqual({ version: 2, revision: 100 });
    expect(server.draft?.approved).toBe(false);
    render(<ResponseDraft fields={FIELDS} />);
    await waitFor(() => expect(textbox()).toHaveValue('Waiting'));
    expect(approval()).not.toBeChecked();
    expect(copyButton()).toBeDisabled();
  });

  it('shows no conflict when the server refuses an approval the person had already taken back', async () => {
    const { release } = await approveSlowly();

    await userEvent.click(approval());
    await waitFor(() => expect(server.revision).toBe(101));
    release();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(approval()).not.toBeChecked();
    // The next approval names the new revision and succeeds.
    server.holdApproval = null;
    await userEvent.click(approval());
    await waitFor(() => expect(copyButton()).toBeEnabled());
    expect(server.draft?.approved).toBe(true);
  });

  it("does not let one account's failed approval take back the next account's", async () => {
    server.draft = { text: 'Account A words', version: 2, approved: false };
    let failFirst: (reason: Error) => void = () => {};
    server.holdApproval = new Promise<void>((_resolve, reject) => {
      failFirst = reject;
    });
    render(<ResponseDraft fields={FIELDS} />);
    await waitFor(() => expect(textbox()).toHaveValue('Account A words'));
    await userEvent.click(approval());
    await waitFor(() => expect(server.writes.map((write) => write.method)).toEqual(['POST']));

    server.sessionRef = 'session-b';
    server.draft = { text: 'Account B words', version: 5, approved: false };
    let answerSecond: () => void = () => {};
    server.holdApproval = new Promise<void>((resolve) => {
      answerSecond = resolve;
    });
    announceSessionChange();
    await waitFor(() => expect(textbox()).toHaveValue('Account B words'));
    await userEvent.click(approval());
    await waitFor(() => expect(server.writes.map((write) => write.method)).toEqual(['POST', 'POST']));

    failFirst(new Error('network'));
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(server.writes.filter((write) => write.method === 'DELETE' && write.sessionRef === 'session-b')).toEqual([]);

    answerSecond();
    await waitFor(() => expect(copyButton()).toBeEnabled());
    expect(server.draft?.approved).toBe(true);
  });

  it('asks what to do with the saved text when the box is emptied', async () => {
    server.draft = { text: 'Keep or delete me', version: 2, approved: false };
    render(<ResponseDraft fields={FIELDS} />);
    await waitFor(() => expect(textbox()).toHaveValue('Keep or delete me'));

    await userEvent.clear(textbox());

    expect(screen.getByText(/your account still holds the earlier text/i)).toBeInTheDocument();
    expect(approval()).toBeDisabled();
    expect(server.draft?.text).toBe('Keep or delete me');
    await userEvent.click(screen.getByRole('button', { name: /bring back saved text/i }));
    expect(textbox()).toHaveValue('Keep or delete me');
    expect(approval()).not.toBeChecked();
    expect(screen.queryByText(/your account still holds the earlier text/i)).not.toBeInTheDocument();
  });

  it('deletes the earlier text only when the person chooses to', async () => {
    server.draft = { text: 'Delete me', version: 2, approved: false };
    render(<ResponseDraft fields={FIELDS} />);
    await waitFor(() => expect(textbox()).toHaveValue('Delete me'));
    await userEvent.clear(textbox());
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect(server.draft?.text).toBe('Delete me');

    await userEvent.click(screen.getByRole('button', { name: /delete saved draft/i }));

    await waitFor(() => expect(server.draft).toBeNull());
    // The box is left empty; the letter is only written when the person asks again.
    expect(textbox()).toHaveValue('');
  });

  it('does not approve words that replaced the reviewed ones under the same version', async () => {
    server.draft = { text: 'Words that were read', version: 1, approved: false };
    server.swallowApprovalReply = true; // Nothing may depend on hearing back.
    render(<ResponseDraft fields={FIELDS} />);
    await waitFor(() => expect(textbox()).toHaveValue('Words that were read'));
    // Deleted and written again elsewhere, which starts at version 1 again.
    server.draft = { text: 'Words nobody read here', version: 1, approved: false };

    await userEvent.click(approval());

    expect(await screen.findByRole('alert', undefined, { timeout: 4000 })).toHaveTextContent(/changed somewhere else/i);
    expect(server.writes.filter((write) => write.method === 'POST')).toEqual([]);
    expect(server.draft.approved).toBe(false);
    expect(approval()).not.toBeChecked();
    expect(copyButton()).toBeDisabled();
  });

  it('does not overwrite a draft that was changed somewhere else', async () => {
    server.draft = { text: 'Old', version: 1, approved: false };
    render(<ResponseDraft fields={FIELDS} />);
    await waitFor(() => expect(textbox()).toHaveValue('Old'));
    server.draft = { text: 'Newer from my phone', version: 2, approved: false };

    await userEvent.type(textbox(), ' mine');

    expect(await screen.findByRole('alert', undefined, { timeout: 4000 })).toHaveTextContent(/changed somewhere else/i);
    expect(server.draft.text).toBe('Newer from my phone');
    expect(textbox()).toHaveValue('Old mine');
    await userEvent.click(screen.getByRole('button', { name: /use the saved version/i }));
    expect(textbox()).toHaveValue('Newer from my phone');
  });

  it('forgets the text when another account takes over this browser', async () => {
    server.draft = { text: 'Private to the first account', version: 1, approved: false };
    render(<ResponseDraft fields={FIELDS} />);
    await waitFor(() => expect(textbox()).toHaveValue('Private to the first account'));
    server.sessionRef = 'session-b';
    server.draft = null;

    await userEvent.type(textbox(), ' secret');

    await waitFor(() => expect(textbox()).not.toHaveValue(expect.stringContaining('Private')), { timeout: 4000 });
    expect(server.draft).toBeNull();
  });

  it('reloads when another tab announces a sign-in change', async () => {
    server.draft = { text: 'First account text', version: 1, approved: false };
    render(<ResponseDraft fields={FIELDS} />);
    await waitFor(() => expect(textbox()).toHaveValue('First account text'));
    server.sessionRef = 'session-b';
    server.draft = { text: 'Second account text', version: 1, approved: false };

    announceSessionChange();

    await waitFor(() => expect(textbox()).toHaveValue('Second account text'), { timeout: 4000 });
  });

  it('still works signed out, and says nothing is being saved', async () => {
    server.signedIn = false;
    render(<ResponseDraft fields={FIELDS} />);
    await writeLetter();

    expect(await screen.findByRole('link', { name: /sign in/i })).toHaveAttribute('href', '/account');
    await userEvent.click(approval());
    expect(copyButton()).toBeEnabled();
    expect(server.writes).toEqual([]);
  });

  it('says so when saving is unavailable and keeps the local draft usable', async () => {
    server.down = true;
    render(<ResponseDraft fields={FIELDS} />);
    await writeLetter();

    expect(await screen.findByText(/saving is unavailable/i)).toBeInTheDocument();
    await userEvent.click(approval());
    expect(copyButton()).toBeEnabled();
  });

  it('deletes the saved draft when asked', async () => {
    server.draft = { text: 'Remove me', version: 4, approved: false };
    render(<ResponseDraft fields={FIELDS} />);
    await writeLetter();
    await waitFor(() => expect(textbox()).toHaveValue('Remove me'));

    await userEvent.click(screen.getByRole('button', { name: /delete saved draft/i }));

    await waitFor(() => expect(server.draft).toBeNull());
    // The box is left empty; the letter is only written when the person asks again.
    expect(textbox()).toHaveValue('');
  });
});
