/**
 * E1-S3 i18n, coverage pass: the privacy page and the shell's page-load
 * fallbacks follow the selected language. English stays the default and
 * unchanged. The Spanish privacy text keeps every qualification of the English
 * (recording is only requested off, it is not Zero Data Retention, Anam may
 * still keep session data, ending cannot erase what Anam already received,
 * deletion is live storage only). English that stays English inside a Spanish
 * page (control names, the Zero Data Retention feature name, Anam's English
 * policy pages) is marked lang="en" / hreflang="en".
 */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../foundation/FoundationLanding', () => ({
  default: function ThrowingLanding(): never {
    throw new Error('landing failed');
  },
}));
vi.mock('../myra/MyraPage', () => {
  throw new Error('myra chunk failed');
});
vi.mock('../dashboard/DashboardLivePage', () => {
  throw new Error('live dashboard chunk failed');
});
vi.mock('../dashboard/DashboardApp', () => {
  throw new Error('dashboard chunk failed');
});

import PrivacyControls from '../dashboard/PrivacyControls';
import { renderAppPage, type RouteKey } from '../shell/appRoutes';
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
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  useLanguage(null);
});

afterEach(() => {
  vi.restoreAllMocks();
  resetLanguageForTests();
});

const ENGLISH_LEFTOVERS =
  /Status:|Off unless|What Anam|Recording and retention|Your controls|Read Anam|Local text guide|Local only|Browser voice help|Your documents|Clear this preview|Clear the sample review|Not connected in this preview|Not available here/;

