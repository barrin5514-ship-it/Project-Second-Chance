/**
 * E1-S3 i18n, final pass: the account-deletion failure messages and the live
 * Myra panel's remaining text follow the selected language. English stays the
 * default and unchanged. The Spanish carries exactly the same certainty:
 * "nothing was deleted" only before any deletion request may have been sent,
 * and "access may already be removed" after an unconfirmed request. DELETE
 * stays literal. Myra's English output keeps lang="en".
 */
import { act, render, screen, waitFor, within } from '@testing-library/react';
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

import AccountDeletionSection from '../account/AccountDeletionSection';
import { AccountRequestError } from '../account/accountClient';
import type { AccountDeletionClient } from '../account/accountDeletionClient';
import AnamMyraPanel from '../myra/AnamMyraPanel';
import { registerDraftEditor } from '../myra/liveJourneyActions';
import { ANAM_PLAIN_LANGUAGE_SUMMARY } from '../myra/anamDisclosure';
import { LANGUAGE_STORAGE_KEY, type Language } from './languages';
import { resetLanguageForTests } from './languageStore';
import { installMemoryStorage } from './memoryStorage.testutil';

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
  resetLanguageForTests();
  vi.unstubAllGlobals();
});

const STILL =
  'No se pudo confirmar la solicitud de eliminación anterior, así que es posible que su acceso ya se haya retirado. Recargue la página para comprobar si su sesión sigue iniciada.';
const UNCONFIRMED =
  'No pudimos confirmar si se recibió la solicitud de eliminación. Es posible que su acceso ya se haya retirado. Escriba su contraseña y confirme de nuevo para reenviar la misma solicitud, o recargue la página para comprobarlo.';

const refusal = (status: number) => new AccountRequestError(status, 'refused');

