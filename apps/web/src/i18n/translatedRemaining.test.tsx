/**
 * E1-S3 i18n, third pass: the account-deletion result, the live dashboard
 * route and the live Myra panel's accessible names follow the selected
 * language. English stays the default; the result still says the request is
 * not yet completed, keeps the seven-day maximum and the unverified-backup
 * limitation, and user-entered case/document names are shown as written.
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@anam-ai/js-sdk', () => ({ createClient: vi.fn(), AnamEvent: {} }));
vi.mock('../myra/anamClient', () => ({ requestAnamToken: vi.fn(), reportAnamAttempt: vi.fn(async () => true) }));

import { AccountDeletionResult } from '../account/AccountDeletionSection';
import type { DeletionLifecycle } from '../account/accountDeletionClient';
import DashboardLivePage, { type DashboardLiveDeps } from '../dashboard/DashboardLivePage';
import type { ExtractionReviewClient } from '../dashboard/extractionClient';
import type { PrivateCase, PrivateDocument } from '../cases/casesClient';
import AnamMyraPanel from '../myra/AnamMyraPanel';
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
  vi.unstubAllGlobals();
});

const REQUEST_ID = '6f1c2a4e-3b5d-4c7e-9f10-2a3b4c5d6e7f';

function lifecycle(overrides: Partial<DeletionLifecycle> = {}): DeletionLifecycle {
  return {
    deletionRequestId: REQUEST_ID,
    mode: 'immediate',
    state: 'deleting',
    requestedAt: '2026-12-05T15:00:00.000Z',
    recoverBy: null,
    permanentDeletionAt: '2026-12-12T15:00:00.000Z',
    backupExpiresBy: null,
    backupCleanup: 'unknown',
    ...overrides,
  };
}

describe('account deletion result', () => {
  it('reports the accepted, not-yet-completed request in Spanish without claiming completion', async () => {
    useLanguage('es');
    render(<AccountDeletionResult lifecycle={lifecycle()} />);
    const heading = screen.getByRole('heading', { level: 2, name: 'Se solicitó la eliminación de la cuenta' });
    await waitFor(() => expect(heading).toHaveFocus());
    const result = heading.closest('section')!;
    expect(result).toHaveAccessibleName('Se solicitó la eliminación de la cuenta');
    expect(within(result).getByRole('status')).toHaveTextContent(
      'Se solicitó la eliminación de la cuenta. Se cerró su sesión y esta cuenta ya no se puede usar.',
    );
    expect(within(result).getByText('Estado: solicitada, aún no completada.')).toBeInTheDocument();
    expect(result).toHaveTextContent(/El servicio local aceptó la solicitud\. No ha informado que la eliminación esté completa\./);
    expect(result).toHaveTextContent(/en un máximo de siete días naturales\. Es un máximo, no un resultado verificado\./);
    expect(result).toHaveTextContent(/No hay recuperación, no se puede deshacer y no se puede cancelar\./);
    expect(result).toHaveTextContent(
      /Limitación: los límites de conservación de las copias de seguridad no se han verificado/,
    );
    const terms = Array.from(result.querySelectorAll('dt')).map((term) => term.textContent);
    expect(terms).toEqual([
      'Fecha de la solicitud',
      'Fecha de purga indicada por el servicio (no es una confirmación de que se completó)',
      'Referencia de la solicitud',
    ]);
    // Timestamps keep their machine-readable value; the reference is shown as issued.
    const requested = result.querySelector('time[datetime="2026-12-05T15:00:00.000Z"]');
    expect(requested).not.toBeNull();
    expect(requested).toHaveTextContent(/diciembre de 2026/);
    expect(requested).toHaveTextContent(/UTC$/);
    expect(within(result).getByText(REQUEST_ID).tagName).toBe('CODE');
    expect(result).not.toHaveTextContent(/Status|requested|Request reference|backup/);
    expect(longRuns(result).filter((run) => run !== REQUEST_ID)).toEqual([]);
  });

  it('says in Spanish when the service did not provide a timestamp', () => {
    useLanguage('es');
    render(<AccountDeletionResult lifecycle={lifecycle({ requestedAt: null })} />);
    const section = screen.getByRole('heading', { name: 'Se solicitó la eliminación de la cuenta' }).closest('section')!;
    expect(within(section).getByText('El servicio no la proporcionó')).toBeInTheDocument();
    expect(section).not.toHaveTextContent('Not provided by the service');
  });

  it('keeps the approved English result by default', () => {
    render(<AccountDeletionResult lifecycle={lifecycle({ requestedAt: null })} />);
    const section = screen.getByRole('heading', { name: 'Account deletion requested' }).closest('section')!;
    expect(within(section).getByText('Status: requested, not yet completed.')).toBeInTheDocument();
    expect(within(section).getByText('Not provided by the service')).toBeInTheDocument();
    expect(section.querySelector('time')).toHaveTextContent('December 12, 2026');
    expect(Array.from(section.querySelectorAll('dt')).map((term) => term.textContent)).toEqual([
      'Requested at',
      'Purge target reported by the service (not a completion confirmation)',
      'Request reference',
    ]);
  });
});

const CASE: PrivateCase = {
  id: 'case_AAAAAAAAAAAAAAAAAAAAAA',
  label: 'Synthetic live case',
  jurisdiction: 'Georgia',
  status: 'ready',
  createdAt: 1,
  updatedAt: 2,
};
const DOC: PrivateDocument = {
  id: 'doc_BBBBBBBBBBBBBBBBBBBBBB',
  caseId: CASE.id,
  originalName: 'synthetic-notice.pdf',
  mimeType: 'application/pdf',
  size: 123,
  sha256: 'fictional-sha256',
  status: 'ready',
  createdAt: 1,
};
const CASE_TWO: PrivateCase = { ...CASE, id: 'case_CCCCCCCCCCCCCCCCCCCCCC', label: 'Second synthetic case' };

function fakeClient(): ExtractionReviewClient {
  return {
    mode: 'api',
    loadLatest: async () => ({ kind: 'none' }),
    requestExtraction: async () => ({ kind: 'none' }),
    updateField: async () => ({ ok: false, failure: { code: 'unavailable' } }),
    acknowledgeUpgradeNotice: async () => ({ kind: 'none' }),
  } as unknown as ExtractionReviewClient;
}

function deps(overrides: Partial<DashboardLiveDeps> = {}): DashboardLiveDeps {
  return {
    account: {
      me: async () => ({ id: 'acct_fictional', email: 'synthetic@example.test' }),
      csrf: async () => 'csrf-fictional-token',
    },
    cases: { listCases: async () => [CASE], listDocuments: async () => [DOC] },
    identity: async () => ({ id: 'acct_fictional', sessionRef: 'sessref-fictional-0001' }),
    createReviewClient: vi.fn(() => fakeClient()),
    ...overrides,
  };
}

describe('live dashboard route', () => {
  it('shows the loading message in Spanish', () => {
    useLanguage('es');
    render(<DashboardLivePage deps={deps({ account: { me: () => new Promise(() => {}), csrf: async () => 'c' } })} />);
    expect(screen.getByRole('status')).toHaveTextContent('Cargando su panel local…');
  });

  it('asks a signed-out visitor to sign in, in Spanish', async () => {
    useLanguage('es');
    render(<DashboardLivePage deps={deps({ account: { me: async () => null, csrf: async () => 'c' } })} />);
    expect(await screen.findByRole('heading', { name: 'Inicie sesión para abrir el panel en vivo' })).toBeInTheDocument();
    expect(screen.getByText('Este panel lee solo sus propios casos guardados en esta computadora.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a iniciar sesión' })).toHaveAttribute('href', '/account');
  });

  it('explains the empty state in Spanish', async () => {
    useLanguage('es');
    render(<DashboardLivePage deps={deps({ cases: { listCases: async () => [], listDocuments: async () => [] } })} />);
    expect(await screen.findByRole('heading', { name: 'Todavía no hay casos' })).toBeInTheDocument();
    expect(screen.getByText('Primero cree un caso de ejemplo y suba un documento de ejemplo.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a los casos' })).toHaveAttribute('href', '/cases');
  });

  it('reports an unreachable local API in Spanish without claiming a change', async () => {
    useLanguage('es');
    render(
      <DashboardLivePage
        deps={deps({ account: { me: async () => Promise.reject(new Error('down')), csrf: async () => 'c' } })}
      />,
    );
    expect(await screen.findByRole('heading', { name: 'El panel en vivo no está disponible' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo conectar con la API local. No se cambió nada.');
    expect(screen.getByRole('link', { name: 'Abrir la vista previa solo de interfaz' })).toHaveAttribute(
      'href',
      '/dashboard',
    );
  });

  it('labels the selectors and the switch error in Spanish and keeps user-entered names as written', async () => {
    useLanguage('es');
    render(
      <DashboardLivePage
        deps={deps({
          cases: {
            listCases: async () => [CASE, CASE_TWO],
            listDocuments: async (caseId: string) => {
              if (caseId === CASE_TWO.id) throw new Error('unavailable');
              return [DOC];
            },
          },
        })}
      />,
    );
    const selection = await screen.findByRole('region', { name: 'Selección del caso y del documento en vivo' });
    expect(
      within(selection).getByRole('heading', { level: 1, name: 'Su revisión de documentos' }),
    ).toBeInTheDocument();
    const caseSelect = within(selection).getByRole('combobox', { name: 'Caso' });
    expect(caseSelect).toHaveValue(CASE.id);
    expect(within(selection).getByRole('combobox', { name: 'Documento' })).toHaveValue(DOC.id);
    expect(within(selection).getByRole('option', { name: 'Synthetic live case' })).toBeInTheDocument();
    expect(within(selection).getByRole('option', { name: 'synthetic-notice.pdf' })).toBeInTheDocument();
    expect(selection).toHaveTextContent(/Sin asesoría legal, presentación de documentos ni envío externo automático\./);

    await userEvent.selectOptions(caseSelect, CASE_TWO.id);
    expect(await within(selection).findByRole('alert')).toHaveTextContent(
      'Myra no pudo abrir ese caso. Su selección anterior no cambió.',
    );
    expect(caseSelect).toHaveValue(CASE.id);
    expect(longRuns(selection).filter((run) => !run.includes('synthetic'))).toEqual([]);
  });

  it('tells the owner in Spanish when a case has no documents', async () => {
    useLanguage('es');
    render(<DashboardLivePage deps={deps({ cases: { listCases: async () => [CASE], listDocuments: async () => [] } })} />);
    expect(
      await screen.findByText('No hay documentos en este caso. Primero suba un documento de ejemplo a este caso.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a los casos' })).toHaveAttribute('href', '/cases');
  });
});

describe('live Myra panel accessible names', () => {
  it('names the panel and the avatar video in Spanish', () => {
    useLanguage('es');
    render(<AnamMyraPanel />);
    expect(screen.getByRole('region', { name: 'Avatar de Myra en vivo' })).toBeInTheDocument();
    expect(document.querySelector('video')).toHaveAttribute('aria-label', 'Myra, un avatar de IA en vivo');
  });

  it('keeps the English names by default', () => {
    render(<AnamMyraPanel />);
    expect(screen.getByRole('region', { name: 'Live Myra avatar' })).toBeInTheDocument();
    expect(document.querySelector('video')).toHaveAttribute('aria-label', 'Myra, a live AI avatar');
  });
});
