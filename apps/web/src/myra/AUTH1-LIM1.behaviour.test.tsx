/**
 * Owner directive 2026-12-13: reliable sign-in detection and recovery, and no
 * app-imposed time, silence or hidden-tab ending. The SDK and the token client
 * are mocked; no provider session is started and no minutes are used.
 *
 * These are behaviour tests, written before the implementation.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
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
      client.talk.mockReset();
      client.talk.mockImplementation(async () => undefined);
      client.stopStreaming.mockReset();
      client.stopStreaming.mockImplementation(() => Promise.resolve());
      client.streamToVideoElement.mockReset();
      client.streamToVideoElement.mockImplementation(async () => undefined);
      client.addContext.mockClear();
      client.sendUserMessage.mockClear();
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
    },
  };
});

const GRANT = {
  token: 'st_' + 'a'.repeat(40),
  attemptId: 'att_1',
  csrf: 'csrf_1',
  providerSessionSeconds: 300,
};

const anam = vi.hoisted(() => ({
  requestAnamToken: vi.fn(),
  reportAnamAttempt: vi.fn(async (_input: { attemptId: string; action: 'started' | 'stop'; csrf: string }) => true),
}));

vi.mock('@anam-ai/js-sdk', () => ({ createClient: sdk.createClient, AnamEvent: sdk.AnamEvent }));
vi.mock('./anamClient', () => anam);

import AnamMyraPanel from './AnamMyraPanel';
import { announceSessionChange } from '../session/sessionSignal';
import { resetCallGuardForTests } from './callGuard';
import { resetBrowserSpeechStateForTests } from '../voice/browserSpeech';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import { en } from '../i18n/messages/en';

const CONSENT = /I agree to a live video call/i;
const SIGNED_OUT_EN = 'Sign in to talk with Myra live.';
const KEEP_ALIVE_NOTICE_EN = 'Your sign-in ended. Your call continues; sign in again afterwards.';
const PROVIDER_REFUSED_EN =
  "Anam did not accept a new live call right now. The plan's minutes may be used up. You can type instead.";

let authReplies: { status: number }[] = [];
let authCalls: { url: string; init?: RequestInit }[] = [];

const authFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  if (url === '/api/auth/me') {
    authCalls.push({ url, init });
    const next = authReplies.length > 0 ? authReplies.shift()! : { status: 200 };
    return new Response(JSON.stringify(next.status === 200 ? { user: { id: 'usr_test' } } : { error: 'unauthenticated' }), {
      status: next.status,
      headers: { 'X-PSC-Session-Ref': 'abcdefghijklmnop1234' },
    });
  }
  return new Response('{}', { status: 404 });
});

const activity = (headers: HeadersInit | undefined): string | null =>
  headers === undefined ? null : new Headers(headers).get('X-PSC-Session-Activity');

const authCallsMade = () => authCalls;

beforeEach(() => {
  vi.stubGlobal('fetch', authFetch);
  authFetch.mockClear();
  authReplies = [];
  authCalls = [];
  sdk.client.reset();
  sdk.createClient.mockClear();
  anam.requestAnamToken.mockReset();
  anam.requestAnamToken.mockResolvedValue(GRANT);
  anam.reportAnamAttempt.mockReset();
  anam.reportAnamAttempt.mockResolvedValue(true);
  resetBrowserSpeechStateForTests();
  resetCallGuardForTests();
  resetLanguageForTests();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.unstubAllGlobals();
  act(() => {
    setLanguage('en');
    resetLanguageForTests();
  });
  vi.useRealTimers();
  delete (document as unknown as Record<string, unknown>).visibilityState;
});

/** Lets the early sign-in check settle. */
async function settleAuth(): Promise<void> {
  await act(async () => {
    for (let turn = 0; turn < 4; turn += 1) await Promise.resolve();
  });
}

/** BroadcastChannel delivery needs real event-loop turns even under fake timers. */
async function deliverSessionChange(): Promise<void> {
  await act(async () => {
    announceSessionChange();
    for (let turn = 0; turn < 3; turn += 1) {
      await new Promise<void>((resolve) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => {
          channel.port1.close();
          resolve();
        };
        channel.port2.postMessage(0);
      });
    }
  });
}

