import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import AssistantPanel from './AssistantPanel';
import { createSimulatedConversationClient } from '../myra/myraConversationClient';
import { clearGuidedGoal } from '../myra/guidedGoalStore';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import { announceSessionChange } from '../session/sessionSignal';
import { setAppNavigator } from '../shell/appNavigation';

const JORDAN = "Myra, I'm having trouble finding employment because of my background. Can you help me?";
const SOFIA = 'Myra, necesito ayuda para entender este documento.';
const MARCUS = "Myra, I have several court documents and I don't understand how everything fits together.";

const client = () => createSimulatedConversationClient({ delayMs: 0 });

function panel(lang: 'en' | 'es' = 'en') {
  setLanguage(lang);
  return render(<AssistantPanel conversation={client()} />);
}

async function say(text: string, lang: 'en' | 'es' = 'en') {
  await userEvent.type(screen.getByRole('textbox'), text);
  await userEvent.click(screen.getByRole('button', { name: lang === 'es' ? /^enviar$/i : /^send$/i }));
}

const guide = () => screen.getByRole('region', { name: /step by step|paso a paso/i });

// Stands in for the shell, which swaps the page without reloading.
let removeNavigator = () => {};

beforeEach(() => {
  resetLanguageForTests();
  removeNavigator = setAppNavigator((path) => {
    window.history.pushState({}, '', path);
    return true;
  });
  window.history.pushState({}, '', '/dashboard/assistant');
});

afterEach(() => {
  cleanup();
  removeNavigator();
  clearGuidedGoal();
  setLanguage('en');
  resetLanguageForTests();
});

describe('Jordan: employment and reentry', () => {
  it('asks what happened instead of giving a generic reply', async () => {
    panel();
    await say(JORDAN);
    expect(within(guide()).getByText(/what happened most recently/i)).toBeInTheDocument();
    expect(within(guide()).getByRole('button', { name: /an employer sent me a notice/i })).toBeInTheDocument();
    expect(within(guide()).getByRole('button', { name: /keep getting turned down/i })).toBeInTheDocument();
    expect(screen.queryByText(/many offer free first conversations/i)).toBeNull();
  });

  it('turns one answer into ordered steps and opens the page the person picks', async () => {
    panel();
    await say(JORDAN);
    await userEvent.click(within(guide()).getByRole('button', { name: /an employer sent me a notice/i }));
    const steps = within(guide()).getAllByRole('listitem');
    expect(steps.length).toBeGreaterThanOrEqual(3);
    expect(steps[0]!.textContent).toMatch(/notice/i);
    expect(within(guide()).getByText(/not legal advice/i)).toBeInTheDocument();
    expect(window.location.pathname).toBe('/dashboard/assistant'); // nothing moved on its own
    await userEvent.click(within(steps[0]!).getByRole('button', { name: /^open/i }));
    expect(window.location.pathname).toBe('/dashboard/employment-notice');
    expect(within(guide()).getAllByRole('listitem')[0]!.textContent).toMatch(/opened/i);
  });

  it('keeps the steps on the next page, without asking again', async () => {
    const first = panel();
    await say(JORDAN);
    await userEvent.click(within(guide()).getByRole('button', { name: /keep getting turned down/i }));
    first.unmount();
    panel();
    expect(within(guide()).getAllByRole('listitem').length).toBeGreaterThanOrEqual(2);
    expect(within(guide()).queryByText(/what happened most recently/i)).toBeNull();
  });

  it('forgets the steps when the account changes', async () => {
    panel();
    await say(JORDAN);
    act(() => announceSessionChange());
    await waitFor(() => expect(screen.queryByRole('region', { name: /step by step/i })).toBeNull());
  });

  it('can be closed by the person', async () => {
    panel();
    await say(JORDAN);
    await userEvent.click(within(guide()).getByRole('button', { name: /close this guide/i }));
    expect(screen.queryByRole('region', { name: /step by step/i })).toBeNull();
  });
});

describe('Sofia: Spanish document help', () => {
  it('asks in Spanish what kind of paper it is and gives Spanish steps', async () => {
    panel('es');
    await say(SOFIA, 'es');
    expect(within(guide()).getByText(/qué tipo de papel/i)).toBeInTheDocument();
    await userEvent.click(within(guide()).getByRole('button', { name: /de un empleador/i }));
    const text = guide().textContent ?? '';
    expect(text).toMatch(/abrir/i);
    expect(text).toMatch(/no es asesoría legal/i);
    expect(text).not.toMatch(/\bopen\b|\bsteps\b|legal advice/i);
    await userEvent.click(within(within(guide()).getAllByRole('listitem')[0]!).getByRole('button', { name: /^abrir/i }));
    expect(window.location.pathname).toBe('/dashboard/employment-notice');
  });
});

