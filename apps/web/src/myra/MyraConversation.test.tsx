import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import MyraPage from './MyraPage';
import type { MyraClient } from './myraClient';
import type { MyraConversationClient, MyraConversationInput, MyraConversationReply } from './myraConversationClient';
import { createSimulatedConversationClient } from './myraConversationClient';
import type { PrivateCase } from '../cases/casesClient';

const CASE: PrivateCase = {
  id: 'case_AAAAAAAAAAAAAAAAAAAAAA',
  label: 'Synthetic Myra case',
  jurisdiction: 'Georgia',
  status: 'ready',
  createdAt: 1,
  updatedAt: 2,
};

function reply(text: string, extra: Partial<MyraConversationReply> = {}): MyraConversationReply {
  return {
    text,
    citations: [],
    uncertainty: [],
    fallback: false,
    providerId: 'local-simulated-mock',
    usedConfirmedEntries: 0,
    consentGranted: false,
    disclaimer: 'Simulated conversation preview.',
    synthetic: true,
    simulated: true,
    ...extra,
  };
}

function setup(conversation: MyraConversationClient, overrides: Partial<MyraClient> = {}) {
  const client: MyraClient = {
    getConsent: vi.fn(async () => false),
    grantConsent: vi.fn(async () => true),
    revokeConsent: vi.fn(async () => true),
    guidance: vi.fn(async () => null),
    sessionReference: vi.fn(async () => 'sessref-test'),
    ...overrides,
  };
  render(
    <MyraPage
      account={{ me: async () => ({ id: 'usr_fictional', email: 'synthetic@example.test' }) }}
      cases={{ listCases: async () => [CASE] }}
      client={client}
      conversation={conversation}
    />,
  );
  return client;
}

async function openConversation() {
  await screen.findByText(/permission is off/i);
  await userEvent.click(screen.getByRole('radio', { name: /conversation preview/i }));
}

async function ask(text: string) {
  await userEvent.type(screen.getByLabelText(/your question/i), text);
  await userEvent.click(screen.getByRole('button', { name: /^send$/i }));
}

