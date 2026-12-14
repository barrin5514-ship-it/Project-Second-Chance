/**
 * Review finding H-03 / END-03 (owner approved the correction 2026-12-08): what
 * a live call leaves behind stays reachable after it ends, on the landing page
 * too, where an idle Myra is otherwise hidden.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => {
  const listeners = new Map<string, ((arg?: unknown) => void)[]>();
  const client = {
    registerToolCallHandler: vi.fn(() => () => undefined),
    addListener: vi.fn((event: string, callback: (arg?: unknown) => void) => {
      listeners.set(event, [...(listeners.get(event) ?? []), callback]);
    }),
    removeListener: vi.fn(),
    streamToVideoElement: vi.fn(async (): Promise<void> => undefined),
    stopStreaming: vi.fn((): Promise<void> => Promise.resolve()),
    sendUserMessage: vi.fn(),
    addContext: vi.fn(),
    talk: vi.fn(async (): Promise<void> => undefined),
    muteInputAudio: vi.fn(() => ({ isMuted: true })),
    unmuteInputAudio: vi.fn(() => ({ isMuted: false })),
    emit(event: string) {
      for (const callback of listeners.get(event) ?? []) callback();
    },
    reset() {
      listeners.clear();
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
vi.mock('../myra/anamClient', () => anam);

import AppShell, { type ShellRoute } from './AppShell';
import { navigateApp } from './appNavigation';
import { resetBrowserSpeechStateForTests } from '../voice/browserSpeech';
import { announceSessionChange } from '../session/sessionSignal';
import { resetCallGuardForTests } from '../myra/callGuard';
import { en } from '../i18n/messages/en';

beforeEach(() => {
  sdk.client.reset();
  sdk.client.stopStreaming.mockClear();
  resetBrowserSpeechStateForTests();
  window.history.replaceState(null, '', '/legal');
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 401, json: async () => ({}) })));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const page = (route: ShellRoute) => (
  <main>
    <h1>{`Test page ${route.key}`}</h1>
  </main>
);
const companion = () => document.querySelector<HTMLElement>('[data-myra-companion]')!;
const status = () => document.querySelector('.anam-live-status');
const alertBox = () => document.querySelector('.anam-live-error');
const housing = () => screen.queryByRole('heading', { name: 'Georgia Courts: landlord and tenant' });
const words = 'I am in danger and need help with housing';

async function goLive(): Promise<void> {
  render(<AppShell renderPage={page} />);
  fireEvent.click(companion().querySelector('.myra-companion-toggle')!);
  // W11: the first Start reveals consent in place; the second connects.
  fireEvent.click(screen.getByRole('button', { name: en.live.start }));
  fireEvent.click(screen.getByRole('checkbox', { name: /I agree to a live video call/i }));
  fireEvent.click(screen.getByRole('button', { name: en.live.start }));
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  await act(async () => {
    sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    sdk.client.emit(sdk.AnamEvent.SESSION_READY);
  });
}
const typeInCall = async (text: string) => {
  const box = screen.getByLabelText(en.live.textLabel);
  await act(async () => {
    fireEvent.change(box, { target: { value: text } });
    fireEvent.submit(box.closest('form')!);
  });
};
const goToLanding = () => act(async () => void navigateApp('/'));
const endCall = () =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name: en.live.end }));
  });

describe('after a call ends on the landing page', () => {
  it('keeps the urgent notice, its housing links and the text guide in view', async () => {
    await goLive();
    await goToLanding();
    await typeInCall(words);

    await endCall();

    expect(companion()).toBeVisible();
    expect(status()).toBeVisible();
    expect(status()).toHaveTextContent('The text guide below remains available.');
    expect(screen.getByText(en.live.endedTyped)).toBeVisible();
    expect(screen.getByRole('button', { name: en.live.showUrgent })).toBeVisible();
    expect(housing()).toBeVisible();
  });

  it('points to the text guide after an ordinary call too', async () => {
    await goLive();
    await goToLanding();

    await endCall();

    expect(status()).toBeVisible();
    expect(status()).toHaveTextContent('The text guide below remains available.');
  });

  it('keeps them for someone who arrives after the call has ended', async () => {
    await goLive();
    await typeInCall(words);
    await endCall();

    await goToLanding();

    expect(companion()).toBeVisible();
    expect(screen.getByText(en.live.endedTyped)).toBeVisible();
    expect(housing()).toBeVisible();
  });

  it('can be put away and brought back', async () => {
    await goLive();
    await typeInCall(words);
    await endCall();
    await goToLanding();
    const minimise = screen.queryByRole('button', { name: en.companion.minimise });
    if (minimise !== null) fireEvent.click(minimise);

    fireEvent.click(screen.getByRole('button', { name: en.companion.close }));
    expect(screen.getByText(en.live.endedTyped)).not.toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: en.companion.reopen }));

    expect(screen.getByText(en.live.endedTyped)).toBeVisible();
    expect(housing()).toBeVisible();
  });

  it('shows nothing of it to whoever is signed in next', async () => {
    await goLive();
    await typeInCall(words);
    await endCall();
    await goToLanding();
    expect(companion()).toBeVisible();

    await act(async () => announceSessionChange());

    expect(screen.queryByText(en.live.endedTyped)).not.toBeInTheDocument();
    expect(housing()).not.toBeInTheDocument();
    expect(companion()).not.toBeVisible();
  });

  it('leaves an idle landing page as it was', () => {
    window.history.replaceState(null, '', '/');

    render(<AppShell renderPage={page} />);

    expect(companion()).not.toBeVisible();
  });
});

/** Review finding A-SAFETY-01: a restored page forgot a call that would not close. */
describe('a page restored from the back/forward cache while a call would not close', () => {
  const restore = () => {
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    const restored = new Event('pageshow');
    Object.defineProperty(restored, 'persisted', { value: true });
    act(() => {
      window.dispatchEvent(restored);
    });
  };
  afterEach(() => {
    sdk.client.stopStreaming.mockImplementation(() => Promise.resolve());
    resetCallGuardForTests();
  });
  beforeEach(() => resetCallGuardForTests());

  it('still shows, on the landing page, that the microphone may be on', async () => {
    await goLive();
    await goToLanding();
    sdk.client.stopStreaming.mockImplementation(() => Promise.reject(new Error('teardown-failed')));

    restore();
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(companion()).toBeVisible();
    expect(alertBox()).toHaveTextContent(/may still be closing/i);
    expect(screen.getByRole('button', { name: en.live.startNew })).toBeDisabled();
  });

  const closing = 'The live session may still be closing. Reload the page before starting another live session. The text guide below remains available.';
  const flush = () =>
    act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

  it('shows the warning at once while the old call is still closing, not only after it times out', async () => {
    await goLive();
    await goToLanding();
    sdk.client.stopStreaming.mockImplementation(() => new Promise<void>(() => undefined));

    restore();
    await flush();

    expect(companion()).toBeVisible();
    expect(alertBox()).toHaveTextContent(closing);
    expect(screen.getByRole('button', { name: en.live.startNew })).toBeDisabled();
  });

  it('keeps the warning when the old call never finished starting, however long that takes', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      render(<AppShell renderPage={page} />);
      fireEvent.click(companion().querySelector('.myra-companion-toggle')!);
      // W11: the first Start reveals consent in place; the second connects.
      fireEvent.click(screen.getByRole('button', { name: en.live.start }));
      fireEvent.click(screen.getByRole('checkbox', { name: /I agree to a live video call/i }));
      sdk.client.streamToVideoElement.mockImplementation(() => new Promise<void>(() => undefined));
      fireEvent.click(screen.getByRole('button', { name: en.live.start }));
      await flush();
      await goToLanding();

      restore();
      await flush();
      expect(alertBox()).toHaveTextContent(closing);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(40_000);
      });

      expect(companion()).toBeVisible();
      expect(alertBox()).toHaveTextContent(closing);
      expect(screen.getByRole('button', { name: en.live.startNew })).toBeDisabled();
    } finally {
      vi.useRealTimers();
      sdk.client.streamToVideoElement.mockImplementation(async () => undefined);
    }
  });

  describe.each([
    ['after the bound', 31_000, true],
    ['before the bound', 29_000, true],
  ])('a start that settles %s', (_name, settleAt) => {
    it('is stopped when it does, even after the page was restored and the sign-in changed', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      let settleStart: () => void = () => undefined;
      try {
        render(<AppShell renderPage={page} />);
        fireEvent.click(companion().querySelector('.myra-companion-toggle')!);
        // W11: the first Start reveals consent in place; the second connects.
        fireEvent.click(screen.getByRole('button', { name: en.live.start }));
        fireEvent.click(screen.getByRole('checkbox', { name: /I agree to a live video call/i }));
        sdk.client.streamToVideoElement.mockImplementation(
          () =>
            new Promise<void>((resolve) => {
              settleStart = resolve;
            }),
        );
        fireEvent.click(screen.getByRole('button', { name: en.live.start }));
        await flush();
        await goToLanding();
        restore();
        await flush();
        await act(async () => announceSessionChange());
        await act(async () => {
          await vi.advanceTimersByTimeAsync(settleAt);
        });
        const stopsBefore = sdk.client.stopStreaming.mock.calls.length;

        await act(async () => {
          settleStart();
          await vi.advanceTimersByTimeAsync(50);
        });

        expect(sdk.client.stopStreaming.mock.calls.length).toBeGreaterThan(stopsBefore);
      } finally {
        vi.useRealTimers();
        sdk.client.streamToVideoElement.mockImplementation(async () => undefined);
      }
    });
  });

  it('goes back to normal once a start that settled late has been stopped and confirmed', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let settleStart: () => void = () => undefined;
    try {
      render(<AppShell renderPage={page} />);
      fireEvent.click(companion().querySelector('.myra-companion-toggle')!);
      // W11: the first Start reveals consent in place; the second connects.
      fireEvent.click(screen.getByRole('button', { name: en.live.start }));
      fireEvent.click(screen.getByRole('checkbox', { name: /I agree to a live video call/i }));
      sdk.client.streamToVideoElement.mockImplementation(
        () =>
          new Promise<void>((resolve) => {
            settleStart = resolve;
          }),
      );
      fireEvent.click(screen.getByRole('button', { name: en.live.start }));
      await flush();
      await goToLanding();
      restore();
      await flush();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(40_000);
      });
      expect(alertBox()).toHaveTextContent(closing);

      await act(async () => {
        settleStart();
        await vi.advanceTimersByTimeAsync(50);
      });

      expect(companion()).not.toBeVisible();
    } finally {
      vi.useRealTimers();
      sdk.client.streamToVideoElement.mockImplementation(async () => undefined);
    }
  });

  it('keeps the warning, and clears the rest, when the sign-in changes', async () => {
    await goLive();
    await typeInCall(words);
    await goToLanding();
    sdk.client.stopStreaming.mockImplementation(() => Promise.reject(new Error('teardown-failed')));
    restore();
    await flush();
    expect(alertBox()).toHaveTextContent(closing);

    await act(async () => announceSessionChange());

    expect(companion()).toBeVisible();
    expect(alertBox()).toHaveTextContent(closing);
    expect(screen.getByRole('button', { name: en.live.startNew })).toBeDisabled();
    expect(housing()).not.toBeInTheDocument();
    expect(screen.queryByText(en.live.endedTyped)).not.toBeInTheDocument();
  });

  it('goes back to normal once the old call is confirmed closed after the restore', async () => {
    await goLive();
    await goToLanding();
    let finish: () => void = () => undefined;
    sdk.client.stopStreaming.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );

    restore();
    await flush();
    expect(alertBox()).toHaveTextContent(closing);

    await act(async () => {
      finish();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(companion()).not.toBeVisible();
  });

  it('shows nothing of the kind when the call had closed', async () => {
    await goLive();
    await goToLanding();
    await endCall();

    restore();

    expect(companion()).not.toBeVisible();
  });
});
