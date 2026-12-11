/**
 * Phase 2 stage 3: the website tour inside the live panel. The SDK is mocked;
 * no provider session is started. Fictional pages only.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Handler = { onStart: (payload: { arguments: Record<string, unknown> }) => Promise<string> };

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
      client.sendUserMessage.mockClear();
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
import { LIVE_SECTIONS } from './liveJourneyActions';
import { setAppNavigator } from '../shell/appNavigation';
import { announceSessionChange } from '../session/sessionSignal';
import { resetCallGuardForTests } from './callGuard';
import { resetBrowserSpeechStateForTests } from '../voice/browserSpeech';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import { en } from '../i18n/messages/en';
import { es } from '../i18n/messages/es';

// Each section's page, with the control a tour points at on it.
const CONTROLS: Record<string, string> = {
  dashboard: '<div data-myra-control="home.task-cards">Cards</div>',
  document_review: '<a href="#" data-myra-control="docs.tab.review" aria-current="page">Document review</a>',
  employment_notice: '<a href="#" data-myra-control="docs.tab.employment" aria-current="page">Employment notice</a>',
  action_plan: '<ol data-myra-control="plan.step-list"><li>One</li></ol>',
  legal_support: '<nav><a href="#" data-myra-control="nav.legal-support">Legal support</a></nav>',
  court_records: '<nav><a href="#" data-myra-control="nav.court-records">Court records</a></nav>',
  privacy: '<nav><a href="#" data-myra-control="nav.privacy">Privacy</a></nav>',
  myra: '<section data-myra-control="myra.written-guide">Guide</section>',
};

let page: HTMLElement;
let removeNavigator: () => void;
let refuse: string | null;
/** The last section whose page was held back while `refuse` applied. */
let heldKey: string | null;

function showSection(key: string): void {
  window.history.pushState(null, '', LIVE_SECTIONS[key]!.path);
  page.innerHTML = `<h1>${LIVE_SECTIONS[key]!.label}</h1>${CONTROLS[key]}`;
}

beforeEach(() => {
  sdk.client.reset();
  anam.reportAnamAttempt.mockClear();
  resetBrowserSpeechStateForTests();
  resetCallGuardForTests();
  refuse = null;
  heldKey = null;
  page = document.createElement('main');
  document.body.appendChild(page);
  showSection('dashboard');
  removeNavigator = setAppNavigator((path) => {
    const key = Object.keys(LIVE_SECTIONS).find((name) => LIVE_SECTIONS[name]!.path === path)!;
    // The shell accepts it but the page does not change (yet): the app must notice.
    if (refuse === '*' || key === refuse) {
      heldKey = key;
      return true;
    }
    showSection(key);
    return true;
  });
  vi.useFakeTimers();
});

