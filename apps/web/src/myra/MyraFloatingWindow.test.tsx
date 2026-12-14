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
  if (slot === null) {
    await user.click(screen.getByRole('button', { name: 'Ask Myra' }));
    await user.click(screen.getByRole('checkbox', { name: CONSENT }));
    await user.click(screen.getByRole('button', { name: 'Start conversation' }));
  } else {
    // The W11 pre-call card reveals consent in place after the first press.
    await user.click(screen.getByRole('button', { name: 'Start conversation' }));
    await user.click(screen.getByRole('checkbox', { name: CONSENT }));
    await user.click(screen.getByRole('button', { name: 'Start conversation' }));
  }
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
