/** The sidebar of the approved dashboard mockup, with Document Assistance as one entry and a Settings page. */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DashboardApp from './DashboardApp';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';

const usage = {
  daily: { usedSeconds: 75, limitSeconds: 900 },
  monthly: { usedSeconds: 225, limitSeconds: 2700 },
  sessionCapSeconds: 270,
  scope: 'this-application-only',
};
let usageStatus = 200;

beforeEach(() => {
  resetLanguageForTests();
  usageStatus = 200;
  window.history.pushState(null, '', '/dashboard');
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) =>
      String(input) === '/api/anam/usage'
        ? new Response(JSON.stringify(usage), { status: usageStatus })
        : new Response('{}', { status: 401 }),
    ),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  setLanguage('en');
  resetLanguageForTests();
});

const sidebar = () => screen.getByRole('navigation', { name: 'Main' });

describe('dashboard sidebar from the approved mockup', () => {
  it('lists the approved entries in order', () => {
    render(<DashboardApp />);

    expect(within(sidebar()).getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Dashboard',
      'Document assistance',
      'Action plan',
      'Court records',
      'Legal support',
      'Privacy and security',
      'Settings',
      'Account and sign out',
    ]);
  });

  it('keeps both document screens under Document assistance', async () => {
    render(<DashboardApp />);
    await userEvent.click(within(sidebar()).getByRole('link', { name: 'Document assistance' }));
    expect(window.location.pathname).toBe('/dashboard/employment-notice');

    const sections = screen.getByRole('navigation', { name: 'Document assistance' });
    await userEvent.click(within(sections).getByRole('link', { name: 'Document review' }));

    expect(window.location.pathname).toBe('/dashboard/review');
    expect(within(sidebar()).getByRole('link', { name: 'Document assistance' })).toHaveAttribute('aria-current', 'page');
  });

  it('shows the live minutes this app has used', async () => {
    render(<DashboardApp initialView="settings" />);

    expect(await screen.findByText('Last 24 hours: 1:15 of 15:00')).toBeInTheDocument();
    expect(screen.getByText('Last 31 days: 3:45 of 45:00')).toBeInTheDocument();
    expect(screen.getByText(/counts only calls started from this app/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Myra text guide' })).toHaveAttribute('href', '/dashboard/assistant');
  });

  it('says that every started conversation counts in full', async () => {
    render(<DashboardApp initialView="settings" />);

    expect(
      await screen.findByText('Each conversation you start counts as 4:30, even if you end it sooner.'),
    ).toBeInTheDocument();
  });

  it('asks a signed-out visitor to sign in to see the minutes', async () => {
    usageStatus = 401;
    render(<DashboardApp initialView="settings" />);

    expect(await screen.findByRole('link', { name: 'Sign in to see live minute usage' })).toHaveAttribute('href', '/account');
    expect(screen.queryByText(/of 15:00/)).not.toBeInTheDocument();
  });

  it('says when usage cannot be read, without inventing a figure', async () => {
    usageStatus = 503;
    render(<DashboardApp initialView="settings" />);

    expect(await screen.findByText('Live minute usage is not available right now.')).toBeInTheDocument();
    expect(screen.queryByText(/of 15:00/)).not.toBeInTheDocument();
  });

  it('names the entries in Spanish', () => {
    setLanguage('es');
    render(<DashboardApp />);

    expect(screen.getByRole('link', { name: 'Asistencia con documentos' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Configuración' })).toBeInTheDocument();
  });
});
