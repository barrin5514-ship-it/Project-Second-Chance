import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PageGuidance from './PageGuidance';

afterEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('PageGuidance', () => {
  it('offers a page-aware local guide and completes without submitting or calling a provider', async () => {
    window.history.replaceState(null, '', '/account');
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    render(<PageGuidance />);

    expect(screen.getByRole('heading', { name: /create an account or sign in/i })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /guide me on this page/i }));
    expect(screen.getByRole('heading', { name: /create an account or sign in/i })).toHaveFocus();
    expect(screen.getByText(/step 1 of 5/i)).toBeInTheDocument();
    expect(screen.getAllByText(/choose create account if you are new/i).length).toBeGreaterThan(0);
    for (let i = 0; i < 4; i += 1) {
      await userEvent.click(screen.getByRole('button', { name: /next step/i }));
    }
    await userEvent.click(screen.getByRole('button', { name: /finish page guide/i }));
    expect(screen.getByRole('heading', { name: /you finished this page guide/i })).toBeInTheDocument();
    expect(screen.getByText(/nothing was submitted or sent/i)).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('describes cases controls that exist and links to document review', async () => {
    window.history.replaceState(null, '', '/cases');
    render(<PageGuidance />);
    await userEvent.click(screen.getByRole('button', { name: /guide me on this page/i }));
    expect(screen.getByText(/upload control only for a synthetic pdf/i)).toBeInTheDocument();
    expect(screen.getByText(/open document review from the dashboard/i)).toBeInTheDocument();
    expect(screen.queryByText(/mark anything uncertain/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /open document review/i })).toHaveAttribute(
      'href',
      '/dashboard/review',
    );
  });

  it('responds to an application-wide voice request to start guided mode', () => {
    window.history.replaceState(null, '', '/legal');
    render(<PageGuidance />);
    act(() => {
      window.dispatchEvent(new CustomEvent('psc-guidance-mode', { detail: { mode: 'guided' } }));
    });
    expect(screen.getByText(/step 1 of 5/i)).toBeInTheDocument();
  });

  it('can switch to independent exploration without losing the choice', async () => {
    window.history.replaceState(null, '', '/legal');
    render(<PageGuidance />);
    expect(screen.getByRole('link', { name: /open the legal support center/i })).toHaveAttribute(
      'href',
      '/dashboard/legal-support',
    );
    await userEvent.click(screen.getByRole('button', { name: /explore on my own/i }));
    expect(screen.getByLabelText(/page guidance available/i)).toHaveFocus();
    expect(screen.getByText(/page guidance is available if you want it/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /show page guidance/i }));
    expect(screen.getByRole('heading', { name: /legal information/i })).toHaveFocus();
  });
});
