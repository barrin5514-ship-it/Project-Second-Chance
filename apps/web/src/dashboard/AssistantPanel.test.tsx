import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AssistantPanel from './AssistantPanel';
import {
  createSimulatedConversationClient,
  SIMULATED_PROVIDER_ID,
  type MyraConversationClient,
  type MyraConversationReply,
} from '../myra/myraConversationClient';
import { announceSessionChange } from '../session/sessionSignal';

const instant = (): MyraConversationClient => createSimulatedConversationClient({ delayMs: 0 });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AssistantPanel', () => {
  it('keeps the existing pre-written quick answers available', async () => {
    render(<AssistantPanel conversation={instant()} />);
    await userEvent.click(screen.getByRole('button', { name: /is a date in my notice a deadline/i }));
    expect(screen.getByText(/answers here are pre-written/i)).toBeInTheDocument();
    expect(within(screen.getByRole('log')).getByText(/i do not work out deadlines/i)).toBeInTheDocument();
  });

  it('answers a typed question with the clearly labelled local simulation', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    render(<AssistantPanel conversation={instant()} />);

    const input = screen.getByLabelText(/type a question for the simulated myra/i);
    await userEvent.type(input, 'What does a notice usually mean?');
    await userEvent.click(screen.getByRole('button', { name: /^send$/i }));

    const log = screen.getByRole('log');
    expect(within(log).getByText('What does a notice usually mean?')).toBeInTheDocument();
    expect(await within(log).findByText(/a notice usually explains/i)).toBeInTheDocument();
    expect(screen.getByText(/no ai service is connected/i)).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('does not invent a decision when asked about eligibility', async () => {
    render(<AssistantPanel conversation={instant()} />);
    await userEvent.type(screen.getByLabelText(/type a question for the simulated myra/i), 'Am I eligible?');
    await userEvent.click(screen.getByRole('button', { name: /^send$/i }));
    expect(await screen.findByText(/i cannot decide eligibility, deadlines or outcomes/i)).toBeInTheDocument();
  });

  it('renders nothing that claims a live provider connection', () => {
    render(<AssistantPanel conversation={instant()} />);
    expect(screen.queryByText(/connected to a live/i)).not.toBeInTheDocument();
    expect(screen.getByText(/local simulation/i)).toBeInTheDocument();
  });

  it('clears the draft and conversation when the sign-in session changes', async () => {
    render(<AssistantPanel conversation={instant()} />);
    const input = screen.getByLabelText(/type a question for the simulated myra/i);
    await userEvent.type(input, 'What does a notice usually say?');
    await userEvent.click(screen.getByRole('button', { name: /^send$/i }));
    expect(await screen.findByText(/a notice usually explains/i)).toBeInTheDocument();

    act(() => announceSessionChange());

    await waitFor(() => expect(screen.queryByText(/a notice usually explains/i)).not.toBeInTheDocument());
    expect(input).toHaveValue('');
    expect(screen.getByText(/choose a question above/i)).toBeInTheDocument();
  });

  it('clears an unsent draft when the sign-in session changes', async () => {
    render(<AssistantPanel conversation={instant()} />);
    const input = screen.getByLabelText(/type a question for the simulated myra/i);
    await userEvent.type(input, 'An unsent private draft');
    expect(input).toHaveValue('An unsent private draft');

    act(() => announceSessionChange());

    await waitFor(() => expect(input).toHaveValue(''));
  });

  it('clears selected quick-answer topics when the sign-in session changes', async () => {
    render(<AssistantPanel conversation={instant()} />);
    await userEvent.click(screen.getByRole('button', { name: /what happens to my information/i }));
    expect(screen.getByText(/this text guide uses pre-written answers/i)).toBeInTheDocument();

    act(() => announceSessionChange());

    await waitFor(() => expect(screen.queryByText(/this text guide uses pre-written answers/i)).not.toBeInTheDocument());
    expect(screen.getByText(/choose a question above/i)).toBeInTheDocument();
  });

  it('suppresses a simulated reply that resolves after the session changes', async () => {
    let release: ((reply: MyraConversationReply) => void) | undefined;
    const conversation: MyraConversationClient = {
      simulated: true,
      converse: () =>
        new Promise<MyraConversationReply>((resolve) => {
          release = resolve;
        }),
    };
    render(<AssistantPanel conversation={conversation} />);
    const input = screen.getByLabelText(/type a question for the simulated myra/i);
    await userEvent.type(input, 'What does a notice usually say?');
    await userEvent.click(screen.getByRole('button', { name: /^send$/i }));
    expect(screen.getByText('What does a notice usually say?')).toBeInTheDocument();

    act(() => announceSessionChange());
    await waitFor(() => expect(screen.queryByText('What does a notice usually say?')).not.toBeInTheDocument());

    await act(async () => {
      release?.({
        text: 'This late reply must not appear.',
        citations: [],
        uncertainty: [],
        fallback: false,
        providerId: SIMULATED_PROVIDER_ID,
        usedConfirmedEntries: 0,
        consentGranted: false,
        disclaimer: 'Simulated conversation preview.',
        synthetic: true,
        simulated: true,
      });
    });

    await waitFor(() => expect(screen.queryByText(/this late reply must not appear/i)).not.toBeInTheDocument());
    expect(input).toHaveValue('');
  });
});

