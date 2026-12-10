/** Dashboard pages have their own steps, not the generic ones (audit priority B). */
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { APP_NAVIGATION_EVENT } from '../shell/appNavigation';
import PageGuidance from './PageGuidance';

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

describe.each([
  ['/dashboard/employment-notice', /employment notice, step by step/i],
  ['/dashboard/review', /checking a document/i],
  ['/dashboard/action-plan', /your action plan/i],
  ['/dashboard/legal-support', /finding legal help/i],
  ['/dashboard/court-records', /finding court records/i],
  ['/dashboard/case-review', /reviewing the practice case/i],
  ['/dashboard/privacy', /your privacy and data/i],
])('guide on %s', (path, title) => {
  it('explains that page', async () => {
    window.history.replaceState(null, '', path);
    render(<PageGuidance />);
    await userEvent.click(screen.getByRole('button', { name: /guide me on this page/i }));
    expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /using this page/i })).toBeNull();
  });
});

// MYRA-02: the next page starts at its own first step.
describe('moving to another page while guided', () => {
  const go = (path: string) =>
    act(() => {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new Event(APP_NAVIGATION_EVENT));
    });

  it('starts that page at step 1', async () => {
    window.history.replaceState(null, '', '/dashboard/employment-notice');
    render(<PageGuidance />);
    await userEvent.click(screen.getByRole('button', { name: /guide me on this page/i }));
    for (let i = 0; i < 4; i += 1) await userEvent.click(screen.getByRole('button', { name: /^next/i }));
    go('/dashboard/action-plan');
    expect(screen.getByRole('heading', { name: /your action plan/i })).toBeInTheDocument();
    expect(screen.getByText(/^step 1 of \d+ ·/i)).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')[0]).toHaveAttribute('aria-current', 'step');
  });
});
