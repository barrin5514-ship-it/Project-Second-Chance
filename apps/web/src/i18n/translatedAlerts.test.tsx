/**
 * E1-S3 i18n, coverage pass: the live Anam panel's error alerts and the
 * privacy view's Anam summary follow the selected language. English stays the
 * default and unchanged, and the Spanish carries exactly the same meaning:
 * "may still be closing" keeps its uncertainty and still requires a reload.
 * What the English-only Myra is told stays English.
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => {
  const listeners = new Map<string, ((arg?: unknown) => void)[]>();
  const toolHandlers = new Map<string, { onStart?: (payload: { arguments?: Record<string, unknown> }) => Promise<string | void> }>();
  const client = {
    addListener: vi.fn((event: string, callback: (arg?: unknown) => void) => {
      listeners.set(event, [...(listeners.get(event) ?? []), callback]);
    }),
    removeListener: vi.fn(),
    streamToVideoElement: vi.fn(async (): Promise<void> => undefined),
    stopStreaming: vi.fn((): Promise<void> => Promise.resolve()),
    sendUserMessage: vi.fn(),
    addContext: vi.fn(),
    registerToolCallHandler: vi.fn((name: string, handler: { onStart?: (payload: { arguments?: Record<string, unknown> }) => Promise<string | void> }) => {
      toolHandlers.set(name, handler);
      return () => toolHandlers.delete(name);
    }),
    muteInputAudio: vi.fn(() => ({ isMuted: true })),
    unmuteInputAudio: vi.fn(() => ({ isMuted: false })),
    emit(event: string, arg?: unknown) {
      for (const callback of listeners.get(event) ?? []) callback(arg);
    },
    async tool(name: string, args: Record<string, unknown>): Promise<string | void> {
      return toolHandlers.get(name)?.onStart?.({ arguments: args });
    },
    reset() {
      listeners.clear();
      toolHandlers.clear();
      client.addContext.mockClear();
      client.streamToVideoElement.mockReset();
      client.streamToVideoElement.mockImplementation(async () => undefined);
      client.stopStreaming.mockReset();
      client.stopStreaming.mockImplementation(() => Promise.resolve());
      client.sendUserMessage.mockReset();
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
vi.mock('../myra/anamClient', () => ({
  requestAnamToken: vi.fn(async () => ({ token: 'st_' + 'a'.repeat(40), attemptId: 'att_1', csrf: 'csrf_1' })),
  reportAnamAttempt: vi.fn(async () => true),
}));

import PrivacyControls from '../dashboard/PrivacyControls';
import AnamMyraPanel from '../myra/AnamMyraPanel';
import { registerDraftEditor } from '../myra/liveJourneyActions';
import { ANAM_PLAIN_LANGUAGE_SUMMARY } from '../myra/anamDisclosure';
import { LANGUAGE_STORAGE_KEY, type Language } from './languages';
import { resetLanguageForTests, setLanguage } from './languageStore';
import { installMemoryStorage } from './memoryStorage.testutil';
import { en } from './messages/en';
import { es } from './messages/es';

function useLanguage(language: Language | null): void {
  installMemoryStorage();
  if (language !== null) window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  resetLanguageForTests();
}

beforeEach(() => {
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US']);
  vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('en-US');
  useLanguage(null);
  sdk.client.reset();
});

afterEach(() => {
  vi.useRealTimers();
  resetLanguageForTests();
});

const ES = {
  signIn: 'Su sesión terminó. Inicie sesión de nuevo para hablar con Myra.',
  busy: 'Una llamada anterior aún se está cerrando. Espere un minuto y vuelva a intentarlo.',
  signInAction: 'Iniciar sesión',
  startFailed: 'El avatar en vivo no se inició. La guía de texto de abajo sigue funcionando.',
  closing:
    'Es posible que la sesión en vivo aún se esté cerrando. Recargue la página antes de iniciar otra sesión en vivo. La guía de texto de abajo sigue disponible.',
  unavailable: 'El video en vivo de Myra no está disponible ahora.',
  previousClosing: 'La sesión en vivo anterior aún se está cerrando. Recargue la página antes de iniciar otra.',
  connectTimeout: 'El avatar en vivo no se conectó a tiempo. La guía de texto de abajo sigue funcionando.',
  micDenied: 'El micrófono está bloqueado, así que el video en vivo no puede iniciarse.',
  micFailed: 'Myra no pudo usar su micrófono.',
  sendFailed: 'No se pudo enviar ese texto al avatar en vivo. Inténtelo de nuevo o use la guía de texto de abajo.',
  actionUnavailable: 'Esa acción no estaba disponible en esta página. No se cambió nada.',
  usageLimit:
    'Las llamadas en vivo no están disponibles ahora porque se usaron los minutos de hoy. Puede escribir en su lugar.',
};

async function startLive(startLabel: string, established = true): Promise<ReturnType<typeof userEvent.setup>> {
  const user = vi.isFakeTimers()
    ? userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) })
    : userEvent.setup();
  render(<AnamMyraPanel />);
  await user.click(screen.getByRole('checkbox'));
  await user.click(screen.getByRole('button', { name: startLabel }));
  await waitFor(() => expect(sdk.createClient).toHaveBeenCalled());
  await waitFor(() => expect(sdk.client.streamToVideoElement).toHaveBeenCalled());
  if (established) {
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    });
  }
  return user;
}

const START_ES = 'Iniciar conversación';

describe('live Myra panel alerts in Spanish', () => {
  it('has a Spanish message for every live alert, and the English ones are unchanged', () => {
    expect(es.live.errors).toEqual(ES);
    expect(en.live.errors).toEqual({
      signIn: 'Your sign-in has ended. Sign in again to talk with Myra.',
      busy: 'A previous call is still closing. Wait a minute, then try again.',
      signInAction: 'Sign in',
      startFailed: 'The live avatar did not start. The text guide below still works.',
      closing:
        'The live session may still be closing. Reload the page before starting another live session. The text guide below remains available.',
      unavailable: "Myra's live video is not available right now.",
      previousClosing: 'The previous live session is still closing. Reload the page before starting another one.',
      connectTimeout: 'The live avatar did not connect in time. The text guide below still works.',
      micDenied: 'The microphone is blocked, so the live video cannot start.',
      micFailed: 'Myra could not use your microphone.',
      usageLimit:
        'Live calls are not available right now because the minutes for today are used up. You can type instead.',
      sendFailed: 'That text could not be sent to the live avatar. Try again or use the text guide below.',
      actionUnavailable: 'That action was not available on this page. Nothing was changed.',
    });
  });

  it('says the microphone was denied, in Spanish', async () => {
    useLanguage('es');
    await startLive(START_ES);
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.MIC_PERMISSION_DENIED);
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(ES.micDenied);
  });

  it('says the live avatar is unavailable when the stream fails, in Spanish', async () => {
    useLanguage('es');
    sdk.client.streamToVideoElement.mockImplementation(async () => {
      throw new Error('stream failed');
    });
    await startLive(START_ES, false);
    expect(await screen.findByRole('alert')).toHaveTextContent(ES.unavailable);
  });

  it('keeps the "may still be closing" uncertainty and the reload instruction in Spanish when teardown fails', async () => {
    useLanguage('es');
    const user = await startLive(START_ES);
    sdk.client.stopStreaming.mockImplementation(() => Promise.reject(new Error('stop failed')));
    await user.click(screen.getByRole('button', { name: 'Terminar la conversación en vivo' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(ES.closing);
    // The guard stays held: no new start is possible until a reload.
    expect(screen.getByRole('button', { name: 'Iniciar una nueva sesión en vivo' })).toBeDisabled();
  });

  it('says the live avatar did not connect in time, in Spanish', async () => {
    useLanguage('es');
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await startLive(START_ES, false);
    await act(async () => {
      vi.advanceTimersByTime(25_000);
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(ES.unavailable);
  });

  it('says the live avatar did not start when a timed-out startup settles, in Spanish', async () => {
    useLanguage('es');
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let finishStart: () => void = () => undefined;
    sdk.client.streamToVideoElement.mockImplementation(
      () => new Promise<void>((resolve) => {
        finishStart = resolve;
      }),
    );
    await startLive(START_ES, false);
    await act(async () => {
      vi.advanceTimersByTime(25_000);
    });
    await act(async () => {
      finishStart();
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(ES.unavailable);
  });

  it('says typed text could not be sent, in Spanish', async () => {
    useLanguage('es');
    const user = await startLive(START_ES);
    sdk.client.sendUserMessage.mockImplementation(() => {
      throw new Error('send failed');
    });
    await user.click(screen.getByRole('button', { name: 'Escribir' }));
    await user.type(screen.getByLabelText('Escríbale a Myra en lugar de hablar'), 'Hola');
    await user.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(ES.sendFailed);
  });

  it('says a confirmed action was unavailable in Spanish while still telling Myra in English', async () => {
    useLanguage('es');
    const user = await startLive(START_ES);
    // Arrange an insertion that cannot happen: a draft box is announced, but nothing takes the words.
    const closeDraftBox = registerDraftEditor();
    try {
      await act(async () => {
        await sdk.client.tool('propose_draft_response', { text: 'A fictional draft.' });
      });
      await user.click(screen.getByRole('button', { name: 'Confirmar el cambio' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(ES.actionUnavailable);
      expect(sdk.client.addContext).toHaveBeenCalledWith(
        expect.stringMatching(/^The user confirmed this app action, but it was not available on the current page/),
      );
    } finally {
      closeDraftBox();
    }
  });

  it('offers the page in Spanish, and drafts nothing, when no draft box is open', async () => {
    useLanguage('es');
    await startLive(START_ES);
    await act(async () => {
      await sdk.client.tool('propose_draft_response', { text: 'A fictional draft.' });
    });
    const prompt = screen.getByRole('region', { name: 'Myra pide hacer un cambio' });
    expect(prompt).toHaveTextContent(es.live.openDraftDescription);
    expect(prompt).toHaveTextContent(es.live.draftNotOpenNote);
    expect(prompt).not.toHaveTextContent('A fictional draft.');
  });

  it('switches a shown alert when the language changes', async () => {
    useLanguage('es');
    await startLive(START_ES);
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.MIC_PERMISSION_DENIED);
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(ES.micDenied);
    act(() => setLanguage('en'));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The microphone is blocked, so the live video cannot start.',
    );
  });

  it('keeps the approved English alert by default', async () => {
    await startLive('Start conversation');
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.MIC_PERMISSION_DENIED);
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The microphone is blocked, so the live video cannot start.',
    );
  });
});

describe('privacy view Anam summary in Spanish', () => {
  it('shows the Spanish provider summary in Spanish', () => {
    useLanguage('es');
    render(<PrivacyControls />);
    expect(screen.getByText(es.live.detailsSummary)).toBeInTheDocument();
    expect(screen.queryByText(ANAM_PLAIN_LANGUAGE_SUMMARY)).not.toBeInTheDocument();
  });

  it('keeps the verified English summary by default', () => {
    render(<PrivacyControls />);
    expect(screen.getByText(ANAM_PLAIN_LANGUAGE_SUMMARY)).toBeInTheDocument();
  });
});