describe('privacy page in Spanish', () => {
  it('translates the live avatar section without softening or strengthening it', () => {
    useLanguage('es');
    render(<PrivacyControls />);
    const live = screen.getByRole('region', { name: 'Avatar de Myra en vivo y Anam' });
    expect(within(live).getByText('Estado:')).toBeInTheDocument();
    expect(within(live).getByText('Apagado a menos que usted lo inicie')).toBeInTheDocument();
    expect(live).toHaveTextContent(
      'La cara y la voz en vivo de Myra las genera Anam AI Ltd. El avatar en vivo es opcional. El micrófono se usa solo después de que marque la casilla de consentimiento y pulse Iniciar. Su cámara permanece apagada; el video que ve es el avatar generado de Myra, no una imagen de usted tomada con la cámara.',
    );
    const receives = within(live).getByRole('heading', { name: 'Lo que recibe Anam' }).nextElementSibling!;
    expect(Array.from(receives.querySelectorAll('li')).map((li) => li.textContent)).toEqual([
      'El audio del micrófono mientras la sesión en vivo está conectada y el micrófono no está silenciado.',
      'El texto que escriba en el chat del avatar en vivo.',
      'La información básica de la sesión necesaria para operar y proteger el servicio.',
      'Cuando Myra le pide algo a la aplicación: qué acción era, si usted la confirmó o rechazó y si funcionó.',
      'Si activa «Deje que Myra me guíe por el sitio»: qué página está abierta, qué controles hay, si una acción funcionó y en qué paso de un recorrido o de la visita está. En Revisión del caso, también cantidades y etiquetas cortas del caso de práctica inventado, si se corrigió un detalle y si se previsualizó o aprobó un informe.',
      'Si marca la casilla para enviar una nota al continuar una conversación: esa nota, con la página en la que estaba, si había un borrador abierto, cómo terminó la conversación anterior y, si lo marca, sus últimos mensajes.',
    ]);
    const notReceives = within(live).getByRole('heading', { name: 'Lo que Anam no recibe del avatar en vivo' })
      .nextElementSibling!;
    expect(Array.from(notReceives.querySelectorAll('li')).map((li) => li.textContent)).toEqual([
      'Su cámara. Esta aplicación nunca la enciende.',
      'Sus documentos, los detalles guardados de su caso o la guía de texto local. El avatar en vivo no puede leerlos.',
    ]);
    expect(within(live).getByRole('heading', { name: 'Grabación y conservación de datos' })).toBeInTheDocument();
    expect(live).toHaveTextContent(
      'Esta aplicación le pide a Anam que desactive la grabación de la sesión y las transcripciones. La documentación de Anam indica que eso no es lo mismo que su función de Retención de Datos Cero (Zero Data Retention) y que Anam aún puede conservar el resto del informe de la sesión, los datos analíticos y los datos operativos. La Política de Privacidad de Anam rige durante cuánto tiempo conserva esa información.',
    );
    expect(within(live).getByText('Zero Data Retention')).toHaveAttribute('lang', 'en');
    expect(within(live).getByRole('heading', { name: 'Sus controles' })).toBeInTheDocument();
    expect(live).toHaveTextContent(
      'Silenciar detiene el envío de audio nuevo del micrófono. Terminar la conversación en vivo detiene el audio nuevo y cierra la conexión. Desmarcar el consentimiento impide un nuevo inicio. Terminar o desmarcar no puede borrar la información que Anam ya recibió.',
    );
    expect(live).toHaveTextContent(
      'Lea la Política de Privacidad, los Términos de Servicio y el Anexo de Tratamiento de Datos de Anam (en inglés).',
    );
    for (const [name, href] of [
      ['Política de Privacidad', 'https://anam.ai/privacy-policy'],
      ['Términos de Servicio', 'https://anam.ai/terms-of-service'],
      ['Anexo de Tratamiento de Datos', 'https://anam.ai/data-processing'],
    ]) {
      const link = within(live).getByRole('link', { name });
      expect(link).toHaveAttribute('href', href);
      expect(link).toHaveAttribute('hreflang', 'en');
    }
    expect(live).not.toHaveTextContent(/no se guarda ningún dato|no se conserva nada|está activada/i);
  });

  it('translates the local text guide and browser voice help, naming the Spanish voice controls', () => {
    useLanguage('es');
    render(<PrivacyControls />);
    const text = screen.getByRole('region', { name: 'Guía de texto local' });
    expect(within(text).getByText('Solo local')).toBeInTheDocument();
    expect(text).toHaveTextContent(
      'La guía de texto escrita usa respuestas preescritas o una simulación en este navegador. No usa su micrófono, no se comunica con Anam y no envía sus mensajes a ningún lugar. Es independiente del avatar en vivo.',
    );
    expect(text).toHaveTextContent(
      'El avatar en vivo no lee automáticamente los datos confirmados que usted usa con la guía de texto. Las dos experiencias se mantienen separadas.',
    );
    const told = within(text).getByRole('list', {
      name: 'Si alguna vez cambia lo que se comparte con Anam en vivo, se le informaría:',
    });
    expect(within(told).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Qué proveedor recibe la información',
      'Por qué se envía y qué se envía exactamente',
      'Cuánto tiempo la conserva el proveedor y si la comparte con otros',
    ]);
    expect(text).toHaveTextContent('Siempre puede decir que no y seguir usando la guía de texto local.');
    expect(within(text).getByRole('heading', { name: 'Ayuda de voz del navegador' })).toBeInTheDocument();
    expect(text).toHaveTextContent(
      'El control opcional Ayuda de voz usa el propio servicio de reconocimiento de voz de este navegador. Según el navegador, ese servicio puede enviar el audio del micrófono al proveedor del navegador para procesarlo. Project Second Chance no envía ese audio a Anam ni a su propio servidor de aplicaciones, y el avatar de Myra en vivo es una sesión separada que requiere consentimiento. Los comandos de voz escritos permanecen en este navegador. La narración en voz alta usa el servicio de síntesis de voz del navegador, que puede usar una voz remota según el navegador. El micrófono se solicita solo después de que pulse Empezar a escuchar, y puede dejar de escuchar de inmediato.',
    );
    // The control is Spanish now, so nothing in the paragraph is marked as English.
    expect(text.querySelector('[lang="en"]')).toBeNull();
  });

  it('translates the preview documents and clear-preview sections without claiming anything was deleted', async () => {
    useLanguage('es');
    const onClearPreview = vi.fn();
    const { container } = render(<PrivacyControls onClearPreview={onClearPreview} />);
    const docs = screen.getByRole('region', { name: 'Sus documentos' });
    expect(docs).toHaveTextContent(
      'Aquí no hay documentos guardados. El ejemplo existe solo en esta pestaña del navegador y desaparece cuando la cierra.',
    );
    expect(docs).toHaveTextContent('Eliminación de documentos guardados: No conectado en esta vista previa');
    expect(within(docs).getByText('No conectado en esta vista previa')).toHaveClass('pending-badge');
    expect(within(docs).queryByRole('button')).not.toBeInTheDocument();

    const clear = screen.getByRole('region', { name: 'Borrar esta vista previa' });
    expect(clear).toHaveTextContent(
      'Quite de esta página la revisión de ejemplo, incluidas las comprobaciones o correcciones.',
    );
    expect(within(clear).getByRole('status')).toHaveTextContent('');
    await userEvent.setup().click(within(clear).getByRole('button', { name: 'Borrar la revisión de ejemplo' }));
    expect(onClearPreview).toHaveBeenCalledTimes(1);
    expect(within(clear).getByRole('status')).toHaveTextContent('Se borró de esta página la revisión de ejemplo.');
    expect(container).not.toHaveTextContent(ENGLISH_LEFTOVERS);
  });

  it('says clearing is unavailable when the review is not an in-page sample, in Spanish', () => {
    useLanguage('es');
    render(<PrivacyControls />);
    const clear = screen.getByRole('region', { name: 'Borrar esta vista previa' });
    expect(clear).toHaveTextContent(
      'No disponible aquí: la revisión no es un ejemplo dentro de la página.',
    );
    expect(within(clear).queryByRole('button')).not.toBeInTheDocument();
  });

  it('translates the live documents sections and keeps deletion limited to live storage', () => {
    useLanguage('es');
    const { container } = render(<PrivacyControls live />);
    const docs = screen.getByRole('region', { name: 'Sus documentos' });
    expect(docs).toHaveTextContent(
      'Sus casos y documentos se guardan cifrados en este dispositivo. Usted elige qué subir, y al eliminar un documento o un caso se quita del almacenamiento activo.',
    );
    expect(within(docs).getByRole('link', { name: 'Ir a los casos para revisar o eliminar sus documentos' })).toHaveAttribute(
      'href',
      '/cases',
    );
    expect(docs).toHaveTextContent(
      'La eliminación quita los datos del almacenamiento activo. Aquí no hay copias de seguridad ni recuperación.',
    );
    const clear = screen.getByRole('region', { name: 'Sus casos y documentos' });
    expect(clear).toHaveTextContent(
      'La eliminación se gestiona desde la página de casos para que pueda elegir el documento o caso exacto.',
    );
    expect(within(clear).queryByRole('button')).not.toBeInTheDocument();
    expect(container).not.toHaveTextContent(ENGLISH_LEFTOVERS);
  });

  it('keeps the approved English privacy text by default', () => {
    render(<PrivacyControls />);
    const live = screen.getByRole('region', { name: 'Live Myra avatar and Anam' });
    expect(live).toHaveTextContent(
      'Myra’s live face and voice are generated by Anam AI Ltd. The live avatar is optional. The microphone is used only after you tick the consent box and press Start. Your camera stays off; the video you see is Myra’s generated avatar, not a camera picture of you.',
    );
    expect(live).toHaveTextContent(
      'This app asks Anam to turn off session recording and transcripts. Anam’s documentation says that is not the same as its Zero Data Retention feature and that Anam may still keep the rest of the session report, analytics and operational data. Anam’s Privacy Policy governs how long it keeps that information.',
    );
    expect(live).toHaveTextContent('Read Anam’s Privacy Policy, Terms of Service and Data Processing Addendum.');
    const text = screen.getByRole('region', { name: 'Local text guide' });
    expect(text).toHaveTextContent(
      'The optional Voice help control uses this browser’s own speech-recognition service. Depending on the browser, that service may send microphone audio to the browser vendor for processing. Project Second Chance does not send that audio to Anam or its application server, and the live Myra avatar is a separate consent-gated session. Typed voice commands stay in this browser. Read-aloud narration uses the browser’s speech-synthesis service, which may use a remote voice depending on the browser. The microphone is requested only after you press Start listening, and you can stop listening immediately.',
    );
    expect(screen.getByRole('region', { name: 'Clear this preview' })).toHaveTextContent(
      'Not available here: the review is not an in-page sample.',
    );
  });
});

