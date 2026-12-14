/**
 * Package A (owner approved 2026-12-07): when a live conversation touches an
 * urgent safety concern, help is shown and the microphone is paused, without
 * suggesting that anything already sent can be taken back.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => {
  const listeners = new Map<string, ((arg?: unknown) => void)[]>();
  const tools = new Map<string, { onStart: (payload: { arguments: Record<string, unknown> }) => Promise<string> }>();
  const client = {
    registerToolCallHandler: vi.fn(
      (name: string, handler: { onStart: (payload: { arguments: Record<string, unknown> }) => Promise<string> }) => {
        tools.set(name, handler);
        return () => tools.delete(name);
      },
    ),
    tool: (name: string, args: Record<string, unknown>) => tools.get(name)!.onStart({ arguments: args }),
    addListener: vi.fn((event: string, callback: (arg?: unknown) => void) => {
      listeners.set(event, [...(listeners.get(event) ?? []), callback]);
    }),
    removeListener: vi.fn(),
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
      client.talk.mockClear();
      client.addContext.mockClear();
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

import AnamMyraPanel from './AnamMyraPanel';
import MyraCompanionHost from './MyraCompanionHost';
import { announceSessionChange } from '../session/sessionSignal';
import { resetBrowserSpeechStateForTests } from '../voice/browserSpeech';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import { en } from '../i18n/messages/en';
import { es } from '../i18n/messages/es';
import { subscribeUrgentHelp } from '../safety/urgentSignal';

let shown: (string | null)[] = [];
let unsubscribe: () => void;

beforeEach(() => {
  sdk.client.reset();
  sdk.client.muteInputAudio.mockClear();
  sdk.client.sendUserMessage.mockClear();
  sdk.client.stopStreaming.mockClear();
  resetBrowserSpeechStateForTests();
  window.history.replaceState(null, '', '/dashboard');
  shown = [];
  unsubscribe = subscribeUrgentHelp((concern) => shown.push(concern));
  vi.useFakeTimers();
});
afterEach(() => {
  unsubscribe();
  act(() => {
    setLanguage('en');
    resetLanguageForTests();
  });
  vi.useRealTimers();
});

async function goLive(consent = /I agree to a live video call/i, start = en.live.start): Promise<void> {
  render(<AnamMyraPanel />);
  fireEvent.click(screen.getByRole('checkbox', { name: consent }));
  fireEvent.click(screen.getByRole('button', { name: start }));
  await act(async () => {
    await Promise.resolve();
  });
  await act(async () => {
    sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    sdk.client.emit(sdk.AnamEvent.SESSION_READY);
  });
}

const contexts = () => sdk.client.addContext.mock.calls.map((call) => String(call[0])).join(String.fromCharCode(10));

function type(message: string): void {
  const box = screen.getByLabelText(en.live.textLabel);
  fireEvent.change(box, { target: { value: message } });
  fireEvent.submit(box.closest('form')!);
}

const say = (id: string, content: string) =>
  act(async () => {
    sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [{ id, role: 'user', content }]);
  });

describe('before a live call', () => {
  it('warns that speech goes to Anam and points urgent matters elsewhere', () => {
    render(<AnamMyraPanel />);

    expect(screen.getByText(en.live.urgentBefore)).toBeInTheDocument();
    expect(en.live.urgentBefore).toMatch(/Urgent help/);
    expect(en.live.consent).toMatch(/Anam, an outside company, receives my voice/);
  });

  it('tells Myra, not only the phrase check, to ask for no details', async () => {
    await goLive();

    expect(contexts()).toMatch(/do not ask for details/i);
    expect(contexts()).toMatch(/never ask for a child's name/i);
  });
});

describe('something urgent said aloud', () => {
  it('pauses the microphone, shows help and says what pausing cannot do', async () => {
    await goLive();

    await say('u1', 'My husband hits me');

    expect(sdk.client.muteInputAudio).toHaveBeenCalledTimes(1);
    expect(shown).toEqual(['partner-abuse']);
    expect(screen.getByText(en.live.pausedSpoken)).toBeInTheDocument();
    expect(en.live.pausedSpoken).toMatch(/already said was sent to Anam/);
    expect(en.live.pausedSpoken).toMatch(/does not take it back/);
    expect(screen.getByRole('button', { name: en.live.callMicrophoneOff })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: en.live.actionHeading })).not.toBeInTheDocument();
  });

  it('does not pause again for the same words, so the person stays in charge', async () => {
    await goLive();
    await say('u1', 'My husband hits me');
    fireEvent.click(screen.getByRole('button', { name: en.live.callMicrophoneOff }));

    await say('u1', 'My husband hits me');

    expect(sdk.client.muteInputAudio).toHaveBeenCalledTimes(1);
    expect(shown).toHaveLength(1);
  });

  it('ends the call if the microphone cannot be paused', async () => {
    await goLive();
    sdk.client.muteInputAudio.mockImplementationOnce(() => {
      throw new Error('no mute');
    });

    await say('u1', 'I want to kill myself');

    expect(sdk.client.stopStreaming).toHaveBeenCalled();
    expect(screen.queryByText(en.live.pausedSpoken)).not.toBeInTheDocument();
    expect(shown).toEqual(['self-harm']);
  });

  it('shows help again from the notice', async () => {
    await goLive();
    await say('u1', 'My husband hits me');

    fireEvent.click(screen.getByRole('button', { name: en.live.showUrgent }));

    expect(shown).toEqual(['partner-abuse', 'partner-abuse']);
  });

  it('speaks Spanish when Spanish is chosen', async () => {
    act(() => setLanguage('es'));
    await goLive(/Acepto una videollamada en vivo/i, es.live.start);

    await say('u1', 'Mi esposo me pega');

    expect(screen.getByText(es.live.pausedSpoken)).toBeInTheDocument();
    expect(es.live.pausedSpoken).toMatch(/no lo retira/);
    expect(es.live.urgentBefore).toMatch(/Ayuda urgente/);
    expect(es.live.consent).toMatch(/Anam, una empresa externa, recibe mi voz/);
  });
});

// Codex finding A-01: the notice kept saying the microphone was off.
describe('the urgent notice stays true', () => {
  const turnOn = () => fireEvent.click(screen.getByRole('button', { name: en.live.callMicrophoneOff }));

  it('after the microphone is turned on again', async () => {
    await goLive();
    await say('u1', 'My husband hits me');

    turnOn();

    expect(screen.queryByText(en.live.pausedSpoken)).not.toBeInTheDocument();
    expect(screen.getByText(en.live.resumedSpoken)).toBeInTheDocument();
    expect(en.live.resumedSpoken).toMatch(/microphone is on/i);
    expect(en.live.resumedSpoken).toMatch(/cannot be taken back/i);
    expect(en.live.resumedSpoken).not.toMatch(/microphone is off/i);

    fireEvent.click(screen.getByRole('button', { name: en.live.callMicrophoneOn }));

    expect(screen.getByText(en.live.pausedSpoken)).toBeInTheDocument();
  });

  it('after typing, then turning the microphone on', async () => {
    await goLive();
    type('Someone is abusing my daughter');

    turnOn();

    expect(screen.queryByText(en.live.pausedTyped)).not.toBeInTheDocument();
    expect(screen.getByText(en.live.resumedTyped)).toBeInTheDocument();
    expect(en.live.resumedTyped).toMatch(/was not sent to Anam/);
    expect(en.live.resumedTyped).toMatch(/microphone is on/i);
  });

  it.each([
    ['spoken', 'endedSpoken'],
    ['typed', 'endedTyped'],
  ] as const)('after the call has ended (%s)', async (how, key) => {
    await goLive();
    if (how === 'spoken') await say('u1', 'My husband hits me');
    else type('Someone is abusing my daughter');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.live.end }));
    });

    expect(screen.queryByText(en.live.pausedSpoken)).not.toBeInTheDocument();
    expect(screen.queryByText(en.live.pausedTyped)).not.toBeInTheDocument();
    expect(screen.getByText(en.live[key])).toBeInTheDocument();
    // Nothing is claimed about a microphone that may or may not have closed.
    expect(en.live[key]).not.toMatch(/microphone/i);
  });

  it('in Spanish too', async () => {
    act(() => setLanguage('es'));
    await goLive(/Acepto una videollamada en vivo/i, es.live.start);
    await say('u1', 'Mi esposo me pega');

    fireEvent.click(screen.getByRole('button', { name: es.live.callMicrophoneOff }));

    expect(screen.queryByText(es.live.pausedSpoken)).not.toBeInTheDocument();
    expect(screen.getByText(es.live.resumedSpoken)).toBeInTheDocument();
    expect(es.live.resumedSpoken).toMatch(/micrófono está encendido/i);
  });
});

describe('something urgent typed during a call', () => {
  it('is held back from Anam, and says so', async () => {
    await goLive();
    sdk.client.addContext.mockClear();

    type('Someone is abusing my daughter');

    expect(sdk.client.sendUserMessage).not.toHaveBeenCalled();
    expect(sdk.client.addContext).not.toHaveBeenCalled();
    expect(sdk.client.muteInputAudio).toHaveBeenCalledTimes(1);
    expect(shown).toEqual(['child-abuse']);
    expect(screen.getByText(en.live.pausedTyped)).toBeInTheDocument();
    expect(en.live.pausedTyped).toMatch(/was not sent to Anam/);
    expect(screen.queryByText('Someone is abusing my daughter')).not.toBeInTheDocument();
  });

  // Codex finding A-02: these reached the provider.
  it.each([
    ['I am cutting myself', 'self-harm'],
    ['Estamos en peligro', 'danger'],
    ['Mi esposo me esta pegando', 'partner-abuse'],
    // Codex finding A-04.
    ['I am in danger of losing my life', 'danger'],
    ['Estoy en peligro de perder el conocimiento', 'danger'],
    // Claude finding A-05.
    ['We are in danger of losing our home, and our lives', 'danger'],
    ['Estamos en peligro de perder la casa, y la vida', 'danger'],
    // Codex findings A-09 and A-10.
    ['My partner has a conviction for domestic violence', 'partner-abuse'],
    ['Mi madre tiene antecedentes por maltrato infantil', 'child-abuse'],
    ['My partner is threatening to kill me', 'partner-abuse'],
    ['Me está amenazando con un cuchillo', 'danger'],
  ])('holds back %j', async (words, concern) => {
    await goLive();

    type(words);

    expect(sdk.client.sendUserMessage).not.toHaveBeenCalled();
    expect(sdk.client.muteInputAudio).toHaveBeenCalledTimes(1);
    expect(shown).toEqual([concern]);
  });

  it('leaves ordinary messages alone', async () => {
    await goLive();

    type('What does this notice mean?');

    expect(sdk.client.sendUserMessage).toHaveBeenCalledWith('What does this notice mean?');
    expect(sdk.client.muteInputAudio).not.toHaveBeenCalled();
    expect(shown).toEqual([]);
  });
});

describe('urgent words that are also about a home', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) =>
        String(input) === '/api/auth/me'
          ? new Response(JSON.stringify({ user: { id: 'u_fictional' } }), {
              status: 200,
              headers: { 'X-PSC-Session-Ref': 'abcdefghijklmnop1234' },
            })
          : new Response('{}', { status: 401 }),
      ),
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const landlordPage = () => screen.queryByRole('heading', { name: 'Georgia Courts: landlord and tenant' });
  const words = 'We are in danger of losing our home';

  it('shows housing help for typed words and still sends nothing to Anam', async () => {
    await goLive();
    sdk.client.addContext.mockClear();

    await act(async () => type(words));

    expect(shown).toHaveLength(1);
    expect(landlordPage()).toBeInTheDocument();
    expect(sdk.client.sendUserMessage).not.toHaveBeenCalled();
    expect(sdk.client.addContext).not.toHaveBeenCalled();
  });

  it('shows housing help for spoken words and tells Myra only about the urgent help', async () => {
    await goLive();
    sdk.client.addContext.mockClear();

    await say('u1', words);

    expect(landlordPage()).toBeInTheDocument();
    expect(sdk.client.addContext).toHaveBeenCalledTimes(1);
    expect(contexts()).not.toMatch(/landlord and tenant/);
  });

  it('shows no places for an urgent concern that is not about a home', async () => {
    await goLive();

    await say('u1', 'My husband hits me');

    expect(landlordPage()).not.toBeInTheDocument();
  });

  it('does not pull the housing links back over a later request', async () => {
    await goLive();
    const heard = (...texts: string[]) =>
      act(async () => {
        sdk.client.emit(
          sdk.AnamEvent.MESSAGE_HISTORY_UPDATED,
          texts.map((content, index) => ({ id: `u${index}`, role: 'user', content })),
        );
      });

    await heard(words);
    await heard(words, 'I need help with child support');
    await heard(words, 'I need help with child support', 'Okay');

    expect(landlordPage()).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Places that may help' })).toBeInTheDocument();
  });

  it('shows them when the home is only in the rest of the sentence', async () => {
    await goLive();

    await say('u1', 'We are in danger');
    await say('u1', words);

    expect(landlordPage()).toBeInTheDocument();
  });

  it('still answers a request for eviction help typed after an urgent one', async () => {
    await goLive();
    await say('u1', 'My husband hits me');

    await act(async () => type('I need help with an eviction'));

    expect(landlordPage()).toBeInTheDocument();
  });
});

/** Owner decision of 2026-12-08: a manual ending tells the person how to carry on. */
describe('a manual end of a call points to the text guide', () => {
  const pass = (seconds: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(seconds * 1000);
    });

  it('after the End button', async () => {
    await goLive();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.live.end }));
    });

    expect(document.querySelector('.anam-live-status')).toHaveTextContent('The text guide below remains available.');
  });

  it.each([
    ['is refused', () => sdk.client.stopStreaming.mockRejectedValueOnce(new Error('teardown-failed'))],
    ['never answers', () => sdk.client.stopStreaming.mockReturnValueOnce(new Promise<void>(() => undefined))],
  ])('and when closing the call %s', async (_name, fail) => {
    await goLive();
    fail();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.live.end }));
    });
    await pass(11);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/may still be closing/i);
    expect(alert).toHaveTextContent(/Reload the page before starting another live session/);
  });

  it('in Spanish too', () => {
    for (const message of [es.live.statusStopped, es.live.statusClosing]) {
      expect(message).toMatch(/La guía de texto de abajo sigue disponible\./);
    }
  });
});