describe('MyraPage simulated conversation mode', () => {
  it('keeps single-question guidance as the default and discloses the simulation when chosen', async () => {
    setup(createSimulatedConversationClient({ delayMs: 0 }));
    await screen.findByText(/permission is off/i);
    expect(screen.getByRole('radio', { name: /single question/i })).toBeChecked();
    expect(screen.queryByText(/simulated conversation preview/i)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: /conversation preview/i }));
    const note = screen.getByRole('note', { name: /simulated conversation/i });
    expect(note).toHaveTextContent(/pre-scripted/i);
    expect(note).toHaveTextContent(/no ai provider/i);
  });

  it('carries earlier turns into each follow-up request', async () => {
    const converse = vi.fn(async (input: MyraConversationInput) => reply(`Answer ${input.history.length / 2 + 1}`));
    const client = setup({ simulated: true, converse });
    await openConversation();
    await ask('What does this notice mean?');
    await screen.findByText('Answer 1');
    await ask('Can you say more?');
    await screen.findByText('Answer 2');
    expect(converse).toHaveBeenLastCalledWith({
      question: 'Can you say more?',
      jurisdiction: 'GA',
      history: [
        { role: 'user', content: 'What does this notice mean?' },
        { role: 'assistant', content: 'Answer 1' },
      ],
    });
    expect(client.guidance).not.toHaveBeenCalled();
  });

  it('bounds history to the last eight turns', async () => {
    const converse = vi.fn(async (input: MyraConversationInput) => reply(`Reply to ${input.question}`));
    setup({ simulated: true, converse });
    await openConversation();
    for (let turn = 1; turn <= 5; turn += 1) {
      await ask(`Question ${turn}`);
      await screen.findByText(`Reply to Question ${turn}`);
    }
    const last = converse.mock.calls.at(-1)![0];
    expect(last.history).toHaveLength(8);
    expect(last.history[0]).toEqual({ role: 'user', content: 'Question 1' });
  });

  it('shows an accessible loading state and blocks a second send while Myra replies', async () => {
    let release: ((value: MyraConversationReply) => void) | undefined;
    setup({
      simulated: true,
      converse: () => new Promise<MyraConversationReply>((resolve) => (release = resolve)),
    });
    await openConversation();
    await ask('Where can I find help?');
    expect(screen.getByRole('status', { name: /myra is replying/i })).toBeInTheDocument();
    expect(screen.getByRole('log', { name: /conversation with myra/i })).toHaveAttribute('aria-busy', 'true');
    await userEvent.type(screen.getByLabelText(/your question/i), 'Another question');
    expect(screen.getByRole('button', { name: /^send$/i })).toBeDisabled();
    release!(reply('Help is available.'));
    await screen.findByText('Help is available.');
    expect(screen.queryByRole('status', { name: /myra is replying/i })).not.toBeInTheDocument();
    expect(screen.getByRole('log', { name: /conversation with myra/i })).toHaveAttribute('aria-busy', 'false');
  });

  it('shows a safe error message and restores the unsent question when the simulation fails', async () => {
    setup({ simulated: true, converse: async () => null });
    await openConversation();
    await ask('Where can I find help?');
    expect(await screen.findByText(/could not get a reply in this simulated preview/i)).toBeInTheDocument();
    expect(screen.getByText(/text request was not sent to an ai provider/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/your question/i)).toHaveValue('Where can I find help?');
  });

  it('marks safe-fallback replies so they are not mistaken for an answer', async () => {
    setup({
      simulated: true,
      converse: async () => reply('I cannot decide eligibility, deadlines or outcomes.', { fallback: true }),
    });
    await openConversation();
    await ask('Am I eligible?');
    const answer = await screen.findByText(/i cannot decide eligibility/i);
    expect(within(answer.closest('article')!).getByText(/safe fallback/i)).toBeInTheDocument();
  });

  it('shows document context status and sends the case only after consent', async () => {
    const converse = vi.fn(async () => reply('Simulated reply.'));
    setup({ simulated: true, converse });
    await openConversation();
    expect(screen.getByText(/document context: off/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /allow myra to use confirmed details/i }));
    await screen.findByText(/permission is on/i);
    expect(screen.getByText(/document context: on for synthetic myra case/i)).toHaveTextContent(
      /simulated preview does not read/i,
    );
    await ask('What does my notice say?');
    await screen.findByText('Simulated reply.');
    expect(converse).toHaveBeenLastCalledWith(expect.objectContaining({ caseId: CASE.id }));
  });

  it('discards a pending reply and clears the conversation when permission is revoked', async () => {
    let release: ((value: MyraConversationReply) => void) | undefined;
    const converse = vi
      .fn<(input: MyraConversationInput) => Promise<MyraConversationReply>>()
      .mockResolvedValueOnce(reply('First private reply.'))
      .mockImplementationOnce(() => new Promise((resolve) => (release = resolve)));
    setup({ simulated: true, converse });
    await openConversation();
    await userEvent.click(screen.getByRole('button', { name: /allow myra to use confirmed details/i }));
    await screen.findByText(/permission is on/i);
    await ask('What does my notice say?');
    await screen.findByText('First private reply.');
    await ask('Tell me more');
    await userEvent.click(screen.getByRole('button', { name: /revoke permission/i }));
    await screen.findByText(/permission is off/i);
    release!(reply('PRIVATE CANARY AFTER REVOKE'));
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.queryByText(/PRIVATE CANARY AFTER REVOKE/)).not.toBeInTheDocument();
    expect(screen.queryByText('First private reply.')).not.toBeInTheDocument();
  });

  it('sends with Enter and returns focus to the question box', async () => {
    const converse = vi.fn(async () => reply('Keyboard reply.'));
    setup({ simulated: true, converse });
    await openConversation();
    const box = screen.getByLabelText(/your question/i);
    await userEvent.type(box, 'Where can I find help?{Enter}');
    await screen.findByText('Keyboard reply.');
    expect(converse).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(box).toHaveFocus());
  });

  it('keeps conversation questions single-line, matching the route contract and the hint', async () => {
    const converse = vi.fn(async () => reply('Single-line reply.'));
    setup({ simulated: true, converse });
    await openConversation();
    const box = screen.getByLabelText(/your question/i);
    const hint = document.getElementById(box.getAttribute('aria-describedby')!)!;
    expect(hint).toHaveTextContent(/press enter to send/i);
    expect(hint).not.toHaveTextContent(/shift\+enter|new line/i);
    await userEvent.type(box, 'Line one{Shift>}{Enter}{/Shift}line two');
    expect(converse).not.toHaveBeenCalled();
    expect((box as HTMLTextAreaElement).value).not.toMatch(/\n/);
    await userEvent.clear(box);
    await userEvent.click(box);
    await userEvent.paste('Where can I\r\nfind help?');
    expect(box).toHaveValue('Where can I find help?');
  });

  it('sends pasted multi-line text successfully with the deterministic simulation', async () => {
    setup(createSimulatedConversationClient({ delayMs: 0 }));
    await openConversation();
    await userEvent.click(screen.getByLabelText(/your question/i));
    await userEvent.paste('Where can I\nfind help?');
    await userEvent.click(screen.getByRole('button', { name: /^send$/i }));
    expect(await screen.findByText(/legal aid organization or a qualified lawyer/i)).toBeInTheDocument();
    expect(screen.queryByText(/could not get a reply/i)).not.toBeInTheDocument();
  });

  it('keeps the original permission copy in single-question guidance', async () => {
    setup(createSimulatedConversationClient({ delayMs: 0 }));
    await screen.findByText(/permission is off/i);
    await userEvent.click(screen.getByRole('button', { name: /allow myra to use confirmed details/i }));
    expect(
      await screen.findByText(
        'Permission is ON for this account. It is remembered for your account until you revoke it. Each answer uses only the currently selected case’s confirmed details.',
      ),
    ).toBeInTheDocument();
  });

  it('does not claim conversation-preview answers use confirmed details when permission is on', async () => {
    setup(createSimulatedConversationClient({ delayMs: 0 }));
    await openConversation();
    await userEvent.click(screen.getByRole('button', { name: /allow myra to use confirmed details/i }));
    const status = await screen.findByText(/permission is on/i);
    expect(status).not.toHaveTextContent(/each answer uses only the currently selected case/i);
    expect(status).toHaveTextContent(/single-question guidance/i);
    expect(status).toHaveTextContent(/simulated conversation preview does not read/i);
  });

  it('describes permission-off accurately in conversation preview', async () => {
    setup(createSimulatedConversationClient({ delayMs: 0 }));
    await openConversation();
    const status = screen.getByText(/permission is off/i);
    expect(status).not.toHaveTextContent(/when you grant it, each answer uses/i);
    expect(status).toHaveTextContent(/simulated conversation preview does not read/i);
  });

  it('starts a new conversation on request and when switching modes', async () => {
    setup(createSimulatedConversationClient({ delayMs: 0 }));
    await openConversation();
    await ask('Where can I find help?');
    await screen.findByText(/legal aid organization or a qualified lawyer/i);
    await userEvent.click(screen.getByRole('button', { name: /start a new conversation/i }));
    expect(screen.queryByText(/legal aid organization or a qualified lawyer/i)).not.toBeInTheDocument();
    await ask('Where can I find help?');
    await screen.findByText(/legal aid organization or a qualified lawyer/i);
    await userEvent.click(screen.getByRole('radio', { name: /single question/i }));
    expect(screen.queryByText(/legal aid organization or a qualified lawyer/i)).not.toBeInTheDocument();
  });

  it('runs a natural multi-turn exchange end to end with the deterministic simulation', async () => {
    setup(createSimulatedConversationClient({ delayMs: 0 }));
    await openConversation();
    await ask('What does this notice mean?');
    await screen.findByText(/a notice usually explains/i);
    await ask('Where can I find help?');
    expect(await screen.findByText(/following up on your earlier question/i)).toBeInTheDocument();
    expect(screen.getAllByText(/synthetic demonstration source/i).length).toBeGreaterThan(0);
  });
});