const FALLBACK_CASES: readonly [RouteKey, string, string, string, string][] = [
  ['myra', 'La guía de Myra no está disponible', 'No se pudo cargar la página local de Myra.', 'Abrir el panel', '/dashboard'],
  [
    'dashboard-live',
    'El panel en vivo no está disponible',
    'No se pudo cargar el panel en vivo.',
    'Abrir la vista previa solo de interfaz',
    '/dashboard',
  ],
  [
    'dashboard',
    'La vista previa del panel no está disponible',
    'No se pudo cargar la vista previa del panel.',
    'Volver a la página principal',
    '/',
  ],
  ['landing', 'La página no está disponible', 'No se pudo cargar esta página.', 'Volver a la página principal', '/'],
];

describe('shell page-load fallbacks in Spanish', () => {
  // Runs first: React caches a rejected lazy chunk, so later renders of the
  // same route skip the loading state.
  it('shows the loading state in Spanish, and in English by default', () => {
    useLanguage('es');
    const spanish = render(<>{renderAppPage({ key: 'dashboard', path: '/dashboard' })}</>);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Cargando la página');
    expect(screen.getByRole('status')).toHaveTextContent('Cargando esta página...');
    spanish.unmount();
    useLanguage(null);
    render(<>{renderAppPage({ key: 'dashboard-live', path: '/dashboard/live' })}</>);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Loading page');
    expect(screen.getByRole('status')).toHaveTextContent('Loading this page...');
  });

  it.each(FALLBACK_CASES)('shows the %s fallback in Spanish', async (key, title, message, link, href) => {
    useLanguage('es');
    render(<>{renderAppPage({ key, path: '/' })}</>);
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(title);
    expect(screen.getByRole('link', { name: link })).toHaveAttribute('href', href);
  });

  it('keeps the approved English fallbacks by default', async () => {
    render(<>{renderAppPage({ key: 'myra', path: '/myra' })}</>);
    expect(await screen.findByRole('alert')).toHaveTextContent('The local Myra page could not be loaded.');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Myra guidance unavailable');
    expect(screen.getByRole('link', { name: 'Open the dashboard' })).toHaveAttribute('href', '/dashboard');
  });

  it('keeps the generic English fallback by default', async () => {
    render(<>{renderAppPage({ key: 'landing', path: '/' })}</>);
    expect(await screen.findByRole('alert')).toHaveTextContent('This page could not be loaded.');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Page unavailable');
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/');
  });
});
