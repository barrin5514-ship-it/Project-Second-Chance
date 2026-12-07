import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import DemoCases from './DemoCases';

describe('example case list', () => {
  it('shows six clearly fictional cases and their documents without real-record claims', () => {
    render(<DemoCases />);
    const list = screen.getByRole('list', { name: /example case list/i });
    expect(within(list).getAllByRole('listitem')).toHaveLength(6);
    const demoDocumentCount = within(list)
      .getAllByRole('listitem')
      .reduce((total, item) => total + Number(item.textContent?.match(/(\d+) sample documents/)?.[1] ?? 0), 0);
    expect(demoDocumentCount).toBe(16);
    for (const person of ['Jordan', 'Marcus', 'Taylor', 'Alex', 'Morgan', 'Cameron']) {
      expect(within(list).getByText(person)).toBeInTheDocument();
    }
    expect(screen.getByText(/sample record/i)).toBeInTheDocument();
  });

  it('selects a case, shows its details and resets the demo view', async () => {
    render(<DemoCases />);
    await userEvent.click(screen.getByRole('button', { name: /morgan/i }));
    const detail = screen.getByRole('region', { name: /morgan sample case details/i });
    expect(detail).toHaveTextContent(/rental denial follow-up/i);
    expect(detail).toHaveTextContent(/rental denial letter/i);
    await userEvent.click(screen.getByRole('button', { name: /reset view/i }));
    expect(screen.getByRole('region', { name: /jordan sample case details/i })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/no real account data was changed/i);
  });
});
