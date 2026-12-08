/**
 * Owner refinement 5 (2026-12-07): asked about a court case, the text guide
 * says what is needed, that the search is simulated, and where to go.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import AssistantPanel from './AssistantPanel';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';

beforeEach(() => resetLanguageForTests());
afterEach(() => {
  setLanguage('en');
  resetLanguageForTests();
});

async function ask(words: string, label: RegExp, send: string) {
  await userEvent.type(screen.getByRole('textbox', { name: label }), words);
  await userEvent.click(screen.getByRole('button', { name: send }));
}

describe('the text guide and court records', () => {
  it('asks which state, says the search is simulated and links to the screen', async () => {
    render(<AssistantPanel />);

    await ask('Help me find my court case', /type a question/i, 'Send');

    expect(await screen.findByText(/which state handled the case/i)).toHaveTextContent(/does not search real courts/i);
    expect(screen.getByRole('link', { name: 'Open Court Records' })).toHaveAttribute('href', '/dashboard/court-records');
  });

  it('answers in Spanish', async () => {
    setLanguage('es');
    render(<AssistantPanel />);

    await ask('Quiero buscar mi caso', /escriba una pregunta/i, 'Enviar');

    expect(await screen.findByText(/qué estado tramitó el caso/i)).toHaveTextContent(/no busca en tribunales reales/i);
    expect(screen.getByRole('link', { name: 'Abrir Registros judiciales' })).toHaveAttribute(
      'href',
      '/dashboard/court-records',
    );
  });
});
