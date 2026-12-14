/**
 * Review finding A-12 (owner approved the correction 2026-12-08): an urgent
 * concern written in the guide during a live call must stop the microphone, and
 * the screen must say truthfully what the microphone is doing.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => {
  const listeners = new Map<string, ((arg?: unknown) => void)[]>();
  const client = {
    registerToolCallHandler: vi.fn(() => () => undefined),
    addListener: vi.fn((event: string, callback: (arg?: unknown) => void) => {
      listeners.set(event, [...(listeners.get(event) ?? []), callback]);
    }),
    removeListener: vi.fn(),
    streamToVideoElement: vi.fn(async (): Promise<void> => undefined),
    stopStreaming: vi.fn((): Promise<void> => Promise.resolve()),
    sendUserMessage: vi.fn(),
    addContext: vi.fn(),
    talk: vi.fn(async (): Promise<void> => undefined),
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
      SESSION_READY: 'SESSION_READY',
      CONNECTION_CLOSED: 'CONNECTION_CLOSED',
      MIC_PERMISSION_DENIED: 'MIC_PERMISSION_DENIED',
      MESSAGE_HISTORY_UPDATED: 'MESSAGE_HISTORY_UPDATED',
      MESSAGE_STREAM_EVENT_RECEIVED: 'MESSAGE_STREAM_EVENT_RECEIVED',
    },
  };
});
const anam = vi.hoisted(() => ({
  requestAnamToken: vi.fn(async () => ({ token: 'st_' + 'a'.repeat(40), attemptId: 'att_1', csrf: 'csrf_1' })),
  reportAnamAttempt: vi.fn(async () => true),
}));

vi.mock('@anam-ai/js-sdk', () => ({ createClient: sdk.createClient, AnamEvent: sdk.AnamEvent }));
vi.mock('./anamClient', () => anam);

import MyraCompanionHost from './MyraCompanionHost';
import { resetBrowserSpeechStateForTests } from '../voice/browserSpeech';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import { en } from '../i18n/messages/en';
import { es } from '../i18n/messages/es';
import { subscribeUrgentHelp } from '../safety/urgentSignal';

let shown: (string | null)[] = [];
let unsubscribe: () => void;

beforeEach(() => {
  sdk.client.reset();
  sdk.createClient.mockClear();
  sdk.client.muteInputAudio.mockClear();
  sdk.client.sendUserMessage.mockClear();
  sdk.client.stopStreaming.mockClear();
  sdk.client.streamToVideoElement.mockClear();
  anam.requestAnamToken.mockClear();
  resetBrowserSpeechStateForTests();
  window.history.replaceState(null, '', '/dashboard');
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 401, json: async () => ({}) })));
  shown = [];
  unsubscribe = subscribeUrgentHelp((concern) => shown.push(concern));
});
afterEach(() => {
  unsubscribe();
  vi.unstubAllGlobals();
  act(() => {
    setLanguage('en');
    resetLanguageForTests();
  });
});

const settle = () =>
  act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });

async function openAndStart(start = en.live.start, consent = /I agree to a live video call/i): Promise<void> {
  render(<MyraCompanionHost />);
  fireEvent.click(document.querySelector('.myra-companion-toggle')!);
  // W11: the first Start reveals consent in place; the second connects.
  fireEvent.click(screen.getByRole('button', { name: start }));
  fireEvent.click(screen.getByRole('checkbox', { name: consent }));
  fireEvent.click(screen.getByRole('button', { name: start }));
  await settle();
}

async function connect(): Promise<void> {
  await act(async () => {
    sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    sdk.client.emit(sdk.AnamEvent.SESSION_READY);
  });
}

async function goLive(start?: string, consent?: RegExp): Promise<void> {
  await openAndStart(start, consent);
  await connect();
}

/** W12: the written guide is one click away in the Tour menu or Type instead. */
async function write(words: string, form = 'Ask Myra a simulated question'): Promise<void> {
  let guide = screen.queryByRole('form', { name: form });
  if (guide === null) {
    const tour = screen.queryByRole('button', { name: /Tour|Recorrido/ });
    if (tour !== null) {
      fireEvent.click(tour);
      fireEvent.click(screen.getAllByText(/Written guide|Guía escrita/i)[0]!);
    } else {
      fireEvent.click(screen.getAllByRole('button', { name: /Type instead|Escribir en su lugar/i })[0]!);
    }
    guide = screen.getByRole('form', { name: form });
  }
  await act(async () => {
    fireEvent.change(guide.querySelector('input, textarea')!, { target: { value: words } });
    fireEvent.submit(guide);
  });
}

const status = () => document.querySelector('.anam-live-status');
const notice = () => document.querySelector('.anam-live-urgent');