describe('account deletion failures in Spanish', () => {
  async function submit(client: AccountDeletionClient, csrf: string | null = 'csrf') {
    const user = userEvent.setup();
    render(<AccountDeletionSection client={client} csrfToken={csrf} onRequested={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Empezar a eliminar esta cuenta' }));
    const dialog = screen.getByRole('dialog', { name: '¿Eliminar esta cuenta de forma permanente?' });
    const attempt = async () => {
      await user.type(within(dialog).getByLabelText('Contraseña'), 'pw');
      const confirm = within(dialog).getByLabelText('Escriba DELETE para confirmar');
      await user.clear(confirm);
      await user.type(confirm, 'DELETE');
      const box = within(dialog).getByRole('checkbox');
      if (!(box as HTMLInputElement).checked) await user.click(box);
      await user.click(within(dialog).getByRole('button', { name: 'Eliminar mi cuenta de forma permanente' }));
      return within(dialog).findByRole('alert');
    };
    return { user, dialog, attempt };
  }

  function deletion(reauth: () => Promise<void>, request: () => Promise<never>): AccountDeletionClient {
    return { reauthenticate: vi.fn(reauth), requestDeletion: vi.fn(request) } as unknown as AccountDeletionClient;
  }

  const ok = async () => undefined;
  const never = async (): Promise<never> => {
    throw new Error('not reached');
  };

  it.each([
    [429, 'Demasiados intentos. Espere unos minutos y vuelva a intentarlo. No se eliminó nada.'],
    [403, 'Su contraseña no se aceptó. No se eliminó nada. Revísela y vuelva a intentarlo.'],
    [500, 'No se pudo comprobar su contraseña en este momento. No se eliminó nada. Vuelva a intentarlo dentro de poco.'],
  ])('says nothing was deleted when the password check fails before any request (%i)', async (status, text) => {
    useLanguage('es');
    const client = deletion(async () => Promise.reject(refusal(status)), never);
    const { attempt } = await submit(client);
    expect(await attempt()).toHaveTextContent(text);
    expect(client.requestDeletion).not.toHaveBeenCalled();
  });

  it.each([
    [429, 'Demasiados intentos. La solicitud de eliminación se rechazó. Espere unos minutos y vuelva a intentarlo.'],
    [400, 'La solicitud de eliminación estaba incompleta y se rechazó.'],
    [
      403,
      'La solicitud de eliminación se rechazó porque su contraseña no se aceptó o terminó el plazo de confirmación de cinco minutos. Vuelva a intentarlo.',
    ],
    [
      409,
      'Esta cuenta ya tiene otra solicitud de eliminación o su estado cambió. Recargue la página para ver el estado actual.',
    ],
  ])('reports a definitive server refusal of the request (%i) without the uncertainty notice', async (status, text) => {
    useLanguage('es');
    const { dialog, attempt } = await submit(deletion(ok, async () => Promise.reject(refusal(status))));
    const alert = await attempt();
    expect(alert).toHaveTextContent(text);
    expect(alert).not.toHaveTextContent(/No se eliminó nada|es posible que su acceso/i);
    expect(within(dialog).getByRole('button', { name: 'Cancelar y conservar mi cuenta' })).toBeInTheDocument();
  });

  it('keeps the uncertainty after an unconfirmed request, on every retry, outside the dialog and on the dismiss control', async () => {
    useLanguage('es');
    let reauthFailure: AccountRequestError | null = null;
    let requestFailure: unknown = new Error('network');
    const client = deletion(
      async () => {
        if (reauthFailure !== null) throw reauthFailure;
      },
      async () => Promise.reject(requestFailure),
    );
    const { user, dialog, attempt } = await submit(client);

    const first = await attempt();
    expect(first).toHaveTextContent(UNCONFIRMED);
    expect(first).not.toHaveTextContent('No se eliminó nada');
    expect(within(dialog).getByRole('button', { name: 'Cerrar este cuadro' })).toBeInTheDocument();

    for (const [status, lead] of [
      [429, 'Demasiados intentos. Espere unos minutos antes de volver a intentarlo.'],
      [403, 'Su contraseña no se aceptó en este reintento.'],
      [500, 'No se pudo comprobar su contraseña en este momento.'],
    ] as const) {
      reauthFailure = refusal(status);
      const alert = await attempt();
      await waitFor(() => expect(alert).toHaveTextContent(`${lead} ${STILL}`));
      expect(alert).not.toHaveTextContent('No se eliminó nada');
    }

    reauthFailure = null;
    requestFailure = refusal(409);
    const refused = await attempt();
    await waitFor(() => expect(refused).toHaveTextContent(`Este reintento no se aceptó. ${STILL}`));

    await user.click(within(dialog).getByRole('button', { name: 'Cerrar este cuadro' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText(UNCONFIRMED)).toBeInTheDocument();
  });

  it('says the page is not ready, in Spanish, without sending anything', async () => {
    useLanguage('es');
    const client = deletion(never, never);
    const { attempt } = await submit(client, null);
    expect(await attempt()).toHaveTextContent('La página no está lista. Recárguela y vuelva a intentarlo.');
    expect(client.reauthenticate).not.toHaveBeenCalled();
  });

  it('keeps the approved English messages by default', async () => {
    const user = userEvent.setup();
    const client = deletion(async () => Promise.reject(refusal(403)), never);
    render(<AccountDeletionSection client={client} csrfToken="csrf" onRequested={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Start deleting this account' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Password'), 'pw');
    await user.type(within(dialog).getByLabelText('Type DELETE to confirm'), 'DELETE');
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(within(dialog).getByRole('button', { name: 'Delete my account permanently' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Your password was not accepted. Nothing was deleted. Check it and try again.',
    );
  });
});

describe('live Myra panel text in Spanish', () => {
  it('translates the provider details, the policy links sentence, the placeholder and the limits', () => {
    useLanguage('es');
    const { container } = render(<AnamMyraPanel />);
    expect(screen.getByText('Myra en vivo está lista cuando usted quiera')).toBeInTheDocument();
    const details = screen.getByText('Lo que Anam recibe y conserva').closest('details')!;
    expect(details).toHaveAttribute('open');
    expect(details).toHaveTextContent(
      /Anam recibe el audio de su micrófono y los mensajes que escriba para crear la voz y la cara animada de Myra\./,
    );
    expect(details).toHaveTextContent(/pero eso no es la Retención de Datos Cero \(Zero Data Retention\) de Anam\./);
    expect(details).toHaveTextContent(/Anam indica que aún puede conservar el resto del informe de la sesión/);
    expect(Array.from(details.querySelectorAll('li')).map((item) => item.textContent)).toEqual([
      'Anam recibe el audio del micrófono mientras la sesión está conectada y el micrófono no está silenciado, además de cualquier texto que envíe.',
      'Esta aplicación no enciende su cámara. El video que ve es el avatar generado de Myra.',
      'Esta aplicación le pide a Anam que desactive la grabación y las transcripciones. La documentación de Anam explica que esto no es Retención de Datos Cero (Zero Data Retention) y que es posible que se conserve otra información de la sesión.',
      'Project Second Chance no guarda en sus servidores el audio, el video ni los subtítulos en vivo. Los subtítulos permanecen en esta pestaña del navegador hasta que los borre o salga de la página.',
      'El avatar en vivo no recibe sus documentos ni los detalles guardados de su caso. Se le informa cuando usted confirmó o rechazó algo que pidió a la aplicación, y si funcionó. Si activa la guía, también se le dice qué página está abierta y, en Revisión del caso, etiquetas cortas, cantidades y el estado del informe del caso de práctica inventado.',
    ]);
    for (const [name, href] of [
      ['Política de Privacidad', 'https://anam.ai/privacy-policy'],
      ['Términos de Servicio', 'https://anam.ai/terms-of-service'],
      ['Anexo de Tratamiento de Datos', 'https://anam.ai/data-processing'],
    ]) {
      const link = within(details).getByRole('link', { name });
      expect(link).toHaveAttribute('href', href);
      expect(link).toHaveAttribute('hreflang', 'en');
    }
    expect(details).toHaveTextContent(
      'Lea la Política de Privacidad, los Términos de Servicio y el Anexo de Tratamiento de Datos de Anam (en inglés). Las políticas de Anam se aplican además de las reglas de esta aplicación de usar solo datos sintéticos.',
    );
    const limits = container.querySelector('.anam-live-limits')!;
    expect(limits).toHaveTextContent(
      'Guía de texto local: la guía escrita de abajo usa respuestas preescritas o simuladas localmente, y no usa su micrófono ni se comunica con Anam. Avatar en vivo: solo se inicia si marca la casilla y pulsa Iniciar. Terminar la sesión en vivo detiene el envío de audio nuevo y cierra la conexión, pero no puede borrar la información que Anam ya recibió. No comparta información personal real.',
    );
    expect(container.querySelector('.anam-live')).not.toHaveTextContent(
      /What Anam|Read Anam|Privacy Policy|Local text guide|Live Myra is ready when you are/,
    );
  });

  it('translates the live session controls, the change prompt and the captions, marking Myra’s lines with the language she is asked to speak', async () => {
    useLanguage('es');
    const user = userEvent.setup();
    render(<AnamMyraPanel />);
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Iniciar la conversación en vivo' }));
    await waitFor(() => expect(screen.getByText('Conectando a Myra en vivo...')).toBeInTheDocument());
    await waitFor(() => expect(sdk.createClient).toHaveBeenCalled());
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [
        { id: 'm1', role: 'persona', content: 'Hola, puedo ayudarle con el aviso.' },
        { id: 'u1', role: 'user', content: 'Hola' },
      ]);
    });
    expect(screen.getByLabelText('Escríbale a Myra en lugar de hablar')).toHaveAttribute(
      'placeholder',
      'Pregunte sobre un aviso o qué hacer después',
    );
    const captions = screen.getByLabelText('Subtítulos de Myra en vivo');
    const myraLine = within(captions).getByText('Hola, puedo ayudarle con el aviso.').closest('p')!;
    // With Spanish chosen, the app greets in Spanish and asks Myra to reply in Spanish.
    expect(myraLine).toHaveAttribute('lang', 'es');
    expect(myraLine).toHaveTextContent(/^Myra: /);
    const userLine = within(captions).getByText('Hola').closest('p')!;
    expect(userLine).not.toHaveAttribute('lang');
    expect(userLine).toHaveTextContent(/^Usted: /);

    // Words are only offered for adding where a draft box is open.
    const closeDraftBox = registerDraftEditor();
    await act(async () => {
      await sdk.client.tool('propose_draft_response', { text: 'A fictional draft.' });
    });
    const prompt = screen.getByRole('region', { name: 'Myra pide hacer un cambio' });
    expect(prompt).toHaveTextContent(
      'Nada cambia hasta que usted confirme. Puede responder hablando, pero la aplicación aún le pide que revise y pulse Confirmar el cambio. También puede cancelar.',
    );
    // The description follows the chosen language. The proposed words are previewed as they are:
    // they may be the person's own, in either language, so they are not labelled English.
    expect(prompt).toHaveTextContent('Agregar estas palabras a su borrador:');
    expect(within(prompt).getByText('A fictional draft.')).not.toHaveAttribute('lang');
    expect(within(prompt).getByRole('button', { name: 'Confirmar el cambio' })).toBeInTheDocument();
    await user.click(within(prompt).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('region', { name: 'Myra pide hacer un cambio' })).not.toBeInTheDocument();
    // What Myra is told stays English for the English-only persona.
    expect(sdk.client.addContext).toHaveBeenCalledWith(expect.stringMatching(/^The user declined this app action/));

    await act(async () => {
      await sdk.client.tool('propose_draft_response', { text: 'Another fictional draft.' });
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [
        { id: 'm1', role: 'persona', content: 'Hello, I can help with the notice.' },
        { id: 'u2', role: 'user', content: 'yes' },
      ]);
    });
    expect(
      await screen.findByText('Escuché una posible confirmación. Revise la acción y pulse Confirmar el cambio.'),
    ).toBeInTheDocument();
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [
        { id: 'm1', role: 'persona', content: 'Hello, I can help with the notice.' },
        { id: 'u2', role: 'user', content: 'yes' },
        { id: 'u3', role: 'user', content: 'cancel' },
      ]);
    });
    expect(await screen.findByText('Se canceló por voz. No se cambió nada.')).toBeInTheDocument();
    closeDraftBox();

    await user.click(screen.getByRole('button', { name: 'Terminar la conversación en vivo' }));
    await user.click(await screen.findByRole('button', { name: 'Borrar la transcripción en vivo' }));
    expect(screen.queryByLabelText('Subtítulos de Myra en vivo')).not.toBeInTheDocument();
  });

  it('keeps the approved English text by default', async () => {
    const user = userEvent.setup();
    render(<AnamMyraPanel />);
    expect(screen.getByText('Live Myra is ready when you are')).toBeInTheDocument();
    expect(screen.getByText('What Anam receives and keeps')).toBeInTheDocument();
    // The panel's English summary stays identical to the verified disclosure constant.
    expect(screen.getByText(ANAM_PLAIN_LANGUAGE_SUMMARY)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Data Processing Addendum' })).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Start live conversation' }));
    await waitFor(() => expect(sdk.createClient).toHaveBeenCalled());
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
      await sdk.client.tool('propose_draft_response', { text: 'A fictional draft.' });
    });
    expect(screen.getByLabelText('Type to Myra instead of speaking')).toHaveAttribute(
      'placeholder',
      'Ask about a notice or what to do next',
    );
    const prompt = screen.getByRole('region', { name: 'Myra is asking to make a change' });
    expect(within(prompt).getByRole('button', { name: 'Confirm change' })).toBeInTheDocument();
    expect(within(prompt).getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });
});
