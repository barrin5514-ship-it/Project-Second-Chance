/**
 * Live Myra session length and safe, person-started continuation.
 *
 * Anam's Starter plan ends a conversation at 5 minutes with no warning, so the
 * app ends its own at 4:30 (server-held cap, 270 s) and warns at 4:00. A new
 * conversation is only ever started by the person: consent and Start are both
 * required again, the microphone never starts by itself, and the optional note
 * for Myra is shown first, held only in memory and sent only on a tick.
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
    registerToolCallHandler: vi.fn(() => () => undefined),
    streamToVideoElement: vi.fn(async (): Promise<void> => undefined),
    stopStreaming: vi.fn((): Promise<void> => Promise.resolve()),
    sendUserMessage: vi.fn(),
    addContext: vi.fn((_content: string) => undefined),
    talk: vi.fn(async (_content: string): Promise<void> => undefined),
    muteInputAudio: vi.fn(() => ({ isMuted: true })),
    unmuteInputAudio: vi.fn(() => ({ isMuted: false })),
    emit(event: string, arg?: unknown) {
      for (const callback of listeners.get(event) ?? []) callback(arg);
    },
    reset() {
      listeners.clear();
      for (const fn of [
        client.addListener,
        client.registerToolCallHandler,
        client.streamToVideoElement,
        client.stopStreaming,
        client.sendUserMessage,
        client.addContext,
        client.talk,
        client.muteInputAudio,
      ]) {
        fn.mockClear();
      }
      client.stopStreaming.mockImplementation((): Promise<void> => Promise.resolve());
      client.muteInputAudio.mockImplementation(() => ({ isMuted: true }));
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

const GRANT = { token: 'st_' + 'a'.repeat(40), attemptId: 'att_1', csrf: 'csrf_1', maxSessionSeconds: 270 };
const anam = vi.hoisted(() => ({
  requestAnamToken: vi.fn(),
  reportAnamAttempt: vi.fn(async () => true),
}));

vi.mock('@anam-ai/js-sdk', () => ({ createClient: sdk.createClient, AnamEvent: sdk.AnamEvent }));
vi.mock('./anamClient', () => anam);

import AnamMyraPanel from './AnamMyraPanel';
import { announceSessionChange } from '../session/sessionSignal';
import { callMayBeOpen, resetCallGuardForTests } from './callGuard';
import { resetBrowserSpeechStateForTests } from '../voice/browserSpeech';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import { en } from '../i18n/messages/en';
import { es } from '../i18n/messages/es';
import { subscribeUrgentHelp } from '../safety/urgentSignal';

const CONSENT_EN = /I agree to a live video call/i;
let helpShown: (string | null)[] = [];
let unsubscribe: () => void;

beforeEach(() => {
  sdk.client.reset();
  sdk.createClient.mockClear();
  anam.requestAnamToken.mockReset();
  anam.requestAnamToken.mockResolvedValue(GRANT);
  anam.reportAnamAttempt.mockReset();
  anam.reportAnamAttempt.mockResolvedValue(true);
  resetBrowserSpeechStateForTests();
  resetCallGuardForTests();
  window.history.replaceState(null, '', '/dashboard/action-plan');
  helpShown = [];
  unsubscribe = subscribeUrgentHelp((concern) => helpShown.push(concern));
  vi.useFakeTimers();
});

afterEach(() => {
  unsubscribe();
  act(() => {
    setLanguage('en');
    resetLanguageForTests();
  });
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function startFromIdle(startName: string = en.live.start, consent: RegExp = CONSENT_EN): Promise<void> {
  fireEvent.click(screen.getByRole('checkbox', { name: consent }));
  fireEvent.click(screen.getByRole('button', { name: startName }));
  await act(async () => {
    await Promise.resolve();
  });
}

async function connect(ready = true): Promise<void> {
  await act(async () => {
    sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    if (ready) sdk.client.emit(sdk.AnamEvent.SESSION_READY);
  });
}

async function goLive(): Promise<void> {
  render(<AnamMyraPanel />);
  await startFromIdle();
  await connect();
}

/** Time passes while the person keeps the call busy, so the quiet rule never fires. */
async function advance(seconds: number): Promise<void> {
  let left = seconds;
  while (left > 0) {
    const step = Math.min(left, 20);
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.MESSAGE_STREAM_EVENT_RECEIVED, { id: 'x', role: 'user', content: '' });
      await vi.advanceTimersByTimeAsync(step * 1000);
    });
    left -= step;
  }
}