describe('something urgent written in the guide during a live call', () => {
  it('stops the microphone and says so everywhere it is shown', async () => {
    await goLive();

    await write('My husband is strangling me');

    expect(sdk.client.muteInputAudio).toHaveBeenCalledTimes(1);
    expect(sdk.client.sendUserMessage).not.toHaveBeenCalled();
    expect(status()).toHaveTextContent(en.live.micMuted);
    expect(screen.getByRole('button', { name: en.live.callMicrophoneOff })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: en.live.callMicrophoneOn })).not.toBeInTheDocument();
    expect(notice()).toHaveTextContent(en.live.pausedTyped);
    expect(shown).toContain('partner-abuse');
  });

  it('does so in Spanish', async () => {
    act(() => setLanguage('es'));
    await goLive(es.live.start, /Acepto una videollamada en vivo/i);

    await write('Mi esposo me esta estrangulando', 'Hacer una pregunta simulada a Myra');

    expect(sdk.client.muteInputAudio).toHaveBeenCalledTimes(1);
    expect(notice()).toHaveTextContent(es.live.pausedTyped);
  });

  it('says the microphone is on again if the person turns it back on', async () => {
    await goLive();
    await write('My husband hits me');

    fireEvent.click(screen.getByRole('button', { name: en.live.callMicrophoneOff }));

    expect(status()).toHaveTextContent(en.live.micOn);
    expect(notice()).toHaveTextContent(en.live.resumedTyped);
  });

  it('stops it again for the next urgent message', async () => {
    await goLive();
    await write('My husband hits me');
    fireEvent.click(screen.getByRole('button', { name: en.live.callMicrophoneOff }));

    await write('I am in danger');

    expect(sdk.client.muteInputAudio).toHaveBeenCalledTimes(2);
    expect(notice()).toHaveTextContent(en.live.pausedTyped);
  });

  it('stops it while Myra is minimised too', async () => {
    await goLive();
    await write('I am in danger');
    // W12: the guide is not another row in the pill; the safety notice stays visible there.
    fireEvent.click(screen.getByRole('button', { name: en.companion.minimise }));

    expect(sdk.client.muteInputAudio).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: en.live.callMicrophoneOff })).toBeVisible();
    expect(notice()).toBeVisible();
  });

  it('ends the call if the microphone cannot be stopped', async () => {
    await goLive();
    sdk.client.muteInputAudio.mockImplementationOnce(() => {
      throw new Error('no mute');
    });

    await write('My husband hits me');

    expect(sdk.client.stopStreaming).toHaveBeenCalled();
    expect(notice()).toHaveTextContent(en.live.endedTyped);
    expect(screen.queryByText(en.live.pausedTyped)).not.toBeInTheDocument();
  });

  it('keeps saying that words already spoken were sent', async () => {
    await goLive();
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [{ id: 'u1', role: 'user', content: 'My husband hits me' }]);
    });
    fireEvent.click(screen.getByRole('button', { name: en.live.callMicrophoneOff }));

    await write('I am in danger');

    expect(status()).toHaveTextContent(en.live.micMuted);
    expect(notice()).toHaveTextContent(en.live.pausedSpoken);
    // Myra heard the spoken words; she is told nothing about the written ones.
    expect(sdk.client.addContext.mock.calls.filter((call) => /paused the microphone/i.test(String(call[0])))).toHaveLength(1);
  });

  it('leaves the microphone alone for an ordinary question', async () => {
    await goLive();

    await write('What does this notice mean?');

    expect(sdk.client.muteInputAudio).not.toHaveBeenCalled();
    expect(status()).toHaveTextContent(en.live.micOn);
    expect(notice()).toBeNull();
  });
});

describe('something urgent written while a call is still connecting', () => {
  it('mutes and ends it, so the microphone never starts sending', async () => {
    await openAndStart();

    await write('I am in danger');

    expect(sdk.client.muteInputAudio).toHaveBeenCalled();
    expect(sdk.client.stopStreaming).toHaveBeenCalled();
    expect(notice()).toHaveTextContent(en.live.endedTyped);
    await connect();
    expect(document.querySelector('[data-anam-phase="live"]')).toBeNull();
  });

  it('mutes one whose video is still starting, then closes it', async () => {
    let started: () => void = () => undefined;
    sdk.client.streamToVideoElement.mockImplementationOnce(() => new Promise<void>((resolve) => (started = resolve)));
    await openAndStart();

    await write('I am in danger');

    expect(sdk.client.muteInputAudio).toHaveBeenCalled();
    await act(async () => started());
    expect(sdk.client.stopStreaming).toHaveBeenCalled();
    expect(document.querySelector('[data-anam-phase="live"]')).toBeNull();
  });

  it('never creates a call that was still asking for its pass', async () => {
    let grant: (value: { token: string; attemptId: string; csrf: string }) => void = () => undefined;
    anam.requestAnamToken.mockImplementationOnce(() => new Promise((resolve) => (grant = resolve)));
    await openAndStart();

    await write('I am in danger');
    await act(async () => grant({ token: 'st_' + 'a'.repeat(40), attemptId: 'att_late', csrf: 'csrf_1' }));

    expect(sdk.createClient).not.toHaveBeenCalled();
    expect(notice()).toHaveTextContent(en.live.endedTyped);
  });
});

describe('something urgent written with no live call', () => {
  it('opens urgent help and claims nothing about a call', async () => {
    render(<MyraCompanionHost />);
    fireEvent.click(document.querySelector('.myra-companion-toggle')!);

    await write('I am in danger');

    expect(shown).toEqual(['danger']);
    expect(notice()).toBeNull();
    expect(sdk.client.muteInputAudio).not.toHaveBeenCalled();
  });

  it('warns that the microphone may still be on after a call that would not close', async () => {
    await goLive();
    sdk.client.stopStreaming.mockRejectedValueOnce(new Error('teardown-failed'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.live.end }));
    });

    await write('I am in danger');

    expect(notice()).toHaveTextContent(en.live.urgentUnclosed);
  });
});
