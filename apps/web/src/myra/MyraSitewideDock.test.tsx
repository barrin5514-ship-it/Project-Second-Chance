import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MyraSitewideDock from './MyraSitewideDock';

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.classList.remove('has-myra-site-dock');
});

describe('sitewide Myra dock', () => {
  it('opens, exposes the simulated boundary and closes with Escape', async () => {
    render(<MyraSitewideDock />);
    const opener = screen.getByRole('button', { name: /ask myra/i });
    expect(opener).toHaveAttribute('aria-expanded', 'false');
    expect(document.body).toHaveClass('has-myra-site-dock');

    await userEvent.click(opener);
    const dialog = screen.getByRole('dialog', { name: /ask myra/i });
    expect(within(dialog).getByRole('button', { name: /close/i })).toHaveFocus();
    expect(within(dialog).queryByRole('form', { name: /ask myra a simulated question/i })).not.toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: /Type instead/i }));
    expect(within(dialog).getByText(/pre-written/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/local simulation/i)).toBeInTheDocument();

    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('never calls a provider from the sitewide helper', async () => {
    const fetchSpy = vi.fn(
      async (input: RequestInfo | URL) =>
        new Response(JSON.stringify({ user: { id: 'u_fictional' } }), {
          status: 200,
          headers: { 'X-PSC-Session-Ref': 'abcdefghijklmnop1234' },
        }),
    );
    vi.stubGlobal('fetch', fetchSpy);
    render(<MyraSitewideDock />);
    await userEvent.click(screen.getByRole('button', { name: /ask myra/i }));
    await userEvent.click(screen.getByRole('button', { name: /Type instead/i }));
    expect(screen.getByRole('form', { name: /ask myra a simulated question/i })).toBeInTheDocument();
    // Only the passive sign-in check is allowed; nothing contacts Anam or Nuance.
    expect(
      fetchSpy.mock.calls.filter(([input]) => String(input) !== '/api/auth/me'),
    ).toHaveLength(0);
  });
});