describe('a danger stated after a past charge', () => {
  it.each([
    'I was arrested and now he is committing domestic violence against me',
    'Me acusaron; estoy en peligro de violencia doméstica',
  ])('is held back from Anam when typed: "%s"', async (words) => {
    await goLive();

    await act(async () => type(words));

    expect(shown).toHaveLength(1);
    expect(sdk.client.sendUserMessage).not.toHaveBeenCalled();
  });
});

/** Review finding END-01: ending a minimised call hid the way on. */
describe('a call ended while Myra is minimised', () => {
  async function goLiveThenMinimise(): Promise<void> {
    render(<MyraCompanionHost />);
    fireEvent.click(screen.getByRole('button', { name: 'Ask Myra' }));
    // W11: the first press reveals consent in place; the second connects.
    fireEvent.click(screen.getByRole('button', { name: en.live.start }));
    fireEvent.click(screen.getByRole('checkbox', { name: /I agree to a live video call/i }));
    fireEvent.click(screen.getByRole('button', { name: en.live.start }));
    await act(async () => {
      await Promise.resolve();
    });
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
      sdk.client.emit(sdk.AnamEvent.SESSION_READY);
    });
    fireEvent.click(screen.getByRole('button', { name: en.companion.minimise }));
  }
  const status = () => document.querySelector('.anam-live-status');

  // Owner directive 2026-12-14 (oversized Myra after a tour ended): an ordinary
  // ending returns her to her original tile, which itself now says that the text
  // guide remains, instead of opening the full panel. END-01 still holds: the
  // way on is shown. An urgent ending still opens the full panel (see
  // callAftermath.test.tsx).
  const host = () => document.querySelector<HTMLElement>('.myra-companion')!;

  it('shows in her tile that the text guide is still there', async () => {
    await goLiveThenMinimise();
    expect(status()).not.toBeVisible();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.live.end }));
    });

    expect(status()).toBeVisible();
    expect(status()).toHaveTextContent('The text guide below remains available.');
    expect(host()).toHaveAttribute('data-state', 'minimised');
    expect(screen.getByRole('button', { name: 'Ask Myra' })).toBeVisible();
  });

  it('does so when the call ends from Anam’s side too', async () => {
    await goLiveThenMinimise();

    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_CLOSED, 'CONNECTION_CLOSED_CODE_WEBRTC_FAILURE');
      await Promise.resolve();
    });

    expect(status()).toBeVisible();
    expect(status()).toHaveTextContent('The text guide below remains available.');
    expect(host()).toHaveAttribute('data-state', 'minimised');
  });

  it('shows the connection-lost ending text in the tile, not only the generic note', async () => {
    await goLiveThenMinimise();

    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_CLOSED, 'CONNECTION_CLOSED_CODE_WEBRTC_FAILURE');
      await Promise.resolve();
    });

    expect(status()).toBeVisible();
    expect(status()).toHaveTextContent(en.live.endedConnection);
    expect(status()).not.toHaveTextContent(en.live.statusStopped);
  });

  it('shows the provider ending text in the tile when Anam closes the call', async () => {
    await goLiveThenMinimise();

    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_CLOSED, 'CONNECTION_CLOSED_CODE_SERVER_CLOSED_CONNECTION');
      await Promise.resolve();
    });

    expect(status()).toBeVisible();
    expect(status()).toHaveTextContent(en.live.endedProvider);
    expect(status()).not.toHaveTextContent(en.live.statusStopped);
  });

  it('opens the text guide from the tile afterwards, and the note goes', async () => {
    await goLiveThenMinimise();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.live.end }));
    });

    fireEvent.click(screen.getByRole('button', { name: 'Ask Myra' }));

    expect(host()).toHaveAttribute('data-state', 'expanded');
    expect(document.querySelector('.myra-companion-ended-note')).toBeNull();
  });
});

