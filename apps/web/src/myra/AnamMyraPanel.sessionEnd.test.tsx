/**
 * Owner live test, December 13: the call ended at the app's 4:30 limit with no
 * spoken warning and no clock in the corner window. The SDK is mocked; no
 * provider session is started and no minutes are used.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => {
  const listeners = new Map<string, ((...args: unknown[]) => void)[]>();
  const client = {
    registerToolCallHandler: vi.fn(() => () => undefined),
    addListener: vi.fn((event: string, callback: (...args: unknown[]) => void) => {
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
    emit(event: string, ...args: unknown[]) {
      for (const callback of listeners.get(event) ?? []) callback(...args);
    },
    reset() {
      listeners.clear();
      client.talk.mockClear();
      client.stopStreaming.mockClear();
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
    },
  };
});
const anam = vi.hoisted(() => ({
  requestAnamToken: vi.fn(async () => ({ token: 'st_' + 'a'.repeat(40), attemptId: 'att_1', csrf: 'csrf_1', maxSessionSeconds: 270 })),
  reportAnamAttempt: vi.fn(async () => true),
}));

vi.mock('@anam-ai/js-sdk', () => ({ createClient: sdk.createClient, AnamEvent: sdk.AnamEvent }));
vi.mock('./anamClient', () => anam);

import AnamMyraPanel from './AnamMyraPanel';
import { resetCallGuardForTests } from './callGuard';
import { resetBrowserSpeechStateForTests } from '../voice/browserSpeech';
import { en } from '../i18n/messages/en';

beforeEach(() => {
  sdk.client.reset();
  sdk.createClient.mockClear();
  resetBrowserSpeechStateForTests();
  resetCallGuardForTests();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

async function goLive(faceOnly = false): Promise<ReturnType<typeof render>> {
  const view = render(<AnamMyraPanel faceOnly={faceOnly} />);
  if (faceOnly) view.rerender(<AnamMyraPanel faceOnly={false} />);
  fireEvent.click(screen.getByRole('checkbox', { name: /I agree to a live Anam avatar session/i }));
  fireEvent.click(screen.getByRole('button', { name: en.live.start }));
  await act(async () => {
    await Promise.resolve();
  });
  await act(async () => {
    sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    sdk.client.emit(sdk.AnamEvent.SESSION_READY);
  });
  if (faceOnly) view.rerender(<AnamMyraPanel faceOnly />);
  return view;
}

/** Keeps the call from ending as "quiet" while time passes. */
async function talkFor(seconds: number): Promise<void> {
  for (let i = 0; i < seconds; i += 20) {
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [{ id: `u${i}`, role: 'user', content: `still here ${i}` }]);
      await vi.advanceTimersByTimeAsync(Math.min(20, seconds - i) * 1000);
    });
  }
}

const spoken = () => sdk.client.talk.mock.calls.map((call) => String(call[0]));

describe('the end of a live conversation', () => {
  it('has Myra say once that about a minute is left, then once more about fifteen seconds before the end', async () => {
    await goLive();
    await talkFor(200);
    expect(spoken()).not.toContain(en.live.spoken.minuteLeft);
    await talkFor(12);
    expect(spoken().filter((text) => text === en.live.spoken.minuteLeft)).toHaveLength(1);
    expect(spoken()).not.toContain(en.live.spoken.finalWarning);
    await talkFor(44);
    expect(spoken().filter((text) => text === en.live.spoken.finalWarning)).toHaveLength(1);
    expect(spoken().filter((text) => text === en.live.spoken.minuteLeft)).toHaveLength(1);
  });

  it('shows the time left in the small corner window too', async () => {
    await goLive(true);
    expect(screen.getByRole('timer')).toBeVisible();
  });

  it('explains a lost connection and never starts another session by itself', async () => {
    await goLive();
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_CLOSED, 'CONNECTION_CLOSED_CODE_WEBRTC_FAILURE', 'ice failed');
    });
    expect(screen.getByText(/the connection to Anam was lost/)).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(sdk.createClient).toHaveBeenCalledTimes(1);
  });

  it('says when Anam ended the call from its side, with Anam’s own reason', async () => {
    await goLive();
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_CLOSED, 'CONNECTION_CLOSED_CODE_SERVER_CLOSED_CONNECTION', 'session closed by server');
    });
    expect(screen.getByText(/Anam ended the live conversation from its side\. Anam said: “session closed by server”\./)).toBeInTheDocument();
  });

  it('calls a provider usage limit a usage limit', async () => {
    await goLive();
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_CLOSED, 'CONNECTION_CLOSED_CODE_SERVER_CLOSED_CONNECTION', 'Usage limit reached for this plan');
    });
    expect(screen.getByText(/because a usage limit was reached/)).toBeInTheDocument();
    expect(sdk.createClient).toHaveBeenCalledTimes(1);
  });

  // Codex review of 2a6a2fa: C1 control characters were not removed.
  it('removes every control character from Anam’s reason', async () => {
    await goLive();
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_CLOSED, 'CONNECTION_CLOSED_CODE_SERVER_CLOSED_CONNECTION', 'closed\u009bby\u0085the\u0007server');
    });
    expect(screen.getByText(/Anam said: “closed by the server”\./)).toBeInTheDocument();
  });
});

