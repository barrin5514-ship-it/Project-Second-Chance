/** Approved requirement: Document Assistance reads in Spanish, including details the person types. */
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ManualEntry from './ManualEntry';
import UpgradeNotice from './UpgradeNotice';
import { JOURNEY_COPY } from './journeyCopy';
import type { ManualEntryClient } from './extractionClient';
import type { ManualAssertionView } from './extractionTypes';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';

beforeEach(() => {
  resetLanguageForTests();
  setLanguage('es');
});

afterEach(() => {
  setLanguage('en');
  resetLanguageForTests();
});

const typed = (over: Partial<ManualAssertionView>): ManualAssertionView => ({
  id: 'a1',
  fieldId: 'stated-date',
  page: 1,
  value: 'March 3, 2031',
  confirmationState: 'confirmed',
  revision: 1,
  dataVersion: 1,
  source: 'manual_assertion',
  notIndependentlyVerified: true,
  ...over,
});

function client(): ManualEntryClient {
  return {
    list: vi.fn(async () => ({ ok: true as const, assertions: [typed({})] })),
    create: vi.fn(async () => ({
      ok: true as const,
      assertion: typed({ id: 'a2', confirmationState: 'pending', page: 2 }),
    })),
    update: vi.fn(async () => ({ ok: true as const, assertion: null })),
  } as unknown as ManualEntryClient;
}

describe('typing details yourself, in Spanish', () => {
  it('labels the form, validation, pending and confirmed details in Spanish and keeps what was typed as typed', async () => {
    render(<ManualEntry client={client()} caseId="c" documentId="d" />);
    const date = JOURNEY_COPY.es.fields['stated-date'];

    expect(screen.getByRole('heading', { name: 'Escriba usted los datos' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guíeme con un dato' })).toBeInTheDocument();
    expect(await screen.findByText('Proporcionado por usted — no verificado de forma independiente')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Guardar sin confirmar' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Escriba un número de página del 1 al 50.');

    fireEvent.change(screen.getByLabelText(/Página en la que está/), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Lo que dice el documento'), { target: { value: 'March 3, 2031' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar sin confirmar' }));

    const waiting = await screen.findByRole('list', { name: 'Pendiente de su confirmación' });
    expect(within(waiting).getByText(/March 3, 2031 \(página 2\)/)).toBeInTheDocument();
    expect(within(waiting).getByRole('button', { name: `Confirmar: ${date}` })).toBeInTheDocument();
  });
});

describe('document reader update notice, in Spanish', () => {
  it('says what will be deleted and when, in Spanish', () => {
    render(
      <UpgradeNotice
        notice={{
          oldExtractorVersions: ['1.0.0'],
          newExtractorVersion: '2.0.0',
          reviewLoss: true,
          deletionAt: Date.UTC(2031, 2, 3, 12, 0, 0),
          deletionAtIso: '2031-03-03T12:00:00.000Z',
        }}
        onAcknowledge={() => {}}
      />,
    );

    expect(screen.getByRole('heading', { name: 'El lector de documentos de Myra se actualizó' })).toBeInTheDocument();
    expect(screen.getByText(/se eliminarán los resultados anteriores y los datos que usted revisó o corrigió/i)).toBeInTheDocument();
    expect(screen.getByText(/3 de marzo de 2031/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Eliminar ahora la revisión anterior' })).toBeInTheDocument();
  });
});