/** Review findings A-11 and H-02: the microphone could not be paused, so the call ended. */
describe('when the microphone cannot be paused', () => {
  const cannotMute = () =>
    sdk.client.muteInputAudio.mockImplementationOnce(() => {
      throw new Error('no mute');
    });
  const homeWords = 'I am in danger and need help with housing';
  const landlordPage = () => screen.queryByRole('heading', { name: 'Georgia Courts: landlord and tenant' });

  it('still says that what was said went to Anam', async () => {
    await goLive();
    cannotMute();

    await say('u1', 'My husband hits me');

    expect(screen.getByText(en.live.endedSpoken)).toBeInTheDocument();
    expect(screen.queryByText(en.live.pausedSpoken)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.live.showUrgent })).toBeInTheDocument();
  });

  it('still says that a typed message was not sent', async () => {
    await goLive();
    cannotMute();

    await act(async () => type('My husband hits me'));

    expect(screen.getByText(en.live.endedTyped)).toBeInTheDocument();
    expect(sdk.client.sendUserMessage).not.toHaveBeenCalled();
  });

  it('says the same in Spanish', async () => {
    act(() => setLanguage('es'));
    await goLive(/Acepto una videollamada en vivo/i, es.live.start);
    cannotMute();

    await say('u1', 'Mi esposo me pega');

    expect(screen.getByText(es.live.endedSpoken)).toBeInTheDocument();
  });

  it('warns that the microphone may still be on if the call cannot be closed either', async () => {
    await goLive();
    cannotMute();
    sdk.client.stopStreaming.mockRejectedValueOnce(new Error('teardown-failed'));

    await say('u1', 'My husband hits me');

    expect(screen.getByText(en.live.urgentUnclosed)).toBeInTheDocument();
    expect(en.live.urgentUnclosed).toMatch(/close or reload this page/i);
    expect(es.live.urgentUnclosed).toMatch(/cierre o recargue esta página/i);
  });

  it.each([
    ['typed', async () => act(async () => type(homeWords))],
    ['spoken', async () => say('u1', homeWords)],
  ])('keeps the housing links after %s words end the call', async (_how, tell) => {
    await goLive();
    cannotMute();

    await tell();

    expect(sdk.client.stopStreaming).toHaveBeenCalled();
    expect(landlordPage()).toBeInTheDocument();
  });

  it('keeps them when the person ends an urgent call themselves', async () => {
    await goLive();
    await act(async () => type(homeWords));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.live.end }));
    });

    expect(landlordPage()).toBeInTheDocument();
  });

  it('forgets the notice and the links when the sign-in changes', async () => {
    await goLive();
    cannotMute();
    await act(async () => type(homeWords));

    await act(async () => announceSessionChange());

    expect(screen.queryByText(en.live.endedTyped)).not.toBeInTheDocument();
    expect(landlordPage()).not.toBeInTheDocument();
  });
});

