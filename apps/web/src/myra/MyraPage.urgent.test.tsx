/**
 * Owner approval of 2026-12-08: the question box on the Myra page checks for
 * urgent words like the written guide does. Urgent words open urgent help, stop
 * a live call's microphone, and are sent nowhere.
 */
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MyraPage from './MyraPage';
import type { MyraClient } from './myraClient';
import type { MyraConversationClient } from './myraConversationClient';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import { en } from '../i18n/messages/en';
import { es } from '../i18n/messages/es';
import { subscribeUrgentHelp, subscribeWrittenConcern } from '../safety/urgentSignal';

let helpShown: (string | null)[] = [];
let micStopped: string[] = [];
let off: (() => void)[] = [];

beforeEach(() => {
  helpShown = [];
  micStopped = [];
  off = [subscribeUrgentHelp((c) => helpShown.push(c)), subscribeWrittenConcern((c) => micStopped.push(c))];
});
afterEach(() => {
  off.forEach((stop) => stop());
  act(() => {
    setLanguage('en');
    resetLanguageForTests();
  });
});

function setup() {
  const client: MyraClient = {
    getConsent: vi.fn(async () => false),
    grantConsent: vi.fn(async () => true),
    revokeConsent: vi.fn(async () => true),
    guidance: vi.fn(async () => null),
    sessionReference: vi.fn(async () => 'sessref-test'),
  };
  const converse = vi.fn(async () => null);
  const conversation: MyraConversationClient = { simulated: true, converse };
  render(
    <MyraPage
      account={{ me: async () => ({ id: 'usr_fictional', email: 'synthetic@example.test' }) }}
      cases={{ listCases: async () => [] }}
      client={client}
      conversation={conversation}
    />,
  );
  return { client, converse };
}

async function ask(words: string, label: RegExp = /your question/i, send: RegExp = /^send$/i) {
  await userEvent.type(screen.getByLabelText(label), words);
  await userEvent.click(screen.getByRole('button', { name: send }));
}

describe('urgent words in the Myra page question box', () => {
  it('open urgent help, stop a live call, and are not sent as a single question', async () => {
    const { client } = setup();
    await screen.findByText(/permission is off/i);

    await ask('My husband is strangling me');

    expect(client.guidance).not.toHaveBeenCalled();
    expect(helpShown).toEqual(['partner-abuse']);
    expect(micStopped).toEqual(['partner-abuse']);
    expect(screen.getByText(en.myraPage.urgent)).toBeInTheDocument();
    expect(screen.getByLabelText(/your question/i)).toHaveValue('');
  });

  it('are not sent in conversation mode either', async () => {
    const { client, converse } = setup();
    await screen.findByText(/permission is off/i);
    await userEvent.click(screen.getByRole('radio', { name: /conversation preview/i }));

    await ask('I am in danger');

    expect(converse).not.toHaveBeenCalled();
    expect(client.guidance).not.toHaveBeenCalled();
    expect(helpShown).toEqual(['danger']);
    expect(micStopped).toEqual(['danger']);
    expect(screen.getByText(en.myraPage.urgent)).toBeInTheDocument();
  });

  it('are recognised in Spanish and answered in Spanish', async () => {
    act(() => setLanguage('es'));
    const { client } = setup();
    const box = await screen.findByRole('textbox');

    await userEvent.type(box, 'Mi esposo me esta estrangulando');
    await userEvent.click(screen.getByRole('button', { name: es.myraPage.send }));

    expect(client.guidance).not.toHaveBeenCalled();
    expect(helpShown).toEqual(['partner-abuse']);
    expect(screen.getByText(es.myraPage.urgent)).toBeInTheDocument();
  });

  it('leave an ordinary question to be sent as before', async () => {
    const { client } = setup();
    await screen.findByText(/permission is off/i);

    await ask('What can I do next?');

    expect(client.guidance).toHaveBeenCalledTimes(1);
    expect(helpShown).toEqual([]);
    expect(micStopped).toEqual([]);
  });
});
