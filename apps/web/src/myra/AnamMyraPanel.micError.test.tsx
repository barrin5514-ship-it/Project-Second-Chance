/**
 * The Anam SDK reports every microphone failure as MIC_PERMISSION_DENIED and
 * passes the browser's error text. Only a real permission refusal may say
 * "permission was denied"; anything else must say what actually failed, so the
 * owner is not sent to permission settings that are already correct.
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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
    registerToolCallHandler: vi.fn(() => () => undefined),
    muteInputAudio: vi.fn(() => ({ isMuted: true })),
    unmuteInputAudio: vi.fn(() => ({ isMuted: false })),
    emit(event: string, arg?: unknown) {
      for (const callback of listeners.get(event) ?? []) callback(arg);
    },
    reset() {
      listeners.clear();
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
import { en } from '../i18n/messages/en';

beforeEach(() => {
  sdk.client.reset();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

async function startAndFailMicrophone(browserMessage: string): Promise<void> {
  const user = userEvent.setup();
  render(<AnamMyraPanel />);
  await user.click(screen.getByRole('checkbox'));
  await user.click(screen.getByRole('button', { name: 'Start conversation' }));
  await waitFor(() => expect(sdk.client.streamToVideoElement).toHaveBeenCalled());
  await act(async () => {
    sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
  });
  await act(async () => {
    sdk.client.emit(sdk.AnamEvent.MIC_PERMISSION_DENIED, browserMessage);
  });
}

describe('live Myra microphone failures', () => {
  it('does not call a device or connection failure a permission refusal, and shows the real reason', async () => {
    await startAndFailMicrophone('Could not start audio source');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(en.live.errors.micFailed);
    expect(alert).not.toHaveTextContent('permission was denied');
    expect(alert).toHaveTextContent('Could not start audio source');
  });

  it('keeps the approved wording for a real permission refusal', async () => {
    await startAndFailMicrophone('Permission denied');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(en.live.errors.micDenied);
    expect(alert).toHaveTextContent(en.live.mic.howToAllow);
  });
});
