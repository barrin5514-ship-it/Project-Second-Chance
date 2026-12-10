import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
const CASE_TWO: PrivateCase = { ...CASE, id: 'case_CCCCCCCCCCCCCCCCCCCCCC', label: 'Second synthetic case' };
const DOC_TWO: PrivateDocument = {
  ...DOC,
  id: 'doc_DDDDDDDDDDDDDDDDDDDDDD',
  caseId: CASE_TWO.id,
  originalName: 'second-synthetic-notice.pdf',
};
const CASE_THREE: PrivateCase = { ...CASE, id: 'case_EEEEEEEEEEEEEEEEEEEEEE', label: 'Third synthetic case' };
const DOC_THREE: PrivateDocument = {
  ...DOC,
  id: 'doc_FFFFFFFFFFFFFFFFFFFFFF',
  caseId: CASE_THREE.id,
  originalName: 'third-synthetic-notice.pdf',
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

  it('shows the your document review for the first owned case/document', async () => {
    const createReviewClient = vi.fn(() => fakeClient());
    render(<DashboardLivePage deps={deps({ createReviewClient })} />);

    expect(await screen.findByRole('heading', { name: /your document review/i })).toBeInTheDocument();
    expect(await screen.findByText(/this document has not been reviewed yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/sample notice has not been reviewed yet/i)).not.toBeInTheDocument();
    expect(createReviewClient).toHaveBeenCalledWith(
      { id: 'acct_fictional', sessionRef: 'sessref-fictional-0001' },
      'synthetic-notice.pdf',
    );
    expect(screen.getByLabelText(/^case$/i)).toHaveValue(CASE.id);
    expect(screen.getByLabelText(/^document$/i)).toHaveValue(DOC.id);
    expect(screen.getAllByText(/no legal advice, filing or automatic external transmission/i).length).toBeGreaterThan(0);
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

  it('revalidates the live session on focus and clears prior-session content when signed out', async () => {
    let signedIn = true;
    const createReviewClient = vi.fn(() => fakeClient());
    render(
      <DashboardLivePage
        deps={deps({
          account: {
            me: async () => (signedIn ? { id: 'acct_fictional', email: 'synthetic@example.test' } : null),
            csrf: async () => 'csrf-fictional-token',
          },
          identity: async () => (signedIn ? { id: 'acct_fictional', sessionRef: 'sessref-fictional-0001' } : null),
          createReviewClient,
        })}
      />,
    );
    expect(await screen.findByRole('heading', { name: /your document review/i })).toBeInTheDocument();
    signedIn = false;
    window.dispatchEvent(new Event('focus'));
    // Timing only: under heavy machine load the default 1 s wait was seen to expire (2026-12-09); the assertion is unchanged.
    expect(await screen.findByRole('heading', { name: /sign in to open the live dashboard/i }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /your document review/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^document$/i)).not.toBeInTheDocument();
  });

  it('keeps the case selector available when the first case has no documents and can switch to another case', async () => {
    const listDocuments = vi.fn(async (caseId: string) => (caseId === CASE.id ? [] : [DOC_TWO]));
    render(
      <DashboardLivePage
        deps={deps({
          cases: { listCases: async () => [CASE, CASE_TWO], listDocuments },
        })}
      />,
    );
    expect(await screen.findByRole('heading', { name: /your document review/i })).toBeInTheDocument();
    expect(screen.getByText(/no documents in this case/i)).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText(/^case$/i), CASE_TWO.id);
    await waitFor(() => expect(screen.getByLabelText(/^document$/i)).toHaveValue(DOC_TWO.id));
    expect(await screen.findByText(/this document has not been reviewed yet/i)).toBeInTheDocument();
  });

  it('reports a failed case switch and keeps the previous selection usable', async () => {
    const listDocuments = vi.fn(async (caseId: string) => {
      if (caseId === CASE_TWO.id) throw new Error('/srv/private/network-detail');
      return [DOC];
    });
    render(
      <DashboardLivePage
        deps={deps({
          cases: { listCases: async () => [CASE, CASE_TWO], listDocuments },
        })}
      />,
    );
    expect(await screen.findByRole('heading', { name: /your document review/i })).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText(/^case$/i), CASE_TWO.id);
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not open that case/i);
    expect(screen.getByRole('alert')).not.toHaveTextContent(/srv|network-detail/i);
    expect(screen.getByLabelText(/^case$/i)).toHaveValue(CASE.id);
  });

  it('accepts only the latest overlapping case switch', async () => {
    let resolveFirst: ((documents: PrivateDocument[]) => void) | undefined;
    const listDocuments = vi.fn((caseId: string) => {
      if (caseId === CASE_TWO.id) {
        return new Promise<PrivateDocument[]>((resolve) => {
          resolveFirst = resolve;
        });
      }
      return Promise.resolve([DOC_THREE]);
    });
    render(
      <DashboardLivePage
        deps={deps({
          cases: { listCases: async () => [CASE, CASE_TWO, CASE_THREE], listDocuments },
        })}
      />,
    );
    expect(await screen.findByRole('heading', { name: /your document review/i })).toBeInTheDocument();
    const caseSelect = screen.getByLabelText(/^case$/i);
    await userEvent.selectOptions(caseSelect, CASE_TWO.id);
    await userEvent.selectOptions(caseSelect, CASE_THREE.id);
    resolveFirst!([DOC_TWO]);
    await waitFor(() => expect(screen.getByLabelText(/^case$/i)).toHaveValue(CASE_THREE.id));
    expect(screen.getByLabelText(/^document$/i)).toHaveValue(DOC_THREE.id);
  });
});



