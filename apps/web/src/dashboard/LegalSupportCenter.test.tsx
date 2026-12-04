import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import LegalSupportCenter from './LegalSupportCenter';

describe('LegalSupportCenter', () => {
  it('lists official legal-support directories with limitations and no guarantees', () => {
    render(<LegalSupportCenter />);
    expect(screen.getByRole('heading', { name: /find qualified human support/i })).toBeInTheDocument();
    for (const name of [
      /find lsc-funded civil legal aid/i,
      /lawhelp.org/i,
      /usagov legal-aid directory/i,
      /aba free legal answers/i,
      /state and local lawyer-referral directory/i,
      /nlada/i,
    ]) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    }
    expect(screen.getByText(/general legal information, not legal advice/i)).toBeInTheDocument();
    expect(screen.getByText(/does not check eligibility, guarantee representation/i)).toBeInTheDocument();
    expect(screen.getByText(/partnership, referral guarantee, ranking/i)).toBeInTheDocument();
    expect(screen.getByText(/do not share passwords/i)).toBeInTheDocument();
  });

  it('links official directories in a new tab and provides a local read-aloud control', () => {
    render(<LegalSupportCenter />);
    const links = screen.getAllByRole('link', { name: /open the official directory/i });
    expect(links).toHaveLength(6);
    for (const link of links) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect(link.getAttribute('href')).toMatch(/^https:\/\//);
    }
    expect(screen.getByRole('button', { name: /read this introduction aloud/i })).toBeInTheDocument();
  });
});