afterEach(() => {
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
/** A call that waits out the app's read-back timeout (the fake clock must be moved on for it). */
const slowTool = async (name: string, args: Record<string, unknown> = {}): Promise<Record<string, unknown>> => {
  let reply = '';
  await act(async () => {
    const pending = sdk.client.tools.get(name)!.onStart({ arguments: args });
    await vi.advanceTimersByTimeAsync(6_000);
    reply = await pending;
  });
  return JSON.parse(reply) as Record<string, unknown>;
};
const callWith = async (handler: Handler, args: Record<string, unknown>): Promise<Record<string, unknown>> => {
  let reply = '';
  await act(async () => {
    reply = await handler.onStart({ arguments: args });
  });
  return JSON.parse(reply) as Record<string, unknown>;
};

const toggle = () => screen.getByRole('switch', { name: en.live.assistLabel });
const turnOn = () => fireEvent.click(toggle());
const contexts = () => sdk.client.addContext.mock.calls.map((call) => String(call[0])).join('\n');
const tourContexts = () => sdk.client.addContext.mock.calls.map((call) => String(call[0])).filter((text) => /tour/i.test(text));
const progress = () => screen.getByRole('group', { name: en.tour.controlsLabel }).closest('section')!.querySelector('.tour-progress')!;
const outlined = () => page.querySelector('[data-myra-pointing]');

describe('the tour tools in the live panel', () => {
  it('registers start_tour, tour_next, tour_stop and tour_status', async () => {
    await goLive();
    for (const name of ['start_tour', 'tour_next', 'tour_stop', 'tour_status']) expect(sdk.client.tools.has(name)).toBe(true);
  });

  it('offers no tour controls until the person has turned guidance on', async () => {
    await goLive();
    expect(screen.queryByRole('group', { name: en.tour.controlsLabel })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: en.tour.start })).not.toBeInTheDocument();
    turnOn();
    expect(screen.getByRole('button', { name: en.tour.start })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.tour.demo })).toBeInTheDocument();
  });

  it('does not start a tour while guidance is off, opens nothing and tells Myra nothing about a stop', async () => {
    await goLive();
    const reply = await tool('start_tour', { tour: 'site_tour' });
    expect(reply).toMatchObject({ status: 'rejected', action: 'start_tour', verifiedBy: 'none' });
    expect(window.location.pathname).toBe('/dashboard');
    expect(outlined()).toBeNull();
    expect(tourContexts()).toEqual([]);
  });

  it('starts the tour once the person has turned guidance on, and reports a verified stop', async () => {
    await goLive();
    turnOn();
    const reply = await tool('start_tour', { tour: 'site_tour' });
    expect(reply).toMatchObject({ status: 'done', action: 'start_tour', verifiedBy: 'element-highlighted' });
    expect(reply['data']).toMatchObject({ tour: 'site_tour', stop: 'dashboard', position: 1, total: 8 });
    expect(page.querySelector('[data-myra-control="home.task-cards"]')).toHaveAttribute('data-myra-pointing');
    expect(progress()).toHaveTextContent('Tour stop 1 of 8: Welcome');
  });

  it('tells Myra the verified stop, with its approved narration, only after the app checked it', async () => {
    await goLive();
    turnOn();
    await tool('start_tour', { tour: 'site_tour' });
    const told = tourContexts();
    expect(told).toHaveLength(1);
    expect(told[0]).toContain('Tour stop 1 of 8 ("Welcome") is open and the app verified it');
    expect(told[0]).toContain(en.dashboardHome.reviewBody);
    expect(told[0]).toMatch(/Narrate only this stop/);
  });

  it('moves on with tour_next: the page changes, the stop is outlined, and Myra is told the new stop', async () => {
    await goLive();
    turnOn();
    await tool('start_tour', { tour: 'site_tour' });
    const reply = await tool('tour_next');
    expect(reply).toMatchObject({ status: 'done', action: 'tour_next' });
    expect(reply['data']).toMatchObject({ stop: 'document_review', position: 2 });
    expect(window.location.pathname).toBe('/dashboard/review');
    expect(page.querySelector('[data-myra-control="docs.tab.review"]')).toHaveAttribute('data-myra-pointing');
    expect(tourContexts().at(-1)).toContain('Tour stop 2 of 8 ("Document review")');
  });

  it('reads the tour state with tour_status', async () => {
    await goLive();
    turnOn();
    expect((await tool('tour_status'))['data']).toMatchObject({ phase: 'idle' });
    await tool('start_tour', { tour: 'site_tour' });
    await tool('tour_next');
    expect(await tool('tour_status')).toMatchObject({ status: 'done', verifiedBy: 'tour-state', data: { phase: 'running', stop: 'document_review', position: 2 } });
  });

  it('walks every section of the tour, each one verified, and finishes cleanly', async () => {
    await goLive();
    turnOn();
    const seen: string[] = [];
    let reply = await tool('start_tour', { tour: 'site_tour' });
    seen.push(String((reply['data'] as { stop: string }).stop));
    for (let index = 1; index < 8; index += 1) {
      reply = await tool('tour_next');
      expect(reply['status']).toBe('done');
      seen.push(String((reply['data'] as { stop: string }).stop));
    }
    expect(seen).toEqual(['dashboard', 'document_review', 'employment_notice', 'action_plan', 'legal_support', 'court_records', 'privacy', 'myra']);
    reply = await tool('tour_next');
    expect(reply).toMatchObject({ status: 'done', verifiedBy: 'tour-state' });
    expect(progress()).toHaveTextContent(en.tour.ended.completed);
    expect(outlined()).toBeNull();
    expect(tourContexts().at(-1)).toMatch(/tour is finished/i);
    expect((await tool('tour_next'))['status']).toBe('rejected');
  });

  it('stops the tour and tells Myra when a stop cannot be verified, never saying the stop happened', async () => {
    await goLive();
    turnOn();
    await tool('start_tour', { tour: 'site_tour' });
    refuse = 'document_review';
    const reply = await slowTool('tour_next');
    expect(reply).toMatchObject({ status: 'failed', verifiedBy: 'none' });
    expect(String(reply['detail'])).toMatch(/tour has stopped at stop 2 of 8/i);
    expect(progress()).toHaveTextContent(en.tour.ended.failed.replace('{stop}', '2'));
    expect(outlined()).toBeNull();
    expect(tourContexts().at(-1)).toMatch(/could not confirm it/i);
    expect(tourContexts().at(-1)).toMatch(/Do not say that stop or any later stop was shown/);
    expect((await tool('tour_next'))['status']).toBe('rejected');
  });

  it('refuses a tour that is not in the script', async () => {
    await goLive();
    turnOn();
    expect((await tool('start_tour', { tour: 'everything' }))['status']).toBe('rejected');
    expect(window.location.pathname).toBe('/dashboard');
  });

  it('never lets Myra turn guidance on to start a tour', async () => {
    await goLive();
    await tool('start_tour', { tour: 'guided_demo', granted: true, assist: 'on' });
    expect(toggle()).not.toBeChecked();
  });
});

