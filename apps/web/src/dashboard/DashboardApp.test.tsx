import { StrictMode } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DashboardApp, { viewFromPath } from './DashboardApp';
import {
  createSyntheticExtractionClient,
  SYNTHETIC_CASE_ID,
  SYNTHETIC_DOCUMENT_ID,
  syntheticEmploymentNotice,
  syntheticUpgradeNotice,
  type ExtractionReviewClient,
} from './extractionClient';
import {
  asReviewClient,
  createExtractionApiClient,
  type ExtractionApiClient,
  type SessionIdentity,
} from './extractionApiClient';

afterEach(() => {
  window.history.replaceState(null, '', '/');
});

function renderApp(initialView: Parameters<typeof DashboardApp>[0]['initialView'] = 'home') {
  return render(<DashboardApp client={createSyntheticExtractionClient()} initialView={initialView} />);
}

describe('viewFromPath', () => {
  it.each([
    ['/dashboard', 'home'],
    ['/dashboard/review', 'review'],
    ['/dashboard/employment-notice', 'employment'],
    ['/dashboard/assistant', 'assistant'],
    ['/dashboard/action-plan', 'action-plan'],
    ['/dashboard/court-records', 'court-records'],
    ['/dashboard/privacy', 'privacy'],
    ['/dashboard/unknown', 'home'],
  ])('maps %s to %s', (path, view) => {
    expect(viewFromPath(path)).toBe(view);
  });
});

describe('DashboardApp shell', () => {
  it('states the data boundary in context, without a header banner', () => {
    renderApp();
    expect(screen.getByText(/no real records or uploads/i)).toBeInTheDocument();
    expect(screen.getByRole('banner')).not.toHaveTextContent(/fictional|preview/i);
  });

  it('has a labelled sidebar with the current page marked', () => {
    renderApp();
    const nav = screen.getByRole('navigation', { name: /main/i });
    const links = within(nav).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual([
      expect.stringMatching(/dashboard/i),
      expect.stringMatching(/document assistance/i),
      expect.stringMatching(/action plan/i),
      expect.stringMatching(/court records/i),
      expect.stringMatching(/legal support/i),
      expect.stringMatching(/privacy/i),
      expect.stringMatching(/settings/i),
      'Account and sign out',
    ]);
    expect(within(nav).getByRole('link', { name: /dashboard/i })).toHaveAttribute('aria-current', 'page');
  });

  it('switches views from the sidebar, updates the address and focuses the new heading', async () => {
    renderApp();
    const nav = screen.getByRole('navigation', { name: /main/i });
    await userEvent.click(within(nav).getByRole('link', { name: /document assistance/i }));
    expect(screen.getByRole('heading', { level: 1, name: /employment notice/i })).toHaveFocus();
    expect(window.location.pathname).toBe('/dashboard/employment-notice');
    expect(within(nav).getByRole('link', { name: /document assistance/i })).toHaveAttribute('aria-current', 'page');
  });

  it('toggles the navigation menu for small screens with an expanded state', async () => {
    renderApp();
    const toggle = screen.getByRole('button', { name: /menu/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
  });
});

describe('Dashboard home', () => {
  // Inside the shell, Myra's identity as an AI is in the one companion card
  // (see shell/finalUiDirective.test.tsx). Outside it, the single Ask Myra
  // panel carries the same AI-not-a-person disclosure.
  it('identifies Myra as an AI, not a person, in its one assistant panel', async () => {
    renderApp();
    expect(screen.queryByRole('heading', { name: /hi, i.m myra/i })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^ask myra$/i }));
    const panel = screen.getByRole('dialog', { name: /ask myra/i });
    expect(within(panel).getByText('AI guide · Legal information, not legal advice.')).toBeInTheDocument();
    // W11: consent, which says plainly that Myra is an AI and not a person,
    // appears in place after the person chooses to start a conversation.
    await userEvent.click(within(panel).getByRole('button', { name: 'Start conversation' }));
    expect(within(panel).getAllByText(/an ai, not a person/i).length).toBeGreaterThan(0);
  });

  it('offers the employment-notice journey as a next action', async () => {
    renderApp();
    await userEvent.click(screen.getByRole('link', { name: /start the employment notice walkthrough/i }));
    expect(screen.getByRole('heading', { name: /step 1 of 5/i })).toBeInTheDocument();
  });
});

