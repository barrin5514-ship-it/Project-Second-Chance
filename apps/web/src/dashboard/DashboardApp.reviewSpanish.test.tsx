/** Observed 2026-12-07: the not-yet-reviewed card stayed in English on the Spanish screen. */
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import DashboardApp from './DashboardApp';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';

beforeEach(() => {
  resetLanguageForTests();
  setLanguage('es');
});
afterEach(() => {
  setLanguage('en');
  resetLanguageForTests();
});

describe('document review in Spanish', () => {
  it('offers the fictional review in Spanish before anything has been read', async () => {
    render(<DashboardApp initialView="review" />);

    expect(await screen.findByRole('button', { name: 'Hacer la revisión ficticia' })).toBeInTheDocument();
    expect(screen.getByText('El aviso de ejemplo ficticio aún no se ha revisado.')).toBeInTheDocument();
    expect(screen.queryByText(/has not been reviewed yet/i)).not.toBeInTheDocument();
  });
});
