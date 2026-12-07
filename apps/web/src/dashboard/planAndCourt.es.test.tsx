/** Approved requirement: Action plan and Court records in Spanish. Official names and sample records stay as written. */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import ActionPlan from './ActionPlan';
import CourtResources from './CourtResources';
import { createSyntheticExtractionClient } from './extractionClient';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';

beforeEach(() => {
  resetLanguageForTests();
  setLanguage('es');
});

afterEach(() => {
  setLanguage('en');
  resetLanguageForTests();
});

describe('Action plan in Spanish', () => {
  it('lists the steps and keeps the no-deadline boundary', async () => {
    render(<ActionPlan client={createSyntheticExtractionClient()} hrefFor={() => '/x'} onNavigate={() => undefined} />);

    expect(await screen.findByRole('heading', { name: 'Guarde el aviso original en un lugar seguro' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Su plan de acción' })).toBeInTheDocument();
    expect(screen.getByText(/Myra no decide si usted califica ni calcula plazos/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir la guía de consulta oficial' })).toBeInTheDocument();
  });
});

describe('Court records in Spanish', () => {
  it('labels the demonstration search and explains how to look', async () => {
    render(<CourtResources />);

    expect(screen.getByRole('heading', { name: 'Búsqueda judicial ficticia (demostración)' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Cómo buscar usted' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Judicial Council of Georgia/ })).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Nombre o datos'), 'Rivera');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar registros ficticios' }));

    expect(await screen.findByRole('heading', { name: 'Posibles coincidencias en estos datos ficticios' })).toBeInTheDocument();
    expect(screen.getByText(/Una coincidencia de nombre no prueba/)).toBeInTheDocument();
  });
});