const say = (id: string, content: string) =>
  act(async () => {
    sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [{ id, role: 'user', content }]);
  });

/** The sign-in change travels by BroadcastChannel, which needs real event-loop turns even under fake timers. */
async function signInChanges(): Promise<void> {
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

const warning = () => screen.queryByText(/about 30 seconds left/i);
const continueButton = () => screen.queryByRole('button', { name: en.live.continueButton });
const noteBox = () => screen.queryByText(/App note, not spoken by the person/);

/** Lets one conversation run into its limit, ready for the person to decide what next. */
async function runToLimit(): Promise<void> {
  await goLive();
  await advance(270);
}

describe('the 4:30 limit and the 4:00 warning', () => {
  it('warns at 4:00, not before, then ends the call cleanly at 4:30', async () => {
    await goLive();

    await advance(239);
    expect(warning()).toBeNull();

    await advance(1);
    const notice = warning();
    expect(notice).not.toBeNull();
    expect(notice).toHaveAttribute('role', 'status');
    expect(notice).toHaveAttribute('aria-live', 'polite');
    expect(notice!.textContent).toMatch(/end by itself/i);
    expect(notice!.textContent).toMatch(/4:30/);
    expect(notice!.textContent).toMatch(/Continue with Myra/);
    expect(sdk.client.stopStreaming).not.toHaveBeenCalled();

    await advance(29);
    expect(sdk.client.stopStreaming).not.toHaveBeenCalled();

    await advance(1);
    expect(sdk.client.stopStreaming).toHaveBeenCalledTimes(1);
    expect(anam.reportAnamAttempt).toHaveBeenCalledWith({ attemptId: 'att_1', action: 'stop', csrf: 'csrf_1' });
    expect(callMayBeOpen()).toBe(false);
    expect(screen.getByText(/reached its time limit/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: en.live.mute })).toBeNull();
    expect(warning()).toBeNull();
  });

  it('follows the cap the server sent, not a number of its own', async () => {
    anam.requestAnamToken.mockResolvedValue({ ...GRANT, maxSessionSeconds: 90 });
    await goLive();

    await advance(59);
    expect(warning()).toBeNull();
    await advance(1);
    expect(warning()).not.toBeNull();
    await advance(29);
    expect(sdk.client.stopStreaming).not.toHaveBeenCalled();
    await advance(1);
    expect(sdk.client.stopStreaming).toHaveBeenCalledTimes(1);
  });

  it('does not read the time left out loud every second', async () => {
    await goLive();
    await advance(10);
    const status = document.querySelector('.anam-live-status')!;
    const before = status.textContent;
    await advance(5);
    expect(status.textContent).toBe(before);
    expect(status.textContent).not.toMatch(/\d:\d\d/);
    const clock = screen.getByRole('timer');
    expect(clock).toHaveTextContent(/Time left: 4:\d\d/);
    expect(clock).not.toHaveAttribute('aria-live', 'polite');
  });

  it('keeps urgent handling working while the warning is showing', async () => {
    await goLive();
    await advance(245);
    expect(warning()).not.toBeNull();

    await say('u1', 'My husband hits me');

    expect(helpShown).toEqual(['partner-abuse']);
    expect(sdk.client.muteInputAudio).toHaveBeenCalledTimes(1);
    expect(screen.getByText(en.live.pausedSpoken)).toBeInTheDocument();
    expect(warning()).not.toBeNull();
  });

  it('claims no clean ending, and offers no continuing, when the stop cannot be confirmed', async () => {
    sdk.client.stopStreaming.mockImplementation(() => new Promise<void>(() => undefined));
    await goLive();
    await advance(270);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_001);
    });

    expect(screen.getByRole('alert')).toHaveTextContent(/may still be closing/i);
    expect(continueButton()).toBeNull();
    expect(screen.getByRole('button', { name: en.live.startNew })).toBeDisabled();
  });

  it('speaks the same warning and ending in Spanish', async () => {
    act(() => setLanguage('es'));
    render(<AnamMyraPanel />);
    await startFromIdle(es.live.start, /Acepto una videollamada en vivo/i);
    await connect();
    await advance(240);
    expect(screen.getByText(/unos 30 segundos/i)).toHaveAttribute('role', 'status');
    await advance(30);
    expect(screen.getByRole('button', { name: es.live.continueButton })).toBeInTheDocument();
  });
});

