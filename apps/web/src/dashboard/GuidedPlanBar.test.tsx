import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import GuidedPlanBar from './GuidedPlanBar';
import { chooseGuidedAnswer, clearGuidedGoal, markGuidedStepOpened, startGuidedGoal } from '../myra/guidedGoalStore';
import { setAppNavigator } from '../shell/appNavigation';

// Stands in for the shell, which swaps the page without reloading.
let removeNavigator = () => {};
beforeEach(() => {
  window.history.pushState({}, '', '/dashboard/employment-notice');
  removeNavigator = setAppNavigator((path) => {
    window.history.pushState({}, '', path);
    return true;
  });
});
afterEach(() => {
  cleanup();
  removeNavigator();
  clearGuidedGoal();
});

const bar = () => screen.getByRole('region', { name: /step by step/i });

describe('the next step, kept on the page', () => {
  it('shows nothing until the person has answered the question', () => {
    startGuidedGoal('employment');
    render(<GuidedPlanBar lang="en" />);
    expect(screen.queryByRole('region')).toBeNull();
  });

  it('walks the remaining steps: same page first, then each next page', async () => {
    startGuidedGoal('employment');
    chooseGuidedAnswer('notice');
    markGuidedStepOpened(0);
    render(<GuidedPlanBar lang="en" />);
    expect(within(bar()).getByText(/step 2 of 4/i)).toBeInTheDocument();
    expect(within(bar()).getByText(/say why you are writing/i)).toBeInTheDocument();
    // Step 2 is on this page, so there is nothing to open.
    await userEvent.click(within(bar()).getByRole('button', { name: /show the next step/i }));
    expect(within(bar()).getByText(/step 3 of 4/i)).toBeInTheDocument();
    await userEvent.click(within(bar()).getByRole('button', { name: /open action plan/i }));
    expect(window.location.pathname).toBe('/dashboard/action-plan');
    await userEvent.click(within(bar()).getByRole('button', { name: /open legal support center/i }));
    expect(window.location.pathname).toBe('/dashboard/legal-support');
    expect(within(bar()).getByText(/that was the last step/i)).toBeInTheDocument();
  });

  it('closes when the person says so, in Spanish too', async () => {
    startGuidedGoal('court');
    chooseGuidedAnswer('timeline');
    render(<GuidedPlanBar lang="es" />);
    const region = screen.getByRole('region', { name: /paso a paso/i });
    expect(within(region).getByText(/paso 1 de 3/i)).toBeInTheDocument();
    await userEvent.click(within(region).getByRole('button', { name: /cerrar esta guía/i }));
    expect(screen.queryByRole('region')).toBeNull();
  });
});
