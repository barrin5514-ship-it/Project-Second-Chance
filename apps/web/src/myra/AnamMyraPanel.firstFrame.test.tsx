/**
 * Owner directive 2026-12-14: a connected session where Anam never delivers a
 * first video frame must not leave a blank video area with no message. The
 * fallback is bounded, offers the existing Type instead and End actions, and
 * never starts a new session. The SDK is mocked; no provider is contacted.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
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
    talk: vi.fn(async (_content: string): Promise<void> => undefined),
    muteInputAudio: vi.fn(() => ({ isMuted: true })),
    unmuteInputAudio: vi.fn(() => ({ isMuted: false })),
    registerToolCallHandler: vi.fn(() => () => undefined),
    emit(event: string, arg?: unknown) {
      for (const callback of listeners.get(event) ?? []) callback(arg);
    },
    reset() {
      listeners.clear();
      client.stopStreaming.mockReset();
      client.stopStreaming.mockImplementation(() => Promise.resolve());
      client.streamToVideoElement.mockReset();
      client.streamToVideoElement.mockImplementation(async () => undefined);
      client.addListener.mockClear();
    },
  };
  return {
    client,
    createClient: vi.fn(() => client),
    AnamEvent: {
      CONNECTION_ESTABLISHED: 'CONNECTION_ESTABLISHED',
      SESSION_READY: 'SESSION_READY',
      CONNECTION_CLOSED: 'CONNECTION_CLOSED',
      MIC_PERMISSION_DENIED: 'MIC_PERMISSION_DENIED',
      MESSAGE_HISTORY_UPDATED: 'MESSAGE_HISTORY_UPDATED',
      MESSAGE_STREAM_EVENT_RECEIVED: 'MESSAGE_STREAM_EVENT_RECEIVED',
      SERVER_WARNING: 'SERVER_WARNING',
      VIDEO_PLAY_STARTED: 'VIDEO_PLAY_STARTED',
    },
  };
});

const anam = vi.hoisted(() => ({
  requestAnamToken: vi.fn(async () => ({
    token: 'st_' + 'a'.repeat(40),
    attemptId: 'att_first_frame',
    csrf: 'csrf_first_frame',
  })),
  reportAnamAttempt: vi.fn(async () => true),
}));

vi.mock('@anam-ai/js-sdk', () => ({ createClient: sdk.createClient, AnamEvent: sdk.AnamEvent }));
vi.mock('./anamClient', () => anam);

import AnamMyraPanel from './AnamMyraPanel';
import { resetBrowserSpeechStateForTests } from '../voice/browserSpeech';
import { resetCallGuardForTests } from './callGuard';
import { en } from '../i18n/messages/en';

const NO_FIRST_FRAME_EN =
  "Myra's video has not appeared yet. You can end the call and try again, or type instead.";

beforeEach(() => {
  sdk.client.reset();
  sdk.createClient.mockClear();
  anam.requestAnamToken.mockClear();
  anam.reportAnamAttempt.mockClear();
  resetBrowserSpeechStateForTests();
  resetCallGuardForTests();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

async function goLive(): Promise<void> {
  fireEvent.click(screen.getByRole('checkbox', { name: /I agree to a live video call/i }));
  fireEvent.click(screen.getByRole('button', { name: en.live.start }));
  await act(async () => {
    await Promise.resolve();
  });
  await act(async () => {
    sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    sdk.client.emit(sdk.AnamEvent.SESSION_READY);
  });
}

describe('a connected session with no first video frame', () => {
  it('shows a clear message with Type instead and End after a bounded wait, and starts no new session', async () => {
    const onTypeInstead = vi.fn();
    render(<AnamMyraPanel onTypeInstead={onTypeInstead} />);
    await goLive();

    expect(screen.queryByRole('alert')).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(9_999);
    });
    expect(screen.queryByRole('alert')).toBeNull();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(NO_FIRST_FRAME_EN);
    expect(within(alert).getByRole('button', { name: en.live.typeInstead })).toBeInTheDocument();
    expect(within(alert).getByRole('button', { name: en.live.end })).toBeInTheDocument();
    expect(sdk.createClient).toHaveBeenCalledTimes(1);
    expect(anam.requestAnamToken).toHaveBeenCalledTimes(1);
    expect(sdk.client.streamToVideoElement).toHaveBeenCalledTimes(1);
    const video = document.querySelector('video');
    expect(video).not.toBeNull();
    expect(video).not.toHaveAttribute('muted');

    fireEvent.click(within(alert).getByRole('button', { name: en.live.typeInstead }));
    expect(onTypeInstead).toHaveBeenCalledTimes(1);
    fireEvent.click(within(alert).getByRole('button', { name: en.live.end }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(sdk.client.stopStreaming).toHaveBeenCalledTimes(1);
  });

  it('shows no missing-frame message when VIDEO_PLAY_STARTED reports the first frame', async () => {
    render(<AnamMyraPanel />);
    await goLive();
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.VIDEO_PLAY_STARTED);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(sdk.createClient).toHaveBeenCalledTimes(1);
  });
});
