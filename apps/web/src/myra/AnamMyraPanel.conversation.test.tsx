/**
 * Owner approval of 2026-12-07: Myra greets in the selected language, drafting
 * works by voice and typing, and she never claims an action that did not happen.
 * The app handles drafting requests itself because the persona's model was seen
 * not to call its drafting tool.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => {
  const listeners = new Map<string, ((arg?: unknown) => void)[]>();
  const tools = new Map<string, { onStart: (payload: { arguments: Record<string, unknown> }) => Promise<string> }>();
  const client = {
    registerToolCallHandler: vi.fn(
      (name: string, handler: { onStart: (payload: { arguments: Record<string, unknown> }) => Promise<string> }) => {
        tools.set(name, handler);
        return () => tools.delete(name);
      },
    ),
    tool: (name: string, args: Record<string, unknown>) => tools.get(name)!.onStart({ arguments: args }),
    addListener: vi.fn((event: string, callback: (arg?: unknown) => void) => {
      listeners.set(event, [...(listeners.get(event) ?? []), callback]);
    }),
    removeListener: vi.fn(),
    streamToVideoElement: vi.fn(async (): Promise<void> => undefined),
    stopStreaming: vi.fn((): Promise<void> => Promise.resolve()),
    sendUserMessage: vi.fn(),
    addContext: vi.fn((_content: string) => undefined),
    talk: vi.fn(async (_content: string): Promise<void> => undefined),
    muteInputAudio: vi.fn(() => ({ isMuted: true })),
    unmuteInputAudio: vi.fn(() => ({ isMuted: false })),
    emit(event: string, arg?: unknown) {
      for (const callback of listeners.get(event) ?? []) callback(arg);
    },
    reset() {
      listeners.clear();
      client.talk.mockClear();
      client.addContext.mockClear();
    },
  };
  return {
    client,
    createClient: vi.fn(() => client),
    AnamEvent: {
      CONNECTION_ESTABLISHED: 'CONNECTION_ESTABLISHED',
      SESSION_READY: 'SESSION_READY',
      CONNECTION_CLOSED: 'CONNECTION_CLOSED',
      MIC_PERMISSION_DENIED: 'MIC_PERMISSION_DENIED',
      MESSAGE_HISTORY_UPDATED: 'MESSAGE_HISTORY_UPDATED',
      MESSAGE_STREAM_EVENT_RECEIVED: 'MESSAGE_STREAM_EVENT_RECEIVED',
    },
  };
});
const anam = vi.hoisted(() => ({
  requestAnamToken: vi.fn(async () => ({ token: 'st_' + 'a'.repeat(40), attemptId: 'att_1', csrf: 'csrf_1' })),
  reportAnamAttempt: vi.fn(async () => true),
}));

vi.mock('@anam-ai/js-sdk', () => ({ createClient: sdk.createClient, AnamEvent: sdk.AnamEvent }));
vi.mock('./anamClient', () => anam);

import AnamMyraPanel from './AnamMyraPanel';
import { ResponseDraft } from '../dashboard/EmploymentJourney';
import type { FieldView } from '../dashboard/extractionTypes';
import { registerDraftEditor, subscribeLiveAction, type LiveActionRequest } from './liveJourneyActions';
import { resetBrowserSpeechStateForTests } from '../voice/browserSpeech';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import { en } from '../i18n/messages/en';
import { setAppNavigator } from '../shell/appNavigation';
import { setCurrentPlan } from '../saveResume/currentPlan';
import { es } from '../i18n/messages/es';

const applied: LiveActionRequest[] = [];
let cleanups: (() => void)[] = [];

/** Stands in for the draft box on the Document assistance page. */
function openDraftEditor(): void {
  cleanups.push(registerDraftEditor());
  cleanups.push(
    subscribeLiveAction((request) => {
      if (request.action.type !== 'add-to-draft') return false;
      applied.push(request);
      return true;
    }),
  );
}

beforeEach(() => {
  sdk.client.reset();
  applied.length = 0;
  resetBrowserSpeechStateForTests();
  window.history.replaceState(null, '', '/dashboard');
  vi.useFakeTimers();
});
afterEach(() => {
  for (const cleanup of cleanups) cleanup();
  cleanups = [];
  act(() => {
    setLanguage('en');
    resetLanguageForTests();
  });
  vi.useRealTimers();
});

