import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import OfficialSources from './OfficialSources';
import type { OfficialResponse } from './officialClient';

const OK: OfficialResponse = {
  status: 'ok',
  reason: null,
  language: 'en',
  syntheticOnly: false,
  origin: 'authoritative',
  disclaimer: 'Official-source summaries for general legal information only.',
  matches: [
    {
      citationId: 'official_off-ga-dol',
      sourceId: 'off-ga-dol',
      authority: 'Georgia Department of Labor',
      title: 'Georgia DOL employment services',
      officialUrl: 'https://dol.georgia.gov/',
      jurisdiction: 'GA',
      scenarios: ['employment'],
      summary: 'The Georgia Department of Labor publishes employment information.',
      limitations: 'Rules change; confirm on the linked page.',
      reviewedAt: '2026-12-06T00:00:00.000Z',
      origin: 'authoritative',
      synthetic: false,
    },
  ],
};

const INSUFFICIENT: OfficialResponse = {
  ...OK,
  status: 'insufficient',
  reason: 'no-authoritative-match',
  matches: [],
};

describe('official sources panel', () => {
  it('does nothing until the query is present', async () => {
    const client = vi.fn();
    render(<OfficialSources query="   " language="en" client={client} />);
    expect(screen.getByRole('button', { name: /find official sources/i })).toBeDisabled();
    expect(client).not.toHaveBeenCalled();
  });

  it('renders labelled authoritative cards with a safe external link', async () => {
    const user = userEvent.setup();
    render(<OfficialSources query="unemployment" language="en" client={async () => OK} />);
    await user.click(screen.getByRole('button', { name: /find official sources/i }));
    expect(await screen.findByText('Georgia DOL employment services')).toBeInTheDocument();
    expect(screen.getByText('Official source', { exact: true })).toBeInTheDocument();
    const link = screen.getByRole('link', { name: /open official page/i });
    expect(link).toHaveAttribute('href', 'https://dol.georgia.gov/');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
    expect(screen.getByText(/rules change/i)).toBeInTheDocument();
  });

  it('says honestly that nothing matched, without inventing a source', async () => {
    const user = userEvent.setup();
    render(<OfficialSources query="quantum flux" language="en" client={async () => INSUFFICIENT} />);
    await user.click(screen.getByRole('button', { name: /find official sources/i }));
    expect(await screen.findByText(/no official source matched/i)).toBeInTheDocument();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  it('asks the user to sign in when the session is missing', async () => {
    const user = userEvent.setup();
    render(
      <OfficialSources
        query="housing"
        language="es"
        client={async () => { throw Object.assign(new Error('sign-in-required'), { code: 'sign-in-required' }); }}
      />,
    );
    await user.click(screen.getByRole('button', { name: /buscar fuentes oficiales/i }));
    expect(await screen.findByText(/inicie sesión/i)).toBeInTheDocument();
  });
});
