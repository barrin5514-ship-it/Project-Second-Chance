/**
 * Owner refinement 5 (2026-12-07): guided court-record assistance. Retrieval is
 * simulated and says so; a record the person confirms informs the action plan.
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ActionPlan from './ActionPlan';
import CourtSearch from './CourtSearch';
import { createSyntheticScenarioClient } from './extractionClient';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import { resetCourtFollowUpForTests } from '../saveResume/courtFollowUp';
import { announceSessionChange } from '../session/sessionSignal';

beforeEach(() => {
  resetLanguageForTests();
  resetCourtFollowUpForTests();
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })));
});
afterEach(() => {
  setLanguage('en');
  resetLanguageForTests();
  vi.unstubAllGlobals();
});

async function choose() {
  await userEvent.type(screen.getByLabelText('Name or details'), 'Rivera');
  await userEvent.click(screen.getByRole('button', { name: 'Search sample records' }));
  await userEvent.click((await screen.findAllByRole('radio'))[0]!);
  await userEvent.click(screen.getByRole('button', { name: 'Select this candidate' }));
}

const plan = () =>
  render(
    <ActionPlan client={createSyntheticScenarioClient('sample')} hrefFor={() => '#'} onNavigate={() => undefined} />,
  );

describe('guided court-record assistance', () => {
  it('says what is needed and which states are covered before searching', () => {
    render(<CourtSearch />);

    const guide = screen.getByRole('group', { name: 'Myra’s help with your search' });
    expect(guide).toHaveTextContent(/which state handled the case/i);
    expect(guide).toHaveTextContent(/name or case number/i);
    expect(guide).toHaveTextContent(/Georgia and Nebraska/);
    expect(guide).toHaveTextContent(/other state.*court clerk/i);
  });

  it('explains a chosen record in plain words without going further than it does', async () => {
    render(<CourtSearch />);
    await choose();

    const meaning = screen.getByRole('region', { name: 'Selected sample record' });
    expect(meaning).toHaveTextContent(/names Fictional County Court as the court/);
    expect(meaning).toHaveTextContent(/case number DEMO-001/);
    expect(meaning).toHaveTextContent(/does not show a result, a deadline or whether it is yours/i);
  });

  it('carries a record into the action plan only when the person asks', async () => {
    const view = render(<CourtSearch />);
    await choose();
    view.unmount();
    plan();
    await screen.findByRole('list', { name: 'Your action plan' });
    expect(screen.queryByRole('region', { name: 'From your court search' })).not.toBeInTheDocument();
  });

  it('shows the confirmed record on the plan as something to check, and can remove it', async () => {
    const view = render(<CourtSearch />);
    await choose();
    await userEvent.click(screen.getByRole('button', { name: 'Add to my action plan' }));
    expect(screen.getByRole('status')).toHaveTextContent(/added to your action plan/i);
    view.unmount();

    plan();
    const note = await screen.findByRole('region', { name: 'From your court search' });
    expect(note).toHaveTextContent('Fictional County Court');
    expect(note).toHaveTextContent('DEMO-001');
    expect(note).toHaveTextContent(/sample record/i);
    expect(note).toHaveTextContent(/confirm it with the court/i);

    await userEvent.click(screen.getByRole('button', { name: 'Remove from plan' }));
    expect(screen.queryByRole('region', { name: 'From your court search' })).not.toBeInTheDocument();
    expect(document.activeElement).toBe(screen.getByRole('list', { name: 'Your action plan' }));
  });

  it('forgets the record when the sign-in changes', async () => {
    const view = render(<CourtSearch />);
    await choose();
    await userEvent.click(screen.getByRole('button', { name: 'Add to my action plan' }));
    view.unmount();
    plan();
    await screen.findByRole('region', { name: 'From your court search' });

    act(() => announceSessionChange());

    await waitFor(() => expect(screen.queryByRole('region', { name: 'From your court search' })).not.toBeInTheDocument());
  });

  it('points to the official pages when the search is unavailable', async () => {
    render(<CourtSearch search={() => Promise.reject(new Error('down'))} />);

    await userEvent.type(screen.getByLabelText('Name or details'), 'Rivera');
    await userEvent.click(screen.getByRole('button', { name: 'Search sample records' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/use the official court pages below/i);
  });

  it('reads in Spanish', () => {
    setLanguage('es');
    render(<CourtSearch />);
    expect(screen.getByRole('group', { name: 'La ayuda de Myra para su búsqueda' })).toHaveTextContent(
      /qué estado tramitó el caso/i,
    );
  });
});
