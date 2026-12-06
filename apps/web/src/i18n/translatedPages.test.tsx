/**
 * E1-S3 i18n, second pass: the legal search form, account, private cases, Myra
 * guidance and dashboard home follow the selected language. English stays the
 * default; Spanish keeps the same warnings, uncertainty and the literal DELETE
 * token; source passages are never translated or invented.
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@anam-ai/js-sdk', () => ({ createClient: vi.fn(), AnamEvent: {} }));
vi.mock('../myra/anamClient', () => ({ requestAnamToken: vi.fn(), reportAnamAttempt: vi.fn(async () => true) }));

import AccountPage from '../account/AccountPage';
import type { AccountClient } from '../account/accountClient';
import CasesPage from '../cases/CasesPage';
import type { CasesClient, PrivateCase, PrivateDocument } from '../cases/casesClient';
import DashboardApp from '../dashboard/DashboardApp';
import { createSyntheticExtractionClient } from '../dashboard/extractionClient';
import LegalPage from '../legal/LegalPage';
import MyraPage from '../myra/MyraPage';
import type { MyraClient } from '../myra/myraClient';
import LanguageSelector from './LanguageSelector';
import { LANGUAGE_STORAGE_KEY, type Language } from './languages';
import { resetLanguageForTests } from './languageStore';
import { installMemoryStorage } from './memoryStorage.testutil';

function useLanguage(language: Language | null): void {
  installMemoryStorage();
  if (language !== null) window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  resetLanguageForTests();
}

/** ~18 characters is the widest unbreakable run that fits a 375px column. */
function longRuns(container: HTMLElement): string[] {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const runs: string[] = [];
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    runs.push(...(node.textContent ?? '').split(/\s+/).filter((word) => word.length > 18));
  }
  return runs;
}

beforeEach(() => {
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US']);
  vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('en-US');
  useLanguage(null);
});

