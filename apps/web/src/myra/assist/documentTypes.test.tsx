/**
 * Phase 2 stage 2: Myra choosing a sample-document type on the real Document
 * assistance page. DashboardApp is rendered in jsdom with a fictional document
 * source; no provider and no network are involved.
 */
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DashboardApp from '../../dashboard/DashboardApp';
import type { DemoDocumentChoice, DemoDocumentSource } from '../../dashboard/demoDocuments';
import {
  createSyntheticExtractionClient,
  SYNTHETIC_CASE_ID,
  SYNTHETIC_DOCUMENT_ID,
  type ExtractionReviewClient,
} from '../../dashboard/extractionClient';
import { resetLanguageForTests, setLanguage } from '../../i18n/languageStore';
import { createAssistExecutor, type AssistExecutor } from './executor';
import { createHighlightController, type HighlightController } from './highlight';

const choice = (id: string, kind: DemoDocumentChoice['kind'], title: string): DemoDocumentChoice => ({
  id,
  kind,
  titleEn: title,
  titleEs: `${title} (es)`,
  summaryEn: `Summary of ${title}`,
  summaryEs: `Resumen de ${title}`,
});
const EMPLOYMENT = choice('demo-employment', 'employment-notice', 'Employment notice (fictional)');
const COURT = choice('demo-court', 'court-notice', 'Court hearing notice (fictional)');
const REENTRY = choice('demo-reentry', 'appointment-notice', 'Reentry appointment notice (fictional)');
const CASE = 'case_AAAAAAAAAAAAAAAAAAAAAA';
const DOC = 'doc_BBBBBBBBBBBBBBBBBBBBBB';

function fakeSource() {
  const base = createSyntheticExtractionClient();
  const client: ExtractionReviewClient = {
    ...base,
    mode: 'api',
    requestExtraction: async () => base.requestExtraction(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID),
    loadLatest: async () => base.loadLatest(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID),
  };
  const open = vi.fn(async (id: string) => ({
    ...[EMPLOYMENT, COURT, REENTRY].find((item) => item.id === id)!,
    client,
    caseId: CASE,
    documentId: DOC,
  }));
  const source: DemoDocumentSource = { documents: [EMPLOYMENT, COURT, REENTRY], open };
  return { source, open };
}

let highlight: HighlightController;
let executor: AssistExecutor;

beforeEach(() => {
  resetLanguageForTests();
  highlight = createHighlightController({ reducedMotion: () => true });
  executor = createAssistExecutor({
    doc: document,
    pathname: () => window.location.pathname,
    navigate: () => false,
    language: () => 'en',
    highlight,
    timeoutMs: 1500,
    pollMs: 10,
  });
  window.history.pushState(null, '', '/dashboard/employment-notice');
});
afterEach(() => {
  highlight.dispose();
  setLanguage('en');
  resetLanguageForTests();
  window.history.replaceState(null, '', '/');
});

const GRANTED = { granted: true, confirmed: false } as const;
const select = (type: unknown, grant: { granted: boolean; confirmed: boolean } = GRANTED) =>
  executor.run({ kind: 'select-document-type', type }, grant);
const openedState = (): string | null =>
  document.querySelector('[data-myra-control="docs.opened-type"]')?.getAttribute('data-myra-state') ?? null;

const showSignedIn = (source: DemoDocumentSource) =>
  render(<DashboardApp initialView="employment" loadDemoDocuments={async () => source} />);

