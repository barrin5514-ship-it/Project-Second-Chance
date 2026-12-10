/** Reason and outcome are asked before the letter is written (owner report, 2026-12-10). Made-up values. */
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import { dispatchLiveAction } from '../myra/liveJourneyActions';
import { ResponseDraft } from './EmploymentJourney';
import type { FieldView } from './extractionTypes';

const field = (id: string, key: FieldView['key'], originalValue: string, correctedValue: string | null): FieldView =>
  ({ id, key, state: correctedValue === null ? 'confirmed' : 'corrected', originalValue, correctedValue, source: null }) as FieldView;

const ORG = field('f1', 'organization-name', 'Example Widgets Co.', 'Placeholder Paper Co.');
const DATE = field('f2', 'stated-date', 'March 3, 2026', 'June 1, 2020');

beforeEach(() => {
  resetLanguageForTests();
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 401 })));
});
afterEach(() => vi.unstubAllGlobals());

const box = () => screen.getByRole('textbox', { name: /draft response|borrador de respuesta/i }) as HTMLTextAreaElement;
const write = () => screen.getByRole('button', { name: /write my draft|escribir mi borrador/i });
const approval = () => screen.getByRole('checkbox', { name: /i have reviewed this draft/i });

async function answer(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  for (const group of screen.getAllByRole('group', { name: /you changed/i })) {
    await user.click(within(group).getByRole('radio', { name: 'The notice has this wrong' }));
  }
  await user.click(screen.getByRole('radio', { name: /correct their records/i }));
}

describe('asking before writing the letter', () => {
  it('starts with an empty box that cannot be approved, and asks why and what for', () => {
    render(<ResponseDraft fields={[ORG, DATE]} />);
    expect(box().value).toBe('');
    expect(approval()).toBeDisabled();
    expect(write()).toBeDisabled();
    expect(screen.getByRole('group', { name: /Organization name: you changed “Example Widgets Co\.” to “Placeholder Paper Co\.”/ })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /Date stated in the document: you changed/ })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'What would you like to happen?' })).toBeInTheDocument();
  });

  it('writes the letter once answered, still unapproved', async () => {
    const user = userEvent.setup();
    render(<ResponseDraft fields={[ORG, DATE]} />);
    await answer(user);
    await user.click(write());
    expect(box().value).toContain('- Originally listed: Example Widgets Co.\n- Corrected information: Placeholder Paper Co.');
    expect(box().value).toContain('- Originally listed: March 3, 2026\n- Corrected information: June 1, 2020');
    expect(approval()).not.toBeChecked();
    expect(approval()).toBeEnabled();
    expect(screen.getByRole('button', { name: /copy draft/i })).toBeDisabled();
  });

  it('never replaces the person’s own words without asking', async () => {
    const user = userEvent.setup();
    render(<ResponseDraft fields={[ORG]} />);
    await user.type(box(), 'My own words.');
    await answer(user);
    await user.click(write());
    expect(box().value).toBe('My own words.');
    await user.click(screen.getByRole('button', { name: 'Keep my words' }));
    expect(box().value).toBe('My own words.');
    await user.click(write());
    await user.click(screen.getByRole('button', { name: 'Replace them' }));
    expect(box().value).toContain('Corrected information: Placeholder Paper Co.');
  });

  it('keeps the draft when a value is edited again, and uses the new value on rewriting', async () => {
    const user = userEvent.setup();
    const view = render(<ResponseDraft fields={[ORG]} />);
    await answer(user);
    await user.click(write());
    const first = box().value;
    view.rerender(<ResponseDraft fields={[field('f1', 'organization-name', 'Example Widgets Co.', 'Second Paper Co.')]} />);
    expect(box().value).toBe(first);
    await user.click(write());
    expect(box().value).toContain('Corrected information: Second Paper Co.');
    expect(box().value).not.toContain('Placeholder Paper Co.');
  });

  it('asks and writes in Spanish', async () => {
    const user = userEvent.setup();
    setLanguage('es');
    render(<ResponseDraft fields={[ORG]} />);
    await user.click(screen.getByRole('radio', { name: 'El aviso lo tiene mal' }));
    await user.click(screen.getByRole('radio', { name: /corrijan sus registros/i }));
    await user.click(write());
    expect(box().value).toContain('Información correcta: Placeholder Paper Co.');
  });

  it('lets Myra add words before the new letter’s closing', async () => {
    const user = userEvent.setup();
    render(<ResponseDraft fields={[ORG]} />);
    await answer(user);
    await user.click(write());
    act(() => {
      dispatchLiveAction({ action: { type: 'add-to-draft', text: 'I need more time.' }, description: 'Add' });
    });
    expect(box().value).toContain('I need more time.\n\nPlease let me know if any additional information');
  });
});