async function goLive(consent = /I agree to a live video call/i, start = en.live.start): Promise<void> {
  render(<AnamMyraPanel />);
  fireEvent.click(screen.getByRole('checkbox', { name: consent }));
  fireEvent.click(screen.getByRole('button', { name: start }));
  await act(async () => {
    await Promise.resolve();
  });
  await act(async () => {
    sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    sdk.client.emit(sdk.AnamEvent.SESSION_READY);
  });
}

const contexts = () => sdk.client.addContext.mock.calls.map((call) => String(call[0])).join('\n');

function type(message: string): void {
  const box = screen.getByLabelText(en.live.textLabel);
  fireEvent.change(box, { target: { value: message } });
  fireEvent.submit(box.closest('form')!);
}

const say = (id: string, content: string) =>
  act(async () => {
    sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [{ id, role: 'user', content }]);
  });

const confirm = () => fireEvent.click(screen.getByRole('button', { name: en.live.actionConfirm }));
const card = () => screen.queryByRole('heading', { name: en.live.actionHeading });

describe('greeting in the selected language', () => {
  it('greets once in English and asks Myra to answer in English', async () => {
    await goLive();

    expect(sdk.client.talk.mock.calls).toEqual([[en.live.greeting]]);
    expect(contexts()).toMatch(/reply in English/i);
  });

  it('greets in Spanish when the app is in Spanish', async () => {
    setLanguage('es');
    await goLive(/Acepto una videollamada en vivo/, es.live.start);

    expect(sdk.client.talk.mock.calls).toEqual([[es.live.greeting]]);
    expect(contexts()).toMatch(/reply in Spanish/i);
  });

  it('marks Myra’s captions as Spanish when she was asked to answer in Spanish', async () => {
    setLanguage('es');
    await goLive(/Acepto una videollamada en vivo/, es.live.start);
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [{ id: 'p1', role: 'persona', content: 'Con mucho gusto le ayudo.' }]);
    });
    expect(screen.getByText('Con mucho gusto le ayudo.').closest('p')).toHaveAttribute('lang', 'es');
  });

  it('tells Myra when the language changes during a call, without greeting again', async () => {
    await goLive();

    act(() => setLanguage('es'));

    expect(contexts()).toMatch(/reply in Spanish/i);
    expect(sdk.client.talk).toHaveBeenCalledTimes(1);
  });
});

describe('drafting by voice and typing', () => {
  it('shows dictated words and adds nothing until the person confirms', async () => {
    openDraftEditor();
    await goLive();

    type('Draft a response saying I need more time to gather my records');

    expect(card()).toBeInTheDocument();
    expect(screen.getByText('I need more time to gather my records', { selector: 'blockquote' })).toBeInTheDocument();
    expect(applied).toEqual([]);

    confirm();
    expect(applied.map((request) => request.action)).toEqual([
      { type: 'add-to-draft', text: 'I need more time to gather my records' },
    ]);
  });

  it('hears the same request spoken in Spanish', async () => {
    openDraftEditor();
    await goLive();

    await say('user::1', 'Ayúdame a escribir una respuesta que diga necesito más tiempo.');

    expect(screen.getByText('Necesito más tiempo.', { selector: 'blockquote' })).toBeInTheDocument();
    expect(applied).toEqual([]);
  });

  it('says nothing is drafted yet and offers the draft page when no draft box is open', async () => {
    const opened: string[] = [];
    cleanups.push(setAppNavigator((path) => opened.push(path) > 0));
    await goLive();

    type('Can you help me write a reply?');

    expect(screen.getByText(en.live.draftNotOpenNote)).toBeInTheDocument();
    expect(contexts()).toMatch(/nothing has been drafted/i);
    confirm();
    expect(opened).toEqual(['/dashboard/employment-notice']);
  });

  it('asks what to add when the draft box is open and no words were given', async () => {
    openDraftEditor();
    await goLive();

    type('Please draft a response');

    expect(card()).not.toBeInTheDocument();
    expect(screen.getByText(en.live.draftAskWords)).toBeInTheDocument();
    expect(contexts()).toMatch(/nothing has been added/i);
  });

  it('does not offer a typed request twice when the call history repeats it', async () => {
    openDraftEditor();
    await goLive();
    type('Add to my draft: I can be reached by email');
    confirm();

    await say('user::server-id', 'Add to my draft: I can be reached by email');

    expect(card()).not.toBeInTheDocument();
    expect(applied).toHaveLength(1);
  });

  it('tells Myra and the person when the words could not be added', async () => {
    cleanups.push(registerDraftEditor());
    await goLive();
    type('Add to my draft: I can be reached by email');

    confirm();

    expect(screen.getByRole('alert')).toHaveTextContent(en.live.errors.actionUnavailable);
    expect(contexts()).toMatch(/it was not available/i);
  });
});