describe('Document review view', () => {
  it('runs the fictional review on request and shows the results', async () => {
    renderApp('review');
    await userEvent.click(await screen.findByRole('button', { name: /run the sample review/i }));
    expect(await screen.findByRole('group', { name: /organization name/i })).toBeInTheDocument();
  });
});

describe('Action plan, court records help and privacy views', () => {
  it.each([
    ['action-plan', 'Your action plan'],
    ['court-records', 'Finding court records'],
    ['privacy', 'Privacy and your data'],
  ] as const)('renders the %s view with its heading', (view, title) => {
    renderApp(view);
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
  });

  it('personalizes the action plan from the review done earlier in the same session', async () => {
    renderApp('review');
    await userEvent.click(await screen.findByRole('button', { name: /run the sample review/i }));
    await screen.findByRole('group', { name: /organization name/i });
    const nav = screen.getByRole('navigation', { name: /main/i });
    await userEvent.click(within(nav).getByRole('link', { name: /action plan/i }));
    expect(await screen.findByRole('heading', { name: 'Check the 3 details Myra found' })).toBeInTheDocument();
  });

  it('links from the action plan to the court records guide inside the app', async () => {
    renderApp('action-plan');
    await userEvent.click(await screen.findByRole('link', { name: 'Open the official lookup guide' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Finding court records' })).toHaveFocus();
    expect(window.location.pathname).toBe('/dashboard/court-records');
  });

  it('clears the in-page fictional review from the privacy page', async () => {
    renderApp('review');
    await userEvent.click(await screen.findByRole('button', { name: /run the sample review/i }));
    await screen.findByRole('group', { name: /organization name/i });
    const nav = screen.getByRole('navigation', { name: /main/i });
    await userEvent.click(within(nav).getByRole('link', { name: /privacy/i }));
    await userEvent.click(screen.getByRole('button', { name: 'Clear the sample review' }));
    await userEvent.click(within(nav).getByRole('link', { name: /document assistance/i }));
    await userEvent.click(screen.getByRole('link', { name: 'Document review' }));
    expect(await screen.findByText(/has not been reviewed yet/i)).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /organization name/i })).not.toBeInTheDocument();
  });

  it('does not offer to clear a review that comes from a connected client', () => {
    const client = { ...createSyntheticExtractionClient(), mode: 'api' as const };
    render(<DashboardApp client={client} initialView="privacy" />);
    expect(screen.queryByRole('button', { name: 'Clear the sample review' })).not.toBeInTheDocument();
  });
});

