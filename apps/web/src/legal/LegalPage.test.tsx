import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LegalPage from './LegalPage';

function response(overrides: Record<string, unknown> = {}) {
  return {
    status: 'ok',
    reason: null,
    syntheticOnly: true,
    syntheticOrigin: 'synthetic-fixture',
    claimSupport: 'not-evaluated',
    disclaimer: 'Synthetic demonstration only. Legal information, not legal advice.',
    query: 'notice',
    jurisdiction: 'GA',
    asOf: '2026-11-28',
    uncertainty: [],
    matches: [
      {
        citationId: 'cit_syn-v1_0_33',
        sourceId: 'syn',
        sourceVersionId: 'syn-v1',
        authority: 'Synthetic Georgia Authority',
        title: 'Synthetic notice title',
        officialUrl: 'https://example.invalid/synthetic',
        officialUrlTrusted: false,
        jurisdiction: 'GA',
        versionLabel: 'synthetic-v1',
        effectiveFrom: '2026-01-01',
        effectiveTo: null,
        excerpt: 'Synthetic excerpt about a notice.',
        passageStart: 0,
        passageEnd: 33,
        synthetic: true,
      },
    ],
    ...overrides,
  };
}

const SESSION_HEADERS = {
  'Content-Type': 'application/json',
  'x-psc-session-ref': 'test-session-reference-user-1',
};

