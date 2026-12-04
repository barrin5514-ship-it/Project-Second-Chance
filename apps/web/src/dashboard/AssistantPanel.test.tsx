import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AssistantPanel from './AssistantPanel';
import { createSimulatedConversationClient, type MyraConversationClient } from '../myra/myraConversationClient';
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
});