describe("Myra's drafting tool against the real draft box", () => {
  const FIELDS = [
    {
      id: 'field-1',
      key: 'organization-name',
      state: 'confirmed',
      originalValue: 'Example Widgets Co. (fictional)',
      correctedValue: null,
      source: { page: 1, start: 0, end: 1, excerpt: 'Example Widgets Co.' },
    },
  ] as FieldView[];
  const box = () => screen.getByRole('textbox', { name: /draft response/i });

  beforeEach(() => vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) =>
    String(input) === '/api/auth/me'
      ? new Response(JSON.stringify({ user: { id: 'u_fictional' } }), {
          status: 200,
          headers: { 'X-PSC-Session-Ref': 'abcdefghijklmnop1234' },
        })
      : new Response('{}', { status: 401 }),
  )));
  afterEach(() => vi.unstubAllGlobals());

  async function propose(text: string): Promise<string> {
    let answer = '';
    await act(async () => {
      answer = await sdk.client.tool('propose_draft_response', { text });
    });
    return answer;
  }

  it('keeps every word already there and adds the proposal only after Confirm', async () => {
    render(<ResponseDraft fields={FIELDS} />);
    await goLive();
    fireEvent.change(box(), { target: { value: 'Existing fictional words must survive.' } });

    await propose('Words proposed by the tool.');
    expect(box()).toHaveValue('Existing fictional words must survive.');
    confirm();

    expect(box()).toHaveValue('Existing fictional words must survive.\n\nWords proposed by the tool.');
  });

  it('tells Myra the words are in the box only after the app has read the box back', async () => {
    render(<ResponseDraft fields={FIELDS} />);
    await goLive();
    await propose('Words proposed by the tool.');
    confirm();

    await vi.waitFor(() => expect(contexts()).toMatch(/read the draft box back/i));
    expect(contexts()).toMatch(/It was applied in the application\. The app read the draft box back/);
  });

  it('does not tell Myra it was applied when the box never received the words', async () => {
    render(<ResponseDraft fields={FIELDS} />);
    await goLive();
    await propose('Words proposed by the tool.');
    // The draft box disappears (the person moved on) before they press Confirm.
    cleanups.push(() => undefined);
    document.querySelector('[data-myra-control="employment.draft-text"]')?.remove();
    confirm();

    await vi.waitFor(() => expect(contexts()).toMatch(/could not confirm/i), { timeout: 4000 });
    expect(contexts()).not.toMatch(/It was applied in the application/);
  });

  it('adds nothing when the person moved to a different document before pressing Confirm', async () => {
    render(<ResponseDraft fields={FIELDS} />);
    await goLive();
    fireEvent.change(box(), { target: { value: 'Words that were already there.' } });
    await propose('Words proposed on the first document.');

    // The person opens a different document (a different page) while the proposal waits.
    window.history.pushState(null, '', '/dashboard/review');
    confirm();

    await vi.waitFor(() => expect(contexts()).toMatch(/different document/i), { timeout: 4000 });
    expect(contexts()).not.toMatch(/It was applied in the application/);
    expect(box()).toHaveValue('Words that were already there.');
    window.history.replaceState(null, '', '/');
  });

  it('offers the draft page, and drafts nothing, when no draft box is open', async () => {
    const opened: string[] = [];
    cleanups.push(setAppNavigator((path) => opened.push(path) > 0));
    await goLive();

    const answer = await propose('Words proposed by the tool.');

    expect(answer).toMatch(/draft_box_not_open/);
    expect(screen.getByText(en.live.draftNotOpenNote)).toBeInTheDocument();
    confirm();
    expect(opened).toEqual(['/dashboard/employment-notice']);
  });
});

// Found in the live check of 2026-12-07.
describe('what Myra is told about the app', () => {
  it('says at the start that nothing can be sent from the app, only copied after approval', async () => {
    await goLive();

    expect(contexts()).toMatch(/cannot send, file or email anything/i);
    expect(contexts()).toMatch(/copy/i);
    expect(contexts()).toMatch(/never describe silence/i);
  });

  it('asks for the formal form of address in Spanish', async () => {
    setLanguage('es');
    await goLive(/Acepto una videollamada en vivo/, es.live.start);

    expect(contexts()).toMatch(/usted/);
    expect(contexts()).toMatch(/cannot send, file or email anything/i);
  });
});

