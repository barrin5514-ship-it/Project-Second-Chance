/** A good file refused only because the checker was busy must say so, not "invalid" or "uncertain". */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import CasesPage from './CasesPage';
import { CasesRequestError, type CasesClient } from './casesClient';

const USER = { id: 'usr_a', email: 'owner@example.test' };
const CASE = {
  id: 'case_a',
  label: 'Fictional case',
  jurisdiction: 'Georgia',
  status: 'ready',
  createdAt: 1,
  updatedAt: 1,
} as const;

describe('upload while the file checker is busy', () => {
  it('says nothing was saved, keeps the chosen file and asks the person to try again', async () => {
    const user = userEvent.setup();
    const client = {
      csrf: vi.fn(async () => 'csrf-1'),
      me: vi.fn(async () => USER),
      listCases: vi.fn(async () => [CASE]),
      listCasesWithProvenance: vi.fn(async () => ({ accountId: USER.id, cases: [CASE] })),
      listDocuments: vi.fn(async () => []),
      uploadDocument: vi.fn(async () => {
        throw new CasesRequestError(503, 'validation-busy');
      }),
    } as unknown as CasesClient;
    render(<CasesPage client={client} />);

    const file = new File(['%PDF-1.4 fictional'], 'fictional.pdf', { type: 'application/pdf' });
    await user.click(await screen.findByRole('button', { name: /Fictional case/i }));
    const input = screen.getByLabelText(/upload a pdf/i);
    await user.upload(input, file);
    await user.click(screen.getByRole('button', { name: /upload encrypted document/i }));

    expect(await screen.findByText(/file check is busy.*nothing was saved/i)).toBeInTheDocument();
    expect(screen.queryByText(/outcome is uncertain/i)).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: /upload encrypted document/i })).toBeEnabled());
  });
});
