/**
 * Owner refinement 4 (2026-12-07): in the text guide too, Myra asks about steps
 * done outside the app and marks one only on the person's answer.
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AssistantPanel from './AssistantPanel';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import { en } from '../i18n/messages/en';
import { announceSessionChange } from '../session/sessionSignal';

let done: string[];
let signedIn: boolean;
let writes: unknown[];

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'X-PSC-Session-Ref': 'session-a' },
  });

beforeEach(() => {
  resetLanguageForTests();
  done = [];
  signedIn = true;
  writes = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    if (!signedIn) return reply(401, {});
    if (url === '/api/auth/csrf') return reply(200, { csrfToken: 'token-1' });
    if (init.method === 'PUT') writes.push(JSON.parse(String(init.body)) as unknown);
    return reply(200, { done, notDone: [], activity: [] });
  });
});
afterEach(() => {
  setLanguage('en');
  resetLanguageForTests();
  vi.unstubAllGlobals();
});

async function ask(words: string, label = /type a question/i, send = 'Send') {
  await userEvent.type(screen.getByRole('textbox', { name: label }), words);
  await userEvent.click(screen.getByRole('button', { name: send }));
}
const yes = () => screen.findByRole('button', { name: 'Yes, mark it done' });

describe('the text guide and steps done outside the app', () => {
  it('asks about what the person says they did, and records only on yes', async () => {
    render(<AssistantPanel />);

    await ask('I sent my reply');

    expect(await screen.findByText(/Send your reply, if you decide to/)).toBeInTheDocument();
    expect(writes).toEqual([]);
    await userEvent.click(await yes());

    expect(await screen.findByText(en.live.outsideSaved)).toBeInTheDocument();
    expect(writes).toEqual([{ stepId: 'send-reply', done: true }]);
  });

  it('records nothing on "Not yet"', async () => {
    render(<AssistantPanel />);
    await ask('I sent my reply');
    await yes();

    await userEvent.click(screen.getByRole('button', { name: 'Not yet' }));

    expect(screen.queryByRole('button', { name: 'Yes, mark it done' })).not.toBeInTheDocument();
    expect(writes).toEqual([]);
  });

  it('asks about the first outside step still open when invited to check', async () => {
    done = ['send-reply'];
    render(<AssistantPanel />);

    await userEvent.click(screen.getByRole('button', { name: 'Check on steps outside the app' }));

    expect(await screen.findByText(/Ask a qualified person about your situation/)).toBeInTheDocument();
    await yes();
    expect(writes).toEqual([]);
  });

  it('says so when every outside step is already marked', async () => {
    done = ['send-reply', 'qualified-help'];
    render(<AssistantPanel />);

    await userEvent.click(screen.getByRole('button', { name: 'Check on steps outside the app' }));

    expect(await screen.findByText(/Nothing outside the app is waiting/)).toBeInTheDocument();
  });

  it('says to sign in rather than asking', async () => {
    signedIn = false;
    render(<AssistantPanel />);

    await ask('I sent my reply');

    expect(await screen.findByText(en.live.outsideSignedOut)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Yes, mark it done' })).not.toBeInTheDocument();
  });

  it('drops the question when the sign-in changes', async () => {
    render(<AssistantPanel />);
    await ask('I sent my reply');
    await yes();

    act(() => announceSessionChange());

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Yes, mark it done' })).not.toBeInTheDocument());
  });

  it('asks in Spanish', async () => {
    setLanguage('es');
    render(<AssistantPanel />);

    await ask('Ya envié mi respuesta', /escriba una pregunta/i, 'Enviar');

    expect(await screen.findByRole('button', { name: 'Sí, marcarlo como hecho' })).toBeInTheDocument();
    expect(screen.getByText(/Envíe su respuesta, si decide hacerlo/)).toBeInTheDocument();
  });
});

describe('the text guide and requests for legal help', () => {
  it('shows checked links instead of a scripted answer', async () => {
    render(<AssistantPanel />);

    await ask('Where can I get free legal help?');

    expect(await screen.findByRole('heading', { name: 'Places that may help' })).toBeInTheDocument();
    expect(screen.getByRole('log')).toHaveTextContent('Here are places that may help. I have listed them below.');
    expect(screen.getByRole('log')).not.toHaveTextContent('Many offer free first conversations');
  });

  it('does the same in Spanish', async () => {
    setLanguage('es');
    render(<AssistantPanel />);

    await ask('Necesito un abogado', /escriba una pregunta/i, 'Enviar');

    expect(await screen.findByRole('heading', { name: 'Lugares que podrían ayudar' })).toBeInTheDocument();
  });
});