/**
 * Review B1: the SDK shuts itself down after a server-closed or WebRTC-failure
 * close, but when its signalling client gives up it only emits the event and
 * expects the listener to release the microphone and peer connection. The panel
 * must stop the SDK on every remote close.
 */
describe('a remote close releases the SDK', () => {
  it.each([
    'CONNECTION_CLOSED_CODE_SIGNALLING_CLIENT_CONNECTION_FAILURE',
    'CONNECTION_CLOSED_CODE_SERVER_CLOSED_CONNECTION',
    'CONNECTION_CLOSED_CODE_WEBRTC_FAILURE',
  ])('stops the SDK after %s', async (code) => {
    await goLive();
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_CLOSED, code, '');
    });
    expect(sdk.client.stopStreaming).toHaveBeenCalled();
  });

  it('keeps the guard and warns when the remote teardown never confirms', async () => {
    sdk.client.stopStreaming.mockImplementationOnce(() => new Promise<void>(() => undefined));
    await goLive();
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_CLOSED, 'CONNECTION_CLOSED_CODE_SIGNALLING_CLIENT_CONNECTION_FAILURE', '');
    });

    // The teardown is still in flight: even with consent ticked, Start is held
    // and nothing claims it is over.
    fireEvent.click(screen.getByRole('checkbox', { name: /I agree to a live Anam avatar session/i }));
    expect(screen.getByRole('button', { name: en.live.startNew })).toBeDisabled();
    expect(screen.queryByRole('alert')).toBeNull();

    // The bounded wait expires without confirmation: keep the guard and warn.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_001);
    });
    expect(screen.getByRole('alert')).toHaveTextContent(en.live.errors.closing);
    expect(screen.getByText(en.live.statusClosing)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.live.startNew })).toBeDisabled();
    expect(anam.requestAnamToken).toHaveBeenCalledTimes(1);
    sdk.client.stopStreaming.mockImplementation(() => Promise.resolve());
  });
});

/**
 * Review section 2.2, U3: two quick Start clicks must not mint two tokens.
 * This test failed first (two tokens were requested); the synchronous start
 * guard in start() was added to make it pass.
 */
describe('a fast double Start', () => {
  it('requests exactly one token', async () => {
    let resolveToken: ((grant: { token: string; attemptId: string; csrf: string; maxSessionSeconds: number }) => void) | undefined;
    anam.requestAnamToken.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveToken = resolve;
      }),
    );
    render(<AnamMyraPanel />);
    fireEvent.click(screen.getByRole('checkbox', { name: /I agree to a live Anam avatar session/i }));
    const start = screen.getByRole('button', { name: en.live.start });

    await act(async () => {
      fireEvent.click(start);
      fireEvent.click(start);
    });

    expect(anam.requestAnamToken).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolveToken?.({ token: 'st_' + 'a'.repeat(40), attemptId: 'att_1', csrf: 'csrf_1', maxSessionSeconds: 270 });
    });
  });
});

