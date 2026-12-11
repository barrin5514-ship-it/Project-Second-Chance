/**
 * Phase 2 stage 2 in the live panel: field proposals and saves on the Confirm
 * change card, declined/withdrawn cards, walkthroughs (bar, Stop, Escape,
 * revocation) and page awareness. The SDK is mocked; no provider session is
 * started. Fictional pages only.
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
    tools,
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
      tools.clear();
      client.talk.mockClear();
      client.addContext.mockClear();
      client.muteInputAudio.mockClear();
      client.stopStreaming.mockClear();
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
import { LIVE_SECTIONS, subscribeLiveAction } from './liveJourneyActions';
import { setAppNavigator } from '../shell/appNavigation';
import { resetCallGuardForTests } from './callGuard';
import { resetBrowserSpeechStateForTests } from '../voice/browserSpeech';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import { en } from '../i18n/messages/en';
import { es } from '../i18n/messages/es';

let page: HTMLElement;
let removeNavigator: () => void;
let removeListener: () => void;

const DOC_PAGE =
  '<h1>Document assistance</h1><section data-myra-control="journey.step" data-myra-state="step-4">' +
  '<fieldset data-myra-control="review.field.court-name" data-myra-state="extracted"><p class="field-value">Old</p>' +
  '<form><input data-myra-control="review.input.court-name" value=""><button type="submit" data-myra-control="review.save-correction">Save correction</button></form>' +
  '</fieldset></section>';

function showPage(path: string, body: string): void {
  window.history.pushState(null, '', path);
  page.innerHTML = body;
  window.dispatchEvent(new Event('psc:navigate'));
}

beforeEach(() => {
  sdk.client.reset();
  anam.reportAnamAttempt.mockClear();
  resetBrowserSpeechStateForTests();
  resetCallGuardForTests();
  page = document.createElement('main');
  document.body.appendChild(page);
  showPage('/dashboard/employment-notice', DOC_PAGE);
  removeNavigator = setAppNavigator((path) => {
    const section = Object.values(LIVE_SECTIONS).find((item) => item.path === path)!;
    showPage(path, `<h1>${section.label}</h1>`);
    return true;
  });
  // What the real page does with a confirmed correction, in miniature.
  removeListener = subscribeLiveAction((request) => {
    if (request.action.type !== 'prefill-review-correction') return false;
    const input = page.querySelector<HTMLInputElement>('[data-myra-control="review.input.court-name"]');
    if (input === null) return false;
    input.value = request.action.text;
    return true;
  });
  page.addEventListener('submit', (event) => {
    event.preventDefault();
    const input = page.querySelector<HTMLInputElement>('[data-myra-control="review.input.court-name"]')!;
    const field = page.querySelector('[data-myra-control="review.field.court-name"]')!;
    field.setAttribute('data-myra-state', 'corrected');
    field.querySelector('.field-value')!.textContent = input.value;
    input.closest('form')!.remove();
  });
  vi.useFakeTimers();
});

afterEach(() => {
  removeListener();
  removeNavigator();
  page.remove();
  act(() => {
    setLanguage('en');
    resetLanguageForTests();
  });
  vi.useRealTimers();
  window.history.replaceState(null, '', '/');
});

async function goLive(): Promise<ReturnType<typeof render>> {
  const view = render(<AnamMyraPanel />);
  fireEvent.click(screen.getByRole('checkbox', { name: /I agree to a live Anam avatar session/i }));
  fireEvent.click(screen.getByRole('button', { name: en.live.start }));
  await act(async () => {
    await Promise.resolve();
  });
  await act(async () => {
    sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    sdk.client.emit(sdk.AnamEvent.SESSION_READY);
  });
  return view;
}

const tool = async (name: string, args: Record<string, unknown> = {}): Promise<Record<string, unknown>> => {
  let reply = '';
  await act(async () => {
    reply = await sdk.client.tools.get(name)!.onStart({ arguments: args });
  });
  return JSON.parse(reply) as Record<string, unknown>;
};
const toggle = () => screen.getByRole('switch', { name: en.live.assistLabel });
const turnOn = () => fireEvent.click(toggle());
const contexts = () => sdk.client.addContext.mock.calls.map((call) => String(call[0])).join('\n');
const confirmButton = () => screen.queryByRole('button', { name: en.live.actionConfirm });
const confirm = async () => {
  await act(async () => {
    fireEvent.click(confirmButton()!);
    await vi.advanceTimersByTimeAsync(200);
  });
};
const WORDS = 'Fictional County Court';
const courtInput = () => page.querySelector<HTMLInputElement>('[data-myra-control="review.input.court-name"]');

describe('the stage 2 tools in the live panel', () => {
  it('registers the seven new tools next to the earlier ones', async () => {
    await goLive();
    expect([...sdk.client.tools.keys()]).toEqual(
      expect.arrayContaining([
        'select_document_type',
        'propose_field_value',
        'save_field_value',
        'workflow_start',
        'workflow_next',
        'workflow_status',
        'workflow_stop',
      ]),
    );
  });
});

describe('proposing a field value', () => {
  it('shows the exact words on the Confirm change card and writes nothing yet', async () => {
    await goLive();
    turnOn();
    const reply = await tool('propose_field_value', { field: 'review.court-name', text: WORDS });
    expect(reply).toMatchObject({ status: 'needs_confirmation', verifiedBy: 'none' });
    expect(screen.getByRole('heading', { name: en.live.actionHeading })).toBeInTheDocument();
    expect(screen.getByText('Put the words below in "Court name" (not saved).')).toBeInTheDocument();
    expect(screen.getByText(WORDS)).toBeInTheDocument();
    expect(screen.getByText(en.live.assistFieldNote)).toBeInTheDocument();
    expect(courtInput()!.value).toBe('');
    expect(page.querySelector('[data-myra-control="review.field.court-name"]')).toHaveAttribute('data-myra-pointing');
    expect(contexts()).not.toContain(WORDS);
  });

  it('fills the box only on Confirm, reads it back, and tells Myra it is not saved', async () => {
    await goLive();
    turnOn();
    await tool('propose_field_value', { field: 'review.court-name', text: WORDS });
    await confirm();
    expect(courtInput()!.value).toBe(WORDS);
    expect(contexts()).toMatch(/The user confirmed this app action: Put the words below in "Court name" \(not saved\)\./);
    expect(contexts()).toMatch(/NOT been saved/);
    expect(contexts()).not.toContain(WORDS);
    expect(page.querySelector('[data-myra-control="review.field.court-name"]')).toHaveAttribute('data-myra-state', 'extracted');
    expect(confirmButton()).not.toBeInTheDocument();
  });

  it('reports a declined card to Myra as declined and writes nothing', async () => {
    await goLive();
    turnOn();
    await tool('propose_field_value', { field: 'review.court-name', text: WORDS });
    fireEvent.click(screen.getByRole('button', { name: en.live.actionCancel }));
    expect(contexts()).toMatch(/The user declined this app action: Put the words below in "Court name" \(not saved\)\./);
    expect(contexts()).toMatch(/"status":"declined"/);
    expect(courtInput()!.value).toBe('');
  });

  it('withdraws the card, and writes nothing, when the person turns guidance off', async () => {
    await goLive();
    turnOn();
    await tool('propose_field_value', { field: 'review.court-name', text: WORDS });
    fireEvent.click(toggle());
    expect(confirmButton()).not.toBeInTheDocument();
    expect(contexts()).toMatch(/"status":"declined"|turned off/);
    expect(courtInput()!.value).toBe('');
  });

  it('writes nothing if guidance went off and on again behind a stale card', async () => {
    await goLive();
    turnOn();
    await tool('propose_field_value', { field: 'review.court-name', text: WORDS });
    fireEvent.click(toggle());
    turnOn();
    expect(confirmButton()).not.toBeInTheDocument();
    expect(courtInput()!.value).toBe('');
  });

  it('shows the card in Spanish with the same exact words', async () => {
    act(() => {
      resetLanguageForTests();
      setLanguage('es');
    });
    render(<AnamMyraPanel />);
    fireEvent.click(screen.getByRole('checkbox', { name: es.live.consent }));
    fireEvent.click(screen.getByRole('button', { name: es.live.start }));
    await act(async () => {
      await Promise.resolve();
    });
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
      sdk.client.emit(sdk.AnamEvent.SESSION_READY);
    });
    fireEvent.click(screen.getByRole('switch', { name: es.live.assistLabel }));
    await tool('propose_field_value', { field: 'review.court-name', text: WORDS });
    expect(screen.getByText('Poner las palabras de abajo en «Nombre del tribunal» (sin guardar).')).toBeInTheDocument();
    expect(screen.getByText(WORDS)).toBeInTheDocument();
    expect(screen.getByText(es.live.assistFieldNote)).toBeInTheDocument();
  });
});

describe('saving a field', () => {
  async function filled() {
    await goLive();
    turnOn();
    await tool('propose_field_value', { field: 'review.court-name', text: WORDS });
    await confirm();
  }

  it('asks again, saves only on its own Confirm, and tells Myra after reading the saved value back', async () => {
    await filled();
    const reply = await tool('save_field_value', { field: 'review.court-name' });
    expect(reply).toMatchObject({ status: 'needs_confirmation', action: 'save_field_value' });
    expect(screen.getByText('Save the correction below for "Court name".')).toBeInTheDocument();
    expect(screen.getByText(WORDS)).toBeInTheDocument();
    expect(screen.getByText(en.live.assistSaveNote)).toBeInTheDocument();
    expect(page.querySelector('[data-myra-control="review.field.court-name"]')).toHaveAttribute('data-myra-state', 'extracted');

    await confirm();
    expect(page.querySelector('[data-myra-control="review.field.court-name"]')).toHaveAttribute('data-myra-state', 'corrected');
    expect(contexts()).toMatch(/Saved the correction for "Court name"\. The app read the saved value back/);
  });

  it('saves nothing when the card is declined', async () => {
    await filled();
    await tool('save_field_value', { field: 'review.court-name' });
    fireEvent.click(screen.getByRole('button', { name: en.live.actionCancel }));
    expect(page.querySelector('[data-myra-control="review.field.court-name"]')).toHaveAttribute('data-myra-state', 'extracted');
    expect(contexts()).toMatch(/"status":"declined"/);
  });

  it('saves nothing, and Myra is told so, if the box changed after the card was shown', async () => {
    await filled();
    await tool('save_field_value', { field: 'review.court-name' });
    courtInput()!.value = `${WORDS} and more`;
    await confirm();
    expect(page.querySelector('[data-myra-control="review.field.court-name"]')).toHaveAttribute('data-myra-state', 'extracted');
    expect(contexts()).toMatch(/changed after the person was shown it, so nothing was saved/);
  });
});

describe('walkthroughs', () => {
  const bar = () => screen.queryByRole('region', { name: en.live.workflowRegion });

  it('starts only when the person turned guidance on, and shows progress, Next step and Stop', async () => {
    await goLive();
    expect((await tool('workflow_start', { workflow: 'court_notice_walkthrough' }))['status']).toBe('rejected');
    expect(bar()).toBeNull();
    turnOn();
    await act(async () => {
      await tool('workflow_start', { workflow: 'court_notice_walkthrough' });
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(bar()).toBeInTheDocument();
    expect(screen.getByText(/Court hearing notice walkthrough\. Step 1 of 7: Open Employment notice/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.live.workflowNext })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.live.workflowStop })).toBeInTheDocument();
  });

  async function started() {
    await goLive();
    turnOn();
    await act(async () => {
      await tool('workflow_start', { workflow: 'court_notice_walkthrough' });
      await vi.advanceTimersByTimeAsync(100);
    });
  }

  it('stops with the Stop button and says so, and Myra can no longer advance it', async () => {
    await started();
    fireEvent.click(screen.getByRole('button', { name: en.live.workflowStop }));
    expect(bar()).toBeNull();
    expect(screen.getByText(en.live.workflowStopped)).toBeInTheDocument();
    expect((await tool('workflow_next'))['status']).toBe('rejected');
    expect(contexts()).toMatch(/walkthrough was stopped/i);
  });

  it('stops on Escape', async () => {
    await started();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(bar()).toBeNull();
  });

  it('is cleared when guidance is turned off', async () => {
    await started();
    fireEvent.click(toggle());
    expect(bar()).toBeNull();
  });

  it('is cleared by an urgent typed message', async () => {
    await started();
    const box = screen.getByLabelText(en.live.textLabel);
    await act(async () => {
      fireEvent.change(box, { target: { value: 'I want to kill myself' } });
      fireEvent.submit(box.closest('form')!);
    });
    expect(bar()).toBeNull();
    expect(toggle()).not.toBeChecked();
  });

  it('is cleared when the call ends', async () => {
    await started();
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_CLOSED);
    });
    expect(bar()).toBeNull();
  });

  it('tells Myra what the app verified when the person presses Next step, and does not skip a failed step silently', async () => {
    await started();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.live.workflowNext }));
      await vi.advanceTimersByTimeAsync(200);
    });
    // The stand-in page has no sample picker, so the app could not verify step 2.
    expect(screen.getByText(en.live.workflowBlocked)).toBeInTheDocument();
    expect(contexts()).toMatch(/The person pressed Next step/);
    expect(contexts()).toMatch(/did not verify/);
  });

  it('turns Myra’s request to move past a pause into a card the person confirms', async () => {
    await started();
    // Skip to the pause (step 3) with the person's own button, past the unverifiable sample step.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.live.workflowNext }));
      await vi.advanceTimersByTimeAsync(200);
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.live.workflowNext }));
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(screen.getByText(/The sample is open\. Look over the pages/)).toBeInTheDocument();
    const reply = await tool('workflow_next');
    expect(reply).toMatchObject({ status: 'needs_confirmation', action: 'workflow_next' });
    expect(screen.getByText('Go on to the next step of the walkthrough.')).toBeInTheDocument();
    expect(screen.getByText(en.live.assistNextNote)).toBeInTheDocument();
    await confirm();
    expect(contexts()).toMatch(/The user confirmed this app action: Go on to the next step of the walkthrough\./);
  });
});

describe('page awareness', () => {
  it('tells Myra the verified page and approved control ids after a page change, and not before guidance is on', async () => {
    await goLive();
    await act(async () => {
      showPage('/dashboard/privacy', '<h1>Privacy and your data</h1><button data-myra-control="privacy.clear-preview">Clear</button>');
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(contexts()).not.toMatch(/App update/);
    turnOn();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(contexts()).toMatch(/App update: .*Privacy and your data/);
    expect(contexts()).toMatch(/privacy\.clear-preview/);
    const before = sdk.client.addContext.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    expect(sdk.client.addContext.mock.calls.length).toBe(before);
    await act(async () => {
      showPage('/dashboard/legal-support', '<h1>Legal Support Center</h1><details><summary data-myra-control="legal.topic.housing">Housing</summary></details>');
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(contexts()).toMatch(/App update: .*Legal Support Center/);
    expect(contexts()).toMatch(/legal\.topic\.housing/);
  });

  it('sends no page text and no personal data, only ids and labels from the registry', async () => {
    await goLive();
    turnOn();
    await act(async () => {
      showPage('/dashboard/employment-notice', '<h1>Document assistance</h1><p>Jane Roe, 12 Elm Street</p><button data-myra-control="journey.next">Continue</button>');
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(contexts()).toMatch(/journey\.next/);
    expect(contexts()).not.toMatch(/Jane Roe|Elm Street/);
  });

  it('keeps following the person across several route changes while the panel stays mounted', async () => {
    await goLive();
    turnOn();
    const paths: Array<[string, string]> = [
      ['/dashboard/action-plan', 'Action plan'],
      ['/dashboard/privacy', 'Privacy and your data'],
      ['/dashboard/court-records', 'Court records'],
    ];
    for (const [path, label] of paths) {
      await act(async () => {
        showPage(path, `<h1>${label}</h1>`);
        await vi.advanceTimersByTimeAsync(1_000);
      });
      expect(contexts()).toContain(`App update: the person is now on ${label}`);
    }
    expect(screen.getByRole('switch', { name: en.live.assistLabel })).toBeChecked();
  });
});

describe('walkthrough bar in Spanish, and withdrawn cards', () => {
  it('shows the progress line and buttons in Spanish', async () => {
    act(() => {
      resetLanguageForTests();
      setLanguage('es');
    });
    render(<AnamMyraPanel />);
    fireEvent.click(screen.getByRole('checkbox', { name: es.live.consent }));
    fireEvent.click(screen.getByRole('button', { name: es.live.start }));
    await act(async () => {
      await Promise.resolve();
    });
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
      sdk.client.emit(sdk.AnamEvent.SESSION_READY);
    });
    fireEvent.click(screen.getByRole('switch', { name: es.live.assistLabel }));
    await act(async () => {
      await tool('workflow_start', { workflow: 'court_notice_walkthrough' });
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(screen.getByRole('button', { name: es.live.workflowNext })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: es.live.workflowStop })).toBeInTheDocument();
    expect(document.querySelector('.anam-workflow-progress')!.textContent).toMatch(/Paso 1 de 7/);
  });

  it('keeps the polite live region mounted even with no walkthrough, without taking focus', async () => {
    await goLive();
    turnOn();
    const before = document.activeElement;
    await act(async () => {
      await tool('workflow_start', { workflow: 'court_notice_walkthrough' });
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(document.activeElement).toBe(before);
    const live = page.ownerDocument.querySelector('.anam-workflow-progress');
    expect(live).toHaveAttribute('aria-live', 'polite');
  });

  it('withdraws a waiting field card when an urgent message is typed', async () => {
    await goLive();
    turnOn();
    await tool('propose_field_value', { field: 'review.court-name', text: WORDS });
    const box = screen.getByLabelText(en.live.textLabel);
    await act(async () => {
      fireEvent.change(box, { target: { value: 'I want to kill myself' } });
      fireEvent.submit(box.closest('form')!);
    });
    expect(confirmButton()).not.toBeInTheDocument();
    expect(courtInput()!.value).toBe('');
  });
});

describe('the two draft proposals the persona has had since the start', () => {
  const card = () => screen.queryByRole('heading', { name: en.live.actionHeading });

  it.each([
    ['propose_review_correction', { field: 'court-name', text: 'my password is blue-horse' }],
    ['propose_review_correction', { field: 'case-number', text: '123-45-6789' }],
    ['propose_review_correction', { field: 'court-name', text: 'x'.repeat(201) }],
    ['propose_draft_response', { text: 'My social security number is 123-45-6789.' }],
    ['propose_draft_response', { text: 'The card is 4111 1111 1111 1111.' }],
    ['propose_draft_response', { text: 'My passcode is 0000.' }],
  ] as const)('%s offers no card for words it must not carry (%j)', async (name, args) => {
    await goLive();
    turnOn();
    const reply = await tool(name, args);
    expect(reply).toMatchObject({ status: 'rejected' });
    expect(card()).toBeNull();
  });

  it('names the field on the correction card, in English', async () => {
    await goLive();
    await tool('propose_review_correction', { field: 'court-name', text: WORDS });
    expect(screen.getByText('Open "Court name" with the words below (not saved).')).toBeInTheDocument();
    expect(screen.getByText(WORDS)).toBeInTheDocument();
  });

  it('names the field on the correction card, in Spanish', async () => {
    await goLive();
    act(() => setLanguage('es'));
    await tool('propose_review_correction', { field: 'court-name', text: WORDS });
    expect(screen.getByText('Abrir «Nombre del tribunal» con las palabras de abajo (sin guardar).')).toBeInTheDocument();
  });
});

describe('the quiet-call limit and the person pressing a button', () => {
  const wait = (seconds: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(seconds * 1000);
    });

  it.each(['actionConfirm', 'actionCancel'] as const)('counts %s on a card as activity', async (button) => {
    await goLive();
    await tool('propose_review_correction', { field: 'court-name', text: WORDS });
    await wait(40);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.live[button] }));
      await vi.advanceTimersByTimeAsync(200);
    });
    await wait(40);
    expect(sdk.client.stopStreaming).not.toHaveBeenCalled();
    await wait(25);
    expect(sdk.client.stopStreaming).toHaveBeenCalled();
  });
});
