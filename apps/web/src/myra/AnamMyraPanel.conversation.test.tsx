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

async function goLive(consent = /I agree to a live Anam avatar session/i, start = en.live.start): Promise<void> {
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
    await goLive(/Acepto una sesión con el avatar en vivo de Anam/, es.live.start);

    expect(sdk.client.talk.mock.calls).toEqual([[es.live.greeting]]);
    expect(contexts()).toMatch(/reply in Spanish/i);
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

  beforeEach(() => vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 }))));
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
    await goLive(/Acepto una sesión con el avatar en vivo de Anam/, es.live.start);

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
