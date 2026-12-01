import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import DashboardLivePage, { type DashboardLiveDeps } from './DashboardLivePage';
import type { ExtractionReviewClient } from './extractionClient';
import type { PrivateCase, PrivateDocument } from '../cases/casesClient';

const CASE: PrivateCase = {
  id: 'case_AAAAAAAAAAAAAAAAAAAAAA',
  label: 'Synthetic live case',
  jurisdiction: 'Georgia',
  status: 'ready',
  createdAt: 1,
  updatedAt: 2,
};
const DOC: PrivateDocument = {
  id: 'doc_BBBBBBBBBBBBBBBBBBBBBB',
  caseId: CASE.id,
  originalName: 'synthetic-notice.pdf',
  mimeType: 'application/pdf',
  size: 123,
  sha256: 'fictional-sha256',
  status: 'ready',
  createdAt: 1,
};

function fakeClient(): ExtractionReviewClient {
  return {
    mode: 'api',
    loadLatest: async () => ({ kind: 'none' }),
    requestExtraction: async () => ({ kind: 'none' }),
    updateField: async () => ({ ok: false, failure: { code: 'unavailable' } }),
    acknowledgeUpgradeNotice: async () => ({ kind: 'none' }),
  } as unknown as ExtractionReviewClient;
}

function deps(overrides: Partial<DashboardLiveDeps> = {}): DashboardLiveDeps {
  return {
    account: {
      me: async () => ({ id: 'acct_fictional', email: 'synthetic@example.test' }),
      csrf: async () => 'csrf-fictional-token',
    },
    cases: {
      listCases: async () => [CASE],
      listDocuments: async () => [DOC],
    },
    identity: async () => ({ id: 'acct_fictional', sessionRef: 'sessref-fictional-0001' }),
    createReviewClient: vi.fn(() => fakeClient()),
    ...overrides,
  };
}

describe('DashboardLivePage (CP-P10 live local route)', () => {
  it('asks a signed-out visitor to sign in and does not create a review client', async () => {
    const createReviewClient = vi.fn(() => fakeClient());
    render(
      <DashboardLivePage
        deps={deps({
          account: { me: async () => null, csrf: async () => 'csrf' },
          createReviewClient,
        })}
      />,
    );
    expect(await screen.findByRole('heading', { name: /sign in to open the live dashboard/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /go to sign in/i })).toHaveAttribute('href', '/account');
    expect(createReviewClient).not.toHaveBeenCalled();
  });

  it('shows the live document review for the first owned case/document', async () => {
    const createReviewClient = vi.fn(() => fakeClient());
    render(<DashboardLivePage deps={deps({ createReviewClient })} />);

    expect(await screen.findByRole('heading', { name: /live document review/i })).toBeInTheDocument();
    expect(await screen.findByText(/this document has not been reviewed yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/fictional sample notice has not been reviewed yet/i)).not.toBeInTheDocument();
    expect(createReviewClient).toHaveBeenCalledWith(
      { id: 'acct_fictional', sessionRef: 'sessref-fictional-0001' },
      'synthetic-notice.pdf',
    );
    expect(screen.getByLabelText(/^case$/i)).toHaveValue(CASE.id);
    expect(screen.getByLabelText(/^document$/i)).toHaveValue(DOC.id);
    expect(screen.getByText(/synthetic data only · local api/i)).toBeInTheDocument();
  });

  it('offers a cases link when the signed-in account has no cases', async () => {
    render(
      <DashboardLivePage
        deps={deps({
          cases: { listCases: async () => [], listDocuments: async () => [] },
        })}
      />,
    );
    expect(await screen.findByRole('heading', { name: /no cases yet/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /go to cases/i })).toHaveAttribute('href', '/cases');
  });
});