describe('Marcus: court papers', () => {
  it('leads to Case Review and says the timeline was prepared, not read from files', async () => {
    panel();
    await say(MARCUS);
    expect(within(guide()).getByText(/what would help most/i)).toBeInTheDocument();
    await userEvent.click(within(guide()).getByRole('button', { name: /what happened, in order/i }));
    expect(guide().textContent).toMatch(/prepared in advance from made-up papers/i);
    expect(guide().textContent).toMatch(/not read from your files/i);
    await userEvent.click(within(within(guide()).getAllByRole('listitem')[0]!).getByRole('button', { name: /^open/i }));
    expect(window.location.pathname).toBe('/dashboard/case-review');
  });
});

describe('what a guide must not take over', () => {
  it('still refuses to decide eligibility', async () => {
    panel();
    await say('Am I eligible for a job with my record?');
    expect(await screen.findByText(/cannot decide eligibility/i)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /step by step/i })).toBeNull();
  });

  it('puts urgent words first', async () => {
    panel();
    await say('I lost my job because of my record and I want to kill myself');
    expect(screen.queryByRole('region', { name: /step by step/i })).toBeNull();
  });

  it('leaves a plain request for court records to the court records help', async () => {
    panel();
    await say('How do I find my court records?');
    expect(screen.queryByRole('region', { name: /step by step/i })).toBeNull();
  });
});

// MYRA-01: a record named as the reason is part of the work problem, in both languages.
describe('work trouble that names a record', () => {
  it('guides in Spanish, with no request for places', async () => {
    panel('es');
    await say('Tengo problemas para encontrar trabajo por mis antecedentes. Necesito ayuda.', 'es');
    expect(within(guide()).getByText(/qué pasó más recientemente/i)).toBeInTheDocument();
    expect(screen.queryByText(/estos lugares podrían ayudar/i)).toBeNull();
  });

  it('guides in English too', async () => {
    panel();
    await say("I can't find a job because of my record and I need help");
    expect(within(guide()).getByText(/what happened most recently/i)).toBeInTheDocument();
  });

  it.each([
    'How do I expunge my record so I can get a job?',
    'I need a background check because I cannot find work',
  ])('still lists places when the record itself is the request: %s', async (text) => {
    panel();
    await say(text);
    expect(await screen.findByText(/here are places that may help/i)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /step by step/i })).toBeNull();
  });
});

// MYRA-01-A and -B (Codex): what is asked about decides, not which words name the record.
describe('a record as the cause, or as the request', () => {
  it.each([
    ['en', 'I cannot find work because of my background check.'],
    ['en', "I can't get hired with my criminal record, can you help?"],
    ['en', 'My record keeps me from getting a job and I need help'],
    ['es', 'No consigo trabajo por mis antecedentes penales.'],
    ['es', 'Necesito ayuda, no me contratan debido a la revisión de antecedentes'],
    ['es', 'Mis antecedentes no me dejan encontrar trabajo, necesito ayuda'],
  ] as const)('guides when the record is only the cause (%s): %s', async (lang, text) => {
    panel(lang);
    await say(text, lang);
    expect(within(guide()).getByText(lang === 'es' ? /qué pasó más recientemente/i : /what happened most recently/i)).toBeInTheDocument();
    expect(screen.queryByText(/here are places|estos lugares/i)).toBeNull();
  });

  it.each([
    ['en', 'How do I get a copy of my record to find work?'],
    ['en', 'I need help with my record so I can get a job'],
    ['en', 'Where can I check my background report before I look for work? I was rejected'],
    ['es', 'Como puedo obtener mis antecedentes para encontrar trabajo?'],
    ['es', 'Quiero borrar mis antecedentes porque no consigo trabajo'],
    ['es', 'Necesito ayuda con mis antecedentes para encontrar trabajo, tengo problemas'],
    ['es', 'Me rechazaron del trabajo por mis antecedentes, como puedo corregirlos?'],
    ['en', 'I was turned down for a job because of my record. How can I fix it?'],
    ['en', 'Can a job reject me because of my record? I need a lawyer'],
    ['es', 'No consigo trabajo por mis antecedentes, necesito un abogado'],
  ] as const)('lists places when something is asked about the record (%s): %s', async (lang, text) => {
    panel(lang);
    await say(text, lang);
    expect(await screen.findByText(/here are places|estos lugares/i)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /step by step|paso a paso/i })).toBeNull();
  });
});

