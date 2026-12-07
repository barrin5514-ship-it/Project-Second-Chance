/** Approved requirement: the document walkthrough works in Spanish. Document text stays as written. */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EmploymentJourney from './EmploymentJourney';
import { createSyntheticExtractionClient } from './extractionClient';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';

beforeEach(() => {
  resetLanguageForTests();
  setLanguage('es');
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })));
});

afterEach(() => {
  vi.unstubAllGlobals();
  setLanguage('en');
  resetLanguageForTests();
});

async function reachEvidence(): Promise<void> {
  render(<EmploymentJourney client={createSyntheticExtractionClient()} />);
  await userEvent.click(screen.getByRole('button', { name: 'Usar el aviso de ejemplo ficticio' }));
  await screen.findByRole('heading', { name: 'Paso 3 de 5: Vea la evidencia' });
}

describe('employment walkthrough in Spanish', () => {
  it('reads the steps and the evidence page in Spanish', async () => {
    await reachEvidence();

    expect(screen.getByRole('list', { name: 'Páginas de este documento' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Lo que se encontró' })).toBeInTheDocument();
  });

  it('checks details in Spanish', async () => {
    await reachEvidence();
    await userEvent.click(screen.getByRole('button', { name: 'Continuar para revisar y corregir' }));

    expect(await screen.findByRole('heading', { name: 'Revise lo que Myra encontró' })).toBeInTheDocument();
    const organization = screen.getAllByRole('group', { name: 'Nombre de la organización' })[0]!;
    expect(within(organization).getByRole('button', { name: 'Corregir' })).toBeInTheDocument();
  });

  it('summarises without deciding anything, in Spanish', async () => {
    await reachEvidence();
    await userEvent.click(screen.getByRole('button', { name: 'Continuar para revisar y corregir' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Continuar al resumen' }));

    expect(screen.getByRole('heading', { name: 'Qué puede ser este aviso' })).toBeInTheDocument();
    expect(screen.getByText(/Myra no decide si usted tiene derecho ni calcula plazos/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Posibles próximos pasos' })).toBeInTheDocument();
  });
});
