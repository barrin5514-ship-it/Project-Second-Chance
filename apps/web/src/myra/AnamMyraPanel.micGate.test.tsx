/**
 * Owner directive 2026-12-13: live Myra starts only after the person has
 * enabled their microphone and the app has heard their voice, and Myra then
 * uses that same verified microphone instead of opening one on her own.
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.unmock('./microphoneCheck');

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
import type { MicrophoneCheckDeps } from './microphoneCheck';
import { en } from '../i18n/messages/en';

let level = 0;
const track = { kind: 'audio', label: 'Microphone (2.0 Camera)', readyState: 'live', stop: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() };
const stream = { getTracks: () => [track], getAudioTracks: () => [track] } as unknown as MediaStream;
const deps: MicrophoneCheckDeps = {
  mediaDevices: {
    getUserMedia: vi.fn(async () => stream),
    enumerateDevices: vi.fn(async () => [{ kind: 'audioinput', deviceId: 'cam', label: 'Microphone (2.0 Camera)', groupId: 'a' }] as MediaDeviceInfo[]),
  },
  createMeter: () => ({ read: () => level, close: vi.fn() }),
};

beforeEach(() => {
  sdk.client.reset();
  level = 0;
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

describe('live Myra needs a verified microphone first', () => {
  it('keeps Start unavailable until the voice is heard and consent is given, then hands Myra that microphone', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    render(<AnamMyraPanel microphoneDeps={deps} />);
    const start = screen.getByRole('button', { name: 'Start live conversation' });
    await user.click(screen.getByRole('checkbox'));
    expect(start).toBeDisabled();

    await user.click(screen.getByRole('button', { name: en.live.mic.enable }));
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(start).toBeDisabled();
    expect(sdk.createClient).not.toHaveBeenCalled();

    level = 0.5;
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(start).toBeEnabled();
    await user.click(start);
    await waitFor(() => expect(sdk.client.streamToVideoElement).toHaveBeenCalled());
    expect(sdk.client.streamToVideoElement.mock.calls[0]).toEqual([expect.any(String), stream]);
    vi.useRealTimers();
  });
});