// MYRA-01-C (Codex): a second mention, or any talk of changing the record, means it is asked about.
describe('more than a cause', () => {
  it.each([
    ['en', "I can't find work because of my record. What is on my record?"],
    ['en', "I can't find work because of my record. Can my record be sealed?"],
    ['en', "I can't find work because of my record, can it be sealed?"],
    ['en', "I can't find work because of my record. What does it say?"],
    ['es', 'No consigo trabajo por mis antecedentes. ¿Qué dicen mis antecedentes?'],
    ['es', 'No consigo trabajo por mis antecedentes. ¿Mis antecedentes se pueden borrar?'],
    ['es', 'No consigo trabajo por mis antecedentes, ¿se pueden borrar?'],
    ['es', 'No consigo trabajo por mis antecedentes, necesito saber qué aparece ahí'],
  ] as const)('lists places (%s): %s', async (lang, text) => {
    panel(lang);
    await say(text, lang);
    expect(await screen.findByText(/here are places|estos lugares/i)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /step by step|paso a paso/i })).toBeNull();
  });
});

// MYRA-01-C, second round: only a plain plea may follow the record. Anything else lists places.
describe('only a plea for help follows the record', () => {
  it.each([
    ['en', "I can't find work because of my record. Can it be changed?"],
    ['en', "I can't find work because of my record. Is it even accurate?"],
    ['en', "I can't find work because of my record. Can I appeal that?"],
    ['en', "I can't find work because of my record from a case that was dismissed"],
    ['es', 'No consigo trabajo por mis antecedentes. ¿Se pueden modificar?'],
    ['es', 'No consigo trabajo por mis antecedentes. ¿Están correctos?'],
    ['es', 'No consigo trabajo por mis antecedentes. ¿Puedo apelar?'],
  ] as const)('lists places (%s): %s', async (lang, text) => {
    panel(lang);
    await say(text, lang);
    expect(await screen.findByText(/here are places|estos lugares/i)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /step by step|paso a paso/i })).toBeNull();
  });

  it.each([
    ['en', "Myra, can you help me? I can't find work because of my record."],
    ['en', "I can't get a job because of my record. What can I do? Please help me"],
    ['es', 'Tengo problemas para encontrar trabajo por mis antecedentes. ¿Me puede ayudar?'],
    ['es', 'No consigo trabajo por mis antecedentes, ¿qué puedo hacer?'],
  ] as const)('guides (%s): %s', async (lang, text) => {
    panel(lang);
    await say(text, lang);
    expect(within(guide()).getByText(lang === 'es' ? /qué pasó más recientemente/i : /what happened most recently/i)).toBeInTheDocument();
  });
});

// MYRA-01-C, third round: the words before the record are allow-listed too.
describe('only a work-trouble statement leads up to the record', () => {
  it.each([
    ['en', 'I need legal advice about finding work because of my record.'],
    ['en', 'Can I be refused work because of my record? I need help'],
    ['en', 'Is it legal that I cannot find work because of my record?'],
    ['es', 'Necesito asesoría legal para encontrar trabajo por mis antecedentes.'],
    ['es', '¿Me pueden negar trabajo por mis antecedentes? Necesito ayuda.'],
  ] as const)('lists places (%s): %s', async (lang, text) => {
    panel(lang);
    await say(text, lang);
    expect(await screen.findByText(/here are places|estos lugares/i)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /step by step|paso a paso/i })).toBeNull();
  });
});

// MYRA-01-C, fourth round: the rule holds even when no resource request is recognised.
describe('a record question with no asking words', () => {
  it.each([
    ['en', 'I was turned down for a job because of my record. Can it be sealed?'],
    ['en', 'I was rejected for work because of my record. Is it accurate?'],
    ['en', "I can't find a job with my conviction. Can it be expunged?"],
    ['en', "I can't find work because of my records. Are they public?"],
    ['es', 'No me contratan por mis antecedentes. ¿Se pueden borrar?'],
  ] as const)('lists places (%s): %s', async (lang, text) => {
    panel(lang);
    await say(text, lang);
    expect(await screen.findByText(/here are places|estos lugares/i)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /step by step|paso a paso/i })).toBeNull();
  });

  it('keeps court records with the court records help', async () => {
    panel();
    await say("I can't find work and I need my court records");
    expect(screen.queryByText(/here are places that may help/i)).toBeNull();
    expect(screen.queryByRole('region', { name: /step by step/i })).toBeNull();
  });
});
