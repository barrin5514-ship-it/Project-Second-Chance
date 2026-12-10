import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import DashboardApp from '../dashboard/DashboardApp';
import MyraPage from '../myra/MyraPage';
import { CompanionContext, type CompanionState } from './companionContext';

vi.mock('@anam-ai/js-sdk', () => ({
  createClient: vi.fn(),
  AnamEvent: {},
}));

function inShell(state: CompanionState, children: ReactNode): JSX.Element {
  return <CompanionContext.Provider value={state}>{children}</CompanionContext.Provider>;
}

function renderMyraPage(state: CompanionState): void {
  render(
    inShell(
      state,
      <MyraPage
        account={{ me: async () => ({ id: 'usr_fictional', email: 'synthetic@example.test' }) }}
        cases={{ listCases: async () => [] }}
        client={{
          getConsent: vi.fn(async () => false),
          grantConsent: vi.fn(async () => true),
          revokeConsent: vi.fn(async () => true),
          guidance: vi.fn(),
          sessionReference: vi.fn(async () => 'sessref-test'),
        }}
      />,
    ),
  );
}

describe('pages inside the persistent shell', () => {
  it('the dashboard does not render its own Anam panel or Ask Myra dock inside the shell', () => {
    render(
      inShell(
        { inShell: true, companionActive: false, arrivedByNavigation: false, openCompanion: vi.fn() },
        <DashboardApp initialView="home" />,
      ),
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /ask myra/i })).not.toBeInTheDocument();
    expect(document.querySelector('section[aria-label="Live Myra avatar"]')).toBeNull();
  });

  it('the dashboard outside the shell keeps its existing Ask Myra dock', () => {
    render(<DashboardApp initialView="home" />);
    expect(screen.getByRole('button', { name: /ask myra/i })).toBeInTheDocument();
  });

  it('the /myra page inside the shell never renders its own live panel and opens the shell companion instead', async () => {
    const openCompanion = vi.fn();
    renderMyraPage({ inShell: true, companionActive: false, arrivedByNavigation: false, openCompanion });
    const open = await screen.findByRole('button', { name: /open the myra video companion/i });
    expect(screen.queryByRole('region', { name: 'Live Myra avatar' })).not.toBeInTheDocument();
    open.click();
    expect(openCompanion).toHaveBeenCalledTimes(1);
  });

  it('the /myra page reports an active shell companion session instead of showing a second live control', async () => {
    renderMyraPage({ inShell: true, companionActive: true, arrivedByNavigation: false, openCompanion: vi.fn() });
    expect(await screen.findByText(/live Myra session is open in the Myra video companion/i)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Live Myra avatar' })).not.toBeInTheDocument();
  });

  it('the /myra page outside the shell keeps its own live panel', async () => {
    render(
      <MyraPage
        account={{ me: async () => ({ id: 'usr_fictional', email: 'synthetic@example.test' }) }}
        cases={{ listCases: async () => [] }}
        client={{
          getConsent: vi.fn(async () => false),
          grantConsent: vi.fn(async () => true),
          revokeConsent: vi.fn(async () => true),
          guidance: vi.fn(),
          sessionReference: vi.fn(async () => 'sessref-test'),
        }}
      />,
    );
    expect(await screen.findByRole('region', { name: 'Live Myra avatar' })).toBeInTheDocument();
  });
});