/**
 * Review section 2.2, U2: a stop while the token request is still in flight.
 * The panel renders no End control while a start is connecting, so the
 * person's available stop at that moment is the companion's text-only choice,
 * which uses the same stopInternal path as End. This test passed the first
 * time: it is a regression test written after the code, not TDD.
 */
describe('a stop while the start token is in flight', () => {
  it('drops the late token, creates no client and reports the attempt stopped', async () => {
    let resolveToken: ((grant: { token: string; attemptId: string; csrf: string; maxSessionSeconds: number }) => void) | undefined;
    anam.requestAnamToken.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveToken = resolve;
      }),
    );
    const view = render(<AnamMyraPanel />);
    fireEvent.click(screen.getByRole('checkbox', { name: /I agree to a live Anam avatar session/i }));
    fireEvent.click(screen.getByRole('button', { name: en.live.start }));
    expect(anam.requestAnamToken).toHaveBeenCalledTimes(1);

    view.rerender(<AnamMyraPanel lowData />);
    await act(async () => {
      resolveToken?.({ token: 'st_' + 'a'.repeat(40), attemptId: 'att_1', csrf: 'csrf_1', maxSessionSeconds: 270 });
    });

    expect(sdk.createClient).not.toHaveBeenCalled();
    expect(anam.reportAnamAttempt).toHaveBeenCalledWith({ attemptId: 'att_1', action: 'stop', csrf: 'csrf_1' });
  });
});

/**
 * Codex review of 2a6a2fa asked for evidence on failure paths. These describe
 * behaviour the checkpoint already had: they are regression tests written after
 * the code, not test-first evidence.
 */
describe('failure paths near the end of a call (regression)', () => {
  it('keeps the clock and the limit when Myra cannot speak a notice (throws at once)', async () => {
    sdk.client.talk.mockImplementation(() => {
      throw new Error('not ready');
    });
    await goLive();
    await talkFor(275);
    expect(screen.getByText(/reached its time limit \(4:30\)/)).toBeInTheDocument();
    sdk.client.talk.mockReset();
    sdk.client.talk.mockImplementation(async () => undefined);
  });

  it('keeps the clock and the limit when speaking a notice fails later', async () => {
    sdk.client.talk.mockImplementation(() => Promise.reject(new Error('dropped')));
    await goLive();
    await talkFor(275);
    expect(screen.getByText(/reached its time limit \(4:30\)/)).toBeInTheDocument();
    sdk.client.talk.mockReset();
    sdk.client.talk.mockImplementation(async () => undefined);
  });

  it('keeps the clock when speaking a notice never finishes', async () => {
    sdk.client.talk.mockImplementation(() => new Promise<void>(() => undefined));
    await goLive();
    await talkFor(275);
    expect(screen.getByText(/reached its time limit \(4:30\)/)).toBeInTheDocument();
    sdk.client.talk.mockReset();
    sdk.client.talk.mockImplementation(async () => undefined);
  });

  it('quotes at most 120 characters of Anam’s reason', async () => {
    await goLive();
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_CLOSED, 'CONNECTION_CLOSED_CODE_SERVER_CLOSED_CONNECTION', 'b'.repeat(200));
    });
    expect(screen.getByText(new RegExp('“' + 'b'.repeat(120) + '”'))).toBeInTheDocument();
    expect(screen.queryByText(new RegExp('b'.repeat(121)))).not.toBeInTheDocument();
  });

  it.each([
    ['CONNECTION_CLOSED_CODE_WEBRTC_FAILURE', 'ice failed'],
    ['CONNECTION_CLOSED_CODE_SERVER_CLOSED_CONNECTION', 'usage limit'],
    ['CONNECTION_CLOSED_CODE_SIGNALLING_CLIENT_CONNECTION_FAILURE', ''],
  ])('asks for no new token after an unexpected %s ending', async (code, reason) => {
    anam.requestAnamToken.mockClear();
    await goLive();
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_CLOSED, code, reason);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000);
    });
    expect(anam.requestAnamToken).toHaveBeenCalledTimes(1);
    expect(sdk.createClient).toHaveBeenCalledTimes(1);
  });
});
