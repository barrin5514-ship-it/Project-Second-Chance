/**
 * FW-1 (owner directive 2026-12-13): a compact FaceTime-style floating call
 * window. These are behaviour tests: the SDK and microphone are local doubles,
 * no provider is contacted, and nothing here opens a real session.
 *
 * Layout numbers (16 px corner, 320/480 px width, the 32 px header, the video's
 * own ratio and the 48 px control bar) are checked in the browser suite where a
 * real layout exists. The structural and stylesheet checks here keep the two
 * layouts on the same call frame.
 */
import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => {
  const listeners = new Map<string, ((arg?: unknown) => void)[]>();
  const tools = new Map<string, { onStart: (payload: { arguments: Record<string, unknown> }) => Promise<string> }>();
  const client = {
    addListener: vi.fn((event: string, callback: (arg?: unknown) => void) => {
      listeners.set(event, [...(listeners.get(event) ?? []), callback]);
    }),
    removeListener: vi.fn(),
    streamToVideoElement: vi.fn(async (): Promise<void> => undefined),
    stopStreaming: vi.fn((): Promise<void> => Promise.resolve()),
    sendUserMessage: vi.fn(),
    addContext: vi.fn(),
    talk: vi.fn(async (): Promise<void> => undefined),
    registerToolCallHandler: vi.fn(
      (name: string, handler: { onStart: (payload: { arguments: Record<string, unknown> }) => Promise<string> }) => {
        tools.set(name, handler);
        return () => tools.delete(name);
      },
    ),
    muteInputAudio: vi.fn(() => ({ isMuted: true })),
    unmuteInputAudio: vi.fn(() => ({ isMuted: false })),
    emit(event: string, arg?: unknown) {
      for (const callback of listeners.get(event) ?? []) callback(arg);
    },
    async tool(name: string, args: Record<string, unknown>): Promise<string> {
      return tools.get(name)?.onStart({ arguments: args }) ?? '';
    },
    reset() {
      listeners.clear();
      tools.clear();
      client.stopStreaming.mockClear();
      client.streamToVideoElement.mockClear();
      client.sendUserMessage.mockClear();
      client.addContext.mockClear();
      client.talk.mockClear();
      client.registerToolCallHandler.mockClear();
      client.muteInputAudio.mockClear();
      client.unmuteInputAudio.mockClear();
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
  requestAnamToken: vi.fn(async () => ({ token: 'st_' + 'a'.repeat(40), attemptId: 'att_fw1', csrf: 'csrf_fw1' })),
  reportAnamAttempt: vi.fn(async () => true),
}));

vi.mock('@anam-ai/js-sdk', () => ({ createClient: sdk.createClient, AnamEvent: sdk.AnamEvent }));
vi.mock('./anamClient', () => anam);

import MyraCompanionHost from './MyraCompanionHost';
import { resetBrowserSpeechStateForTests } from '../voice/browserSpeech';
import { en } from '../i18n/messages/en';

const CONSENT = /I agree to a live video call/i;

function host(): HTMLElement {
  const element = document.querySelector<HTMLElement>('[data-myra-companion]');
  if (element === null) throw new Error('companion host missing');
  return element;
}

async function goLive(options: { docked?: boolean } = {}): Promise<{
  user: ReturnType<typeof userEvent.setup>;
  video: HTMLVideoElement;
}> {
  const user = userEvent.setup();
  let slot: HTMLElement | null = null;
  if (options.docked === true) {
    slot = document.createElement('div');
    slot.className = 'dash-companion-slot';
    document.body.appendChild(slot);
  }
  render(<MyraCompanionHost dockSlot={slot} />);
  if (slot === null) await user.click(screen.getByRole('button', { name: 'Ask Myra' }));
  // W11/W12: the first press reveals consent in place; the second connects.
  await user.click(screen.getByRole('button', { name: 'Start conversation' }));
  await user.click(screen.getByRole('checkbox', { name: CONSENT }));
  await user.click(screen.getByRole('button', { name: 'Start conversation' }));
  await waitFor(() => expect(sdk.createClient).toHaveBeenCalledTimes(1));
  await act(async () => {
    sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    sdk.client.emit(sdk.AnamEvent.SESSION_READY);
  });
  await waitFor(() => expect(host()).toHaveAttribute('data-live', 'true'));
  const video = host().querySelector('video');
  if (video === null) throw new Error('video missing');
  return { user, video };
}

