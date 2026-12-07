/** Approved requirement: Legal Support expansion (verified sources, urgency and referral guidance), in both languages. */
import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LegalSupportCenter from './LegalSupportCenter';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';

beforeEach(() => {
  resetLanguageForTests();
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })));
});

afterEach(() => {
  vi.unstubAllGlobals();
  setLanguage('en');
  resetLanguageForTests();
});

const hrefs = (region: HTMLElement) => within(region).getAllByRole('link').map((link) => link.getAttribute('href'));

describe('Legal Support expansion', () => {
  it('says what to do when something is urgent, without working out any deadline', () => {
    render(<LegalSupportCenter />);

    const urgent = screen.getByRole('region', { name: 'If something is urgent' });
    expect(urgent).toHaveTextContent(/contact the court or office named on your papers/i);
    expect(urgent).toHaveTextContent(/this app does not work out deadlines/i);
    expect(urgent).toHaveTextContent(/public defender/i);
  });

  it('adds checked official pages about background reports and records', () => {
    render(<LegalSupportCenter />);

    const records = screen.getByRole('region', { name: 'Background reports and records' });
    expect(hrefs(records)).toEqual([
      'https://consumer.ftc.gov/articles/employer-background-checks-your-rights',
      'https://www.eeoc.gov/arrest-and-conviction-records-resources-job-seekers-workers-and-employers',
      'https://www.consumerfinance.gov/complaint/',
      'https://nationalreentryresourcecenter.org/cleanslate',
    ]);
    for (const link of within(records).getAllByRole('link')) {
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect(link).toHaveAttribute('target', '_blank');
    }
    expect(within(records).getByText(/15 or more employees/i)).toBeInTheDocument();
  });

  it('reads in Spanish, links the Spanish page where one exists and says when a page is in English', () => {
    setLanguage('es');
    render(<LegalSupportCenter />);

    expect(screen.getByRole('heading', { name: 'Busque ayuda humana calificada' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Si algo es urgente' })).toBeInTheDocument();
    const records = screen.getByRole('region', { name: 'Informes y registros de antecedentes' });
    expect(hrefs(records)[0]).toBe('https://consumidor.ftc.gov/articulos/verificaciones-de-antecedentes-y-sus-derechos');
    expect(within(records).getAllByText(/página en inglés/i)).toHaveLength(3);
    expect(screen.getByRole('heading', { name: 'Prepárese para una conversación' })).toBeInTheDocument();
  });
});

// Link check of 2026-12-07.
describe('links that were not working', () => {
  it('sends people to the current Legal Services Corporation help page', () => {
    render(<LegalSupportCenter />);
    const link = screen.getAllByRole('link').map((item) => item.getAttribute('href') ?? '').find((href) => href.includes('lsc.gov'));
    expect(link).toBe('https://www.lsc.gov/about-lsc/what-legal-aid/i-need-legal-help');
  });

  it.each([
    ['en', /showed an outage notice/i],
    ['es', /mostraba un aviso de interrupción/i],
  ] as const)('says in %s that the American Bar Association site was down when checked', (language, notice) => {
    setLanguage(language);
    render(<LegalSupportCenter />);
    expect(screen.getAllByText(notice)).toHaveLength(2);
  });
});