describe('stray cue tags in Myra captions', () => {
  it('hides a bracketed cue at the start of what Myra says, and leaves the person’s words alone', async () => {
    await goLive();

    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [
        { id: 'p1', role: 'persona', content: '[tí] He preparado esa frase.' },
        { id: 'u9', role: 'user', content: '[note] my own words' },
      ]);
    });

    const captions = screen.getByLabelText(en.live.captionsLabel);
    expect(captions).toHaveTextContent('He preparado esa frase.');
    expect(captions).not.toHaveTextContent('[tí]');
    expect(captions).toHaveTextContent('[note] my own words');
  });
  // Codex finding F02 on 2ddf638: hiding any short bracket could delete meaning.
  it('keeps bracketed words that are not a known cue', async () => {
    await goLive();

    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [
        { id: 'p2', role: 'persona', content: '[Do not send] this letter.' },
        { id: 'p3', role: 'persona', content: '[Your name] goes at the end.' },
      ]);
    });

    const captions = screen.getByLabelText(en.live.captionsLabel);
    expect(captions).toHaveTextContent('[Do not send] this letter.');
    expect(captions).toHaveTextContent('[Your name] goes at the end.');
  });
});

// Owner refinement 4 (2026-12-07): things done outside the app are asked about,
// never assumed.
describe('steps done outside the app', () => {
  interface Write {
    url: string;
    body: unknown;
    session: string | null;
  }
  function account({ done = [] as string[], signedIn = true, changed = false } = {}): Write[] {
    const writes: Write[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const reply = (status: number, body: unknown) =>
          new Response(JSON.stringify(body), {
            status,
            headers: { 'Content-Type': 'application/json', 'X-PSC-Session-Ref': 'sign-in-1' },
          });
        // The panel's own sign-in check stays valid; this test signs out only
        // the action-plan write.
        if (String(input) === '/api/auth/me') return reply(200, { user: { id: 'u_fictional' } });
        if (!signedIn) return reply(401, {});
        if (String(input) === '/api/auth/csrf') return reply(200, { csrfToken: 'c' });
        if (init?.method === 'PUT') {
          writes.push({
            url: String(input),
            body: JSON.parse(String(init.body)),
            session: new Headers(init.headers).get('X-PSC-Session-Ref'),
          });
          if (changed) return reply(409, { error: 'account-changed' });
        }
        return reply(200, { done, notDone: [], activity: [] });
      }),
    );
    return writes;
  }
  afterEach(() => vi.unstubAllGlobals());

  const settle = () =>
    act(async () => {
      for (let turn = 0; turn < 8; turn += 1) await vi.advanceTimersByTimeAsync(0);
    });
  const card = () => screen.queryByRole('heading', { name: en.live.actionHeading });
  const history = (...messages: { id: string; role: string; content: string }[]) =>
    act(async () => {
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, messages);
    });

  it('offers no second card while one is waiting', async () => {
    account();
    await goLive();
    type('I sent my reply');
    await settle();
    let reply = '';
    await act(async () => {
      reply = await sdk.client.tool('navigate_to_section', { section: 'privacy' });
    });
    expect(JSON.parse(reply)).toMatchObject({ status: 'rejected' });
    expect(screen.getAllByRole('heading', { name: en.live.actionHeading })).toHaveLength(1);
  });

  it('asks before recording, and records only on Confirm', async () => {
    const writes = account();
    await goLive();

    type('I sent my reply');
    await settle();

    expect(card()).toBeInTheDocument();
    expect(screen.getByText(/Send your reply, if you decide to/)).toBeInTheDocument();
    expect(writes).toEqual([]);

    confirm();
    await settle();

    expect(writes).toEqual([
      { url: '/api/progress/plan/sample', body: { stepId: 'send-reply', done: true }, session: 'sign-in-1' },
    ]);
    expect(screen.getByText(en.live.outsideSaved)).toBeInTheDocument();
    expect(contexts()).toMatch(/marked this step done/i);
  });

  it('records nothing when the person cancels', async () => {
    const writes = account();
    await goLive();
    type('I sent my reply');
    await settle();

    fireEvent.click(screen.getByRole('button', { name: en.live.actionCancel }));
    await settle();

    expect(writes).toEqual([]);
    expect(card()).not.toBeInTheDocument();
  });

  it('takes a yes to Myra’s own question as the answer, still to be confirmed', async () => {
    const writes = account();
    await goLive();

    await history({ id: 'm1', role: 'persona', content: 'Have you spoken with a lawyer or legal aid?' });
    await history(
      { id: 'm1', role: 'persona', content: 'Have you spoken with a lawyer or legal aid?' },
      { id: 'u1', role: 'user', content: 'Yes, I have.' },
    );
    await settle();

    expect(screen.getByText(/Ask a qualified person about your situation/)).toBeInTheDocument();
    expect(writes).toEqual([]);
  });

  it('does not take preparing a reply as sending it', async () => {
    account();
    await goLive();

    type('I prepared my reply');
    await settle();

    expect(card()).not.toBeInTheDocument();
    expect(contexts()).toMatch(/preparing or approving a draft is not sending it/i);
  });

  it.each([
    ['signed out', { signedIn: false }, 'outsideSignedOut'],
    ['already done', { done: ['send-reply'] }, 'outsideAlready'],
  ] as const)('says so instead of asking when %s', async (_, state, message) => {
    const writes = account({ ...state, done: [...('done' in state ? state.done : [])] });
    await goLive();

    type('I sent my reply');
    await settle();

    expect(screen.getByText(en.live[message])).toBeInTheDocument();
    expect(card()).not.toBeInTheDocument();
    expect(writes).toEqual([]);
  });

  it('only offers a step the open plan has', async () => {
    account();
    await goLive();
    type('I went to court');
    await settle();
    expect(screen.getByText(en.live.outsideNoStep)).toBeInTheDocument();
    expect(card()).not.toBeInTheDocument();

    cleanups.push(setCurrentPlan({ subject: 'court-doc-1', kind: 'court-notice' }));
    type('I went to my court date');
    await settle();
    expect(card()).toBeInTheDocument();
    expect(screen.getByText(/Go to your court date, if you have one/)).toBeInTheDocument();
  });

  it('says nothing was marked when the sign-in changed before Confirm', async () => {
    account({ changed: true });
    await goLive();
    type('I sent my reply');
    await settle();

    confirm();
    await settle();

    expect(screen.getByText(en.live.outsideChanged)).toBeInTheDocument();
    expect(screen.queryByText(en.live.outsideSaved)).not.toBeInTheDocument();
    expect(contexts()).toMatch(/do not say it was recorded/i);
  });

  it('asks in Spanish', async () => {
    account();
    setLanguage('es');
    await goLive(/Acepto una videollamada en vivo/, es.live.start);

    const box = screen.getByLabelText(es.live.textLabel);
    fireEvent.change(box, { target: { value: 'Ya envié mi respuesta' } });
    fireEvent.submit(box.closest('form')!);
    await settle();

    expect(screen.getByText(es.live.outsideNote)).toBeInTheDocument();
    expect(screen.getByText(/Envíe su respuesta, si decide hacerlo/)).toBeInTheDocument();
  });
});

