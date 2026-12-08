/**
 * Package A (owner approved 2026-12-07): the text guide answers an urgent safety
 * concern with help, inside the browser.
 */
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AssistantPanel from './AssistantPanel';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import { subscribeUrgentHelp } from '../safety/urgentSignal';

let shown: (string | null)[];
let unsubscribe: () => void;
const network = vi.fn();

beforeEach(() => {
  resetLanguageForTests();
  shown = [];
  unsubscribe = subscribeUrgentHelp((concern) => shown.push(concern));
  network.mockClear();
  vi.stubGlobal('fetch', network);
});

afterEach(() => {
  unsubscribe();
  setLanguage('en');
  resetLanguageForTests();
  vi.unstubAllGlobals();
});

async function ask(words: string, label = 'Type a question for the simulated Myra', send = 'Send'): Promise<void> {
  await userEvent.type(screen.getByLabelText(label), words);
  await userEvent.click(screen.getByRole('button', { name: send }));
}

describe('an urgent concern typed into the text guide', () => {
  it('gets help at once, sends nothing anywhere and gives no scripted answer', async () => {
    render(<AssistantPanel />);

    await ask('My husband hits me');

    expect(shown).toEqual(['partner-abuse']);
    expect(screen.getByRole('log')).toHaveTextContent('Please use Urgent help at the top of the screen.');
    expect(screen.getByRole('log')).toHaveTextContent('If someone is in danger now, call 911.');
    expect(screen.getByRole('log')).toHaveTextContent('What you type here stays in this browser.');
    expect(network).not.toHaveBeenCalled();
  });

  it('answers in Spanish', async () => {
    act(() => setLanguage('es'));
    render(<AssistantPanel />);
    const box = screen.getByRole('textbox');
    await userEvent.type(box, 'Me quiero morir{Enter}');

    expect(shown).toEqual(['self-harm']);
    expect(screen.getByRole('log')).toHaveTextContent('Use Ayuda urgente en la parte superior de la pantalla.');
  });

  it('leaves an ordinary question to the usual answers', async () => {
    render(<AssistantPanel />);

    await ask('What does the review screen show?');

    expect(shown).toEqual([]);
    expect(screen.getByRole('log')).not.toHaveTextContent('Urgent help');
  });
});