describe('the person’s own tour controls', () => {
  it('Start tour begins the tour, and Next, Back, Pause and Stop all work, with Myra told each verified stop', async () => {
    await goLive();
    turnOn();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.tour.start }));
    });
    expect(progress()).toHaveTextContent('Tour stop 1 of 8');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.tour.next }));
    });
    expect(progress()).toHaveTextContent('Tour stop 2 of 8');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.tour.back }));
    });
    expect(progress()).toHaveTextContent('Tour stop 1 of 8');
    fireEvent.click(screen.getByRole('button', { name: en.tour.pause }));
    expect(progress()).toHaveTextContent('Paused');
    fireEvent.click(screen.getByRole('button', { name: en.tour.stop }));
    expect(progress()).toHaveTextContent(en.tour.ended.stopped);
    expect(tourContexts().filter((text) => /verified it/.test(text))).toHaveLength(3);
    expect(tourContexts().at(-1)).toMatch(/person stopped the tour/i);
  });

  it('Escape stops the tour and clears the outline', async () => {
    await goLive();
    turnOn();
    await tool('start_tour', { tour: 'site_tour' });
    await act(async () => {
      fireEvent.keyDown(document.body, { key: 'Escape' });
    });
    expect(progress()).toHaveTextContent(en.tour.ended.stopped);
    expect(outlined()).toBeNull();
    expect((await tool('tour_status'))['data']).toMatchObject({ phase: 'idle' });
  });

  it('the Guided demo button runs the demonstration sequence by itself, each stop verified and told to Myra', async () => {
    await goLive();
    turnOn();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.tour.demo }));
    });
    expect(progress()).toHaveTextContent('Tour stop 1 of 7: Myra');
    // The panel's own call limits (a minute of quiet, 2:30 in all) apply to the live demo too, so only
    // the first stops are run here; the whole sequence at its hints is covered in controller.test.ts.
    for (const wait of [20, 30]) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(wait * 1000);
      });
    }
    expect(progress()).toHaveTextContent('Tour stop 3 of 7: Document review');
    expect(window.location.pathname).toBe('/dashboard/review');
    expect(tourContexts().filter((text) => /verified it/.test(text))).toHaveLength(3);
  });

  it('turning the switch off ends the tour, clears the outline and tells Myra', async () => {
    await goLive();
    turnOn();
    await tool('start_tour', { tour: 'site_tour' });
    fireEvent.click(toggle());
    expect(outlined()).toBeNull();
    expect(tourContexts().at(-1)).toMatch(/turned guidance off, so the tour stopped/i);
    expect((await tool('tour_next'))['status']).toBe('rejected');
    expect(screen.queryByRole('button', { name: en.tour.next })).not.toBeInTheDocument();
  });

  it('shows the stop in Spanish, and tells Myra the language of its narration', async () => {
    await goLive();
    turnOn();
    act(() => setLanguage('es'));
    await tool('start_tour', { tour: 'site_tour' });
    expect(screen.getByText(es.dashboardHome.reviewBody)).toBeVisible();
    expect(tourContexts().at(-1)).toMatch(/Spanish text/);
    expect(tourContexts().at(-1)).toContain(es.dashboardHome.reviewBody);
  });
});