function rows(): number {
  return host().querySelectorAll('.myra-call-stage, .myra-call-controls').length;
}

/**
 * jsdom's stylesheet parser cannot read the file's CSS nesting, and it applies
 * rules in source order rather than by specificity. Only the top-level rules are
 * installed, which is enough to observe that the call-mode rules are last and
 * therefore win over the dashboard/pre-call layout rules in a real browser too.
 */
function installCallCss(): void {
  const source = readFileSync('apps/web/src/myra/myraCompanion.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules: string[] = [];
  let index = 0;
  while (index < source.length) {
    const open = source.indexOf('{', index);
    if (open < 0) break;
    const selector = source.slice(index, open).trim();
    let depth = 1;
    let cursor = open + 1;
    while (cursor < source.length && depth > 0) {
      if (source[cursor] === '{') depth += 1;
      else if (source[cursor] === '}') depth -= 1;
      cursor += 1;
    }
    const body = source.slice(open + 1, cursor - 1);
    index = cursor;
    // At-rules, nested rules and :has() cannot be modelled by jsdom.
    if (selector.startsWith('@') || selector.includes(':has(') || body.includes('&')) continue;
    rules.push(`${selector} {${body}}`);
  }
  const style = document.createElement('style');
  style.dataset.fw1bCss = '';
  style.textContent = rules.join('\n');
  document.head.appendChild(style);
}

function callFrame(): {
  shell: HTMLElement;
  header: HTMLElement;
  body: HTMLElement;
  stage: HTMLElement;
  controls: HTMLElement;
} {
  const shell = host();
  const header = shell.querySelector<HTMLElement>('.myra-call-header');
  const body = shell.querySelector<HTMLElement>('.myra-companion-body');
  const stage = shell.querySelector<HTMLElement>('.myra-call-stage');
  const controls = shell.querySelector<HTMLElement>('.myra-call-controls');
  if (header === null || body === null || stage === null || controls === null) {
    throw new Error('call frame is incomplete');
  }
  return { shell, header, body, stage, controls };
}

function frameStyle(): Record<string, string> {
  const { shell, header, body, stage, controls } = callFrame();
  const windowStyle = getComputedStyle(shell);
  const headerStyle = getComputedStyle(header);
  const bodyStyle = getComputedStyle(body);
  const stageStyle = getComputedStyle(stage);
  const controlsStyle = getComputedStyle(controls);
  return {
    windowClasses: shell.className,
    headerClasses: header.className,
    stageClasses: stage.className,
    controlsClasses: controls.className,
    display: windowStyle.display,
    flexDirection: windowStyle.flexDirection,
    width: windowStyle.width,
    headerPosition: headerStyle.position,
    headerDirection: headerStyle.flexDirection,
    headerWidth: headerStyle.width,
    headerHeight: headerStyle.height,
    headerPaddingTop: headerStyle.paddingTop,
    bodyMinHeight: bodyStyle.minHeight,
    stageHeight: stageStyle.height,
    stageAspectRatio: stageStyle.aspectRatio.replace(/\s+/g, ' '),
    controlsHeight: controlsStyle.height,
  };
}

const LAYOUTS = [
  ['dashboard', true],
  ['another page', false],
] as const;

beforeEach(() => {
  sdk.client.reset();
  sdk.createClient.mockClear();
  anam.requestAnamToken.mockClear();
  anam.reportAnamAttempt.mockClear();
  resetBrowserSpeechStateForTests();
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/legal');
});

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  document.querySelectorAll('style[data-fw1b-css]').forEach((style) => style.remove());
});