function mockFetch(legal = response(), csrfStatus = 200) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/api/auth/me')) {
      return new Response(JSON.stringify({ user: { id: 'user-1', email: 'user@example.invalid' } }), {
        status: 200,
        headers: SESSION_HEADERS,
      });
    }
    if (url.endsWith('/api/auth/csrf')) {
      return new Response(JSON.stringify(csrfStatus === 200 ? { csrfToken: 'csrf' } : { error: 'unauthenticated' }), {
        status: csrfStatus,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.endsWith('/api/legal/retrieve')) {
      return new Response(JSON.stringify(legal), {
        status: legal.status === 'unavailable' ? 503 : 200,
        headers: SESSION_HEADERS,
      });
    }
    throw new Error(`unexpected fetch ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('LegalPage', () => {
  it('renders the synthetic/no-advice boundary and accessible form', () => {
    render(<LegalPage />);
    expect(screen.getByRole('heading', { name: /legal information research/i })).toBeInTheDocument();
    expect(screen.getByText(/synthetic demonstration/i)).toBeInTheDocument();
    // The page boundary and the official-source panel both state this; presence
    // is what this assertion has always verified.
    expect(screen.getAllByText(/not legal advice/i).length).toBeGreaterThan(0);
    expect(screen.getByLabelText(/question or search phrase/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/jurisdiction/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/as of date/i)).toBeInTheDocument();
  });

  it('shows retrieved citations, source metadata and an explicit unverified status', async () => {
    mockFetch();
    const user = userEvent.setup();
    render(<LegalPage />);
    await user.type(screen.getByLabelText(/question or search phrase/i), 'notice');
    await user.click(screen.getByRole('button', { name: /search synthetic sources/i }));
    expect(await screen.findByText('Synthetic notice title')).toBeInTheDocument();
    expect(screen.getByText(/not claim-verified/i)).toBeInTheDocument();
    expect(screen.getByText(/SYNTHETIC DEMONSTRATION SOURCE/i)).toBeInTheDocument();
    expect(screen.getByText(/cit_syn-v1_0_33/)).toBeInTheDocument();
    expect(screen.getByText(/Synthetic excerpt about a notice/)).toBeInTheDocument();
    // Synthetic URLs are text, not clickable official links.
    expect(screen.queryByRole('link', { name: /example\.invalid/i })).not.toBeInTheDocument();
    expect(document.querySelector('a[href="https://example.invalid/synthetic"]')).toBeNull();
  });

  it('renders source text as escaped text, not executable markup', async () => {
    const hostileExcerpt = '<script>alert("xss")</script> synthetic text';
    mockFetch(response({
      matches: [{
        ...response().matches[0],
        excerpt: hostileExcerpt,
        citationId: `cit_syn-v1_0_${hostileExcerpt.length}`,
        passageStart: 0,
        passageEnd: hostileExcerpt.length,
      }],
    }));
    const user = userEvent.setup();
    render(<LegalPage />);
    await user.type(screen.getByLabelText(/question or search phrase/i), 'notice');
    await user.click(screen.getByRole('button', { name: /search synthetic sources/i }));
    expect(await screen.findByText(hostileExcerpt)).toBeInTheDocument();
    expect(document.querySelector('script')).toBeNull();
  });

  it('shows abstention without inventing an answer', async () => {
    mockFetch(response({
      status: 'abstained',
      reason: 'insufficient-evidence',
      query: 'none',
      matches: [],
    }));
    const user = userEvent.setup();
    render(<LegalPage />);
    await user.type(screen.getByLabelText(/question or search phrase/i), 'none');
    await user.click(screen.getByRole('button', { name: /search synthetic sources/i }));
    expect(await screen.findByText(/no supported passage returned/i)).toBeInTheDocument();
    expect(screen.queryByText(/Synthetic notice title/)).not.toBeInTheDocument();
  });

  it('shows a server-evaluated supported claim without implying real law', async () => {
    // A7: a supported claim must be stated by the excerpt it cites.
    const excerpt = 'Notice. Synthetic supported claim.';
    mockFetch(response({
      claimSupport: 'evaluated',
      matches: [{
        ...response().matches[0],
        citationId: `cit_syn-v1_0_${excerpt.length}`,
        excerpt,
        passageEnd: excerpt.length,
        claimStatus: 'supported',
        claim: { claimId: 'claim-copy', text: 'Synthetic supported claim.', status: 'supported' },
      }],
    }));
    const user = userEvent.setup();
    render(<LegalPage />);
    await user.type(screen.getByLabelText(/question or search phrase/i), 'notice');
    await user.click(screen.getByRole('button', { name: /search synthetic sources/i }));
    expect(await screen.findByText(/^Verified synthetic claim:/i)).toBeInTheDocument();
    expect(screen.getByText(/^Verified synthetic claim:/i).parentElement).toHaveTextContent(
      'Verified synthetic claim: Synthetic supported claim.',
    );
    expect(screen.getByText(/server-evaluated synthetic claims/i)).toBeInTheDocument();
  });

  it('never displays a verified claim for conflicting, unverified or malformed claim states (R2)', async () => {
    const claim = { claimId: 'claim-copy', text: 'Synthetic supported claim.', status: 'supported' };
    const base = response().matches[0];
    const cases: Array<Record<string, unknown>> = [
      { claimSupport: 'evaluated', matches: [{ ...base, claimStatus: 'unsupported', claim }] },
      { claimSupport: 'evaluated', matches: [{ ...base, claimStatus: 'conflicting', claim }] },
      { claimSupport: 'not-evaluated', matches: [{ ...base, claimStatus: 'supported', claim }] },
      { claimSupport: 'evaluated', matches: [{ ...base, claimStatus: 'supported', claim: null }] },
      { claimSupport: 'evaluated', matches: [{ ...base, claimStatus: 'supported', claim: { ...claim, text: '' } }] },
      { claimSupport: 'evaluated', matches: [{ ...base, claimStatus: 'supported', claim: { ...claim, status: 'conflicting' } }] },
    ];
    for (const overrides of cases) {
      mockFetch(response(overrides));
      const user = userEvent.setup();
      const { unmount } = render(<LegalPage />);
      await user.type(screen.getByLabelText(/question or search phrase/i), 'notice');
      await user.click(screen.getByRole('button', { name: /search synthetic sources/i }));
      expect(await screen.findByText(/legal retrieval is unavailable/i)).toBeInTheDocument();
      expect(screen.queryByText(/Verified synthetic claim/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Synthetic supported claim/)).not.toBeInTheDocument();
      expect(screen.queryByText(/Synthetic notice title/)).not.toBeInTheDocument();
      unmount();
    }
  });

  it('rejects a malformed response without crashing the interface', async () => {
    mockFetch(response({ matches: [null] }));
    const user = userEvent.setup();
    render(<LegalPage />);
    await user.type(screen.getByLabelText(/question or search phrase/i), 'notice');
    await user.click(screen.getByRole('button', { name: /search synthetic sources/i }));
    expect(await screen.findByText(/legal retrieval is unavailable/i)).toBeInTheDocument();
    expect(screen.queryByText(/Synthetic notice title/)).not.toBeInTheDocument();
  });

  it('clears displayed results on a session-lifecycle storage event', async () => {
    mockFetch();
    const user = userEvent.setup();
    render(<LegalPage />);
    await user.type(screen.getByLabelText(/question or search phrase/i), 'notice');
    await user.click(screen.getByRole('button', { name: /search synthetic sources/i }));
    expect(await screen.findByText('Synthetic notice title')).toBeInTheDocument();
    fireEvent(window, new Event('storage'));
    await waitFor(() => expect(screen.queryByText('Synthetic notice title')).not.toBeInTheDocument());
  });

  it('requires sign-in when the session is unavailable', async () => {
    mockFetch(response(), 401);
    const user = userEvent.setup();
    render(<LegalPage />);
    await user.type(screen.getByLabelText(/question or search phrase/i), 'notice');
    await user.click(screen.getByRole('button', { name: /search synthetic sources/i }));
    expect(await screen.findByText(/sign in is required/i)).toBeInTheDocument();
  });

  it('rejects an oversized query before making a request', async () => {
    const fetchMock = mockFetch();
    const user = userEvent.setup();
    render(<LegalPage />);
    fireEvent.change(screen.getByLabelText(/question or search phrase/i), { target: { value: 'x'.repeat(201) } });
    await user.click(screen.getByRole('button', { name: /search synthetic sources/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/200 characters or fewer/i);
    expect(fetchMock.mock.calls.filter(([input]) => String(input).includes('/api/legal/retrieve'))).toHaveLength(0);
  });
});