describe('Myra assistant', () => {
  it('has a dedicated page with pre-written answers and no AI connection', async () => {
    renderApp('assistant');
    expect(screen.getByRole('heading', { level: 1, name: /myra/i })).toBeInTheDocument();
    expect(screen.getByText(/answers here are pre-written/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /is a date in my notice a deadline/i }));
    const log = screen.getByRole('log');
    expect(within(log).getByText(/i do not work out deadlines/i)).toBeInTheDocument();
  });

  it('opens from the floating button, closes with Escape and returns focus', async () => {
    renderApp();
    const opener = screen.getByRole('button', { name: /ask myra/i });
    expect(opener).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(opener);
    const dialog = screen.getByRole('dialog', { name: /myra/i });
    expect(within(dialog).getByRole('button', { name: /close/i })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('hides the floating button on the dedicated assistant page', () => {
    renderApp('assistant');
    expect(screen.queryByRole('button', { name: /ask myra/i })).not.toBeInTheDocument();
  });
});

describe('focus on first load', () => {
  it('does not steal focus on the first render, even under StrictMode', () => {
    render(
      <StrictMode>
        <DashboardApp client={createSyntheticExtractionClient()} initialView="review" />
      </StrictMode>,
    );
    expect(screen.getByRole('heading', { level: 1 })).not.toHaveFocus();
    expect(document.body).toHaveFocus();
  });
});

describe('Document review preview states (UI-only)', () => {
  it('offers clearly labelled sample views', async () => {
    renderApp('review');
    const group = await screen.findByRole('radiogroup', { name: /sample view/i });
    expect(within(group).getAllByRole('radio').map((r) => r.getAttribute('aria-label') ?? r.closest('label')?.textContent)).toEqual([
      expect.stringMatching(/sample notice/i),
      expect.stringMatching(/after a reader update/i),
      expect.stringMatching(/no readable text/i),
    ]);
    expect(within(group).getByRole('radio', { name: /sample notice/i })).toBeChecked();
  });

  it('shows the persistent upgrade warning without outdated values, and no way to run the review past it', async () => {
    renderApp('review');
    await userEvent.click(await screen.findByRole('radio', { name: /after a reader update/i }));
    const notice = await screen.findByRole('region', { name: /document reader was updated/i });
    expect(screen.queryByText('Example Widgets Co. (fictional)')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /run the sample review|dismiss/i })).not.toBeInTheDocument();
    expect(within(notice).getByRole('button', { name: /delete the earlier review now/i })).toBeInTheDocument();
  });

  it('acknowledges first, then runs the review again only on a separate request', async () => {
    renderApp('review');
    await userEvent.click(await screen.findByRole('radio', { name: /after a reader update/i }));
    const notice = await screen.findByRole('region', { name: /document reader was updated/i });
    await userEvent.click(within(notice).getByRole('button', { name: /delete the earlier review now/i }));
    expect(screen.queryByRole('region', { name: /document reader was updated/i })).not.toBeInTheDocument();
    // Acknowledging never re-reads the document by itself.
    expect(screen.queryByRole('group', { name: /organization name/i })).not.toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: /run the sample review/i }));
    expect(await screen.findByRole('group', { name: /organization name/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /review what myra found/i })).toHaveFocus();
  });

  it('discards an action result that belongs to a document the user has already left', async () => {
    const base = createSyntheticExtractionClient();
    const loaded = await base.requestExtraction(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID);
    let resolveAction: ((load: Awaited<ReturnType<ExtractionReviewClient['requestExtraction']>>) => void) | undefined;
    const action = new Promise<Awaited<ReturnType<ExtractionReviewClient['requestExtraction']>>>((resolve) => {
      resolveAction = resolve;
    });
    const clientA: ExtractionReviewClient = {
      ...base,
      mode: 'api',
      loadLatest: async () => ({ kind: 'none' }),
      requestExtraction: () => action,
    };
    const clientB: ExtractionReviewClient = {
      ...base,
      mode: 'api',
      loadLatest: async () => ({ kind: 'none' }),
    };
    const { rerender } = render(
      <DashboardApp
        client={clientA}
        initialView="review"
        caseId="case_AAAAAAAAAAAAAAAAAAAAAA"
        documentId="doc_BBBBBBBBBBBBBBBBBBBBBB"
      />,
    );
    await userEvent.click(await screen.findByRole('button', { name: /run the review/i }));
    rerender(
      <DashboardApp
        client={clientB}
        initialView="review"
        caseId="case_CCCCCCCCCCCCCCCCCCCCCC"
        documentId="doc_DDDDDDDDDDDDDDDDDDDDDD"
      />,
    );
    expect(await screen.findByText(/this document has not been reviewed yet/i)).toBeInTheDocument();
    resolveAction!(loaded);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('heading', { name: /review what myra found/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Example Widgets Co\. \(fictional\)/i)).not.toBeInTheDocument();
    expect(screen.getByText(/this document has not been reviewed yet/i)).toBeInTheDocument();
  });

  it('re-enables the new selection after an extraction is superseded by a document switch', async () => {
    const base = createSyntheticExtractionClient();
    const action = new Promise<Awaited<ReturnType<ExtractionReviewClient['requestExtraction']>>>(() => undefined);
    const clientA: ExtractionReviewClient = {
      ...base,
      mode: 'api',
      loadLatest: async () => ({ kind: 'none' }),
      requestExtraction: () => action,
    };
    const clientB: ExtractionReviewClient = {
      ...base,
      mode: 'api',
      loadLatest: async () => ({ kind: 'none' }),
    };
    const { rerender } = render(
      <DashboardApp
        client={clientA}
        initialView="review"
        caseId="case_AAAAAAAAAAAAAAAAAAAAAA"
        documentId="doc_BBBBBBBBBBBBBBBBBBBBBB"
      />,
    );
    await userEvent.click(await screen.findByRole('button', { name: /run the review/i }));
    expect(screen.getByRole('button', { name: /run the review/i })).toBeDisabled();
    rerender(
      <DashboardApp
        client={clientB}
        initialView="review"
        caseId="case_CCCCCCCCCCCCCCCCCCCCCC"
        documentId="doc_DDDDDDDDDDDDDDDDDDDDDD"
      />,
    );
    expect(await screen.findByText(/this document has not been reviewed yet/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /run the review/i })).toBeEnabled();
  });

  it('re-enables the new selection after an acknowledgement is superseded by a document switch', async () => {
    const base = createSyntheticExtractionClient();
    const pendingAcknowledgement = new Promise<Awaited<ReturnType<ExtractionReviewClient['acknowledgeUpgradeNotice']>>>(
      () => undefined,
    );
    const clientA: ExtractionReviewClient = {
      ...base,
      mode: 'api',
      loadLatest: async () => ({ kind: 'upgrade-invalidated', notice: syntheticUpgradeNotice() }),
      acknowledgeUpgradeNotice: () => pendingAcknowledgement,
    };
    const clientB: ExtractionReviewClient = {
      ...createSyntheticExtractionClient(),
      mode: 'api',
      loadLatest: async () => ({ kind: 'none' }),
    };
    const { rerender } = render(
      <DashboardApp
        client={clientA}
        initialView="review"
        caseId="case_AAAAAAAAAAAAAAAAAAAAAA"
        documentId="doc_BBBBBBBBBBBBBBBBBBBBBB"
      />,
    );
    const notice = await screen.findByRole('region', { name: /document reader was updated/i });
    await userEvent.click(within(notice).getByRole('button', { name: /delete the earlier review now/i }));
    expect(within(notice).getByRole('button', { name: /delete the earlier review now/i })).toBeDisabled();
    rerender(
      <DashboardApp
        client={clientB}
        initialView="review"
        caseId="case_CCCCCCCCCCCCCCCCCCCCCC"
        documentId="doc_DDDDDDDDDDDDDDDDDDDDDD"
      />,
    );
    expect(await screen.findByText(/this document has not been reviewed yet/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /run the review/i })).toBeEnabled();
  });

  it('keeps the validated warning and deadline, with closed error copy and a retry, when acknowledgement fails', async () => {
    const base = createSyntheticExtractionClient(syntheticEmploymentNotice(), { upgradeNotice: syntheticUpgradeNotice() });
    const acknowledgeUpgradeNotice = vi
      .fn<ExtractionReviewClient['acknowledgeUpgradeNotice']>()
      .mockResolvedValueOnce({ kind: 'unavailable' })
      .mockRejectedValueOnce(new Error('/srv/private/network-detail'))
      .mockImplementation((caseId, documentId) => base.acknowledgeUpgradeNotice(caseId, documentId));
    const client: ExtractionReviewClient = { ...base, mode: 'api', acknowledgeUpgradeNotice };
    render(<DashboardApp client={client} initialView="review" />);

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const notice = await screen.findByRole('region', { name: /document reader was updated/i });
      await userEvent.click(within(notice).getByRole('button', { name: /delete the earlier review now/i }));
      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(/could not delete the earlier review/i);
      expect(alert).not.toHaveTextContent(/srv|network-detail/i);
      const kept = screen.getByRole('region', { name: /document reader was updated/i });
      expect(kept).toHaveTextContent(/December 31, 2026/);
      expect(kept.querySelector('time')).toHaveAttribute('datetime', '2026-12-31T12:00:00.000Z');
      expect(within(kept).getByRole('button', { name: /delete the earlier review now/i })).toBeEnabled();
      expect(screen.queryByText('Example Widgets Co. (fictional)')).not.toBeInTheDocument();
      expect(screen.queryByRole('group', { name: /organization name/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('region', { name: /type the details yourself/i })).not.toBeInTheDocument();
    }

    const notice = screen.getByRole('region', { name: /document reader was updated/i });
    await userEvent.click(within(notice).getByRole('button', { name: /delete the earlier review now/i }));
    expect(await screen.findByRole('button', { name: /run the review/i })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /document reader was updated/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(acknowledgeUpgradeNotice).toHaveBeenCalledTimes(3);
  });

  it('says the earlier review was deleted when only the follow-up read fails', async () => {
    const base = createSyntheticExtractionClient(syntheticEmploymentNotice(), { upgradeNotice: syntheticUpgradeNotice() });
    const acknowledgeUpgradeNotice = vi
      .fn<ExtractionReviewClient['acknowledgeUpgradeNotice']>()
      .mockResolvedValue({ kind: 'acknowledged-unrefreshed' });
    const client: ExtractionReviewClient = { ...base, mode: 'api', acknowledgeUpgradeNotice };
    render(<DashboardApp client={client} initialView="review" />);

    const notice = await screen.findByRole('region', { name: /document reader was updated/i });
    await userEvent.click(within(notice).getByRole('button', { name: /delete the earlier review now/i }));
    expect(await screen.findByText(/earlier review was deleted/i)).toBeInTheDocument();
    expect(screen.queryByText(/could not delete|nothing was changed/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /document reader was updated/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete the earlier review now/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /type the details yourself/i })).not.toBeInTheDocument();
    expect(acknowledgeUpgradeNotice).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the request is rejected after sign-out', 'reject'],
    ['the request is aborted after an account switch', 'abort'],
    ['the response body cannot be read after an account switch', 'text'],
  ] as const)('drops the warning and its retry when %s during acknowledgement', async (_label, mode) => {
    // Real API client and adapter against a fictional fetch double.
    const CASE = 'case_AAAAAAAAAAAAAAAAAAAAAA';
    const DOC = 'doc_BBBBBBBBBBBBBBBBBBBBBB';
    const first = { id: 'acct-fictional-1', sessionRef: 'sessref-fictional-0001' };
    const other = { id: 'acct-fictional-2', sessionRef: 'sessref-fictional-0002' };
    let session: SessionIdentity | null = first;
    const deletionAt = Date.UTC(2026, 11, 31, 12);
    const latestBody = {
      accountId: first.id,
      caseId: CASE,
      documentId: DOC,
      extraction: null,
      upgrade: {
        oldExtractorVersions: ['myra-l2-engine/r3+pdfjs-dist@6.5.438'],
        newExtractorVersion: 'myra-l2-engine/r4+pdfjs-dist@6.5.438',
        reviewLoss: true,
        deletionAt,
        deletionAtIso: new Date(deletionAt).toISOString(),
      },
    };
    const fetchDouble = vi.fn(async (input: RequestInfo | URL): Promise<Response> => {
      if (String(input).endsWith('/latest')) {
        return new Response(JSON.stringify(latestBody), { status: 200, headers: { 'X-PSC-Session-Ref': first.sessionRef } });
      }
      if (mode === 'reject') {
        session = null;
        throw new TypeError('network-detail');
      }
      if (mode === 'abort') {
        session = other;
        throw new DOMException('The operation was aborted.', 'AbortError');
      }
      const response = new Response('{}', { status: 200, headers: { 'X-PSC-Session-Ref': first.sessionRef } });
      Object.defineProperty(response, 'text', {
        value: async () => {
          session = other;
          throw new TypeError('body-read-detail');
        },
      });
      return response;
    });
    const real = createExtractionApiClient({
      fetch: fetchDouble as unknown as typeof fetch,
      csrf: async () => 'csrf-fictional-token',
      session: () => session,
    });
    // The screen uses its fictional ids; route them to contract-shaped ones.
    const api: ExtractionApiClient = {
      ...real,
      latest: () => real.latest(CASE, DOC),
      acknowledgeUpgradeNotice: () => real.acknowledgeUpgradeNotice(CASE, DOC),
    };
    render(<DashboardApp client={asReviewClient(api)} initialView="review" />);

    const notice = await screen.findByRole('region', { name: /document reader was updated/i });
    await userEvent.click(within(notice).getByRole('button', { name: /delete the earlier review now/i }));
    expect(await screen.findByText(/no longer matches the document/i)).toBeInTheDocument();
    expect(screen.queryByText(/could not delete|nothing was changed/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /document reader was updated/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete the earlier review now/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/December 31, 2026/)).not.toBeInTheDocument();
    expect(fetchDouble).toHaveBeenCalledTimes(2);
  });

  it('drops the warning when the CSRF request fails after sign-out or account switch', async () => {
    const CASE = 'case_AAAAAAAAAAAAAAAAAAAAAA';
    const DOC = 'doc_BBBBBBBBBBBBBBBBBBBBBB';
    const first = { id: 'acct-fictional-1', sessionRef: 'sessref-fictional-0001' };
    const other = { id: 'acct-fictional-2', sessionRef: 'sessref-fictional-0002' };
    for (const next of [null, other]) {
      let session: SessionIdentity | null = first;
      const deletionAt = Date.UTC(2026, 11, 31, 12);
      const fetchDouble = vi.fn(async (input: RequestInfo | URL): Promise<Response> => {
        if (!String(input).endsWith('/latest')) throw new Error('acknowledgement must not be sent');
        return new Response(
          JSON.stringify({
            accountId: first.id,
            caseId: CASE,
            documentId: DOC,
            extraction: null,
            upgrade: {
              oldExtractorVersions: ['myra-l2-engine/r3+pdfjs-dist@6.5.438'],
              newExtractorVersion: 'myra-l2-engine/r4+pdfjs-dist@6.5.438',
              reviewLoss: true,
              deletionAt,
              deletionAtIso: new Date(deletionAt).toISOString(),
            },
          }),
          { status: 200, headers: { 'X-PSC-Session-Ref': first.sessionRef } },
        );
      });
      const real = createExtractionApiClient({
        fetch: fetchDouble as unknown as typeof fetch,
        csrf: async () => {
          session = next;
          throw new TypeError('csrf-network-detail');
        },
        session: () => session,
      });
      const api: ExtractionApiClient = {
        ...real,
        latest: () => real.latest(CASE, DOC),
        acknowledgeUpgradeNotice: () => real.acknowledgeUpgradeNotice(CASE, DOC),
      };
      const { unmount } = render(<DashboardApp client={asReviewClient(api)} initialView="review" />);
      const notice = await screen.findByRole('region', { name: /document reader was updated/i });
      await userEvent.click(within(notice).getByRole('button', { name: /delete the earlier review now/i }));
      expect(await screen.findByText(/no longer matches the document/i)).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: /document reader was updated/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /delete the earlier review now/i })).not.toBeInTheDocument();
      expect(fetchDouble).toHaveBeenCalledTimes(1);
      unmount();
    }
  });

  it('offers manual entry for a document with no readable text', async () => {
    renderApp('review');
    await userEvent.click(await screen.findByRole('radio', { name: /no readable text/i }));
    const region = await screen.findByRole('region', { name: /type the details yourself/i });
    expect(within(region).getByLabelText(/what the document says/i)).toBeInTheDocument();
    expect(screen.queryByText('Pending owner decision')).not.toBeInTheDocument();
  });

  it('offers manual entry before any review has run', async () => {
    renderApp('review');
    await screen.findByRole('button', { name: /run the sample review/i });
    expect(screen.getByRole('region', { name: /type the details yourself/i })).toBeInTheDocument();
  });

  it('never shows manual entry over the upgrade warning', async () => {
    renderApp('review');
    await userEvent.click(await screen.findByRole('radio', { name: /after a reader update/i }));
    await screen.findByRole('region', { name: /document reader was updated/i });
    expect(screen.queryByRole('region', { name: /type the details yourself/i })).not.toBeInTheDocument();
  });

  it('keeps an unconfirmed typed detail out of the action plan', async () => {
    renderApp('review');
    await screen.findByRole('region', { name: /type the details yourself/i });
    await userEvent.selectOptions(screen.getByLabelText('Detail'), 'case-number');
    await userEvent.type(screen.getByLabelText(/page it is on/i), '1');
    await userEvent.type(screen.getByLabelText(/what the document says/i), 'FICT-0009 (fictional)');
    await userEvent.click(screen.getByRole('button', { name: /save as unconfirmed/i }));
    await screen.findByRole('list', { name: /waiting for you to confirm/i });
    await userEvent.click(screen.getByRole('link', { name: 'Action plan' }));
    await screen.findByRole('list', { name: 'Your action plan' });
    expect(screen.queryByText(/FICT-0009/)).not.toBeInTheDocument();
  });

  it('moves focus to the results heading after running the review', async () => {
    renderApp('review');
    await userEvent.click(await screen.findByRole('button', { name: /run the sample review/i }));
    await screen.findByRole('group', { name: /organization name/i });
    expect(screen.getByRole('heading', { name: /review what myra found/i })).toHaveFocus();
  });
});
