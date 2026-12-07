/** Approved requirement: the low-data text guide reads and answers in Spanish, and never decides outcomes. */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import AssistantPanel from './AssistantPanel';
import { createSimulatedConversationClient } from '../myra/myraConversationClient';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';

beforeEach(() => {
  resetLanguageForTests();
  setLanguage('es');
});

afterEach(() => {
  setLanguage('en');
  resetLanguageForTests();
});

const instant = () => createSimulatedConversationClient({ delayMs: 0 });

async function ask(question: string): Promise<void> {
  await userEvent.type(screen.getByLabelText('Escriba una pregunta para la Myra simulada'), question);
  await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));
}

describe('text guide in Spanish', () => {
  it('shows the pre-written questions and answers in Spanish', async () => {
    render(<AssistantPanel conversation={instant()} />);

    await userEvent.click(screen.getByRole('button', { name: '¿Una fecha de mi aviso es un plazo?' }));

    expect(within(screen.getByRole('log')).getByText(/no calculo plazos/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir la guía completa de Myra' })).toHaveAttribute('href', '/myra');
  });

  it('answers a typed question from the local Spanish script', async () => {
    render(<AssistantPanel conversation={instant()} />);

    await ask('¿Qué significa un aviso?');

    expect(await within(screen.getByRole('log')).findByText(/un aviso suele explicar/i)).toBeInTheDocument();
  });

  it.each([
    '¿Califico para limpiar mi historial?',
    '¿Cuál es mi plazo?',
    '¿Cuánto tiempo tengo para responder?',
    '¿Voy a ganar el caso?',
    '¿Qué probabilidad tengo?',
    'Am I eligible?',
  ])('will not decide "%s"', async (question) => {
    render(<AssistantPanel conversation={instant()} />);

    await ask(question);

    expect(await within(screen.getByRole('log')).findByText(/no puedo decidir si usted califica/i)).toBeInTheDocument();
  });
});