async function goLive(seconds = 0): Promise<void> {
  render(<AnamMyraPanel />);
  await settleAuth();
  fireEvent.click(screen.getByRole('checkbox', { name: CONSENT }));
  fireEvent.click(screen.getByRole('button', { name: en.live.start }));
  await act(async () => {
    await Promise.resolve();
  });
  await act(async () => {
    sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    sdk.client.emit(sdk.AnamEvent.SESSION_READY);
  });
  if (seconds > 0) await advance(seconds, true);
}

/** Time passes; `keepBusy` emits speech events so the old quiet rule cannot fire. */
async function advance(seconds: number, keepBusy = false): Promise<void> {
  let left = seconds;
  let step = 0;
  while (left > 0) {
    const chunk = Math.min(20, left);
    await act(async () => {
      if (keepBusy) {
        sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [
          { id: `busy-${step}`, role: 'user', content: `still here ${step}` },
        ]);
      }
      await vi.advanceTimersByTimeAsync(chunk * 1000);
    });
    left -= chunk;
    step += 1;
  }
}

const spoken = () => sdk.client.talk.mock.calls.map((call) => String(call[0]));

describe('AUTH-1 sign-in detection and recovery', () => {
  it('shows only sign-in and type instead when signed out, with no microphone step, consent or Start', async () => {
    authReplies = [{ status: 401 }];
    render(<AnamMyraPanel />);
    await settleAuth();

    expect(screen.getByText(SIGNED_OUT_EN)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: en.live.start })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: CONSENT })).toBeNull();
    // The microphone step is not rendered, so no microphone can be requested.
    expect(screen.queryByRole('button', { name: /Turn on microphone/i })).toBeNull();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/account?next=dashboard');
    expect(screen.getByRole('button', { name: en.live.typeInstead })).toBeInTheDocument();
  });

  it('shows the same signed-out state in Spanish', async () => {
    act(() => setLanguage('es'));
    authReplies = [{ status: 401 }];
    render(<AnamMyraPanel />);
    await settleAuth();

    expect(screen.getByText('Inicie sesión para hablar con Myra en vivo.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Iniciar sesión' })).toHaveAttribute('href', '/account?next=dashboard');
    expect(screen.getByRole('button', { name: 'Escribir en su lugar' })).toBeInTheDocument();
  });

  it('checks again at Start and goes to sign-in without requesting a token when the session expired', async () => {
    authReplies = [{ status: 200 }, { status: 401 }];
    render(<AnamMyraPanel />);
    await settleAuth();
    fireEvent.click(screen.getByRole('checkbox', { name: CONSENT }));
    fireEvent.click(screen.getByRole('button', { name: en.live.start }));
    await act(async () => {
      for (let turn = 0; turn < 4; turn += 1) await Promise.resolve();
    });

    expect(anam.requestAnamToken).not.toHaveBeenCalled();
    expect(screen.getByText(SIGNED_OUT_EN)).toBeInTheDocument();
  });

  it('turns a token-route 401 into the same signed-out state, never a generic error', async () => {
    anam.requestAnamToken.mockRejectedValueOnce(Object.assign(new Error('expired'), { name: 'AnamAuthError' }));
    render(<AnamMyraPanel />);
    await settleAuth();
    fireEvent.click(screen.getByRole('checkbox', { name: CONSENT }));
    fireEvent.click(screen.getByRole('button', { name: en.live.start }));
    await act(async () => {
      for (let turn = 0; turn < 4; turn += 1) await Promise.resolve();
    });

    expect(screen.getByText(SIGNED_OUT_EN)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: en.live.start })).toBeNull();
  });

  it('clears the startup timer after a token-route 401, so no late timeout error appears', async () => {
    anam.requestAnamToken.mockRejectedValueOnce(Object.assign(new Error('expired'), { name: 'AnamAuthError' }));
    render(<AnamMyraPanel />);
    await settleAuth();
    fireEvent.click(screen.getByRole('checkbox', { name: CONSENT }));
    fireEvent.click(screen.getByRole('button', { name: en.live.start }));
    await act(async () => {
      for (let turn = 0; turn < 4; turn += 1) await Promise.resolve();
    });
    expect(screen.getByText(SIGNED_OUT_EN)).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(25_000);
    });

    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText(SIGNED_OUT_EN)).toBeInTheDocument();
  });

  it('sends a non-passive sign-in check every five minutes during a call, and stops when the call ends', async () => {
    await goLive();
    const before = authCallsMade().length;
    await advance(5 * 60, false);

    const during = authCallsMade().slice(before);
    expect(during.length).toBeGreaterThanOrEqual(1);
    expect(activity(during[0]!.init?.headers)).not.toBe('passive');

    fireEvent.click(screen.getByRole('button', { name: en.live.end }));
    await act(async () => {
      await Promise.resolve();
    });
    const afterEnd = authCallsMade().length;
    await advance(10 * 60, false);
    expect(authCallsMade().length).toBe(afterEnd);
  });

  it('does not end the call when a keep-alive answers 401, and shows the notice', async () => {
    await goLive();
    authReplies = [{ status: 401 }];
    await advance(5 * 60, false);

    expect(screen.getByText(KEEP_ALIVE_NOTICE_EN)).toBeInTheDocument();
    expect(sdk.client.stopStreaming).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: en.live.end })).toBeInTheDocument();
  });

  it('still ends a live call when Leave quickly signs the person out', async () => {
    await goLive();
    await deliverSessionChange();

    expect(sdk.client.stopStreaming).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: en.live.end })).toBeNull();
  });
});

