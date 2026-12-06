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
    render(inShell({ inShell: true, companionActive: false }, <DashboardApp initialView="home" />));
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /ask myra/i })).not.toBeInTheDocument();
    expect(document.querySelector('section[aria-label="Live Myra avatar"]')).toBeNull();
  });

  it('the dashboard outside the shell keeps its existing Ask Myra dock', () => {
    render(<DashboardApp initialView="home" />);
    expect(screen.getByRole('button', { name: /ask myra/i })).toBeInTheDocument();
  });

  it('the /myra page keeps its own live panel while the shell companion is idle', async () => {
    renderMyraPage({ inShell: true, companionActive: false });
    expect(await screen.findByRole('region', { name: 'Live Myra avatar' })).toBeInTheDocument();
  });

  it('the /myra page defers to an active shell companion instead of showing a second live control', async () => {
    renderMyraPage({ inShell: true, companionActive: true });
    expect(await screen.findByText(/live Myra session is already open in the Myra video companion/i)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Live Myra avatar' })).not.toBeInTheDocument();
  });
});
