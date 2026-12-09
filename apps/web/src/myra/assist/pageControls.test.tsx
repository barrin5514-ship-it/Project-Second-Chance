/**
 * The data-myra-control attributes on the real pages, checked against the
 * registry, and Myra's executor pressing them for real in jsdom. Fictional
 * data only; no provider is involved.
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DashboardApp from '../../dashboard/DashboardApp';
import DocumentReview from '../../dashboard/DocumentReview';
import PrivacyControls from '../../dashboard/PrivacyControls';
import {
  SYNTHETIC_CASE_ID,
  SYNTHETIC_DOCUMENT_ID,
  createSyntheticExtractionClient,
} from '../../dashboard/extractionClient';
import { REFERRAL_TOPICS } from '../../legal/topicReferrals';
import { createAssistExecutor, type AssistExecutor } from './executor';
import { createHighlightController, type HighlightController } from './highlight';
import { CONTROL_IDS, isControlId } from './registry';

let highlight: HighlightController;
let executor: AssistExecutor;

beforeEach(() => {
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
});

afterEach(() => {
  highlight.dispose();
  window.history.replaceState(null, '', '/');
});

const marked = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>('[data-myra-control]'));
const idsOnPage = (): string[] => marked().map((element) => element.getAttribute('data-myra-control')!);

function openView(view: Parameters<typeof DashboardApp>[0]['initialView'], path: string) {
  window.history.replaceState(null, '', path);
  return render(<DashboardApp client={createSyntheticExtractionClient()} initialView={view} />);
}

describe('the dashboard', () => {
  it('marks every menu entry so Myra can point at it', () => {
    openView('home', '/dashboard');
    expect(idsOnPage()).toEqual(
      expect.arrayContaining([
        'nav.home',
        'nav.documents',
        'nav.action-plan',
        'nav.court-records',
        'nav.legal-support',
        'nav.privacy',
        'nav.settings',
        'home.task-cards',
      ]),
    );
    const menu = screen.getByRole('navigation', { name: /main/i });
    expect(within(menu).getByRole('link', { name: /action plan/i })).toHaveAttribute('data-myra-control', 'nav.action-plan');
  });

  it('marks only ids that are in the registry, each once', () => {
    openView('home', '/dashboard');
    for (const id of idsOnPage()) expect(isControlId(id)).toBe(true);
    expect(new Set(idsOnPage()).size).toBe(idsOnPage().length);
  });

  it('lets Myra point at a menu entry', async () => {
    openView('home', '/dashboard');
    const result = await executor.run({ kind: 'highlight', control: 'nav.action-plan' }, { granted: true, confirmed: false });
    expect(result.status).toBe('done');
    expect(within(screen.getByRole('navigation', { name: /main/i })).getByRole('link', { name: /action plan/i })).toHaveAttribute(
      'data-myra-pointing',
    );
  });

  it('marks the two document tabs, and a tab press is read back as the current page', async () => {
    openView('employment', '/dashboard/employment-notice');
    expect(idsOnPage()).toEqual(expect.arrayContaining(['docs.tab.employment', 'docs.tab.review']));
    const result = await executor.run({ kind: 'press', control: 'docs.tab.review' }, { granted: true, confirmed: false });
    expect(result).toMatchObject({ status: 'done', verifiedBy: 'control-state' });
    expect(window.location.pathname).toBe('/dashboard/review');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/document review/i);
  });

  it('marks the action plan step list', async () => {
    openView('action-plan', '/dashboard/action-plan');
    await screen.findByRole('list', { name: /steps|action plan/i });
    expect(idsOnPage()).toContain('plan.step-list');
    expect(document.querySelector('[data-myra-control="plan.step-list"]')!.tagName).toBe('OL');
    expect((await executor.run({ kind: 'highlight', control: 'plan.step-list' }, { granted: true, confirmed: false })).status).toBe('done');
  });
});

describe('the legal support page', () => {
  it('marks every topic expander, and Myra can open one and have it read back', async () => {
    openView('legal-support', '/dashboard/legal-support');
    const ids = idsOnPage();
    for (const topic of REFERRAL_TOPICS) expect(ids).toContain(`legal.topic.${topic}`);
    const summary = document.querySelector('[data-myra-control="legal.topic.housing"]')!;
    expect(summary.tagName).toBe('SUMMARY');
    expect(summary.parentElement).not.toHaveAttribute('open');
    const result = await executor.run({ kind: 'press', control: 'legal.topic.housing' }, { granted: true, confirmed: false });
    expect(result).toMatchObject({ status: 'done', verifiedBy: 'control-state' });
    expect(summary.parentElement).toHaveAttribute('open');
  });
});

describe('the privacy page', () => {
  it('marks the clear button and its result, and clears only after the person confirmed', async () => {
    const clear = vi.fn();
    render(<PrivacyControls onClearPreview={clear} />);
    expect(idsOnPage()).toEqual(expect.arrayContaining(['privacy.clear-preview', 'privacy.clear-status']));
    window.history.replaceState(null, '', '/dashboard/privacy');

    const asked = await executor.run({ kind: 'press', control: 'privacy.clear-preview' }, { granted: true, confirmed: false });
    expect(asked.status).toBe('needs_confirmation');
    expect(clear).not.toHaveBeenCalled();
    expect(document.querySelector('[data-myra-control="privacy.clear-status"]')).toHaveAttribute('data-myra-state', 'idle');

    const done = await executor.run({ kind: 'press', control: 'privacy.clear-preview' }, { granted: true, confirmed: true });
    expect(done).toMatchObject({ status: 'done', verifiedBy: 'control-state' });
    expect(clear).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(document.querySelector('[data-myra-control="privacy.clear-status"]')).toHaveAttribute('data-myra-state', 'cleared'),
    );
  });

  it('offers no clear button, so nothing can be pressed, when there is nothing to clear', () => {
    render(<PrivacyControls live />);
    expect(idsOnPage()).not.toContain('privacy.clear-preview');
  });
});

describe('document review', () => {
  it('marks the read-aloud button, and the save button once a correction is being typed', async () => {
    const client = createSyntheticExtractionClient();
    const load = await client.requestExtraction(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID);
    render(<DocumentReview client={client} caseId={SYNTHETIC_CASE_ID} initialLoad={load} onUpdated={() => undefined} />);
    expect(idsOnPage()).toContain('review.read-aloud');
    expect(idsOnPage()).not.toContain('review.save-correction');
    await userEvent.click(screen.getAllByRole('button', { name: /fix|enter it yourself/i })[0]!);
    expect(idsOnPage()).toContain('review.save-correction');
    expect(document.querySelector('[data-myra-control="review.save-correction"]')!.textContent).toMatch(/save/i);
  });
});