describe('continuing is always the person\'s own action', () => {
  it('offers Continue after the time limit but starts nothing by itself', async () => {
    await runToLimit();
    expect(continueButton()).toBeInTheDocument();

    await advance(20 * 60);

    expect(anam.requestAnamToken).toHaveBeenCalledTimes(1);
    expect(sdk.createClient).toHaveBeenCalledTimes(1);
    expect(sdk.client.streamToVideoElement).toHaveBeenCalledTimes(1);
  });

  it('does not retry by itself after a failed start', async () => {
    const failure = Object.assign(new Error('x'), { name: 'AnamUnavailableError' });
    anam.requestAnamToken.mockRejectedValue(failure);
    render(<AnamMyraPanel />);
    await startFromIdle();
    expect(screen.getByRole('alert')).toBeInTheDocument();

    await advance(120);

    expect(anam.requestAnamToken).toHaveBeenCalledTimes(1);
    expect(sdk.client.streamToVideoElement).not.toHaveBeenCalled();
  });

  it('keeps the microphone off, and Start disabled, until consent is ticked and Start is pressed', async () => {
    await runToLimit();
    fireEvent.click(continueButton()!);

    expect(sdk.client.streamToVideoElement).toHaveBeenCalledTimes(1);
    expect(anam.requestAnamToken).toHaveBeenCalledTimes(1);
    const start = screen.getByRole('button', { name: en.live.startNew });
    expect(start).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: CONSENT_EN })).not.toBeChecked();

    fireEvent.click(screen.getByRole('checkbox', { name: CONSENT_EN }));
    expect(anam.requestAnamToken).toHaveBeenCalledTimes(1);
    expect(sdk.client.streamToVideoElement).toHaveBeenCalledTimes(1);

    anam.requestAnamToken.mockResolvedValue({ ...GRANT, attemptId: 'att_2' });
    fireEvent.click(start);
    await act(async () => {
      await Promise.resolve();
    });
    expect(anam.requestAnamToken).toHaveBeenCalledTimes(2);
    expect(sdk.client.streamToVideoElement).toHaveBeenCalledTimes(2);
  });

  it('is also offered after the person ends the call, but not while it is live', async () => {
    await goLive();
    expect(continueButton()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: en.live.end }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(continueButton()).toBeInTheDocument();
  });

  it('is not offered after something urgent', async () => {
    await goLive();
    sdk.client.muteInputAudio.mockImplementationOnce(() => {
      throw new Error('no mute');
    });
    await say('u1', 'I want to kill myself');
    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByRole('button', { name: en.live.startNew })).toBeInTheDocument();
    expect(continueButton()).toBeNull();
  });
});

