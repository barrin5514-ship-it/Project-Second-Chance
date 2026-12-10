/** Dashboard pages have their own steps, not the generic ones (audit priority B). */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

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
