/** The sidebar of the approved dashboard mockup, with Document Assistance as one entry and a Settings page. */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DashboardApp from './DashboardApp';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';

const usage = {
  daily: { usedSeconds: 75 },
  monthly: { usedSeconds: 225 },
  attempts: 2,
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

  it('shows the live minutes this app has used, and that the provider plan sets the limits', async () => {
    render(<DashboardApp initialView="settings" />);

    expect(await screen.findByText('Used today: 1:15')).toBeInTheDocument();
    expect(screen.getByText('Used in the last 31 days: 3:45')).toBeInTheDocument();
    expect(screen.getByText("Anam's plan sets the limits.")).toBeInTheDocument();
    expect(screen.queryByText(/of 15:00/)).not.toBeInTheDocument();
    expect(screen.queryByText(/counts as/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Myra text guide' })).toHaveAttribute('href', '/dashboard/assistant');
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

  it('shows the usage card and the provider-limits line in Spanish', async () => {
    setLanguage('es');
    render(<DashboardApp initialView="settings" />);

    expect(await screen.findByText('Usado hoy: 1:15')).toBeInTheDocument();
    expect(screen.getByText('Usado en los últimos 31 días: 3:45')).toBeInTheDocument();
    expect(screen.getByText('El plan de Anam establece los límites.')).toBeInTheDocument();
  });
});