describe('selecting a document type on Document assistance', () => {
  it.each([
    ['court_hearing_notice', DEMOCOURT(), 'court-notice'],
    ['employment_notice', DEMOEMP(), 'employment-notice'],
    ['reentry_document', DEMOREENTRY(), 'appointment-notice'],
  ])('opens the %s sample and reports done only once the walkthrough moved on with it open', async (type, picked, kind) => {
    const { source, open } = fakeSource();
    showSignedIn(source);
    await screen.findByRole('list', { name: /sample documents/i });

    const result = await select(type);

    expect(result).toMatchObject({ status: 'done', action: 'select_document_type', verifiedBy: 'document-type' });
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith(picked.id);
    expect(openedState()).toBe(kind);
    expect(screen.getByRole('heading', { name: /step 3 of 5/i })).toBeInTheDocument();
    expect(result.detail).toContain(picked.titleEn.replace(' (fictional)', '').slice(0, 5));
  });

  it('asks first, and opens nothing, when assistance is off', async () => {
    const { source, open } = fakeSource();
    showSignedIn(source);
    await screen.findByRole('list', { name: /sample documents/i });

    const result = await select('court_hearing_notice', { granted: false, confirmed: false });

    expect(result).toMatchObject({ status: 'needs_confirmation', verifiedBy: 'none' });
    expect(open).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: /step 1 of 5/i })).toBeInTheDocument();
  });

  it('carries out a type the person confirmed even if assistance is off', async () => {
    const { source } = fakeSource();
    showSignedIn(source);
    await screen.findByRole('list', { name: /sample documents/i });
    expect((await select('court_hearing_notice', { granted: false, confirmed: true })).status).toBe('done');
  });

  it.each(['housing_notice', 'appointment-notice', '__proto__', '', 9, null])('rejects the unknown type %j and opens nothing', async (type) => {
    const { source, open } = fakeSource();
    showSignedIn(source);
    await screen.findByRole('list', { name: /sample documents/i });
    expect(await select(type)).toMatchObject({ status: 'rejected', verifiedBy: 'none' });
    expect(open).not.toHaveBeenCalled();
  });

  it('fails, and says nothing changed, when the sample cannot be opened', async () => {
    const { source, open } = fakeSource();
    open.mockRejectedValueOnce(new Error('no'));
    showSignedIn(source);
    await screen.findByRole('list', { name: /sample documents/i });

    const result = await select('court_hearing_notice');

    expect(result.status).toBe('failed');
    expect(result.verifiedBy).toBe('none');
    expect(result.detail).toMatch(/nothing is confirmed|could not confirm/i);
    expect(screen.queryByRole('heading', { name: /step 3 of 5/i })).not.toBeInTheDocument();
  });

  it('fails when the page is not Document assistance', async () => {
    const { source, open } = fakeSource();
    window.history.pushState(null, '', '/dashboard/privacy');
    render(<DashboardApp initialView="privacy" loadDemoDocuments={async () => source} />);
    const result = await select('court_hearing_notice');
    expect(result.status).toBe('failed');
    expect(result.detail).toMatch(/Document assistance/);
    expect(open).not.toHaveBeenCalled();
  });

  it('fails, without opening a second document, when the walkthrough is already past its start', async () => {
    const { source, open } = fakeSource();
    showSignedIn(source);
    await screen.findByRole('list', { name: /sample documents/i });
    expect((await select('court_hearing_notice')).status).toBe('done');
    const again = await select('reentry_document');
    expect(again.status).toBe('failed');
    expect(again.detail).toMatch(/start/i);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('offers only the employment sample when nobody is signed in, and says so for the others', async () => {
    render(<DashboardApp initialView="employment" loadDemoDocuments={async () => null} />);
    await screen.findByRole('button', { name: /use the sample notice/i });

    const court = await select('court_hearing_notice');
    expect(court.status).toBe('failed');
    expect(court.detail).toMatch(/not offered|signed-in/i);
    expect(screen.getByRole('heading', { name: /step 1 of 5/i })).toBeInTheDocument();

    const employment = await select('employment_notice');
    expect(employment).toMatchObject({ status: 'done', verifiedBy: 'document-type' });
    expect(openedState()).toBe('sample');
  });

  it('labels the sample in Spanish for the card but keeps the result in English', async () => {
    setLanguage('es');
    const { source } = fakeSource();
    showSignedIn(source);
    await screen.findByRole('list', { name: /documentos de ejemplo/i });
    const result = await select('court_hearing_notice');
    expect(result.status).toBe('done');
    await waitFor(() => expect(openedState()).toBe('court-notice'));
  });
});

function DEMOCOURT(): DemoDocumentChoice {
  return COURT;
}
function DEMOEMP(): DemoDocumentChoice {
  return EMPLOYMENT;
}
function DEMOREENTRY(): DemoDocumentChoice {
  return REENTRY;
}
