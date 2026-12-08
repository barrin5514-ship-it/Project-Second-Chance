/**
 * Package A (owner approved 2026-12-07): the service says it is for adults, and
 * the court records demonstration says it does not search juvenile records.
 */
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AccountPage from '../account/AccountPage';
import CourtSearch from '../dashboard/CourtSearch';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';

beforeEach(() => {
  resetLanguageForTests();
  vi.stubGlobal('fetch', () => new Promise<Response>(() => undefined));
});

afterEach(() => {
  setLanguage('en');
  resetLanguageForTests();
  vi.unstubAllGlobals();
});

describe('adults and juvenile records', () => {
  it('says on the account page that the service is for adults', () => {
    render(<AccountPage />);

    expect(screen.getByText('This service is for adults, 18 or older.')).toBeInTheDocument();
    act(() => setLanguage('es'));
    expect(screen.getByText('Este servicio es para personas adultas, de 18 años o más.')).toBeInTheDocument();
  });

  it('says that juvenile records are not searched', () => {
    render(<CourtSearch />);

    expect(
      screen.getByText('Juvenile records are not searched. Do not enter a child’s name or details.'),
    ).toBeInTheDocument();
    act(() => setLanguage('es'));
    expect(
      screen.getByText('No se buscan expedientes de menores. No escriba el nombre ni los datos de un menor.'),
    ).toBeInTheDocument();
  });
});