describe('FW-1b one call window on every page', () => {
  // Owner clarification 2026-12-14: on the dashboard the call stays in the
  // welcome area while it is on screen. These checks are about the floating
  // window, so the dashboard's welcome area is reported as scrolled away.
  const realObserver = (window as unknown as { IntersectionObserver?: unknown }).IntersectionObserver;
  beforeEach(() => {
    (window as unknown as { IntersectionObserver: unknown }).IntersectionObserver = class {
      private readonly callback: (entries: { isIntersecting: boolean; intersectionRatio: number; target: Element }[]) => void;
      constructor(callback: (entries: { isIntersecting: boolean; intersectionRatio: number; target: Element }[]) => void) {
        this.callback = callback;
      }
      observe(target: Element) {
        this.callback([{ isIntersecting: false, intersectionRatio: 0, target }]);
      }
      unobserve() {}
      disconnect() {}
    };
  });
  afterEach(() => {
    (window as unknown as { IntersectionObserver?: unknown }).IntersectionObserver = realObserver;
  });

  it.each(LAYOUTS)('renders the call header inside the window on the %s', async (_name, docked) => {
    await goLive({ docked });
    const { shell, header } = callFrame();
    expect(header.parentElement).toBe(shell);
    expect(shell.firstElementChild).toBe(header);
    // The call header is not the pre-call companion bar: its docked/tile rules
    // must not be able to move it outside the window.
    expect(header.classList.contains('myra-companion-bar')).toBe(false);

    installCallCss();
    const style = getComputedStyle(header);
    // A top bar in the window's own flex column, not a grid cell or overlay.
    expect(style.position).not.toBe('absolute');
    expect(style.flexDirection).toBe('row');
    expect(style.width).toBe('100%');
    expect(style.paddingTop).toBe('0px');
    expect(within(header).getByText('Myra · Live')).toBeInTheDocument();
    expect(within(header).getByRole('button', { name: 'Minimise Myra' })).toBeInTheDocument();
    expect(within(header).getByRole('button', { name: 'Expand' })).toBeInTheDocument();
  });

  it.each(LAYOUTS)('draws only the header, the video and the control bar on the %s', async (_name, docked) => {
    await goLive({ docked });
    const { shell, stage, controls } = callFrame();
    expect(rows()).toBe(2);
    expect(shell.querySelector('.anam-live-gate')).toBeNull();
    expect(shell.querySelector('.anam-live-controls')).toBeNull();
    expect(shell.querySelector('.myra-call-pill-meta')).toBeNull();

    installCallCss();
    const frame = frameStyle();
    expect(frame.display).toBe('flex');
    expect(frame.flexDirection).toBe('column');
    expect(['0', '0px']).toContain(frame.bodyMinHeight);
    // The video owns the window width at its own ratio, with the control bar next.
    expect(frame.stageHeight).toBe('auto');
    expect(frame.stageAspectRatio).toBe('3 / 2');
    expect(frame.controlsHeight).toBe('48px');
    // Control bar directly under the video; only the visually hidden live
    // status line may sit between them.
    const between: Element[] = [];
    let sibling = stage.nextElementSibling;
    while (sibling !== null && sibling !== controls) {
      between.push(sibling);
      sibling = sibling.nextElementSibling;
    }
    expect(sibling).toBe(controls);
    expect(between.every((element) => element.classList.contains('visually-hidden'))).toBe(true);
    for (const extra of shell.querySelectorAll<HTMLElement>('.myra-companion-extra')) {
      expect(getComputedStyle(extra).display).toBe('none');
    }
  });

  it('uses the same window classes and sizes on the dashboard and another page', async () => {
    await goLive();
    installCallCss();
    const page = frameStyle();

    cleanup();
    document.body.innerHTML = '';
    sdk.client.reset();
    sdk.createClient.mockClear();

    await goLive({ docked: true });
    installCallCss();
    const dashboard = frameStyle();

    expect(dashboard.windowClasses).toBe(page.windowClasses);
    expect(dashboard.headerClasses).toBe(page.headerClasses);
    expect(dashboard.stageClasses).toBe(page.stageClasses);
    expect(dashboard.controlsClasses).toBe(page.controlsClasses);
    expect(dashboard.width).toBe(page.width);
    expect(dashboard.width).toBe('320px');
    expect(dashboard.headerHeight).toBe(page.headerHeight);
    expect(dashboard.stageAspectRatio).toBe(page.stageAspectRatio);
    expect(dashboard.controlsHeight).toBe(page.controlsHeight);
  });
});

