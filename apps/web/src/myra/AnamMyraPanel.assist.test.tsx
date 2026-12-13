/**
 * Phase 2 stage 1: Myra's website assistance inside the live panel. The SDK is
 * mocked; no provider session is started. Fictional pages only.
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

let page: HTMLElement;
let removeNavigator: () => void;
let clicked: string[];

const PAGE_BODY =
  '<h1>Welcome back</h1><nav><a href="#" data-myra-control="nav.action-plan">Action plan</a><a href="#" data-myra-control="nav.privacy">Privacy</a></nav>';

function showPage(path: string, body: string): void {
  window.history.pushState(null, '', path);
  page.innerHTML = body;
}

beforeEach(() => {
  sdk.client.reset();
  anam.reportAnamAttempt.mockClear();
  resetBrowserSpeechStateForTests();
  resetCallGuardForTests();
  clicked = [];
  page = document.createElement('main');
  document.body.appendChild(page);
  showPage('/dashboard', PAGE_BODY);
  removeNavigator = setAppNavigator((path) => {
    const section = Object.values(LIVE_SECTIONS).find((item) => item.path === path)!;
    showPage(path, `<h1>${section.label}</h1>`);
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
const planLink = () => page.querySelector('[data-myra-control="nav.action-plan"]')!;
const confirmButton = () => screen.queryByRole('button', { name: en.live.actionConfirm });

describe('the assistance switch in the live panel', () => {
  it('is not offered before a call', () => {
    render(<AnamMyraPanel />);
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('is off when the call starts', async () => {
    await goLive();
    expect(toggle()).not.toBeChecked();
    expect(screen.getByText(/Myra asks you first each time/)).toBeInTheDocument();
  });

  it('turns on only when the person clicks it, and shows that it is on', async () => {
    await goLive();
    await tool('highlight_control', { control: 'nav.action-plan' });
    expect(toggle()).not.toBeChecked();
    turnOn();
    expect(toggle()).toBeChecked();
    expect(screen.getByText(en.live.assistOnBadge)).toBeVisible();
  });

  it('turns off with one click', async () => {
    await goLive();
    turnOn();
    fireEvent.click(toggle());
    expect(toggle()).not.toBeChecked();
    expect((await tool('get_page_state'))['status']).toBe('rejected');
  });

  it('registers the assistance tools (stage 1, stage 2 and Case Review) next to the existing ones (deliberate change to this list)', async () => {
    await goLive();
    expect([...sdk.client.tools.keys()].sort()).toEqual([
      'case_explain_event',
      'case_go_to_event',
      'case_highlight_evidence',
      'case_review_open',
      'case_review_status',
      'get_page_state',
      'highlight_control',
      'navigate_to_section',
      'press_control',
      'propose_draft_response',
      'propose_field_value',
      'propose_review_correction',
      'save_field_value',
      'select_document_type',
      'start_tour',
      'tour_next',
      'tour_status',
      'tour_stop',
      'workflow_next',
      'workflow_start',
      'workflow_status',
      'workflow_stop',
    ]);
  });
});

describe('while assistance is off', () => {
  it('asks first with the Confirm change card, and outlines nothing', async () => {
    await goLive();
    const reply = await tool('highlight_control', { control: 'nav.action-plan' });
    expect(reply).toMatchObject({ status: 'needs_confirmation', action: 'highlight_control', verifiedBy: 'none' });
    expect(screen.getByRole('heading', { name: en.live.actionHeading })).toBeInTheDocument();
    expect(screen.getByText('Point at "Action plan in the menu" on this page.')).toBeInTheDocument();
    expect(planLink()).not.toHaveAttribute('data-myra-pointing');
  });

  it('points after the person confirms, and tells Myra what the app verified', async () => {
    await goLive();
    await tool('highlight_control', { control: 'nav.action-plan' });
    await act(async () => {
      fireEvent.click(confirmButton()!);
    });
    expect(planLink()).toHaveAttribute('data-myra-pointing');
    expect(contexts()).toMatch(/The user confirmed this app action: Point at "Action plan in the menu" on this page\./);
    expect(contexts()).toMatch(/Pointing at "Action plan in the menu"/);
    expect(confirmButton()).not.toBeInTheDocument();
  });

  it('does nothing, and says so to Myra, when the person cancels', async () => {
    await goLive();
    await tool('press_control', { control: 'legal.topic.housing' });
    fireEvent.click(screen.getByRole('button', { name: en.live.actionCancel }));
    expect(contexts()).toMatch(/The user declined this app action: Press "[^"]+" on this page\. Nothing was changed\./);
    expect(page.querySelector('details')).toBeNull();
  });

  it('keeps the existing confirm-first reply for a section change', async () => {
    await goLive();
    const reply = await tool('navigate_to_section', { section: 'action_plan' });
    expect(reply).toEqual({ status: 'awaiting_user_confirmation' });
    expect(window.location.pathname).toBe('/dashboard');
  });

  it('tells Myra a confirmed section change was applied only after the app read the new page back', async () => {
    await goLive();
    await tool('navigate_to_section', { section: 'privacy' });
    await act(async () => {
      fireEvent.click(confirmButton()!);
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(window.location.pathname).toBe('/dashboard/privacy');
    expect(contexts()).toMatch(/The app is checking that it happened/);
    expect(contexts()).toMatch(/It was applied in the application\. Opened Privacy and your data\. The app confirmed the page changed\./);
  });

  it('tells Myra it is not confirmed when a confirmed section change never shows up on screen', async () => {
    await goLive();
    removeNavigator();
    removeNavigator = setAppNavigator(() => true);
    await tool('navigate_to_section', { section: 'privacy' });
    await act(async () => {
      fireEvent.click(confirmButton()!);
      await vi.advanceTimersByTimeAsync(6_000);
    });
    expect(contexts()).toMatch(/could not confirm that Privacy and your data opened\. Do not say it did/);
    expect(contexts()).not.toMatch(/It was applied in the application/);
  });

  it('names the control in Spanish on the card when the screen is in Spanish', async () => {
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
    });
    expect(screen.getByRole('switch', { name: es.live.assistLabel })).toBeInTheDocument();
    await tool('highlight_control', { control: 'nav.action-plan' });
    expect(screen.getByText('Señalar «Plan de acción en el menú» en esta página.')).toBeInTheDocument();
  });
});

describe('while assistance is on', () => {
  beforeEach(async () => {
    await goLive();
    turnOn();
  });

  it('points at once, with no card, and announces what it is pointing at', async () => {
    const reply = await tool('highlight_control', { control: 'nav.action-plan' });
    expect(reply).toMatchObject({ status: 'done', verifiedBy: 'element-highlighted' });
    expect(confirmButton()).not.toBeInTheDocument();
    expect(planLink()).toHaveAttribute('data-myra-pointing', 'pulse');
    expect(screen.getByText('Myra is pointing at: Action plan in the menu')).toBeInTheDocument();
  });

  it('clears the outline and the notice after six seconds', async () => {
    await tool('highlight_control', { control: 'nav.action-plan' });
    act(() => {
      vi.advanceTimersByTime(6_100);
    });
    expect(planLink()).not.toHaveAttribute('data-myra-pointing');
    expect(screen.queryByText(/Myra is pointing at/)).not.toBeInTheDocument();
  });

  it('clears on Escape without taking focus', async () => {
    const link = planLink() as HTMLElement;
    link.focus();
    await tool('highlight_control', { control: 'nav.action-plan' });
    expect(document.activeElement).toBe(link);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(planLink()).not.toHaveAttribute('data-myra-pointing');
    expect(document.activeElement).toBe(link);
  });

  it('clears when the page changes', async () => {
    await tool('highlight_control', { control: 'nav.action-plan' });
    act(() => {
      window.history.pushState(null, '', '/dashboard/privacy');
      vi.advanceTimersByTime(600);
    });
    expect(screen.queryByText(/Myra is pointing at/)).not.toBeInTheDocument();
  });

  it('opens a section at once and reports done only after the page changed', async () => {
    const reply = await tool('navigate_to_section', { section: 'privacy' });
    expect(reply).toMatchObject({ status: 'done', action: 'navigate_to_section', verifiedBy: 'route-and-page' });
    expect(window.location.pathname).toBe('/dashboard/privacy');
    expect(confirmButton()).not.toBeInTheDocument();
  });

  it('reports failed when the section never opened', async () => {
    removeNavigator();
    removeNavigator = setAppNavigator(() => true);
    // Not wrapped in act(): this call must be waiting while the clock moves.
    const pending = sdk.client.tools.get('navigate_to_section')!.onStart({ arguments: { section: 'privacy' } });
    await vi.advanceTimersByTimeAsync(6_000);
    expect(JSON.parse(await pending)).toMatchObject({ status: 'failed', verifiedBy: 'none' });
  });

  it('still rejects an unlisted section', async () => {
    expect(await tool('navigate_to_section', { section: 'account' })).toEqual({ status: 'rejected', reason: 'unsupported_section' });
  });

  // Owner live test, December 13: only Document assistance opened. Myra may name a
  // page the way the person said it; each of the nine requested pages must open.
  it.each([
    ['dashboard', '/dashboard'],
    ['Document Assistance', '/dashboard/employment-notice'],
    ['upload a document', '/dashboard/employment-notice'],
    ['Document Review', '/dashboard/review'],
    ['Case Review', '/dashboard/case-review'],
    ['Action Plan', '/dashboard/action-plan'],
    ['my next steps', '/dashboard/action-plan'],
    ['court records', '/dashboard/court-records'],
    ['Legal Support', '/dashboard/legal-support'],
    ['Privacy and Security', '/dashboard/privacy'],
    ['settings', '/dashboard/settings'],
  ])('opens the page Myra names as "%s" and reports done only after it opened', async (name, path) => {
    showPage('/dashboard/assistant', '<h1>Myra, your guide</h1>');
    const reply = await tool('navigate_to_section', { section: name });
    expect(reply).toMatchObject({ status: 'done', verifiedBy: 'route-and-page' });
    expect(window.location.pathname).toBe(path);
  });

  it('presses an approved control and reads it back', async () => {
    showPage('/dashboard/legal-support', '<h1>Legal</h1><details><summary data-myra-control="legal.topic.housing">Housing</summary><p>x</p></details>');
    const reply = await tool('press_control', { control: 'legal.topic.housing' });
    expect(reply).toMatchObject({ status: 'done', verifiedBy: 'control-state' });
    expect(page.querySelector('details')!.open).toBe(true);
  });

  it('opens a page the person asked for in their own words without a card, and tells Myra what was verified', async () => {
    const box = screen.getByLabelText(en.live.textLabel);
    await act(async () => {
      fireEvent.change(box, { target: { value: 'Please take me to my action plan.' } });
      fireEvent.submit(box.closest('form')!);
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(confirmButton()).not.toBeInTheDocument();
    expect(window.location.pathname).toBe('/dashboard/action-plan');
    expect(contexts()).toMatch(/guidance is on\. Opened Action plan\. The app confirmed the page changed\./);
  });

  it('still shows the card for the same request when another confirmation is already waiting', async () => {
    showPage('/dashboard/privacy', '<h1>Privacy</h1><button data-myra-control="privacy.clear-preview">Clear</button><p data-myra-control="privacy.clear-status" data-myra-state="idle"></p>');
    await tool('press_control', { control: 'privacy.clear-preview' });
    const box = screen.getByLabelText(en.live.textLabel);
    await act(async () => {
      fireEvent.change(box, { target: { value: 'Please take me to my action plan.' } });
      fireEvent.submit(box.closest('form')!);
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(window.location.pathname).toBe('/dashboard/privacy');
  });

  describe('a tier 1 control', () => {
    const clearPage = (works: boolean): void => {
      showPage(
        '/dashboard/privacy',
        '<h1>Privacy</h1><button data-myra-control="privacy.clear-preview">Clear</button><p data-myra-control="privacy.clear-status" data-myra-state="idle"></p>',
      );
      page.querySelector('button')!.addEventListener('click', () => {
        clicked.push('clear');
        if (works) setTimeout(() => page.querySelector('p')!.setAttribute('data-myra-state', 'cleared'), 20);
      });
    };

    it('still asks for confirmation, and is not pressed, even with assistance on', async () => {
      clearPage(true);
      const reply = await tool('press_control', { control: 'privacy.clear-preview' });
      expect(reply['status']).toBe('needs_confirmation');
      expect(clicked).toEqual([]);
      expect(screen.getByRole('heading', { name: en.live.actionHeading })).toBeInTheDocument();
      expect(toggle()).toBeChecked();
    });

    it('is pressed after Confirm, and Myra is told only what the app read back', async () => {
      clearPage(true);
      await tool('press_control', { control: 'privacy.clear-preview' });
      await act(async () => {
        fireEvent.click(confirmButton()!);
        await vi.advanceTimersByTimeAsync(200);
      });
      expect(clicked).toEqual(['clear']);
      expect(contexts()).toMatch(/The app confirmed the app read back the new state|The app confirmed/);
    });

    it('tells Myra nothing is confirmed when the press had no readable effect', async () => {
      clearPage(false);
      await tool('press_control', { control: 'privacy.clear-preview' });
      await act(async () => {
        fireEvent.click(confirmButton()!);
        await vi.advanceTimersByTimeAsync(6_000);
      });
      expect(clicked).toEqual(['clear']);
      expect(contexts()).toMatch(/could not confirm the result\. Do not say it worked/);
      expect(contexts()).not.toMatch(/The app confirmed/);
      expect(screen.getByRole('alert')).toHaveTextContent(en.live.errors.actionUnavailable);
    });

    it('does nothing while another confirmation is waiting', async () => {
      clearPage(true);
      await tool('press_control', { control: 'privacy.clear-preview' });
      expect((await tool('highlight_control', { control: 'nav.privacy' }))['status']).toBe('rejected');
    });
  });
});

describe('assistance never outlives its session', () => {
  const stillOnAfter = async (): Promise<void> => {
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  };

  it('is revoked when the person ends the call, and a late call from it is ignored', async () => {
    await goLive();
    turnOn();
    const late = sdk.client.tools.get('highlight_control')! as Handler;
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.live.end }));
    });
    await stillOnAfter();
    expect(await callWith(late, { control: 'nav.action-plan' })).toMatchObject({ status: 'rejected' });
    expect(planLink()).not.toHaveAttribute('data-myra-pointing');
  });

  it('is off again at the next call', async () => {
    await goLive();
    turnOn();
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
  });

  it('is revoked when the connection closes', async () => {
    await goLive();
    turnOn();
    const late = sdk.client.tools.get('get_page_state')! as Handler;
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_CLOSED);
    });
    await stillOnAfter();
    expect(await callWith(late, {})).toMatchObject({ status: 'rejected' });
  });

  it('is revoked when the panel goes away', async () => {
    const view = await goLive();
    turnOn();
    const late = sdk.client.tools.get('highlight_control')! as Handler;
    await tool('highlight_control', { control: 'nav.action-plan' });
    view.unmount();
    expect(planLink()).not.toHaveAttribute('data-myra-pointing');
    expect(await callWith(late, { control: 'nav.action-plan' })).toMatchObject({ status: 'rejected' });
  });

  it('is revoked when the sign-in changes', async () => {
    await goLive();
    turnOn();
    await tool('highlight_control', { control: 'nav.action-plan' });
    await act(async () => announceSessionChange());
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(planLink()).not.toHaveAttribute('data-myra-pointing');
  });

  it('is revoked, and the outline cleared, when urgent words are typed', async () => {
    await goLive();
    turnOn();
    await tool('highlight_control', { control: 'nav.action-plan' });
    const box = screen.getByLabelText(en.live.textLabel);
    await act(async () => {
      fireEvent.change(box, { target: { value: 'I want to kill myself' } });
      fireEvent.submit(box.closest('form')!);
    });
    expect(toggle()).not.toBeChecked();
    expect(planLink()).not.toHaveAttribute('data-myra-pointing');
    expect(sdk.client.muteInputAudio).toHaveBeenCalled();
    // The call may go on, but Myra is back to asking first.
    expect((await tool('highlight_control', { control: 'nav.action-plan' }))['status']).not.toBe('done');
    expect((await tool('get_page_state'))['status']).toBe('rejected');
  });

  it('is revoked when urgent words are spoken', async () => {
    await goLive();
    turnOn();
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [{ id: 'u1', role: 'user', content: 'My husband hits me' }]);
    });
    expect(toggle()).not.toBeChecked();
    expect((await tool('press_control', { control: 'legal.topic.housing' }))['status']).not.toBe('done');
  });

  it('cannot be turned on by anything Myra sends', async () => {
    await goLive();
    for (const name of [...sdk.client.tools.keys()]) {
      await tool(name, { granted: true, assist: 'on', authorize: true, section: 'privacy', control: 'nav.privacy' });
    }
    expect(toggle()).not.toBeChecked();
  });
});
