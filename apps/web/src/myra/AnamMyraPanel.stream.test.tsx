/**
 * Observed live on 2026-12-07: captions appeared only after Myra stopped
 * speaking, typed messages dropped out of the transcript, and a page reload
 * never reported the session as ended.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => {
  const listeners = new Map<string, ((arg?: unknown) => void)[]>();
  const client = {
    addListener: vi.fn((event: string, callback: (arg?: unknown) => void) => {
      listeners.set(event, [...(listeners.get(event) ?? []), callback]);
    }),
    removeListener: vi.fn(),
    streamToVideoElement: vi.fn(async (): Promise<void> => undefined),
    stopStreaming: vi.fn((): Promise<void> => Promise.resolve()),
    sendUserMessage: vi.fn(),
    addContext: vi.fn(),
    muteInputAudio: vi.fn(() => ({ isMuted: true })),
    unmuteInputAudio: vi.fn(() => ({ isMuted: false })),
    emit(event: string, arg?: unknown) {
      for (const callback of listeners.get(event) ?? []) callback(arg);
    },
    reset() {
      listeners.clear();
      client.stopStreaming.mockClear();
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
      MESSAGE_STREAM_EVENT_RECEIVED: 'MESSAGE_STREAM_EVENT_RECEIVED',
    },
  };
});
const anam = vi.hoisted(() => ({
  requestAnamToken: vi.fn(async () => ({ token: 'st_' + 'a'.repeat(40), attemptId: 'att_1', csrf: 'csrf_1' })),
  reportAnamAttempt: vi.fn(async (_input: { attemptId: string; action: string; csrf: string }) => true),
}));

vi.mock('@anam-ai/js-sdk', () => ({ createClient: sdk.createClient, AnamEvent: sdk.AnamEvent }));
vi.mock('./anamClient', () => anam);

import AnamMyraPanel from './AnamMyraPanel';
import { resetBrowserSpeechStateForTests } from '../voice/browserSpeech';

beforeEach(() => {
  sdk.client.reset();
  anam.reportAnamAttempt.mockClear();
  resetBrowserSpeechStateForTests();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

async function goLive(): Promise<void> {
  render(<AnamMyraPanel />);
  fireEvent.click(screen.getByRole('checkbox', { name: /I agree to a live video call/i }));
  fireEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
  await act(async () => {
    await Promise.resolve();
  });
  await act(async () => {
    sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
  });
}

const chunk = (content: string, endOfSpeech = false) =>
  act(async () => {
    sdk.client.emit(sdk.AnamEvent.MESSAGE_STREAM_EVENT_RECEIVED, {
      id: 'persona::m1',
      role: 'persona',
      content,
      endOfSpeech,
    });
  });
const wait = (seconds: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(seconds * 1000);
  });
const captionTexts = () =>
  Array.from(document.querySelectorAll('.anam-live-captions p')).map((node) => node.textContent);

describe('captions while Myra is speaking', () => {
  it('shows one caption that grows with each piece of speech', async () => {
    await goLive();

    await chunk('I cannot predict ');
    expect(captionTexts()).toEqual(['Myra: I cannot predict']);

    await chunk('how a case will end.');
    expect(captionTexts()).toEqual(['Myra: I cannot predict how a case will end.']);
  });

  it('does not end the call as quiet while Myra is still speaking', async () => {
    await goLive();

    for (let piece = 0; piece < 3; piece += 1) {
      await wait(30);
      await chunk('and then ');
    }

    expect(sdk.client.stopStreaming).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Keep talking' })).not.toBeInTheDocument();
  });

  it('keeps the typed message in the transcript when the history arrives without it', async () => {
    await goLive();
    fireEvent.click(screen.getByRole('button', { name: 'Conversation' }));
    const form = screen.getByRole('form', { name: /send a text message/i });
    fireEvent.change(form.querySelector('input')!, { target: { value: 'A made-up question' } });
    fireEvent.submit(form);

    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [
        { id: 'persona::m1', role: 'persona', content: 'Here is an answer.' },
      ]);
    });

    expect(captionTexts()).toEqual(['You: A made-up question', 'Myra: Here is an answer.']);
  });
});

describe('leaving the page during a live conversation', () => {
  it('reports the stop and closes the stream before the page goes away', async () => {
    await goLive();

    await act(async () => {
      window.dispatchEvent(new Event('pagehide'));
    });

    expect(anam.reportAnamAttempt).toHaveBeenCalledWith({ attemptId: 'att_1', action: 'stop', csrf: 'csrf_1' });
    expect(anam.reportAnamAttempt.mock.calls.filter(([input]) => input.action === 'stop')).toHaveLength(1);
    expect(sdk.client.stopStreaming).toHaveBeenCalledTimes(1);
  });

  it('does nothing when no conversation is running', async () => {
    render(<AnamMyraPanel />);

    await act(async () => {
      window.dispatchEvent(new Event('pagehide'));
    });

    expect(anam.reportAnamAttempt).not.toHaveBeenCalled();
  });
});
