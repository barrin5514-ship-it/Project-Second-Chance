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

// MYRA-01: work trouble that speaks of a record gets the steps AND the places, so
// no wording of a question about the record can lose them.
describe('work trouble that speaks of a record or background', () => {
  it.each([
    ['en', JORDAN],
    ['en', "I can't find a job because of my record and I need help"],
    ['en', 'How do I expunge my record so I can get a job?'],
    ['en', 'I need a background check because I cannot find work'],
    ['en', 'How do I get a copy of my record to find work?'],
    ['en', "I can't find work because of my record. What is on my record?"],
    ['en', "I can't find work because of my record. Can it be changed?"],
    ['en', 'I need legal advice about finding work because of my record.'],
    ['en', 'Can I be refused work because of my record? I need help'],
    ['en', 'I was turned down for a job because of my record. Can it be sealed?'],
    ['en', "I can't find work because of my background. What is on it?"],
    ['en', "I can't find work because of my conviction. Can I appeal it?"],
    ['es', 'Tengo problemas para encontrar trabajo por mis antecedentes. Necesito ayuda.'],
    ['es', 'Como puedo obtener mis antecedentes para encontrar trabajo?'],
    ['es', 'No consigo trabajo por mis antecedentes. ¿Se pueden modificar?'],
    ['es', 'No consigo trabajo por mi historial. Necesito asesoría legal.'],
    ['es', 'No me contratan por mis antecedentes. ¿Se pueden borrar?'],
    // Other ways of naming the same thing.
    ['en', "I can't find work because of my court record. Can it be sealed?"],
    ['en', "I can't find work. I have a felony, can it be sealed?"],
    ['en', "I can't get a job because I was arrested. Can that be removed?"],
    ['en', "I can't find work because of old charges. Do they show up?"],
    ['en', "I can't find work. Can I seal it?"],
    ['es', 'No consigo trabajo por un delito. Se puede borrar?'],
    ['es', 'No consigo trabajo porque tengo un arresto'],
    ['en', 'I cannot find work because of my rap sheet. What can I do?'],
  ] as const)('shows both (%s): %s', async (lang, text) => {
    panel(lang);
    await say(text, lang);
    expect(guide()).toBeInTheDocument();
    expect(await screen.findByText(/here are places|estos lugares/i)).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: /places that may help|lugares que podrían ayudar/i })).toBeInTheDocument();
  });

  it('lists nothing extra when no record or background is mentioned', async () => {
    panel();
    await say('I keep getting turned down for jobs');
    expect(guide()).toBeInTheDocument();
    expect(screen.queryByText(/here are places/i)).toBeNull();
  });

  it('keeps court records with the court records help', async () => {
    panel();
    await say("I can't find work and I need my court records");
    expect(screen.queryByText(/here are places that may help/i)).toBeNull();
    expect(screen.queryByRole('region', { name: /step by step/i })).toBeNull();
  });
});

// R8-01 (Codex): a third topic must not push the record places off the screen.
describe('three things asked at once', () => {
  it.each([
    ['en', "I can't find work because of my record. Can it be sealed? I also need help with child support and custody."],
    ['es', 'No consigo trabajo por mis antecedentes. Se pueden borrar? Necesito ayuda con manutencion y custodia.'],
  ] as const)('lists every one of them (%s)', async (lang, text) => {
    panel(lang);
    await say(text, lang);
    const places = await screen.findByRole('region', { name: /places that may help|lugares que podrían ayudar/i });
    const links = within(places).getAllByRole('link').map((link) => link.getAttribute('href') ?? '');
    for (const host of ['ftc.gov', 'eeoc.gov', 'cleanslate']) {
      expect(links.some((href) => href.includes(host)), host).toBe(true);
    }
  });
});

// R9-02 (Codex): listing places must not swallow the refusal to decide eligibility.
describe('an eligibility question that also gets places', () => {
  it.each([
    ['en', 'I cannot find work. Am I eligible to expunge my record?', /cannot decide eligibility/i],
    ['en', 'Do I qualify for a lawyer who can help with my record?', /cannot decide eligibility/i],
    ['es', 'No consigo trabajo. Soy elegible para borrar mis antecedentes?', /no puedo decidir si usted califica/i],
    ['en', "I can't find work because of my conviction. Will I win an appeal? What are my chances?", /cannot decide eligibility/i],
  ] as const)('says it cannot decide, and still lists places (%s): %s', async (lang, text, refusal) => {
    panel(lang);
    await say(text, lang);
    expect(await screen.findByText(refusal)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /places that may help|lugares que podrían ayudar/i })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /step by step|paso a paso/i })).toBeNull();
  });
});


describe('where the next question appears', () => {
  const places = () => screen.getByRole('heading', { name: /places that may help/i });
  const above = (first: Element, second: Element) =>
    Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

  it('puts the guide’s question above the list of places', async () => {
    panel();
    await say(JORDAN);
    expect(above(guide(), places())).toBe(true);
  });

  it('puts a guide started later above places listed earlier', async () => {
    panel();
    await say('Where can I find help with housing?');
    await say(SOFIA);
    expect(above(guide(), places())).toBe(true);
  });

  it('puts newly asked places above an older guide', async () => {
    panel();
    await say(JORDAN);
    await say('Where can I find help with housing?');
    expect(above(places(), guide())).toBe(true);
  });
});
