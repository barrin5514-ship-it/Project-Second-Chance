import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import CourtSearch from './CourtSearch';

describe('CourtSearch (FR-21 to FR-25 fictional fallback)', () => {
  it('is unmistakably a fictional search, not live court records', () => {
    render(<CourtSearch />);
    expect(screen.getByRole('region', { name: /court records/i })).toBeInTheDocument();
    expect(screen.getByText(/not live court records/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/state/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/name or details/i)).toBeInTheDocument();
  });

  it('searches without a known case number and shows ambiguous possible matches', async () => {
    render(<CourtSearch />);
    await userEvent.selectOptions(screen.getByLabelText(/state/i), 'GA');
    await userEvent.type(screen.getByLabelText(/name or details/i), 'Rivera');
    await userEvent.click(screen.getByRole('button', { name: /search sample records/i }));

    expect(await screen.findByText(/possible matches in the sample data/i)).toBeInTheDocument();
    expect(screen.getAllByText(/a name match is not proof that a record is yours/i).length).toBeGreaterThan(0);
    expect(screen.getByLabelText(/Jordan A\. Rivera.*Fictional County Court/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Jordan A\. Rivera.*Example City Court/i)).toBeInTheDocument();
    expect(screen.getAllByText('Sample record').length).toBe(2);
  });

  it('reports no results without claiming that no case exists', async () => {
    render(<CourtSearch />);
    await userEvent.type(screen.getByLabelText(/name or details/i), 'Nobody Here');
    await userEvent.click(screen.getByRole('button', { name: /search sample records/i }));
    const noResults = await screen.findByRole('status');
    expect(noResults).toHaveTextContent(/no matches were found in the sample data/i);
    expect(noResults).toHaveTextContent(/not proof that no case exists/i);
  });

  it('requires an explicit selection before showing a selected candidate', async () => {
    render(<CourtSearch />);
    await userEvent.type(screen.getByLabelText(/name or details/i), 'Rivera');
    await userEvent.click(screen.getByRole('button', { name: /search sample records/i }));
    const select = await screen.findByRole('button', { name: /select this candidate/i });
    expect(select).toBeDisabled();

    await userEvent.click(screen.getByLabelText(/Jordan A\. Rivera.*Fictional County Court/i));
    expect(select).toBeEnabled();
    await userEvent.click(select);

    const selected = await screen.findByRole('region', { name: /selected sample record/i });
    expect(selected).toHaveTextContent(/Jordan A\. Rivera/i);
    expect(selected).toHaveTextContent(/selected for this session only/i);
    expect(selected).toHaveTextContent(/not attached to your account or saved/i);
    expect(within(selected).getByText('Sample record')).toBeInTheDocument();
    expect(within(selected).queryByRole('button', { name: /save|attach|send/i })).not.toBeInTheDocument();
  });

  it('associates the validation error with the search field', async () => {
    render(<CourtSearch />);
    const input = screen.getByLabelText(/name or details/i);
    await userEvent.type(input, 'R');
    await userEvent.click(screen.getByRole('button', { name: /search sample records/i }));
    const alert = await screen.findByRole('alert');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', alert.id);
  });

  it('shows a closed unavailable state when the synthetic search cannot run', async () => {
    render(<CourtSearch search={async () => ({ kind: 'unavailable' })} />);
    await userEvent.type(screen.getByLabelText(/name or details/i), 'Rivera');
    await userEvent.click(screen.getByRole('button', { name: /search sample records/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/sample search is unavailable right now/i);
    expect(screen.queryByText('Sample record')).not.toBeInTheDocument();
  });
});