describe('FW-1 compact call window', () => {
  // Owner directive 2026-12-14: tidy the area above the floating window. The
  // tour menu and call notices share one stack, so they never overlap each
  // other, and it is kept below the page's top bar (Urgent help, Leave quickly).
  it('stacks the open tour menu and the call notices above the window without overlap', async () => {
    const { user } = await goLive();
    await user.click(screen.getByRole('button', { name: /^Tour/ }));

    const above = host().querySelector('.myra-call-above');
    expect(above).not.toBeNull();
    const menu = within(above as HTMLElement).getByRole('region', { name: 'Tour and guidance' });
    const notices = (above as HTMLElement).querySelector('.myra-call-notices');
    expect(notices).not.toBeNull();
    // Notices sit nearest the window; the menu above them.
    expect(menu.compareDocumentPosition(notices!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(host().style.getPropertyValue('--myra-above-room')).toMatch(/^\d+px$/);
  });

  it('shows exactly the header, the video and one control bar in compact live mode', async () => {
    await goLive();
    const shell = host();

    expect(shell.querySelectorAll('.myra-call-header')).toHaveLength(1);
    expect(shell.querySelectorAll('.myra-call-stage')).toHaveLength(1);
    expect(shell.querySelectorAll('.myra-call-controls')).toHaveLength(1);
    expect(rows()).toBe(2);

    const bar = shell.querySelector('.myra-call-controls') as HTMLElement;
    expect(within(bar).getByRole('button', { name: 'Microphone on' })).toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: 'End call' })).toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: /^Tour/ })).toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: 'Conversation' })).toBeInTheDocument();
  });

  it('keeps the same window rows when ten captions arrive', async () => {
    await goLive();
    const before = rows();
    await act(async () => {
      sdk.client.emit(
        sdk.AnamEvent.MESSAGE_HISTORY_UPDATED,
        Array.from({ length: 10 }, (_, index) => ({
          id: `caption-${index}`,
          role: 'persona',
          content: `Caption number ${index + 1}`,
        })),
      );
    });

    expect(rows()).toBe(before);
    expect(screen.getByText('Caption number 10')).toBeInTheDocument();
    expect(host().querySelectorAll('.myra-call-stage .anam-live-captions p')).toHaveLength(10);
  });

  it('opens the conversation and the Tour as popovers without adding window rows', async () => {
    const { user } = await goLive();
    const before = rows();

    await user.click(screen.getByRole('button', { name: 'Conversation' }));
    expect(host().querySelector('[data-myra-popover="conversation"]')).not.toBeNull();
    expect(rows()).toBe(before);

    await user.click(screen.getByRole('button', { name: /^Tour/ }));
    expect(host().querySelector('[data-myra-popover="tour"]')).not.toBeNull();
    expect(rows()).toBe(before);
  });

  it('keeps the guidance switch as the same consent control, off by default', async () => {
    const { user } = await goLive();
    await user.click(screen.getByRole('button', { name: /^Tour/ }));
    const guide = screen.getByRole('switch', { name: 'Let Myra guide me around the site' });
    expect(guide).not.toBeChecked();

    await user.click(guide);
    expect(guide).toBeChecked();
    expect(screen.getByText('Guidance on')).toBeInTheDocument();

    await user.click(guide);
    expect(guide).not.toBeChecked();
  });

  it('moves focus into a confirmation popover, and Confirm and Cancel both close it', async () => {
    const { user } = await goLive();

    await act(async () => {
      await sdk.client.tool('navigate_to_section', { section: 'legal_support' });
    });
    const first = host().querySelector('[data-myra-popover="confirm"]');
    expect(first).not.toBeNull();
    expect(first!.contains(document.activeElement)).toBe(true);
    await user.click(within(first as HTMLElement).getByRole('button', { name: 'Cancel' }));
    expect(host().querySelector('[data-myra-popover="confirm"]')).toBeNull();

    await act(async () => {
      await sdk.client.tool('navigate_to_section', { section: 'legal_support' });
    });
    const second = host().querySelector('[data-myra-popover="confirm"]');
    expect(second).not.toBeNull();
    await user.click(within(second as HTMLElement).getByRole('button', { name: 'Confirm change' }));
    expect(host().querySelector('[data-myra-popover="confirm"]')).toBeNull();
  });

  it('minimises to a pill without remounting the video or stopping the call', async () => {
    const { user, video } = await goLive();
    await user.click(screen.getByRole('button', { name: 'Minimise Myra' }));

    expect(host()).toHaveAttribute('data-call-state', 'pill');
    expect(host().querySelector('video')).toBe(video);
    expect(sdk.client.stopStreaming).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Restore' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Restore' }));
    expect(host()).toHaveAttribute('data-call-state', 'compact');
  });

  it('expands to the larger window and back again', async () => {
    const { user } = await goLive();
    expect(host()).toHaveAttribute('data-call-state', 'compact');

    await user.click(screen.getByRole('button', { name: 'Expand' }));
    expect(host()).toHaveAttribute('data-call-state', 'expanded');
    expect(host().querySelector('[data-myra-popover="conversation"]')).not.toBeNull();

    await user.click(screen.getByRole('button', { name: 'Collapse' }));
    expect(host()).toHaveAttribute('data-call-state', 'compact');
  });

  it('cycles the corners from the Tour menu and remembers the choice for the session', async () => {
    const { user } = await goLive();
    await user.click(screen.getByRole('button', { name: /^Tour/ }));
    const move = screen.getByRole('button', { name: /^Move/ });

    expect(host()).toHaveAttribute('data-corner', 'bottom-right');
    await user.click(move);
    expect(host()).toHaveAttribute('data-corner', 'bottom-left');
    await user.click(move);
    expect(host()).toHaveAttribute('data-corner', 'top-left');
    await user.click(move);
    expect(host()).toHaveAttribute('data-corner', 'top-right');
    expect(window.sessionStorage.getItem('psc.myra.callCorner')).toBe('top-right');

    document.body.innerHTML = '';
    render(<MyraCompanionHost />);
    expect(host()).toHaveAttribute('data-corner', 'top-right');
  });

  it('closes the popovers with Escape before minimising the call', async () => {
    const { user } = await goLive();
    await user.click(screen.getByRole('button', { name: 'Conversation' }));
    expect(host().querySelector('[data-myra-popover="conversation"]')).not.toBeNull();

    fireEvent.keyDown(host(), { key: 'Escape' });
    expect(host().querySelector('[data-myra-popover="conversation"]')).toBeNull();
    expect(host()).toHaveAttribute('data-call-state', 'compact');
  });
});