// Owner refinement 6 (2026-12-07): legal support inside the conversation.
describe('asking for legal help during a live conversation', () => {
  beforeEach(() => vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) =>
    String(input) === '/api/auth/me'
      ? new Response(JSON.stringify({ user: { id: 'u_fictional' } }), {
          status: 200,
          headers: { 'X-PSC-Session-Ref': 'abcdefghijklmnop1234' },
        })
      : new Response('{}', { status: 401 }),
  )));
  afterEach(() => vi.unstubAllGlobals());

  it('shows checked links on screen and tells Myra only to describe those', async () => {
    await goLive();

    type('Where can I get free legal help?');

    expect(screen.getByRole('heading', { name: 'Places that may help' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'LawHelp.org' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: en.live.actionHeading })).not.toBeInTheDocument();
    expect(contexts()).toMatch(/showing these on screen.*LawHelp\.org/i);
    expect(contexts()).toMatch(/do not name other organisations or read out web addresses/i);
    expect(contexts()).toMatch(/not contacted anyone/i);
  });

  it('does the same for a spoken request', async () => {
    await goLive();

    await say('u1', 'I need a lawyer');

    expect(screen.getByRole('heading', { name: 'Places that may help' })).toBeInTheDocument();
  });

  it('keeps Myra from adding to the child support notes or working out amounts', async () => {
    await goLive();

    type('I am behind on my child support');

    expect(screen.getByRole('heading', { name: 'What the official pages say' })).toBeInTheDocument();
    expect(contexts()).toMatch(/notes taken from official Georgia and Nebraska pages/i);
    expect(contexts()).toMatch(/do not add to them, work out amounts or say what will happen/i);
  });
});
