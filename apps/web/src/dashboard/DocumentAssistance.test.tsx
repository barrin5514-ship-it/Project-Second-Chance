import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DashboardApp from './DashboardApp';
import type { DemoDocumentChoice, DemoDocumentSource } from './demoDocuments';
import {
  createSyntheticExtractionClient,
  SYNTHETIC_CASE_ID,
  SYNTHETIC_DOCUMENT_ID,
  type ExtractionReviewClient,
} from './extractionClient';
import { announceSessionChange } from '../session/sessionSignal';
import { currentPlan } from '../saveResume/currentPlan';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';

const EMPLOYMENT: DemoDocumentChoice = {
  id: 'demo-pre-adverse-notice',
  kind: 'employment-notice',
  titleEn: 'Employment notice (fictional)',
  titleEs: 'Aviso de empleo (ficticio)',
  summaryEn: 'A made-up notice from a made-up employer.',
  summaryEs: 'Un aviso inventado de un empleador inventado.',
};
const COURT: DemoDocumentChoice = {
  id: 'demo-court-hearing-notice',
  kind: 'court-notice',
  titleEn: 'Court hearing notice (fictional)',
  titleEs: 'Aviso de audiencia (ficticio)',
  summaryEn: 'A made-up notice from a made-up court.',
  summaryEs: 'Un aviso inventado de un tribunal inventado.',
};
const CASE = 'case_AAAAAAAAAAAAAAAAAAAAAA';
const DOC = 'doc_BBBBBBBBBBBBBBBBBBBBBB';

function fakeSource() {
  const base = createSyntheticExtractionClient();
  const calls: string[] = [];
  const client: ExtractionReviewClient = {
    ...base,
    mode: 'api',
    requestExtraction: async (caseId, documentId) => {
      calls.push(`read ${caseId} ${documentId}`);
      // The in-page double only knows its own ids.
      return base.requestExtraction(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID);
    },
    loadLatest: async (caseId, documentId) => {
      calls.push(`latest ${caseId} ${documentId}`);
      return base.loadLatest(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID);
    },
  };
  const open = vi.fn(async (id: string) => ({
    ...[EMPLOYMENT, COURT].find((item) => item.id === id)!,
    client,
    caseId: CASE,
    documentId: DOC,
  }));
  const source: DemoDocumentSource = { documents: [EMPLOYMENT, COURT], open };
  return { source, open, calls };
}

const show = (source: DemoDocumentSource) =>
  render(<DashboardApp initialView="employment" loadDemoDocuments={async () => source} />);

const choose = async (document: DemoDocumentChoice) =>
  userEvent.click(await screen.findByRole('button', { name: `Open: ${document.titleEn}` }));

async function toSummary() {
  await screen.findByRole('heading', { name: /step 3 of 5/i });
  await userEvent.click(screen.getByRole('button', { name: /continue to check and correct/i }));
  await userEvent.click(await screen.findByRole('button', { name: /continue to summary/i }));
  await screen.findByRole('heading', { name: /step 5 of 5/i });
}

beforeEach(() => {
  resetLanguageForTests();
  window.history.pushState(null, '', '/dashboard/employment-notice');
});
afterEach(() => {
  setLanguage('en');
  resetLanguageForTests();
});

describe('Document assistance for a signed-in person', () => {
  it('lists the fictional documents to open, with no file picker', async () => {
    const { source } = fakeSource();
    const { container } = show(source);

    const list = await screen.findByRole('list', { name: /sample documents/i });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).getByText(EMPLOYMENT.summaryEn)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /use the sample notice/i })).not.toBeInTheDocument();
    expect(container.querySelector('input[type="file"]')).toBeNull();
  });

  it('opens the chosen document and reads that stored copy', async () => {
    const { source, open, calls } = fakeSource();
    show(source);

    await choose(EMPLOYMENT);

    expect(await screen.findByRole('heading', { name: /step 3 of 5/i })).toBeInTheDocument();
    expect(open).toHaveBeenCalledWith(EMPLOYMENT.id);
    expect(calls).toContain(`read ${CASE} ${DOC}`);
  });

  it('builds the action plan from the opened document and names it', async () => {
    const { source, calls } = fakeSource();
    show(source);
    await choose(EMPLOYMENT);
    await toSummary();

    await userEvent.click(screen.getByRole('link', { name: /see your action plan/i }));

    expect(await screen.findByRole('list', { name: /your action plan/i })).toBeInTheDocument();
    expect(calls).toContain(`latest ${CASE} ${DOC}`);
    expect(screen.getByText(`Showing the sample document: ${EMPLOYMENT.titleEn}`)).toBeInTheDocument();
  });

  it('does not offer an employment reply or employment wording for a court notice', async () => {
    const { source } = fakeSource();
    show(source);

    await choose(COURT);
    await toSummary();

    expect(screen.getByRole('heading', { level: 1, name: /document walkthrough/i })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /draft response/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/pre-adverse action notice wording\. this may/i)).not.toBeInTheDocument();
    expect(screen.getByText(/does not confirm that a hearing is scheduled/i)).toBeInTheDocument();
  });

  it('says so when a document cannot be opened and offers the on-page sample', async () => {
    const { source, open } = fakeSource();
    open.mockRejectedValueOnce(new Error('no'));
    show(source);

    await choose(EMPLOYMENT);

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be opened/i);
    expect(screen.getByRole('button', { name: /use the sample notice/i })).toBeInTheDocument();
  });

  it('offers and describes the documents in Spanish', async () => {
    setLanguage('es');
    const { source } = fakeSource();
    show(source);

    await userEvent.click(await screen.findByRole('button', { name: `Abrir: ${COURT.titleEs}` }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Recorrido del documento' })).toBeInTheDocument();
  });

  it('forgets the opened document when the sign-in changes', async () => {
    const { source } = fakeSource();
    const load = vi.fn<() => Promise<DemoDocumentSource | null>>().mockResolvedValueOnce(source).mockResolvedValue(null);
    render(<DashboardApp initialView="employment" loadDemoDocuments={load} />);
    await choose(EMPLOYMENT);
    await screen.findByRole('heading', { name: /step 3 of 5/i });

    act(() => announceSessionChange());

    expect(await screen.findByRole('heading', { name: /step 1 of 5/i })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /use the sample notice/i })).toBeInTheDocument();
    expect(screen.queryByText(EMPLOYMENT.titleEn)).not.toBeInTheDocument();
  });
});

describe('the plan Myra marks steps on', () => {
  it('is the open document, and the sample again once the sign-in changes', async () => {
    const { source } = fakeSource();
    show(source);

    await choose(COURT);
    await screen.findByRole('heading', { name: /step 3 of 5/i });
    expect(currentPlan()).toEqual({ subject: DOC, kind: 'court-notice' });

    act(() => announceSessionChange());
    await waitFor(() => expect(currentPlan()).toEqual({ subject: 'sample', kind: 'employment-notice' }));
  });
});