describe('dashboard welcome panel around a call (owner live test 2026-12-14)', () => {
  it('restores the welcome panel exactly after End', async () => {
    // Owner clarification 2026-12-14 superseded the earlier "collapse the slot
    // during a call" correction: Myra now stays in the welcome area while it is
    // visible (see the in-place tests below).
    const { user } = await goLive({ docked: true });

    await user.click(screen.getByRole('button', { name: 'End call' }));
    await waitFor(() => expect(host()).not.toHaveAttribute('data-live'));
    // The approved welcome panel comes back as it was, not an enlarged aftermath.
    expect(host()).toHaveAttribute('data-state', 'minimised');
    expect(screen.getByRole('heading', { name: 'Hi, I’m Myra.' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start conversation' })).toBeInTheDocument();
    expect(host().querySelector('.myra-precall')).not.toBeNull();
    expect(host().querySelector('.anam-live-stage:not(.myra-precall-video-anchor)')).toBeNull();
    expect(screen.queryByRole('button', { name: /Start a new live session/ })).not.toBeInTheDocument();
    // Exactly as approved: consent waits again for the first press.
    expect(screen.queryByRole('checkbox', { name: CONSENT })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Type instead' })).toBeInTheDocument();
  });

  it('says once why the call ended when Anam closed it, inside the restored welcome panel', async () => {
    await goLive({ docked: true });
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_CLOSED, 'SERVER_CLOSED_CONNECTION');
    });
    await waitFor(() => expect(host()).not.toHaveAttribute('data-live'));
    expect(host().querySelector('.myra-precall')).not.toBeNull();
    expect(screen.getAllByText('The live call ended. You can start a new one or type instead.')).toHaveLength(1);
  });
});

describe('after a call ends away from the dashboard (owner test 2026-12-14, tour ending)', () => {
  it('returns her to the original tile, with no call window and a note that the text guide remains', async () => {
    const { user } = await goLive();
    await user.click(screen.getByRole('button', { name: 'End call' }));
    await waitFor(() => expect(host()).not.toHaveAttribute('data-live'));
    expect(host()).toHaveAttribute('data-state', 'minimised');
    expect(host()).not.toHaveAttribute('data-call-state');
    expect(host().querySelector('.myra-call-controls')).toBeNull();
    expect(screen.getByRole('button', { name: 'Ask Myra' })).toBeInTheDocument();
    expect(host().querySelector('.myra-companion-ended-note')).toHaveTextContent(
      'The text guide below remains available.',
    );
  });

  it('opens the full panel with the urgent help links after an urgent ending on the dashboard too', async () => {
    // Codex verification of e22fd81, finding 4: on the dashboard an urgent
    // ending stayed minimised.
    const { user } = await goLive({ docked: true });
    const box = screen.getByLabelText(en.live.textLabel);
    await act(async () => {
      fireEvent.change(box, { target: { value: 'I am in danger and need help with housing' } });
      fireEvent.submit(box.closest('form')!);
    });
    const end = screen.queryByRole('button', { name: 'End call' });
    if (end !== null) await user.click(end);
    await waitFor(() => expect(host()).not.toHaveAttribute('data-live'));

    expect(host()).toHaveAttribute('data-state', 'expanded');
    expect(screen.getByRole('heading', { name: 'Georgia Courts: landlord and tenant' })).toBeVisible();
    expect(screen.getByText(en.live.endedTyped)).toBeVisible();
  });

  it('keeps the welcome card at its approved height when the ending message is long', () => {
    const css = readFileSync('apps/web/src/myra/myraCompanion.css', 'utf8');
    expect(css).toMatch(/\.myra-precall-ended\s*\{[^}]*margin:\s*0;[^}]*font-size:\s*0\.76rem/);
  });

  it('keeps the same video element attached when the written guide opens after an unconfirmed stop', async () => {
    const { user } = await goLive();
    const video = host().querySelector('video');
    if (video === null) throw new Error('video missing');
    sdk.client.stopStreaming.mockRejectedValueOnce(new Error('stop failed'));
    await user.click(screen.getByRole('button', { name: 'End call' }));
    const alert = await within(host()).findByRole('alert');
    expect(alert).toHaveTextContent(/may still be closing/i);

    await user.click(within(alert).getByRole('button', { name: 'Type instead' }));

    expect(host().querySelector('video')).toBe(video);
    expect(video.isConnected).toBe(true);
    expect(host().querySelectorAll('video')).toHaveLength(1);
  });
});