afterEach(() => {
  resetLanguageForTests();
  window.history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('legal search form', () => {
  const HEADERS = { 'Content-Type': 'application/json', 'x-psc-session-ref': 'test-session-reference-user-1' };
  const MATCH = {
    citationId: 'cit_syn-v1_0_33',
    sourceId: 'syn',
    sourceVersionId: 'syn-v1',
    authority: 'Synthetic Georgia Authority',
    title: 'Synthetic notice title',
    officialUrl: 'https://example.invalid/synthetic',
    officialUrlTrusted: false,
    jurisdiction: 'GA',
    versionLabel: 'synthetic-v1',
    effectiveFrom: '2026-01-01',
    effectiveTo: null,
    excerpt: 'Synthetic excerpt about a notice.',
    passageStart: 0,
    passageEnd: 33,
    synthetic: true,
  };

  function body(extra: Record<string, unknown> = {}) {
    return {
      status: 'ok',
      reason: null,
      syntheticOnly: true,
      syntheticOrigin: 'synthetic-fixture',
      claimSupport: 'not-evaluated',
      disclaimer: 'Synthetic demonstration only. Legal information, not legal advice.',
      query: 'notice',
      jurisdiction: 'GA',
      asOf: '2026-11-28',
      uncertainty: ['multiple-applicable-sources'],
      matches: [MATCH],
      ...extra,
    };
  }

  function serve(legal: unknown, status = 200) {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('/api/auth/me')) {
          return new Response(JSON.stringify({ user: { id: 'user-1' } }), { status: 200, headers: HEADERS });
        }
        if (url.endsWith('/api/auth/csrf')) {
          return new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200, headers: HEADERS });
        }
        if (url.includes('/api/legal/retrieve')) {
          return new Response(JSON.stringify(legal), { status, headers: HEADERS });
        }
        return new Response('{}', { status: 404 });
      }),
    );
  }

  it('labels the form, options, helper text and submit button in Spanish without hard-coded English', () => {
    useLanguage('es');
    serve(body());
    const { container } = render(<LegalPage />);
    const query = screen.getByLabelText('Pregunta o frase de búsqueda');
    expect(query).toHaveAttribute('placeholder', 'Ejemplo: solicitud de copia de un aviso ficticio');
    const jurisdiction = screen.getByLabelText('Jurisdicción');
    expect(within(jurisdiction).getByRole('option', { name: 'Georgia (sintético)' })).toHaveValue('GA');
    expect(within(jurisdiction).getByRole('option', { name: 'Nebraska (sintético)' })).toHaveValue('NE');
    expect(screen.getByLabelText('Fecha de referencia')).toHaveAttribute('type', 'date');
    expect(
      screen.getByText('Máximo 200 caracteres. Los resultados son sintéticos y sus citas solo se comprueban dentro de esta demostración.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Buscar en fuentes sintéticas' })).toBeInTheDocument();
    expect(screen.queryByText('Question or search phrase')).not.toBeInTheDocument();
    expect(longRuns(container)).toEqual([]);
  });

  it('shows validation errors in Spanish and re-renders them when the language changes', async () => {
    useLanguage('es');
    serve(body());
    const user = userEvent.setup();
    render(<LegalPage />);
    await user.click(screen.getByRole('button', { name: 'Buscar en fuentes sintéticas' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Escriba una pregunta breve o una frase de búsqueda.');
    await user.click(within(screen.getByRole('group', { name: 'Idioma' })).getByRole('button', { name: 'English' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a short question or search phrase.');
    expect(screen.getByLabelText('Question or search phrase')).toBeInTheDocument();
  });

  it('renders result labels, uncertainty and the synthetic boundary in Spanish while passages stay English', async () => {
    useLanguage('es');
    serve(body());
    const user = userEvent.setup();
    render(<LegalPage />);
    await user.type(screen.getByLabelText('Pregunta o frase de búsqueda'), 'notice');
    await user.click(screen.getByRole('button', { name: 'Buscar en fuentes sintéticas' }));
    expect(await screen.findByRole('heading', { name: 'Pasajes sintéticos encontrados' })).toBeInTheDocument();
    expect(screen.getByText(/Encontrar un pasaje no prueba que una afirmación legal esté respaldada/)).toBeInTheDocument();
    expect(screen.getByText('afirmaciones no verificadas')).toBeInTheDocument();
    expect(screen.getByText(/Incertidumbre: se encontraron varias fuentes sintéticas aplicables/)).toBeInTheDocument();
    expect(screen.getByText('Autoridad de la fuente:')).toBeInTheDocument();
    expect(screen.getByText(/Dirección de la fuente sintética \(no es un recurso oficial verificado\)/)).toBeInTheDocument();
    expect(screen.getByText('FUENTE SINTÉTICA DE DEMOSTRACIÓN')).toBeInTheDocument();
    // The retrieved source keeps its own language and wording.
    expect(screen.getByText('Synthetic excerpt about a notice.').closest('[lang]')).toHaveAttribute('lang', 'en');
    expect(screen.getByRole('heading', { name: 'Synthetic notice title' })).toHaveAttribute('lang', 'en');
    expect(screen.getByText('Synthetic Georgia Authority')).toHaveAttribute('lang', 'en');
  });

  it('explains an abstention in Spanish without implying that no real law exists', async () => {
    useLanguage('es');
    serve(body({ status: 'abstained', reason: 'insufficient-evidence', matches: [], uncertainty: [] }));
    const user = userEvent.setup();
    render(<LegalPage />);
    await user.type(screen.getByLabelText('Pregunta o frase de búsqueda'), 'notice');
    await user.click(screen.getByRole('button', { name: 'Buscar en fuentes sintéticas' }));
    expect(await screen.findByRole('heading', { name: 'No se encontró ningún pasaje respaldado' })).toBeInTheDocument();
    expect(
      screen.getByText('No se encontró ningún pasaje sintético suficientemente relevante. Esto no prueba que no exista una ley real.'),
    ).toBeInTheDocument();
  });

  it('asks for sign-in in Spanish when the server refuses the session', async () => {
    useLanguage('es');
    serve({ error: 'unauthenticated' }, 401);
    const user = userEvent.setup();
    render(<LegalPage />);
    await user.type(screen.getByLabelText('Pregunta o frase de búsqueda'), 'notice');
    await user.click(screen.getByRole('button', { name: 'Buscar en fuentes sintéticas' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Debe iniciar sesión.');
    expect(within(alert).getByRole('link', { name: 'Ir a la página de la cuenta' })).toHaveAttribute('href', '/account');
  });
});

describe('account page', () => {
  function client(overrides: Partial<AccountClient> = {}): AccountClient {
    return {
      csrf: vi.fn(async () => 'csrf-1'),
      me: vi.fn(async () => null),
      register: vi.fn(async () => undefined),
      login: vi.fn(async () => ({ user: { id: 'usr_a', email: 'ana@example.test' }, csrfToken: 'csrf-2' })),
      logout: vi.fn(async () => undefined),
      ...overrides,
    };
  }

  it('labels headings, fields and primary buttons in Spanish', async () => {
    useLanguage('es');
    const { container } = render(<AccountPage client={client()} />);
    expect(await screen.findByRole('heading', { name: 'Crear una cuenta ficticia' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Cuenta' })).toBeInTheDocument();
    expect(screen.getByText('Solo cuentas ficticias de demostración')).toBeInTheDocument();
    expect(screen.getByLabelText('Correo electrónico', { selector: '#create-email' })).toHaveAttribute('type', 'email');
    const password = screen.getByLabelText('Contraseña', { selector: '#create-password' });
    expect(password).toHaveAccessibleDescription('Al menos 15 caracteres. Puede usar una frase con espacios.');
    expect(screen.getByRole('button', { name: 'Crear cuenta' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(screen.getByLabelText('Correo electrónico', { selector: '#signin-email' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(screen.queryByText('Create account')).not.toBeInTheDocument();
    expect(longRuns(container)).toEqual([]);
  });

  it('shows status messages in the current language, including after switching', async () => {
    useLanguage('es');
    const user = userEvent.setup();
    render(
      <>
        <LanguageSelector />
        <AccountPage client={client()} />
      </>,
    );
    await screen.findByRole('heading', { name: 'Crear una cuenta ficticia' });
    await user.click(screen.getByRole('button', { name: 'Crear cuenta' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Escriba una dirección de correo ficticia.');
    await user.click(screen.getByRole('button', { name: 'English' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a fictional email address.');
  });

  it('offers the accessible onboarding choice and sign-out in Spanish', async () => {
    useLanguage('es');
    render(<AccountPage client={client({ me: vi.fn(async () => ({ id: 'usr_a', email: 'ana@example.test' })) })} />);
    expect(await screen.findByRole('heading', { name: 'Ha iniciado sesión' })).toBeInTheDocument();
    expect(screen.getByText('ana@example.test').tagName).toBe('STRONG');
    expect(screen.getByRole('heading', { name: '¿Por dónde le gustaría empezar?' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Guíeme paso a paso en el panel' })).toHaveAttribute(
      'href',
      '/dashboard?guidance=guided',
    );
    expect(screen.getByRole('link', { name: 'Explorar por mi cuenta en el panel' })).toHaveAttribute(
      'href',
      '/dashboard?guidance=independent',
    );
    expect(
      screen.getByRole('button', { name: 'Leer esta opción en voz alta con la voz del navegador' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir casos privados' })).toHaveAttribute('href', '/cases');
    expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument();
    // The translated deletion section still names the server-checked word.
    expect(screen.getByRole('button', { name: 'Empezar a eliminar esta cuenta' })).toBeInTheDocument();
  });
});

describe('private cases page', () => {
  const CASE: PrivateCase = {
    id: 'case_a',
    label: 'Caso ficticio',
    jurisdiction: 'Georgia',
    status: 'ready',
    createdAt: 1,
    updatedAt: 1,
  };
  const DOC: PrivateDocument = {
    id: 'doc_a',
    caseId: 'case_a',
    originalName: 'ficticio.pdf',
    mimeType: 'application/pdf',
    size: 42,
    sha256: 'hash',
    status: 'ready',
    createdAt: 1,
  };

  function client(overrides: Partial<CasesClient> = {}): CasesClient {
    return {
      csrf: vi.fn(async () => 'csrf-1'),
      me: vi.fn(async () => ({ id: 'usr_a', email: 'ana@example.test' })),
      listCases: vi.fn(async () => [CASE]),
      listCasesWithProvenance: vi.fn(async () => ({ accountId: 'usr_a', cases: [CASE] })),
      createCase: vi.fn(async () => CASE),
      updateCase: vi.fn(async () => CASE),
      deleteCase: vi.fn(async () => undefined),
      listDocuments: vi.fn(async () => [DOC]),
      uploadDocument: vi.fn(async () => DOC),
      downloadDocument: vi.fn(async () => ({ blob: new Blob(['x']), filename: 'ficticio.pdf' })),
      deleteDocument: vi.fn(async () => undefined),
      ...overrides,
    };
  }

  it('labels headings, the create form and primary actions in Spanish', async () => {
    useLanguage('es');
    const { container } = render(<CasesPage client={client()} />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Casos privados' })).toBeInTheDocument();
    expect(screen.getByText('Solo datos privados ficticios')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sus casos' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Crear un caso' })).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre del caso')).toBeRequired();
    expect(screen.getByLabelText('Jurisdicción (opcional)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Crear caso' })).toBeDisabled();
    expect(screen.getByRole('link', { name: 'Volver a la cuenta' })).toHaveAttribute('href', '/account');
    expect(screen.queryByText('Create a case')).not.toBeInTheDocument();
    expect(longRuns(container)).toEqual([]);
  });

  it('labels upload and uses explicit Spanish destructive-confirmation wording', async () => {
    useLanguage('es');
    const cases = client();
    const user = userEvent.setup();
    render(<CasesPage client={cases} />);
    await user.click(await screen.findByRole('button', { name: /Caso ficticio/ }));
    expect(await screen.findByRole('heading', { name: 'Caso: Caso ficticio' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Documentos' })).toBeInTheDocument();
    expect(screen.getByLabelText('Subir un PDF, PNG o JPEG (máximo 5 MiB)')).toHaveAttribute('type', 'file');
    expect(screen.getByRole('button', { name: 'Subir documento cifrado' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Descargar' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Eliminar documento' }));
    expect(screen.getByRole('button', { name: 'Confirmar la eliminación del documento' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(cases.deleteDocument).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Eliminar caso' }));
    await user.click(screen.getByRole('button', { name: 'Confirmar la eliminación del caso y sus documentos' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Se eliminaron el caso y sus documentos del almacenamiento activo.',
    );
    expect(cases.deleteCase).toHaveBeenCalledTimes(1);
  });

  it('tells a signed-out visitor in Spanish to sign in', async () => {
    useLanguage('es');
    render(<CasesPage client={client({ me: vi.fn(async () => null) })} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No ha iniciado sesión. Inicie sesión antes de entrar a los casos privados.',
    );
    expect(screen.getByRole('link', { name: 'Iniciar sesión' })).toHaveAttribute('href', '/account');
  });
});

describe('Myra guidance page', () => {
  const CASE: PrivateCase = {
    id: 'case_AAAAAAAAAAAAAAAAAAAAAA',
    label: 'Caso de Myra',
    jurisdiction: 'Georgia',
    status: 'ready',
    createdAt: 1,
    updatedAt: 2,
  };

  function setup(): MyraClient {
    const client: MyraClient = {
      getConsent: vi.fn(async () => false),
      grantConsent: vi.fn(async () => true),
      revokeConsent: vi.fn(async () => true),
      guidance: vi.fn(async () => null),
      sessionReference: vi.fn(async () => 'sessref-test'),
    };
    render(
      <MyraPage
        account={{ me: async () => ({ id: 'usr_fictional', email: 'ana@example.test' }) }}
        cases={{ listCases: async () => [CASE] }}
        client={client}
      />,
    );
    return client;
  }

  it('explains what Myra can and cannot do and keeps the consent gate in Spanish', async () => {
    useLanguage('es');
    const client = setup();
    expect(await screen.findByRole('heading', { level: 1, name: 'Orientación de Myra' })).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent(
      'Orientación local por texto · avatar en vivo opcional de Anam (aparte) · información legal, no asesoría legal',
    );
    expect(screen.getByText(/Myra puede responder preguntas generales con fuentes legales sintéticas identificadas/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Permiso para orientación con documentos' })).toBeInTheDocument();
    expect(screen.getByText(/El permiso está DESACTIVADO\. .*Myra no usará datos de sus documentos\./)).toBeInTheDocument();
    expect(screen.getByLabelText('Caso para la orientación con documentos')).toHaveValue(CASE.id);
    expect(screen.getByText(/El avatar en vivo lo ofrece Anam AI Ltd\./)).toBeInTheDocument();
    expect(
      screen.getByText('No se envía ni se presenta nada automáticamente. Myra no decidirá la elegibilidad, los plazos ni los resultados.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Su pregunta' })).toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'Hacerle una pregunta a Myra' })).toBeInTheDocument();
    expect(screen.getByRole('log', { name: 'Conversación con Myra' })).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Permitir que Myra use los datos confirmados de mis casos' }));
    expect(await screen.findByText(/El permiso está ACTIVADO para esta cuenta\./)).toBeInTheDocument();
    expect(client.grantConsent).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Retirar el permiso y borrar esta conversación' }));
    expect(
      await screen.findByText(
        'Permiso retirado. Myra no usará datos de sus documentos. Esta conversación se borró de la página.',
      ),
    ).toHaveAttribute('role', 'status');
    expect(client.revokeConsent).toHaveBeenCalledTimes(1);
  });

  it('gives the local fallback in Spanish without claiming a provider answered', async () => {
    useLanguage('es');
    setup();
    const user = userEvent.setup();
    await user.type(await screen.findByRole('textbox', { name: 'Su pregunta' }), '¿Qué hago?');
    await user.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(
      await screen.findByText(/No pude recibir ni validar una respuesta del servicio local de orientación\./),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Usted' })).toBeInTheDocument();
  });

  it('asks a signed-out visitor to sign in, in Spanish', async () => {
    useLanguage('es');
    render(<MyraPage account={{ me: async () => null }} cases={{ listCases: async () => [] }} client={{} as MyraClient} />);
    expect(await screen.findByRole('heading', { name: 'Inicie sesión para hablar con Myra' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a iniciar sesión' })).toHaveAttribute('href', '/account');
  });
});

describe('dashboard home', () => {
  it('translates section titles and primary actions in Spanish', async () => {
    useLanguage('es');
    const { container } = render(<DashboardApp client={createSyntheticExtractionClient()} initialView="home" />);
    expect(screen.getByRole('heading', { name: 'Hola, soy Myra.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Comenzar el recorrido por el aviso de empleo' })).toHaveAttribute(
      'href',
      '/dashboard/employment-notice',
    );
    expect(screen.getByRole('link', { name: 'Hable con Myra' })).toHaveAttribute('href', '/dashboard/assistant');
    expect(screen.getByRole('heading', { level: 2, name: 'Revisión de documentos' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir la revisión de documentos' })).toHaveAttribute('href', '/dashboard/review');
    expect(screen.getByRole('heading', { name: 'Cómo funciona el recorrido' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Pregúntele a Myra' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir el asistente' })).toHaveAttribute('href', '/dashboard/assistant');
    expect(screen.getByRole('heading', { name: 'Lo que esta vista previa no hace' })).toBeInTheDocument();
    expect(screen.getByText('Sin asesoría legal, decisiones de elegibilidad ni plazos')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pregúntele a Myra' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Talk with Myra')).not.toBeInTheDocument();
    await waitFor(() => expect(longRuns(container)).toEqual([]));
  });

  it('translates the fictional preview-state choice on document review', () => {
    useLanguage('es');
    render(<DashboardApp client={createSyntheticExtractionClient()} initialView="review" />);
    const group = screen.getByRole('radiogroup', { name: 'Estado de la vista previa ficticia' });
    expect(within(group).getByRole('radio', { name: 'Aviso de ejemplo' })).toBeChecked();
    expect(within(group).getByRole('radio', { name: 'Sin texto legible' })).toBeInTheDocument();
  });

  it('stays English by default', () => {
    render(<DashboardApp client={createSyntheticExtractionClient()} initialView="home" />);
    expect(screen.getByRole('heading', { name: "Hi, I'm Myra." })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start the employment notice walkthrough' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ask Myra' })).toBeInTheDocument();
  });
});
