/** A typed or spoken page request shows a Confirm/Cancel card even when the provider sends no tool call. */
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => {
  const listeners = new Map<string, ((arg?: unknown) => void)[]>();
  const handlers = new Map<string, { onStart: (payload: { arguments: Record<string, unknown> }) => Promise<string> }>();
  const client = {
    addListener: vi.fn((event: string, callback: (arg?: unknown) => void) => {
      listeners.set(event, [...(listeners.get(event) ?? []), callback]);
    }),
    removeListener: vi.fn(),
    streamToVideoElement: vi.fn(async (): Promise<void> => undefined),
    stopStreaming: vi.fn((): Promise<void> => Promise.resolve()),
    sendUserMessage: vi.fn(),
    addContext: vi.fn(),
    registerToolCallHandler: vi.fn((name: string, handler: never) => {
      handlers.set(name, handler);
      return () => handlers.delete(name);
    }),
    muteInputAudio: vi.fn(() => ({ isMuted: true })),
    unmuteInputAudio: vi.fn(() => ({ isMuted: false })),
    emit(event: string, arg?: unknown) {
      for (const callback of listeners.get(event) ?? []) callback(arg);
    },
    tool: (name: string, args: Record<string, unknown>) => handlers.get(name)!.onStart({ arguments: args }),
    reset() {
      listeners.clear();
      handlers.clear();
      client.addContext.mockClear();
      client.sendUserMessage.mockClear();
    },
  };
  return {
    client,
    createClient: vi.fn(() => client),
    AnamEvent: {
      CONNECTION_ESTABLISHED: 'CONNECTION_ESTABLISHED',
      CONNECTION_CLOSED: 'CONNECTION_CLOSED',
      MIC_PERMISSION_DENIED: 'MIC_PERMISSION_DENIED',
      MESSAGE_HISTORY_UPDATED: 'MESSAGE_HISTORY_UPDATED',
    },
  };
});

vi.mock('@anam-ai/js-sdk', () => ({ createClient: sdk.createClient, AnamEvent: sdk.AnamEvent }));
vi.mock('./anamClient', () => ({
  requestAnamToken: vi.fn(async () => ({ token: 'st_' + 'a'.repeat(40), attemptId: 'att_1', csrf: 'csrf_1' })),
  reportAnamAttempt: vi.fn(async () => true),
}));

import AnamMyraPanel from './AnamMyraPanel';
import { subscribeLiveAction, type LiveActionRequest } from './liveJourneyActions';
import { resetBrowserSpeechStateForTests } from '../voice/browserSpeech';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import { es } from '../i18n/messages/es';

beforeEach(() => {
  sdk.client.reset();
  resetBrowserSpeechStateForTests();
});

async function goLive(): Promise<void> {
  render(<AnamMyraPanel />);
  await userEvent.click(screen.getByRole('checkbox', { name: /I agree to a live video call/i }));
  await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
  await waitFor(() => expect(sdk.createClient).toHaveBeenCalled());
  await act(async () => {
    sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
  });
}

async function type(message: string): Promise<void> {
  await userEvent.click(screen.getByRole('button', { name: 'Conversation' }));
  const form = screen.getByRole('form', { name: /send a text message/i });
  await userEvent.type(form.querySelector('input')!, message);
  await userEvent.click(screen.getByRole('button', { name: /^send$/i }));
}

const spoken = (messages: { id: string; content: string }[]) =>
  act(async () => {
    sdk.client.emit(
      sdk.AnamEvent.MESSAGE_HISTORY_UPDATED,
      messages.map((message) => ({ ...message, role: 'user' })),
    );
  });

const confirmButton = () => screen.queryByRole('button', { name: 'Confirm change' });

describe('page requests during a live conversation', () => {
  it('shows the card for a typed request, changes nothing until confirmed and tells Myra so', async () => {
    const applied: LiveActionRequest[] = [];
    const unsubscribe = subscribeLiveAction((request) => {
      applied.push(request);
      return true;
    });
    try {
      await goLive();
      await type('Please take me to my action plan.');

      expect(sdk.client.sendUserMessage).toHaveBeenCalledWith('Please take me to my action plan.');
      expect(confirmButton()).toBeInTheDocument();
      expect(applied).toHaveLength(0);
      expect(sdk.client.addContext).toHaveBeenLastCalledWith(expect.stringMatching(/nothing has changed yet/i));

      await userEvent.click(confirmButton()!);
      expect(applied.map((request) => request.action)).toEqual([{ type: 'navigate', section: 'action_plan' }]);
    } finally {
      unsubscribe();
    }
  });

  it('shows the card once for a spoken request and not again after it is cancelled', async () => {
    await goLive();

    await spoken([{ id: 'u1', content: 'Open the action plan' }]);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(confirmButton()).not.toBeInTheDocument();

    // The provider repeats the whole history on every update.
    await spoken([{ id: 'u1', content: 'Open the action plan' }]);
    expect(confirmButton()).not.toBeInTheDocument();
  });

  it('accepts a matching tool call while the card is already up', async () => {
    await goLive();
    await type('Open the action plan');

    let answer = '';
    await act(async () => {
      answer = await sdk.client.tool('navigate_to_section', { section: 'action_plan' });
    });

    expect(JSON.parse(answer)).toEqual({ status: 'awaiting_user_confirmation' });
    expect(screen.getAllByRole('button', { name: 'Confirm change' })).toHaveLength(1);
  });

  it('names the page in Spanish when the screen is in Spanish', async () => {
    resetLanguageForTests();
    setLanguage('es');
    try {
      render(<AnamMyraPanel />);
      await userEvent.click(screen.getByRole('checkbox', { name: es.live.consent }));
      await userEvent.click(screen.getByRole('button', { name: es.live.start }));
      await waitFor(() => expect(sdk.createClient).toHaveBeenCalled());
      await act(async () => {
        sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
      });

      await spoken([{ id: 'u9', content: 'Llévame al plan de acción' }]);

      expect(screen.getByText('Abrir: Plan de acción')).toBeInTheDocument();
    } finally {
      setLanguage('en');
      resetLanguageForTests();
    }
  });
});
