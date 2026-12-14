/**
 * FW-1 (owner directive 2026-12-13): a compact FaceTime-style floating call
 * window. These are behaviour tests: the SDK and microphone are local doubles,
 * no provider is contacted, and nothing here opens a real session.
 *
 * Layout numbers (16 px corner, 320/480 px width, 260 px compact height and the
 * video ratio) are checked in the browser suite where a real layout exists.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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

async function goLive(): Promise<{ user: ReturnType<typeof userEvent.setup>; video: HTMLVideoElement }> {
  const user = userEvent.setup();
  render(<MyraCompanionHost />);
  await user.click(screen.getByRole('button', { name: 'Ask Myra' }));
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

beforeEach(() => {
  sdk.client.reset();
  sdk.createClient.mockClear();
  anam.requestAnamToken.mockClear();
  anam.reportAnamAttempt.mockClear();
  resetBrowserSpeechStateForTests();
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/legal');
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
