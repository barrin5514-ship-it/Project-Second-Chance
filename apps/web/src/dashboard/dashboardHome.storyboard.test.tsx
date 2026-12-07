/**
 * Owner-approved storyboard 2026-12-06: below Myra the dashboard shows the path
 * through the product and four task cards. No completion is claimed, because
 * none is tracked yet. Development wording is gone from the product chrome.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import DashboardApp from './DashboardApp';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';

const DEVELOPMENT_WORDING = /preview|synthetic|ui-only|local api|vista previa|sint[eé]tic|interfaz/i;

afterEach(() => {
  window.history.replaceState(null, '', '/');
  setLanguage('en');
  resetLanguageForTests();
});

describe('dashboard home', () => {
  it('shows five path steps with no invented completion', () => {
    render(<DashboardApp />);
    const path = screen.getByRole('navigation', { name: 'Your path' });
    const steps = within(path).getAllByRole('listitem');
    expect(steps.map((step) => step.textContent)).toEqual([
      '1Get started',
      '2Review documents',
      '3Build your plan',
      '4Address records',
      '5Next steps',
    ]);
    expect(within(path).getByText('Get started').closest('li')).toHaveAttribute('aria-current', 'step');
    expect(path).not.toHaveTextContent(/complete|done|%/i);
  });

  it('offers the four task cards, each leading to its area', () => {
    render(<DashboardApp />);
    const expected: [string, string][] = [
      ['Document assistance', '/dashboard/review'],
      ['Action plan', '/dashboard/action-plan'],
      ['Court records', '/dashboard/court-records'],
      ['Legal support', '/dashboard/legal-support'],
    ];
    for (const [heading, href] of expected) {
      const card = screen.getByRole('heading', { level: 2, name: heading }).closest('section')!;
      expect(within(card).getAllByRole('link')[0]).toHaveAttribute('href', href);
    }
  });

  it('keeps account and sign-out reachable from the sidebar', () => {
    render(<DashboardApp />);
    expect(screen.getByRole('link', { name: 'Account and sign out' })).toHaveAttribute('href', '/account');
  });

  it.each(['en', 'es'] as const)('has no development wording in the header (%s)', (language) => {
    setLanguage(language);
    render(<DashboardApp />);
    expect(screen.getByRole('banner').textContent).not.toMatch(DEVELOPMENT_WORDING);
  });
});