describe('the optional note for Myra', () => {
  async function openNote(): Promise<void> {
    fireEvent.click(continueButton()!);
  }
  const sendBox = () => screen.getByRole('checkbox', { name: en.live.continueSendNote });

  it('shows the exact note first, and says Anam receives it', async () => {
    await runToLimit();
    await openNote();

    const note = noteBox()!;
    expect(note.textContent).toContain('"Action plan"');
    expect(note.textContent).toMatch(/time limit/);
    expect(sendBox()).not.toBeChecked();
    expect(screen.getByText(/Anam receives the note/i)).toBeInTheDocument();
    expect(sdk.client.sendUserMessage).not.toHaveBeenCalled();
  });

  it('is not sent unless it is ticked', async () => {
    await runToLimit();
    await openNote();
    anam.requestAnamToken.mockResolvedValue({ ...GRANT, attemptId: 'att_2' });
    await startFromIdle(en.live.startNew);
    await connect();

    expect(sdk.client.sendUserMessage).not.toHaveBeenCalled();
    expect(sdk.client.talk).toHaveBeenCalled();
  });

  it('is sent once, exactly as shown, only after the new session is ready', async () => {
    await runToLimit();
    await openNote();
    fireEvent.click(sendBox());
    const shown = noteBox()!.textContent;
    sdk.client.sendUserMessage.mockClear();
    sdk.client.talk.mockClear();
    anam.requestAnamToken.mockResolvedValue({ ...GRANT, attemptId: 'att_2' });
    await startFromIdle(en.live.startNew);

    await connect(false);
    expect(sdk.client.sendUserMessage).not.toHaveBeenCalled();

    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.SESSION_READY);
    });
    expect(sdk.client.sendUserMessage).toHaveBeenCalledTimes(1);
    expect(sdk.client.sendUserMessage).toHaveBeenCalledWith(shown);
    // The note asks Myra to welcome the person back, so the scripted greeting is not also spoken.
    expect(sdk.client.talk).not.toHaveBeenCalled();
    // It is a one-off: a later change of mind about nothing re-sends it.
    await advance(30);
    expect(sdk.client.sendUserMessage).toHaveBeenCalledTimes(1);
  });

  it('leaves the person\'s own words out unless they tick to include them', async () => {
    render(<AnamMyraPanel />);
    await startFromIdle();
    await connect();
    await say('u1', 'I need to answer a letter from my landlord');
    await advance(270);
    await openNote();

    expect(noteBox()!.textContent).not.toMatch(/answer a letter/);
    fireEvent.click(screen.getByRole('checkbox', { name: en.live.continueIncludeSaid }));
    expect(noteBox()!.textContent).toContain('"I need to answer a letter from my landlord"');
  });

  it('is dropped, not sent, if something urgent comes up before it would be sent', async () => {
    await runToLimit();
    await openNote();
    fireEvent.click(sendBox());
    anam.requestAnamToken.mockResolvedValue({ ...GRANT, attemptId: 'att_2' });
    await startFromIdle(en.live.startNew);
    await connect(false);

    await say('u1', 'My husband hits me');
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.SESSION_READY);
    });

    expect(helpShown).toEqual(['partner-abuse']);
    expect(sdk.client.sendUserMessage).not.toHaveBeenCalled();
  });

  it('is dropped when the sign-in changes while it is still being read', async () => {
    await runToLimit();
    await openNote();
    await signInChanges();
    expect(noteBox()).toBeNull();
    expect(continueButton()).toBeNull();
    expect(sdk.client.sendUserMessage).not.toHaveBeenCalled();
  });

  it('is not sent when the sign-in changes after Start but before the session is ready', async () => {
    await runToLimit();
    await openNote();
    fireEvent.click(sendBox());
    anam.requestAnamToken.mockResolvedValue({ ...GRANT, attemptId: 'att_2' });
    await startFromIdle(en.live.startNew);
    await connect(false);

    await signInChanges();
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.SESSION_READY);
    });

    expect(sdk.client.sendUserMessage).not.toHaveBeenCalled();
  });

  it('is dropped after ten minutes unread', async () => {
    await runToLimit();
    await openNote();
    expect(noteBox()).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10 * 60 * 1000 + 1000);
    });

    expect(noteBox()).toBeNull();
    expect(continueButton()).toBeInTheDocument();
  });

  it('is dropped when the person says no, and again by a new Continue', async () => {
    await runToLimit();
    await openNote();
    fireEvent.click(screen.getByRole('button', { name: en.live.continueCancel }));
    expect(noteBox()).toBeNull();
    expect(continueButton()).toBeInTheDocument();
  });

  it('is never written to browser storage', async () => {
    const local = vi.spyOn(Storage.prototype, 'setItem');
    await runToLimit();
    await openNote();
    fireEvent.click(sendBox());
    anam.requestAnamToken.mockResolvedValue({ ...GRANT, attemptId: 'att_2' });
    await startFromIdle(en.live.startNew);
    await connect();

    expect(sdk.client.sendUserMessage).toHaveBeenCalledTimes(1);
    expect(local).not.toHaveBeenCalled();
    expect(JSON.stringify({ ...window.localStorage })).not.toMatch(/App note/);
    expect(JSON.stringify({ ...window.sessionStorage })).not.toMatch(/App note/);
  });

  it('is explained in Spanish, with the note itself shown as it would be sent', async () => {
    act(() => setLanguage('es'));
    render(<AnamMyraPanel />);
    await startFromIdle(es.live.start, /Acepto una videollamada en vivo/i);
    await connect();
    await advance(270);
    fireEvent.click(screen.getByRole('button', { name: es.live.continueButton }));

    expect(screen.getByRole('checkbox', { name: es.live.continueSendNote })).not.toBeChecked();
    expect(screen.getByText(/Anam recibe la nota/i)).toBeInTheDocument();
    expect(noteBox()).toBeInTheDocument();
  });
});