describe('the tour never outlives the session or the person’s safety', () => {
  it('stops when urgent words are typed, turns guidance off, and tells the provider nothing about it', async () => {
    await goLive();
    turnOn();
    await tool('start_tour', { tour: 'site_tour' });
    const before = tourContexts().length;
    const box = screen.getByLabelText(en.live.textLabel);
    await act(async () => {
      fireEvent.change(box, { target: { value: 'I want to kill myself' } });
      fireEvent.submit(box.closest('form')!);
    });
    expect(toggle()).not.toBeChecked();
    expect(outlined()).toBeNull();
    expect(sdk.client.muteInputAudio).toHaveBeenCalled();
    expect(tourContexts()).toHaveLength(before);
    expect(sdk.client.sendUserMessage).not.toHaveBeenCalled();
    expect(contexts()).not.toMatch(/kill myself/i);
    expect((await tool('tour_next'))['status']).toBe('rejected');
    expect(screen.queryByRole('button', { name: en.tour.next })).not.toBeInTheDocument();
  });

  it('stops when urgent words are spoken', async () => {
    await goLive();
    turnOn();
    await tool('start_tour', { tour: 'site_tour' });
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [{ id: 'u1', role: 'user', content: 'My husband hits me' }]);
    });
    expect(toggle()).not.toBeChecked();
    expect(outlined()).toBeNull();
    expect((await tool('tour_status'))['data']).toMatchObject({ phase: 'idle', ended: 'urgent' });
  });

  it('stops when the person ends the call, and a late tool call is ignored', async () => {
    await goLive();
    turnOn();
    await tool('start_tour', { tour: 'site_tour' });
    const late = sdk.client.tools.get('tour_next')! as Handler;
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.live.end }));
    });
    expect(outlined()).toBeNull();
    expect(await callWith(late, {})).toMatchObject({ status: 'rejected' });
  });

  it('is gone at the next call', async () => {
    await goLive();
    turnOn();
    await tool('start_tour', { tour: 'site_tour' });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.live.end }));
    });
    sdk.client.reset();
    fireEvent.click(screen.getByRole('checkbox', { name: /I agree to a live Anam avatar session/i }));
    fireEvent.click(screen.getByRole('button', { name: en.live.startNew }));
    await act(async () => {
      await Promise.resolve();
    });
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    });
    expect(toggle()).not.toBeChecked();
    expect(screen.queryByRole('group', { name: en.tour.controlsLabel })).not.toBeInTheDocument();
    expect((await tool('tour_status'))['data']).toMatchObject({ phase: 'idle', tour: null });
  });

  it('stops when the connection closes', async () => {
    await goLive();
    turnOn();
    await tool('start_tour', { tour: 'site_tour' });
    const late = sdk.client.tools.get('tour_status')! as Handler;
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_CLOSED);
    });
    expect(outlined()).toBeNull();
    expect(await callWith(late, {})).toMatchObject({ status: 'rejected' });
  });

  it('stops when the sign-in changes', async () => {
    await goLive();
    turnOn();
    await tool('start_tour', { tour: 'site_tour' });
    await act(async () => announceSessionChange());
    expect(outlined()).toBeNull();
    expect(screen.queryByRole('group', { name: en.tour.controlsLabel })).not.toBeInTheDocument();
  });

  it('stops when the panel goes away', async () => {
    const view = await goLive();
    turnOn();
    await tool('start_tour', { tour: 'site_tour' });
    view.unmount();
    expect(outlined()).toBeNull();
  });

  it('does not start a tour while a confirmation is waiting for the person', async () => {
    await goLive();
    turnOn();
    await tool('propose_review_correction', { field: 'court-name', text: 'Fictional County Court' });
    await tool('navigate_to_section', { section: 'privacy' }).catch(() => undefined);
    const reply = await tool('start_tour', { tour: 'site_tour' });
    expect(reply['status']).toBe('rejected');
    expect(window.location.pathname).toBe('/dashboard');
  });

  it('keeps the existing tools, and all the stage 1 tools, working', async () => {
    await goLive();
    turnOn();
    expect((await tool('get_page_state'))['status']).toBe('done');
    expect((await tool('highlight_control', { control: 'home.task-cards' }))['status']).toBe('done');
  });
});

describe('a tour and a waiting confirmation', () => {
  it('pauses the guided demo while a card waits, so the page does not move under it', async () => {
    await goLive();
    turnOn();
    await tool('start_tour', { tour: 'guided_demo' });
    expect(window.location.pathname).toBe('/dashboard');
    // A correction always asks first, guidance or not.
    await tool('propose_review_correction', { field: 'court-name', text: 'Fictional County Court' });
    expect(screen.getByRole('button', { name: en.live.actionConfirm })).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(40_000);
    });
    expect(window.location.pathname).toBe('/dashboard');
    expect(progress().textContent).toMatch(/^Paused/);
  });

  it('does not finish a stop that was still opening when a card appeared; Resume then shows it', async () => {
    await goLive();
    turnOn();
    await tool('start_tour', { tour: 'site_tour' });
    refuse = '*';
    let pending!: Promise<string>;
    await act(async () => {
      pending = sdk.client.tools.get('tour_next')!.onStart({ arguments: {} });
      await Promise.resolve();
    });
    expect(heldKey).not.toBeNull();
    await tool('propose_review_correction', { field: 'court-name', text: 'Fictional County Court' });
    const toldBefore = tourContexts().length;
    let reply: Record<string, unknown> = {};
    await act(async () => {
      showSection(heldKey!);
      await vi.advanceTimersByTimeAsync(2_000);
      reply = JSON.parse(await pending) as Record<string, unknown>;
    });
    expect(reply['status']).toBe('rejected');
    expect(outlined()).toBeNull();
    expect(tourContexts()).toHaveLength(toldBefore);
    expect(progress().textContent).toMatch(/^Paused/);

    refuse = null;
    fireEvent.click(screen.getByRole('button', { name: en.live.actionCancel }));
    fireEvent.click(screen.getByRole('button', { name: en.tour.resume }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    expect(outlined()).not.toBeNull();
  });
});