/** Review finding END-02: choosing "Text only" ended the call and hid what it said. */
describe('a call ended by choosing text only', () => {
  async function goLiveInCompanion(): Promise<void> {
    render(<MyraCompanionHost />);
    fireEvent.click(screen.getByRole('button', { name: 'Ask Myra' }));
    // W11: the first press reveals consent in place; the second connects.
    fireEvent.click(screen.getByRole('button', { name: en.live.start }));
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
  const chooseTextOnly = () =>
    act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Tour/ }));
      fireEvent.click(screen.getByRole('checkbox', { name: /Use less data: no video/i }));
    });
  const status = () => document.querySelector('.anam-live-status');

  afterEach(() => window.localStorage?.clear?.());

  it('shows that the text guide is still there', async () => {
    await goLiveInCompanion();

    await chooseTextOnly();

    expect(sdk.client.stopStreaming).toHaveBeenCalled();
    expect(status()).toBeVisible();
    expect(status()).toHaveTextContent('The text guide below remains available.');
    expect(screen.queryByRole('button', { name: en.live.startNew })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /I agree to a live Anam/i })).not.toBeInTheDocument();
  });

  it('keeps an urgent notice and its housing links in view', async () => {
    await goLiveInCompanion();
    await act(async () => type('I am in danger and need help with housing'));

    await chooseTextOnly();

    expect(screen.getByText(en.live.endedTyped)).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Georgia Courts: landlord and tenant' })).toBeVisible();
  });
});
