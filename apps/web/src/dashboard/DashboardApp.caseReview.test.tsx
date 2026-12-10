/** Case Review inside the dashboard: its own view and address, a tab under Document assistance, and a link from Document assistance. */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CASE_REVIEW_COPY } from '../caseReview/caseReviewCopy';
import { createFakeCaseReviewApi } from '../caseReview/fixtures/fakeApi';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import DashboardApp from './DashboardApp';
import type { DemoDocumentChoice, DemoDocumentSource } from './demoDocuments';

const en = CASE_REVIEW_COPY.en;
const es = CASE_REVIEW_COPY.es;

const EMPLOYMENT: DemoDocumentChoice = {
  id: 'demo-pre-adverse-notice',
  kind: 'employment-notice',
  titleEn: 'Employment notice (fictional)',
  titleEs: 'Aviso de empleo (ficticio)',
  summaryEn: 'A made-up notice from a made-up employer.',
  summaryEs: 'Un aviso inventado de un empleador inventado.',
};
const source: DemoDocumentSource = { documents: [EMPLOYMENT], open: vi.fn() };

beforeEach(() => {
  resetLanguageForTests();
  window.history.pushState(null, '', '/dashboard');
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })));
});
afterEach(() => {
  vi.unstubAllGlobals();
  setLanguage('en');
  resetLanguageForTests();
});

describe('Case Review in the dashboard', () => {
  it('opens at its own address with its own heading', async () => {
    window.history.pushState(null, '', '/dashboard/case-review');
    const api = createFakeCaseReviewApi();
    render(<DashboardApp initialView="case-review" caseReviewApi={api} />);
    expect(screen.getByRole('heading', { level: 1, name: en.title })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: en.openCase }));
    expect(await screen.findByRole('heading', { level: 3, name: en.sections.timeline })).toBeInTheDocument();
    expect(api.calls.map((call) => call.name)).toEqual(['open', 'load']);
  });

  it('is a tab under Document assistance, so the menu entry stays the approved one', async () => {
    render(<DashboardApp initialView="employment" caseReviewApi={createFakeCaseReviewApi()} />);
    const sections = screen.getByRole('navigation', { name: 'Document assistance' });
    expect(within(sections).getAllByRole('link').map((link) => link.textContent)).toEqual(['Employment notice', 'Document review', en.navLabel]);
    await userEvent.click(within(sections).getByRole('link', { name: en.navLabel }));
    expect(window.location.pathname).toBe('/dashboard/case-review');
    expect(await screen.findByRole('heading', { level: 1, name: en.title })).toBeInTheDocument();
    const menu = screen.getByRole('navigation', { name: 'Main' });
    expect(within(menu).getByRole('link', { name: 'Document assistance' })).toHaveAttribute('aria-current', 'page');
    expect(within(sections).getByRole('link', { name: en.navLabel })).toHaveAttribute('aria-current', 'page');
  });

  it('is offered from Document assistance as "Review the whole case"', async () => {
    window.history.pushState(null, '', '/dashboard/employment-notice');
    render(<DashboardApp initialView="employment" loadDemoDocuments={async () => source} caseReviewApi={createFakeCaseReviewApi()} />);
    const link = await screen.findByRole('link', { name: en.reviewWholeCase });
    expect(link).toHaveAttribute('href', '/dashboard/case-review');
    expect(screen.getByText(en.reviewWholeCaseHelp)).toBeInTheDocument();
    await userEvent.click(link);
    expect(window.location.pathname).toBe('/dashboard/case-review');
    expect(await screen.findByRole('button', { name: en.openCase })).toBeInTheDocument();
  });

  it('is in Spanish when the language is Spanish', async () => {
    setLanguage('es');
    window.history.pushState(null, '', '/dashboard/case-review');
    render(<DashboardApp initialView="case-review" caseReviewApi={createFakeCaseReviewApi()} />);
    expect(screen.getByRole('heading', { level: 1, name: es.title })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: es.openCase })).toBeInTheDocument();
  });

  it('does not ask for the microphone, a token or any provider', async () => {
    const getUserMedia = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
    window.history.pushState(null, '', '/dashboard/case-review');
    render(<DashboardApp initialView="case-review" caseReviewApi={createFakeCaseReviewApi()} />);
    await userEvent.click(screen.getByRole('button', { name: en.openCase }));
    await screen.findByRole('heading', { level: 3, name: en.sections.timeline });
    const fetched = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.map((call) => String(call[0]));
    expect(fetched.filter((url) => /anam|token|provider|myra\/session/i.test(url))).toEqual([]);
    expect(getUserMedia).not.toHaveBeenCalled();
  });
});
