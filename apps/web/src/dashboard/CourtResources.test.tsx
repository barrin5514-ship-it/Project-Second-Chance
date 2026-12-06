import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import CourtResources, { OFFICIAL_COURT_LOOKUPS } from './CourtResources';

describe('CourtResources (guided official lookup, FR-26)', () => {
  it('says plainly that no court search runs here and nothing is a live result', () => {
    render(<CourtResources />);
    expect(screen.getByText(/no live court records are searched/i)).toBeInTheDocument();
    expect(screen.getByText(/nothing here is a real court result/i)).toBeInTheDocument();
  });

  it('only links to the official pages recorded in the E0-S2 research, over https', () => {
    expect(OFFICIAL_COURT_LOOKUPS.map((r) => [r.state, r.url, r.checkedOn])).toEqual([
      ['Georgia', 'https://georgiacourts.gov/eaccess-court-records/', '2026-11-23'],
      ['Nebraska', 'https://nebraskajudicial.gov/e-services/case-information-eservices', '2026-11-23'],
    ]);
  });

  it('opens each official page in a new tab safely and says so', () => {
    render(<CourtResources />);
    for (const resource of OFFICIAL_COURT_LOOKUPS) {
      const card = screen.getByRole('region', { name: resource.state });
      const link = within(card).getByRole('link', { name: new RegExp(`${resource.name}.*opens in a new tab`, 'i') });
      expect(link).toHaveAttribute('href', resource.url);
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect(within(card).getByText(/checked by the project on 23 november 2026/i)).toBeInTheDocument();
    }
    expect(screen.getAllByRole('link')).toHaveLength(OFFICIAL_COURT_LOOKUPS.length);
  });

  it('groups the state pages under their own level-2 heading so they are not filed under the how-to steps', () => {
    render(<CourtResources />);
    const pages = screen.getByRole('region', { name: 'Official court record pages' });
    expect(within(pages).getByRole('heading', { level: 2, name: 'Official court record pages' })).toBeInTheDocument();
    for (const resource of OFFICIAL_COURT_LOOKUPS) {
      expect(within(pages).getByRole('heading', { level: 3, name: resource.state })).toBeInTheDocument();
    }
    const steps = screen.getByRole('region', { name: 'How to look yourself' });
    expect(within(steps).queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
  });

  it('warns that a name match is not proof of identity and that access and fees are set by the court', () => {
    render(<CourtResources />);
    expect(screen.getByText(/a name match does not prove a record is yours/i)).toBeInTheDocument();
    expect(screen.getAllByText(/fees/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/the official page is what counts/i)).toBeInTheDocument();
  });

  it('offers a next step when nothing is found or access is blocked, and saves nothing', () => {
    render(<CourtResources />);
    const help = screen.getByRole('region', { name: /can't find anything or can't get access/i });
    expect(help).toHaveTextContent(/clerk/i);
    expect(help).toHaveTextContent(/legal aid/i);
    expect(screen.getByText(/this preview cannot save them/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/name or details/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /search fictional records/i })).toBeInTheDocument();
  });

  it('states no fee amounts, deadlines or outcomes that could go out of date', () => {
    const { container } = render(<CourtResources />);
    expect(container.textContent).not.toMatch(/\$\s?\d/);
    expect(container.textContent).not.toMatch(/\b(deadline|eligible|guarantee)\b/i);
  });
});