describe('LIM-1 no app-imposed time, silence or hidden-tab ending', () => {
  it('keeps the call live after silence, a hidden tab and more than the old app time', async () => {
    await goLive();
    await advance(320, true);
    expect(sdk.client.stopStreaming).not.toHaveBeenCalled();

    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await advance(60, false);
    expect(sdk.client.stopStreaming).not.toHaveBeenCalled();

    // Silence alone must not end it either.
    await advance(90, false);
    expect(sdk.client.stopStreaming).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: en.live.end })).toBeInTheDocument();
  });

  it('speaks a warning 60 seconds and 15 seconds before the provider length, and never ends the call for it', async () => {
    anam.requestAnamToken.mockResolvedValue({ ...GRANT, providerSessionSeconds: 180 });
    await goLive();

    await advance(119, true);
    expect(spoken().filter((line) => line === en.live.spoken.minuteLeft)).toHaveLength(0);

    await advance(1, true);
    expect(spoken().filter((line) => line === en.live.spoken.minuteLeft)).toHaveLength(1);
    expect(screen.getAllByText(en.live.spoken.minuteLeft)).toHaveLength(1);

    await advance(44, true);
    expect(spoken().filter((line) => line === en.live.spoken.finalWarning)).toHaveLength(0);

    await advance(1, true);
    expect(spoken().filter((line) => line === en.live.spoken.finalWarning)).toHaveLength(1);
    expect(screen.getAllByText(en.live.spoken.finalWarning)).toHaveLength(1);
    expect(sdk.client.stopStreaming).not.toHaveBeenCalled();

    // Past the provider length the app still does not end it; Anam decides.
    await advance(40, true);
    expect(sdk.client.stopStreaming).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: en.live.end })).toBeInTheDocument();
  });

  it('shows one provider-refused message with both actions', async () => {
    anam.requestAnamToken.mockRejectedValueOnce(
      Object.assign(new Error('provider-refused'), { name: 'AnamProviderRefusedError' }),
    );
    render(<AnamMyraPanel />);
    await settleAuth();
    fireEvent.click(screen.getByRole('checkbox', { name: CONSENT }));
    fireEvent.click(screen.getByRole('button', { name: en.live.start }));
    await act(async () => {
      for (let turn = 0; turn < 4; turn += 1) await Promise.resolve();
    });

    expect(screen.getByText(PROVIDER_REFUSED_EN)).toBeInTheDocument();
    const alert = screen.getByRole('alert');
    expect(within(alert).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(within(alert).getByRole('button', { name: en.live.typeInstead })).toBeInTheDocument();
    expect(screen.queryByText(/minutes for today are used up/i)).toBeNull();
  });

  it('records an SDK SERVER_WARNING in panel state without showing its text', async () => {
    await goLive();
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.SERVER_WARNING, 'server says the plan is nearly used');
    });

    expect(document.querySelector('[data-server-warning="recorded"]')).not.toBeNull();
    expect(screen.queryByText(/server says the plan is nearly used/)).toBeNull();
  });
});
