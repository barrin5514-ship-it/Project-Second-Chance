/**
 * Owner directive 2026-12-13: live Myra starts only after the person has
 * enabled their microphone and the app has heard their voice, and Myra then
 * uses that same verified microphone instead of opening one on her own.
 */
import { act, within, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi, onTestFinished } from 'vitest';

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
const anam = vi.hoisted(() => ({
  requestAnamToken: vi.fn(async () => ({ token: 'st_' + 'a'.repeat(40), attemptId: 'att_1', csrf: 'csrf_1' })),
  reportAnamAttempt: vi.fn(async () => true),
}));
vi.mock('./anamClient', () => anam);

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
  track.readyState = 'live';
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

describe('live Myra needs a verified microphone first', () => {
  // Owner directive 2026-12-14 (Codex finding 2 on e22fd81): the microphone is
  // opened only after the live-call consent is ticked, as the app's own privacy
  // text already promises.
  it('does not open the microphone before consent; ticking consent then opens it', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    vi.mocked(deps.mediaDevices!.getUserMedia).mockClear();
    render(<AnamMyraPanel microphoneDeps={deps} />);

    await user.click(screen.getByRole('button', { name: en.live.mic.turnOn }));
    expect(deps.mediaDevices!.getUserMedia).not.toHaveBeenCalled();
    expect(screen.getByRole('checkbox')).toHaveFocus();

    await user.click(screen.getByRole('checkbox'));
    await waitFor(() => expect(deps.mediaDevices!.getUserMedia).toHaveBeenCalledTimes(1));
    vi.useRealTimers();
  });

  it('closes the microphone again when consent is unticked before the call', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    track.stop.mockClear();
    render(<AnamMyraPanel microphoneDeps={deps} />);
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: en.live.mic.turnOn }));
    await waitFor(() => expect(deps.mediaDevices!.getUserMedia).toHaveBeenCalled());

    await user.click(screen.getByRole('checkbox'));

    await waitFor(() => expect(track.stop).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: en.live.mic.turnOn })).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('on the welcome card, the microphone control first shows the consent', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    vi.mocked(deps.mediaDevices!.getUserMedia).mockClear();
    render(<AnamMyraPanel precallCard microphoneDeps={deps} />);
    expect(screen.queryByRole('checkbox', { name: /I agree to a live video call/i })).toBeNull();

    await user.click(screen.getByRole('button', { name: en.companion.precallMicOff }));

    expect(deps.mediaDevices!.getUserMedia).not.toHaveBeenCalled();
    expect(screen.getByRole('checkbox', { name: /I agree to a live video call/i })).toHaveFocus();
    await user.click(screen.getByRole('checkbox', { name: /I agree to a live video call/i }));
    await waitFor(() => expect(deps.mediaDevices!.getUserMedia).toHaveBeenCalledTimes(1));
    vi.useRealTimers();
  });

  // Codex verification of e22fd81 (2026-12-14): a start that failed before the
  // call existed left the local microphone open until the page was left.
  it('stops the microphone when a start fails before the call is created', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    track.stop.mockClear();
    sdk.client.streamToVideoElement.mockClear();
    anam.requestAnamToken.mockRejectedValueOnce(new Error('token refused'));
    render(<AnamMyraPanel microphoneDeps={deps} />);
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: en.live.mic.turnOn }));
    level = 0.5;
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    await user.click(screen.getByRole('button', { name: 'Start conversation' }));

    await waitFor(() => expect(track.stop).toHaveBeenCalled());
    expect(sdk.client.streamToVideoElement).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  // Codex check of e749338 (2026-12-14): every abandoned start releases it.
  async function startWithReadyMicrophone(user: ReturnType<typeof userEvent.setup>): Promise<void> {
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: en.live.mic.turnOn }));
    level = 0.5;
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    await user.click(screen.getByRole('button', { name: 'Start conversation' }));
  }

  it.each([
    ['the provider refuses the start', 'AnamProviderRefusedError'],
    ['the token route says the person is signed out', 'AnamAuthError'],
  ])('stops the microphone when %s', async (_label, name) => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    track.stop.mockClear();
    anam.requestAnamToken.mockRejectedValueOnce(Object.assign(new Error(name), { name }));
    render(<AnamMyraPanel microphoneDeps={deps} />);

    await startWithReadyMicrophone(user);

    await waitFor(() => expect(track.stop).toHaveBeenCalled());
    vi.useRealTimers();
  });

  it('stops the microphone when the sign-in has expired just before the start', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    track.stop.mockClear();
    anam.requestAnamToken.mockClear();
    let signedIn = true;
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: signedIn,
        status: signedIn ? 200 : 401,
        json: async () => ({ user: { id: 'u1' } }),
        text: async () => '',
      })),
    );
    render(<AnamMyraPanel microphoneDeps={deps} />);
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: en.live.mic.turnOn }));
    level = 0.5;
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    signedIn = false;
    await user.click(screen.getByRole('button', { name: 'Start conversation' }));

    await waitFor(() => expect(track.stop).toHaveBeenCalled());
    expect(anam.requestAnamToken).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  // Codex check of a5962dc (2026-12-14): withdrawing consent while a start is
  // waiting cancels it; no session is created.
  // Codex check of 577d2f2: ticking it again before the check answers must not
  // revive the cancelled start (its microphone was already closed).
  it.each([
    ['unticked', false],
    ['unticked and ticked again', true],
  ])('cancels the start when consent is %s during the sign-in check', async (_label, retick) => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    anam.requestAnamToken.mockClear();
    sdk.createClient.mockClear();
    let answer: (value: Response) => void = () => {};
    let held = false;
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        held
          ? new Promise<Response>((resolve) => {
              answer = resolve;
            })
          : Promise.resolve(new Response(JSON.stringify({ user: { id: 'u1' } }), { status: 200 })),
      ),
    );
    render(<AnamMyraPanel microphoneDeps={deps} />);
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: en.live.mic.turnOn }));
    level = 0.5;
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    held = true;
    await user.click(screen.getByRole('button', { name: 'Start conversation' }));
    await user.click(screen.getByRole('checkbox'));
    if (retick) await user.click(screen.getByRole('checkbox'));
    await act(async () => {
      answer(new Response(JSON.stringify({ user: { id: 'u1' } }), { status: 200 }));
    });

    await act(async () => {
      for (let turn = 0; turn < 6; turn += 1) await Promise.resolve();
    });
    expect(anam.requestAnamToken).not.toHaveBeenCalled();
    expect(sdk.createClient).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('after a refused start, Try again opens the microphone again so the person can start', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    anam.requestAnamToken.mockRejectedValueOnce(
      Object.assign(new Error('refused'), { name: 'AnamProviderRefusedError' }),
    );
    render(<AnamMyraPanel microphoneDeps={deps} />);
    await startWithReadyMicrophone(user);
    await waitFor(() => expect(track.stop).toHaveBeenCalled());
    vi.mocked(deps.mediaDevices!.getUserMedia).mockClear();
    vi.mocked(deps.mediaDevices!.getUserMedia).mockImplementationOnce(async () => {
      track.readyState = 'live';
      return stream;
    });

    await user.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(deps.mediaDevices!.getUserMedia).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('alert')).toBeNull();
    vi.useRealTimers();
  });

  it('keeps Start unavailable until the voice is heard and consent is given, then hands Myra that microphone', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    render(<AnamMyraPanel microphoneDeps={deps} />);
    const start = screen.getByRole('button', { name: 'Start conversation' });
    expect(start).toHaveAccessibleDescription('First turn on your microphone.');
    await user.click(screen.getByRole('checkbox'));
    expect(start).toBeDisabled();

    await user.click(screen.getByRole('button', { name: en.live.mic.turnOn }));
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

  // Codex review of 2a6a2fa: the SDK stops the microphone with track.stop(), which
  // fires no "ended" event. A stopped microphone must not count as verified, or a
  // second paid Start could be requested with no working microphone.
  it('does not offer Start again with a microphone the ended call stopped', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    anam.requestAnamToken.mockClear();
    render(<AnamMyraPanel microphoneDeps={deps} />);
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: en.live.mic.turnOn }));
    level = 0.5;
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    await user.click(screen.getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.client.streamToVideoElement).toHaveBeenCalled());
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    });

    // The provider ends the call; the SDK stops the track without an event.
    track.readyState = 'ended';
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_CLOSED, 'CONNECTION_CLOSED_CODE_SERVER_CLOSED_CONNECTION');
      vi.advanceTimersByTime(300);
    });

    await user.click(screen.getByRole('checkbox'));
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    const again = screen.getByRole('button', { name: /Start/ });
    expect(again).toBeDisabled();
    await user.click(again);
    expect(anam.requestAnamToken).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: en.live.mic.turnOn })).toBeInTheDocument();
    vi.useRealTimers();
  });

  // Codex review of 05349bb: the track stopped, but Start was pressed before
  // the next render or meter poll, and a token was still requested.
  it('asks for no token when the microphone stopped just before Start', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    anam.requestAnamToken.mockClear();
    sdk.createClient.mockClear();
    render(<AnamMyraPanel microphoneDeps={deps} />);
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: en.live.mic.turnOn }));
    level = 0.5;
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    const startButton = screen.getByRole('button', { name: 'Start conversation' });
    expect(startButton).toBeEnabled();

    track.readyState = 'ended';
    await act(async () => {
      fireEvent.click(startButton);
    });
    expect(anam.requestAnamToken).not.toHaveBeenCalled();
    expect(sdk.createClient).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  // Review section 2.2, U1: the whole restart path with a microphone the SDK
  // really stopped. This test passed the first time: it is a regression test
  // written after the code (the parts were tested separately, not the whole
  // sequence).
  it('restarts after the ended call stopped the microphone, using a newly enabled one', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    anam.requestAnamToken.mockClear();
    sdk.createClient.mockClear();
    render(<AnamMyraPanel microphoneDeps={deps} />);

    // First call: enable, be heard, consent and Start.
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: en.live.mic.turnOn }));
    level = 0.5;
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    await user.click(screen.getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.client.streamToVideoElement).toHaveBeenCalled());
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    });
    expect(anam.requestAnamToken).toHaveBeenCalledTimes(1);
    expect(sdk.createClient).toHaveBeenCalledTimes(1);

    // Anam ends the call and the SDK stops the track without an "ended" event.
    track.readyState = 'ended';
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_CLOSED, 'CONNECTION_CLOSED_CODE_SERVER_CLOSED_CONNECTION');
      vi.advanceTimersByTime(300);
    });
    expect(screen.getByRole('button', { name: en.live.mic.turnOn })).toBeInTheDocument();

    // Tick consent, enable a fresh microphone, hear the voice again and Start.
    // (Owner directive 2026-12-14: consent now comes before the microphone.)
    vi.mocked(deps.mediaDevices!.getUserMedia).mockImplementationOnce(async () => {
      track.readyState = 'live';
      return stream;
    });
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: en.live.mic.turnOn }));
    level = 0.5;
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    const startAgain = screen.getByRole('button', { name: /Start/ });
    expect(startAgain).toBeEnabled();
    await user.click(startAgain);

    await waitFor(() => expect(anam.requestAnamToken).toHaveBeenCalledTimes(2));
    expect(sdk.createClient).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
});