describe('in-place live call on the dashboard (owner clarification 2026-12-14)', () => {
  // jsdom has no IntersectionObserver; this one lets a test scroll the welcome
  // area out of view and back.
  type Callback = (entries: { isIntersecting: boolean; intersectionRatio: number; target: Element }[]) => void;
  let observers: { callback: Callback; targets: Element[] }[] = [];
  const original = (window as unknown as { IntersectionObserver?: unknown }).IntersectionObserver;
  beforeEach(() => {
    observers = [];
    (window as unknown as { IntersectionObserver: unknown }).IntersectionObserver = class {
      private readonly record: { callback: Callback; targets: Element[] };
      constructor(callback: Callback) {
        this.record = { callback, targets: [] };
        observers.push(this.record);
      }
      observe(target: Element) {
        this.record.targets.push(target);
      }
      unobserve() {}
      disconnect() {
        this.record.targets = [];
      }
    };
  });
  afterEach(() => {
    (window as unknown as { IntersectionObserver?: unknown }).IntersectionObserver = original;
  });
  async function scrollWelcome(visible: boolean): Promise<void> {
    const slot = document.querySelector('.dash-companion-slot');
    await act(async () => {
      for (const record of observers) {
        if (slot !== null && record.targets.includes(slot)) {
          record.callback([{ isIntersecting: visible, intersectionRatio: visible ? 1 : 0, target: slot }]);
        }
      }
    });
  }

  it('starts the call in the welcome area, not in the floating window', async () => {
    await goLive({ docked: true });
    expect(host()).toHaveAttribute('data-call-place', 'hero');
  });

  it('floats when the welcome area scrolls away and returns when it is back, as one session', async () => {
    const { video } = await goLive({ docked: true });
    await scrollWelcome(false);
    expect(host()).toHaveAttribute('data-call-place', 'float');
    expect(host().querySelector('video')).toBe(video);
    await scrollWelcome(true);
    expect(host()).toHaveAttribute('data-call-place', 'hero');
    // One continuous session: same video element, one client, never stopped.
    expect(host().querySelector('video')).toBe(video);
    expect(host().querySelectorAll('video')).toHaveLength(1);
    expect(sdk.createClient).toHaveBeenCalledTimes(1);
    expect(anam.requestAnamToken).toHaveBeenCalledTimes(1);
    expect(sdk.client.stopStreaming).not.toHaveBeenCalled();
    expect(host()).toHaveAttribute('data-live', 'true');
  });

  it('floats on pages without a welcome area', async () => {
    await goLive();
    expect(host()).toHaveAttribute('data-call-place', 'float');
  });

  it('opens the tour and conversation menus inside the welcome area, not above it where they are cut off', () => {
    // Owner test 2026-12-14: in place, the Tour menu opened above the call box,
    // which clips its contents, so the guided tour could not be reached.
    const css = readFileSync('apps/web/src/myra/myraCompanion.css', 'utf8');
    expect(css).toMatch(/\[data-call-place='hero'\][^{]*\.myra-call-popover\s*\{[^}]*top:\s*0\.75rem[^}]*bottom:\s*calc\(/);
  });

  it('has a stylesheet rule that draws the in-place call over the welcome area', () => {
    const css = readFileSync('apps/web/src/myra/myraCompanion.css', 'utf8');
    expect(css).toMatch(/\[data-call-place='hero'\][^{]*\{[^}]*position:\s*absolute/);
  });
});

describe('call window buttons in a real browser (owner live test 2026-12-14)', () => {
  it('does not start a drag (pointer capture) when a header button is pressed', async () => {
    // Pointer capture on the header would send the button's click to the header
    // in a real browser, so Minimise and Expand would never fire.
    const capture = vi.fn();
    const original = HTMLElement.prototype.setPointerCapture;
    // jsdom has no PointerEvent; a minimal one carries the button and pointer id.
    const hadPointerEvent = 'PointerEvent' in window;
    class TestPointerEvent extends MouseEvent {
      readonly pointerId: number;
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 0;
      }
    }
    if (!hadPointerEvent) (window as unknown as { PointerEvent: unknown }).PointerEvent = TestPointerEvent;
    HTMLElement.prototype.setPointerCapture = capture;
    try {
      await goLive();
      const header = host().querySelector<HTMLElement>('.myra-call-header');
      if (header === null) throw new Error('header missing');
      fireEvent.pointerDown(within(header).getByRole('button', { name: 'Minimise Myra' }), { button: 0, pointerId: 7 });
      expect(capture).not.toHaveBeenCalled();
      // Dragging by the header itself still works.
      fireEvent.pointerDown(header, { button: 0, pointerId: 8 });
      expect(capture).toHaveBeenCalledWith(8);
    } finally {
      HTMLElement.prototype.setPointerCapture = original;
      if (!hadPointerEvent) delete (window as unknown as { PointerEvent?: unknown }).PointerEvent;
    }
  });
});
