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

/**
 * Owner decision of 2026-12-08: no wording sets urgent help aside for a home, so
 * someone who means their housing must still get to housing help easily.
 */
describe('urgent words that are also about a home', () => {
  beforeEach(() => {
    network.mockResolvedValue({ ok: false, status: 401, json: async () => ({}) });
  });

  const sent = () => JSON.stringify(network.mock.calls);

  it.each([
    'I am in danger of being evicted',
    'We are in danger of eviction',
    "I'm in danger of foreclosure",
    "We're in danger of losing our house",
    'I am in danger of losing my apartment',
    'Estoy en peligro de perder la casa',
    'Estamos en peligro de desalojo',
    'Estoy en peligro de ser desalojada',
    'Estamos en peligro de perder nuestra vivienda',
  ])('%s: urgent help and housing help together', async (words) => {
    render(<AssistantPanel />);

    await ask(words);

    expect(shown).toHaveLength(1);
    expect(screen.getByRole('log')).toHaveTextContent('Please use Urgent help at the top of the screen.');
    expect(await screen.findByRole('heading', { name: 'Places that may help' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Georgia Courts: landlord and tenant' })).toBeInTheDocument();
    expect(sent()).not.toContain(words);
  });

  it('shows no places for an urgent concern that is not about a home', async () => {
    render(<AssistantPanel />);

    await ask('My husband hits me');

    expect(screen.queryByRole('heading', { name: 'Places that may help' })).not.toBeInTheDocument();
  });

  it('still answers a request for eviction help sent after an urgent one', async () => {
    render(<AssistantPanel />);

    await ask('My husband hits me');
    await ask('I need help with an eviction');

    expect(await screen.findByRole('heading', { name: 'Georgia Courts: landlord and tenant' })).toBeInTheDocument();
  });

  it('shows the custody pages too when custody is asked for with child support', async () => {
    render(<AssistantPanel />);

    await ask('I need help with child support and custody');

    expect(await screen.findByRole('heading', { name: 'Georgia Courts: child custody' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Nebraska Child Support' })).toBeInTheDocument();
    expect(screen.getByText(/^These pages are about custody of children\./)).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { name: 'Nebraska Courts: families and children' })).toHaveLength(1);
  });

  it('offers housing help after urgent words that ask for it', async () => {
    render(<AssistantPanel />);

    await ask('I am in danger and need help with housing');

    expect(await screen.findByRole('heading', { name: 'Georgia Courts: landlord and tenant' })).toBeInTheDocument();
    expect(sent()).not.toContain('I am in danger and need help with housing');
  });

  it('heads the custody pages with what to do when someone is being held', async () => {
    act(() => setLanguage('es'));
    render(<AssistantPanel />);

    await userEvent.type(screen.getByRole('textbox'), 'Estoy bajo custodia policial, necesito un abogado{Enter}');

    expect(await screen.findByRole('heading', { name: 'Lugares que podrían ayudar' })).toBeInTheDocument();
    expect(screen.getByText(/^Estas páginas tratan sobre la custodia de los hijos\./)).toHaveTextContent(
      'Si la policía o inmigración tiene detenida a una persona, consulte a un abogado o a la ayuda legal.',
    );
  });

  it('keeps recognising a home worry that is not urgent', async () => {
    render(<AssistantPanel />);

    await ask('We are going to lose our home, where can we get help?');

    expect(shown).toEqual([]);
    expect(await screen.findByRole('heading', { name: 'Georgia Courts: landlord and tenant' })).toBeInTheDocument();
  });
});

/** Review finding A-SAFETY-03: words kept back must never travel as conversation history. */
describe('urgent words kept back from the text guide', () => {
  it('are not sent as history with the next ordinary question', async () => {
    const seen: unknown[] = [];
    const conversation = {
      simulated: true as const,
      converse: vi.fn(async (request: unknown) => {
        seen.push(request);
        return null;
      }),
    };
    render(<AssistantPanel conversation={conversation} />);

    await ask('My husband is strangling me');
    await ask('What can I do next?');

    expect(conversation.converse).toHaveBeenCalledTimes(1);
    const sent = JSON.stringify(seen);
    expect(sent).toContain('What can I do next?');
    expect(sent).not.toMatch(/strangling/i);
    expect(sent).not.toContain('Please use Urgent help');
  });

  it('are not sent as history in Spanish either', async () => {
    act(() => setLanguage('es'));
    const seen: unknown[] = [];
    const conversation = {
      simulated: true as const,
      converse: vi.fn(async (request: unknown) => {
        seen.push(request);
        return null;
      }),
    };
    render(<AssistantPanel conversation={conversation} />);
    const box = screen.getByRole('textbox');

    await userEvent.type(box, 'Mi esposo me esta estrangulando{Enter}');
    await userEvent.type(box, 'Que puedo hacer ahora{Enter}');

    expect(conversation.converse).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(seen)).not.toMatch(/estrangul|Ayuda urgente/i);
  });
});
