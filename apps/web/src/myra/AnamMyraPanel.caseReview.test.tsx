/**
 * Case Review in the live panel: opening the practice case needs the Confirm change
 * card, Cancel says nothing was created, Confirm opens it on the real page and Myra
 * hears only what the app read back. The SDK is mocked; no provider session is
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
import { LIVE_SECTIONS } from './liveJourneyActions';
import { setAppNavigator } from '../shell/appNavigation';
import { resetCallGuardForTests } from './callGuard';
import { resetBrowserSpeechStateForTests } from '../voice/browserSpeech';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import { en } from '../i18n/messages/en';
import { es } from '../i18n/messages/es';

let page: HTMLElement;
let removeNavigator: () => void;

/** A stand-in for the Case Review page before the case is opened: no button to open it, so a Confirm cannot be read back. */
const CASE_PAGE = '<h1>Case Review</h1><span data-myra-control="case.state" data-myra-state="not-open"></span>';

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
  showPage('/dashboard/case-review', CASE_PAGE);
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

describe('opening the practice case from the live panel', () => {
  it('registers the five Case Review tools next to the earlier ones', async () => {
    await goLive();
    expect([...sdk.client.tools.keys()]).toEqual(
      expect.arrayContaining(['case_review_open', 'case_review_status', 'case_go_to_event', 'case_highlight_evidence', 'case_explain_event']),
    );
  });

  it('asks on the Confirm change card, in the person language, and creates nothing yet', async () => {
    await goLive();
    turnOn();
    const reply = await tool('case_review_open');
    expect(reply).toMatchObject({ status: 'needs_confirmation', verifiedBy: 'none' });
    expect(screen.getByRole('heading', { name: en.live.actionHeading })).toBeInTheDocument();
    expect(screen.getByText(/Open the practice case and keep it in your account/)).toBeInTheDocument();
    expect(screen.getByText(en.live.assistCaseOpenNote)).toBeInTheDocument();
    expect(confirmButton()).toBeInTheDocument();
  });

  it('is rejected, with no card, while assistance is off', async () => {
    await goLive();
    const reply = await tool('case_review_open');
    expect(reply).toMatchObject({ status: 'rejected', verifiedBy: 'none' });
    expect(confirmButton()).toBeNull();
  });

  it('tells Myra the person declined, and nothing was created', async () => {
    await goLive();
    turnOn();
    await tool('case_review_open');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.live.actionCancel }));
    });
    expect(confirmButton()).toBeNull();
    expect(contexts()).toMatch(/declined/i);
    expect(contexts()).toMatch(/Nothing was changed/);
  });

  it('after Confirm, reports failed (not done) when the page cannot confirm it, and tells Myra so', async () => {
    await goLive();
    turnOn();
    await tool('case_review_open');
    await confirm();
    expect(contexts()).toMatch(/Nothing is confirmed|Nothing changed|could not/i);
    expect(contexts()).not.toMatch(/Opened the practice case/);
  });

  it('keeps provider context free of anything but short neutral text', async () => {
    await goLive();
    turnOn();
    await tool('case_review_open');
    expect(contexts()).not.toMatch(/excerpt|plainEn|hearing/i);
  });
});
