import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { announceSessionChange } from '../session/sessionSignal';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => {
  const listeners = new Map<string, ((arg?: unknown) => void)[]>();
  const toolHandlers = new Map<string, { onStart?: (payload: { arguments?: Record<string, unknown> }) => Promise<string | void> }>();
  const client = {
    addListener: vi.fn((event: string, callback: (arg?: unknown) => void) => {
      const entries = listeners.get(event) ?? [];
      entries.push(callback);
      listeners.set(event, entries);
    }),
    removeListener: vi.fn(),
    streamToVideoElement: vi.fn(async (): Promise<void> => undefined),
    stopStreaming: vi.fn((): Promise<void> => Promise.resolve()),
    sendUserMessage: vi.fn(),
    addContext: vi.fn(),
    registerToolCallHandler: vi.fn((name: string, handler: { onStart?: (payload: { arguments?: Record<string, unknown> }) => Promise<string | void> }) => {
      toolHandlers.set(name, handler);
      return () => toolHandlers.delete(name);
    }),
    muteInputAudio: vi.fn(() => ({ isMuted: true })),
    unmuteInputAudio: vi.fn(() => ({ isMuted: false })),
    emit(event: string, arg?: unknown) {
      for (const callback of listeners.get(event) ?? []) callback(arg);
    },
    async tool(name: string, args: Record<string, unknown>): Promise<string | void> {
      return toolHandlers.get(name)?.onStart?.({ arguments: args });
    },
    hasTool(name: string): boolean {
      return toolHandlers.has(name);
    },
    reset() {
      listeners.clear();
      toolHandlers.clear();
      client.registerToolCallHandler.mockClear();
      client.addContext.mockClear();
      client.streamToVideoElement.mockReset();
      client.streamToVideoElement.mockImplementation(async (): Promise<void> => undefined);
      client.stopStreaming.mockReset();
      client.stopStreaming.mockImplementation((): Promise<void> => Promise.resolve());
      client.sendUserMessage.mockReset();
      client.addListener.mockClear();
    },
  };
  return {
    client,
    createClient: vi.fn((_token?: string, _options?: unknown) => client),
    AnamEvent: {
      CONNECTION_ESTABLISHED: 'CONNECTION_ESTABLISHED',
      CONNECTION_CLOSED: 'CONNECTION_CLOSED',
      MIC_PERMISSION_DENIED: 'MIC_PERMISSION_DENIED',
      MESSAGE_HISTORY_UPDATED: 'MESSAGE_HISTORY_UPDATED',
    },
  };
});

const anam = vi.hoisted(() => ({
  requestAnamToken: vi.fn(),
  reportAnamAttempt: vi.fn(async () => true),
}));

vi.mock('@anam-ai/js-sdk', () => ({
  createClient: sdk.createClient,
  AnamEvent: sdk.AnamEvent,
}));

vi.mock('./anamClient', () => ({
  requestAnamToken: anam.requestAnamToken,
  reportAnamAttempt: anam.reportAnamAttempt,
}));

import AnamMyraPanel from './AnamMyraPanel';
import { accountClient } from '../account/accountClient';
import { en } from '../i18n/messages/en';
import { registerDraftEditor, subscribeLiveAction } from './liveJourneyActions';
import { isMyraSpeechActive, resetBrowserSpeechStateForTests, speakInBrowser } from '../voice/browserSpeech';
import { installFakeSpeech } from '../voice/fakeSpeech.testutil';

const GRANT = { token: 'st_' + 'a'.repeat(40), attemptId: 'att_live_1', csrf: 'csrf_live_1' };

async function enableConsent(): Promise<void> {
  await userEvent.click(screen.getByRole('checkbox', { name: /I agree to a live video call/i }));
}

function enableConsentSync(): void {
  fireEvent.click(screen.getByRole('checkbox', { name: /I agree to a live video call/i }));
}

beforeEach(() => {
  sdk.client.reset();
  sdk.createClient.mockReset();
  sdk.createClient.mockReturnValue(sdk.client);
  anam.requestAnamToken.mockReset();
  anam.requestAnamToken.mockResolvedValue(GRANT);
  anam.reportAnamAttempt.mockReset();
  anam.reportAnamAttempt.mockResolvedValue(true);
  resetBrowserSpeechStateForTests();
});

describe('AnamMyraPanel browser speech coordination', () => {
  it('cancels and blocks browser read-aloud from connect until the session ends', async () => {
    const speech = installFakeSpeech();
    try {
      render(<AnamMyraPanel />);
      expect(screen.getByRole('button', { name: 'Start conversation' })).toBeInTheDocument();
      expect(isMyraSpeechActive()).toBe(false);
      act(() => {
        speakInBrowser('Browser reading in progress');
      });
      expect(speech.speak).toHaveBeenCalledTimes(1);
      speech.cancel.mockClear();

      await enableConsent();
      await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
      await waitFor(() => expect(sdk.createClient).toHaveBeenCalledTimes(1));
      expect(speech.cancel).toHaveBeenCalled();
      expect(isMyraSpeechActive()).toBe(true);
      expect(speakInBrowser('Overlap')).toBeNull();

      await act(async () => {
        sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
      });
      await waitFor(() => expect(screen.getByText(/^Live\./)).toBeInTheDocument());
      expect(isMyraSpeechActive()).toBe(true);

      await userEvent.click(screen.getByRole('button', { name: 'End live conversation' }));
      await waitFor(() => expect(screen.getByText(/Live session ended/i)).toBeInTheDocument());
      expect(isMyraSpeechActive()).toBe(false);
      expect(speech.speak).toHaveBeenCalledTimes(1);
    } finally {
      speech.uninstall();
    }
  });

  it('keeps browser speech blocked while live teardown is pending and releases it once teardown is confirmed', async () => {
    const speech = installFakeSpeech();
    try {
      let confirmStop: (() => void) | undefined;
      sdk.client.stopStreaming.mockImplementation(
        () =>
          new Promise<void>((resolve) => {
            confirmStop = resolve;
          }),
      );
      render(<AnamMyraPanel />);
      await enableConsent();
      await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
      await waitFor(() => expect(sdk.createClient).toHaveBeenCalledTimes(1));
      await act(async () => {
        sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
      });
      await userEvent.click(screen.getByRole('button', { name: 'End live conversation' }));
      await waitFor(() => expect(sdk.client.stopStreaming).toHaveBeenCalled());
      expect(isMyraSpeechActive()).toBe(true);
      expect(speakInBrowser('Overlap during teardown')).toBeNull();

      await act(async () => {
        confirmStop?.();
      });
      await waitFor(() => expect(screen.getByText(/Live session ended/i)).toBeInTheDocument());
      expect(isMyraSpeechActive()).toBe(false);
      expect(speech.speak).not.toHaveBeenCalled();
    } finally {
      speech.uninstall();
    }
  });

  it('keeps browser speech blocked when live teardown rejects', async () => {
    sdk.client.stopStreaming.mockRejectedValueOnce(new Error('teardown-failed'));
    render(<AnamMyraPanel />);
    await enableConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.createClient).toHaveBeenCalledTimes(1));
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    });
    await userEvent.click(screen.getByRole('button', { name: 'End live conversation' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/may still be closing/i);
    expect(isMyraSpeechActive()).toBe(true);
  });

  it('keeps browser speech blocked when live teardown times out', async () => {
    vi.useFakeTimers();
    try {
      sdk.client.stopStreaming.mockImplementation(() => new Promise<void>(() => undefined));
      render(<AnamMyraPanel />);
      enableConsentSync();
      fireEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
      await act(async () => {
        await Promise.resolve();
      });
      await act(async () => {
        sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
      });
      fireEvent.click(screen.getByRole('button', { name: 'End live conversation' }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_001);
      });
      expect(screen.getByRole('alert')).toHaveTextContent(/may still be closing/i);
      expect(isMyraSpeechActive()).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps browser speech blocked after unmount until teardown is confirmed', async () => {
    let confirmStop: (() => void) | undefined;
    sdk.client.stopStreaming.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          confirmStop = resolve;
        }),
    );
    const { unmount } = render(<AnamMyraPanel />);
    await enableConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.createClient).toHaveBeenCalledTimes(1));
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    });
    expect(isMyraSpeechActive()).toBe(true);

    unmount();
    await waitFor(() => expect(sdk.client.stopStreaming).toHaveBeenCalled());
    expect(isMyraSpeechActive()).toBe(true);

    await act(async () => {
      confirmStop?.();
    });
    await waitFor(() => expect(isMyraSpeechActive()).toBe(false));
  });

  it('keeps browser speech blocked when teardown after unmount fails', async () => {
    sdk.client.stopStreaming.mockRejectedValueOnce(new Error('teardown-failed'));
    const { unmount } = render(<AnamMyraPanel />);
    await enableConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.createClient).toHaveBeenCalledTimes(1));
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    });
    unmount();
    await waitFor(() => expect(sdk.client.stopStreaming).toHaveBeenCalled());
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(isMyraSpeechActive()).toBe(true);
    expect(anam.reportAnamAttempt).not.toHaveBeenCalledWith({
      attemptId: GRANT.attemptId,
      action: 'stop',
      csrf: GRANT.csrf,
    });
  });

  describe('a sign-in or sign-out after an unconfirmed teardown', () => {
    const changes = {
      'sign-in': () => accountClient.login('fictional@example.test', 'fictional-password', 'csrf_account'),
      'sign-out': () => accountClient.logout('csrf_account'),
    } as const;

    async function failTeardown(kind: 'rejects' | 'times out'): Promise<void> {
      if (kind === 'rejects') {
        sdk.client.stopStreaming.mockRejectedValueOnce(new Error('teardown-failed'));
      } else {
        sdk.client.stopStreaming.mockImplementation(() => new Promise<void>(() => undefined));
      }
      vi.useFakeTimers();
      try {
        render(<AnamMyraPanel />);
        enableConsentSync();
        fireEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
        await act(async () => {
          await Promise.resolve();
        });
        await act(async () => {
          sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
          sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [
            { role: 'persona', content: 'Transcript before the failed teardown' },
          ]);
        });
        fireEvent.click(screen.getByRole('button', { name: 'End live conversation' }));
        await act(async () => {
          await vi.advanceTimersByTimeAsync(10_001);
        });
      } finally {
        vi.useRealTimers();
      }
      expect(screen.getByRole('alert')).toHaveTextContent(/may still be closing/i);
      expect(screen.getByText('Transcript before the failed teardown')).toBeInTheDocument();
      expect(isMyraSpeechActive()).toBe(true);
    }

    for (const kind of ['rejects', 'times out'] as const) {
      for (const change of ['sign-in', 'sign-out'] as const) {
        it(`keeps the guard and browser speech held on ${change} after teardown ${kind}`, async () => {
          const fetchMock = vi.fn(
            async () =>
              new Response(
                JSON.stringify({ user: { id: 'u_fictional', email: 'fictional@example.test' }, csrfToken: 'csrf_next' }),
                { status: 200, headers: { 'Content-Type': 'application/json' } },
              ),
          );
          vi.stubGlobal('fetch', fetchMock);
          const speech = installFakeSpeech();
          try {
            await failTeardown(kind);

            await act(async () => {
              await changes[change]();
            });
            expect(fetchMock).toHaveBeenCalled();
            // The session-change handler has run once the transcript is cleared.
            await waitFor(() =>
              expect(screen.queryByText('Transcript before the failed teardown')).not.toBeInTheDocument(),
            );
            await act(async () => {
              await Promise.resolve();
              await Promise.resolve();
            });

            expect(screen.queryByText(/Live session ended/i)).not.toBeInTheDocument();
            expect(screen.getByRole('alert')).toHaveTextContent(/Reload the page before starting another live session/i);
            expect(screen.getByRole('status')).toBeEmptyDOMElement();
            expect(screen.getByRole('button', { name: 'Start a new live session' })).toBeDisabled();
            expect(anam.reportAnamAttempt).not.toHaveBeenCalledWith({
              attemptId: GRANT.attemptId,
              action: 'stop',
              csrf: GRANT.csrf,
            });
            expect(isMyraSpeechActive()).toBe(true);
            expect(speakInBrowser('Overlap after the session change')).toBeNull();
            expect(speech.speak).not.toHaveBeenCalled();

            await enableConsent();
            expect(screen.getByRole('button', { name: 'Start a new live session' })).toBeDisabled();
          } finally {
            speech.uninstall();
            vi.unstubAllGlobals();
          }
        });
      }
    }
  });

  it('releases browser speech at once on unmount when no live session was started', () => {
    const { unmount } = render(<AnamMyraPanel />);
    expect(isMyraSpeechActive()).toBe(false);
    unmount();
    expect(isMyraSpeechActive()).toBe(false);
  });
});

describe('UX-1 panel simplification', () => {
  it('puts Myra first, then one introduction line and both primary actions, with a hint for the disabled Start', async () => {
    render(<AnamMyraPanel />);
    const stage = screen.getByLabelText('Myra, a live AI avatar').closest('.anam-live-stage') as HTMLElement;
    const intro = screen.getByText('Talk with Myra, an AI guide. Legal information, not legal advice.');
    const start = screen.getByRole('button', { name: 'Start conversation' });
    const typeInstead = screen.getByRole('button', { name: 'Type instead' });
    const consent = screen.getByRole('checkbox');

    expect(stage.compareDocumentPosition(intro) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(intro.compareDocumentPosition(start) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(consent.compareDocumentPosition(start) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(start).toBeDisabled();
    expect(typeInstead).toBeEnabled();

    const hintId = start.getAttribute('aria-describedby');
    expect(hintId).toBeTruthy();
    expect(document.getElementById(hintId!)).toHaveTextContent('First tick the box above.');

    await userEvent.click(typeInstead);
    expect(anam.requestAnamToken).not.toHaveBeenCalled();
  });

  it('reads the three short lines with the browser voice, stops on a second press, and never asks for a token', async () => {
    const speech = installFakeSpeech();
    try {
      render(<AnamMyraPanel />);
      await userEvent.click(screen.getByRole('button', { name: '🔊 Listen' }));
      expect(speech.speak).toHaveBeenCalledTimes(1);
      expect(speech.spoken()[0]).toContain('Talk with Myra, an AI guide. Legal information, not legal advice.');
      expect(speech.spoken()[0]).toContain('Anam, an outside company, receives my voice and typed messages');
      expect(speech.spoken()[0]).toContain('In danger, or about a child? Use Urgent help at the top instead.');
      expect(anam.requestAnamToken).not.toHaveBeenCalled();

      await userEvent.click(screen.getByRole('button', { name: '🔊 Listen' }));
      expect(speech.cancel).toHaveBeenCalled();
    } finally {
      speech.uninstall();
    }
  });

  it('hides Listen when the browser has no speech, and blocks it during a live call', async () => {
    expect(screen.queryByRole('button', { name: '🔊 Listen' })).not.toBeInTheDocument();

    const speech = installFakeSpeech();
    try {
      render(<AnamMyraPanel />);
      const listen = screen.getByRole('button', { name: '🔊 Listen' });
      await enableConsent();
      await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
      await waitFor(() => expect(sdk.createClient).toHaveBeenCalledTimes(1));
      expect(listen).toBeDisabled();
      await userEvent.click(listen);
      expect(speech.speak).not.toHaveBeenCalled();

      await act(async () => {
        sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
      });
      expect(screen.getByRole('button', { name: '🔊 Listen' })).toBeDisabled();
      await userEvent.click(screen.getByRole('button', { name: '🔊 Listen' }));
      expect(speech.speak).not.toHaveBeenCalled();
      expect(anam.requestAnamToken).toHaveBeenCalledTimes(1);
    } finally {
      speech.uninstall();
    }
  });

  it('keeps privacy and details closed by default and says every required statement inside it', () => {
    const { container } = render(<AnamMyraPanel />);
    const details = container.querySelector('details.anam-live-details') as HTMLDetailsElement;
    expect(details.open).toBe(false);
    const inside = within(details);

    expect(inside.getByText(/Myra is an AI guide\. This is legal information, not legal advice\./)).toBeInTheDocument();
    expect(inside.getByText(/Anam receives your microphone audio/i)).toBeInTheDocument();
    expect(inside.getByText(/camera stays off/i)).toBeInTheDocument();
    expect(inside.getByText(/synthetic demonstration/i)).toBeInTheDocument();
    expect(inside.getByRole('link', { name: 'Privacy Policy' })).toBeInTheDocument();
    expect(inside.getByText('Your microphone turns on only when you press Turn on microphone; that check stays in your browser. Anam receives your audio only after you tick the box and press Start conversation.')).toBeInTheDocument();
    expect(inside.getByText('Each live conversation lasts up to 4 minutes 30 seconds.')).toBeInTheDocument();
    expect(screen.queryByText(/after 4:30/i)).not.toBeInTheDocument();
  });

  it('shows each live-call error once, with only its own actions', async () => {
    const cases = [
      {
        name: 'AnamAuthError',
        message: 'Your sign-in has ended. Sign in again to talk with Myra.',
        actions: ['Sign in', 'Type instead'],
      },
      {
        name: 'AnamBusyError',
        message: 'A previous call is still closing. Wait a minute, then try again.',
        actions: ['Try again', 'Type instead'],
      },
      {
        name: 'AnamUsageLimitError',
        message:
          'Live calls are not available right now because the minutes for today are used up. You can type instead.',
        actions: ['Type instead'],
      },
      {
        name: 'AnamUnavailableError',
        message: "Myra's live video is not available right now.",
        actions: ['Try again', 'Type instead'],
      },
    ];

    for (const item of cases) {
      anam.requestAnamToken.mockRejectedValueOnce(Object.assign(new Error(item.name), { name: item.name }));
      const view = render(<AnamMyraPanel />);
      await enableConsent();
      await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
      const alert = await screen.findByRole('alert');
      expect(screen.getAllByRole('alert')).toHaveLength(1);
      expect(alert).toHaveTextContent(item.message);
      expect(screen.getByRole('status')).toBeEmptyDOMElement();
      for (const action of item.actions) {
        expect(within(alert).getByRole('button', { name: action })).toBeInTheDocument();
      }
      expect(within(alert).queryByRole('button', { name: 'Try again' })).toBe(
        item.actions.includes('Try again') ? within(alert).getByRole('button', { name: 'Try again' }) : null,
      );
      view.unmount();
    }
  });

  it('keeps one clipped caption on the video, expands a bounded conversation, and puts typing behind Type', async () => {
    const { container } = render(<AnamMyraPanel />);
    await enableConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.createClient).toHaveBeenCalledTimes(1));
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [
        { id: 'caption-0', role: 'persona', content: 'First caption' },
        { id: 'caption-1', role: 'persona', content: 'Second caption' },
        { id: 'caption-2', role: 'persona', content: 'Third caption' },
        { id: 'caption-3', role: 'persona', content: 'Fourth caption' },
        { id: 'caption-4', role: 'persona', content: 'Fifth caption' },
        { id: 'caption-5', role: 'persona', content: 'Sixth caption' },
        { id: 'caption-6', role: 'persona', content: 'Seventh caption' },
        { id: 'caption-7', role: 'persona', content: 'Eighth caption' },
        { id: 'caption-8', role: 'persona', content: 'Ninth caption' },
        { id: 'caption-9', role: 'persona', content: 'Tenth caption' },
      ]);
    });

    const stage = container.querySelector('.anam-live-stage') as HTMLElement;
    const overlay = within(stage).getByLabelText('Live Myra captions');
    expect(overlay).toHaveClass('anam-live-captions-overlay');
    expect(overlay).toHaveTextContent('Tenth caption');

    const box = screen.getByLabelText('Type to Myra instead of speaking');
    expect(box).not.toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Type' }));
    expect(box).toBeVisible();

    await userEvent.click(screen.getByRole('button', { name: 'Show conversation' }));
    expect(within(stage).queryByLabelText('Live Myra captions')).not.toBeInTheDocument();
    const conversation = screen.getByLabelText('Live Myra captions');
    expect(conversation).toHaveClass('anam-live-conversation');
    expect(conversation).toHaveTextContent('First caption');
    expect(conversation).toHaveTextContent('Tenth caption');
    expect(conversation).toHaveStyle({ maxHeight: '12rem', overflowY: 'auto' });
    await userEvent.click(screen.getByRole('button', { name: 'Hide conversation' }));
    expect(within(stage).getByLabelText('Live Myra captions')).toBeInTheDocument();
  });

  it('keeps the guidance consent visible on one line and its long description behind a small ?', async () => {
    render(<AnamMyraPanel />);
    await enableConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.createClient).toHaveBeenCalledTimes(1));
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    });
    const guide = screen.getByRole('switch', { name: 'Let Myra guide me around the site' });
    expect(guide).toBeVisible();
    const note = screen.getByText(en.live.assistOffNote);
    const details = note.closest('details') as HTMLDetailsElement;
    expect(details).not.toHaveAttribute('open');
    expect(within(details).getByText('?')).toBeInTheDocument();
  });
});

describe('AnamMyraPanel live lifecycle', () => {
  it('does not connect or request a token before the user presses Start', () => {
    render(<AnamMyraPanel />);
    expect(screen.getByText(/Live Myra is ready when you are/i)).toBeInTheDocument();
    expect(anam.requestAnamToken).not.toHaveBeenCalled();
    expect(sdk.createClient).not.toHaveBeenCalled();
  });

  it('requires explicit consent before allowing a live start', async () => {
    render(<AnamMyraPanel />);
    const start = screen.getByRole('button', { name: 'Start conversation' });
    expect(start).toBeDisabled();
    await userEvent.click(start);
    expect(anam.requestAnamToken).not.toHaveBeenCalled();

    await enableConsent();
    expect(start).toBeEnabled();
  });

  it('renders Myra before the consent gate, with Start before the closed details', () => {
    render(<AnamMyraPanel compact />);
    const stage = screen.getByLabelText('Myra, a live AI avatar').closest('.anam-live-stage') as HTMLElement;
    const consent = screen.getByRole('checkbox', { name: /I agree to a live video call/i });
    const start = screen.getByRole('button', { name: 'Start conversation' });
    const details = screen.getByText('Privacy and details').closest('details') as HTMLElement;
    expect(stage.compareDocumentPosition(consent) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(consent.compareDocumentPosition(start) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(start.compareDocumentPosition(details) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(details).not.toHaveAttribute('open');
    expect(start).toBeDisabled();
  });

  it('names Anam, links its official policies and does not claim Zero Data Retention', () => {
    render(<AnamMyraPanel />);
    expect(screen.getByText('Privacy and details')).toBeInTheDocument();
    expect(screen.getByText(/Anam receives your microphone audio/i)).toBeInTheDocument();
    expect(screen.getByText(/camera stays off/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute(
      'href',
      'https://anam.ai/privacy-policy',
    );
    expect(screen.getByRole('link', { name: 'Terms of Service' })).toHaveAttribute(
      'href',
      'https://anam.ai/terms-of-service',
    );
    expect(screen.getByRole('link', { name: 'Data Processing Addendum' })).toHaveAttribute(
      'href',
      'https://anam.ai/data-processing',
    );
    expect(screen.getByText(/not Anam's Zero Data Retention/i)).toBeInTheDocument();
    expect(screen.getByText(/does not contact Anam/i)).toBeInTheDocument();
    expect(screen.queryByText(/no recordings or transcripts are requested by this app/i)).not.toBeInTheDocument();
  });

  it('invalidates a pending token request on a sign-in session change', async () => {
    let resolveToken: ((grant: typeof GRANT) => void) | undefined;
    anam.requestAnamToken.mockReturnValue(
      new Promise((resolve) => {
        resolveToken = resolve;
      }),
    );
    render(<AnamMyraPanel />);
    await enableConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
    expect(anam.requestAnamToken).toHaveBeenCalledTimes(1);

    act(() => announceSessionChange());
    await waitFor(() =>
      expect(screen.getByRole('checkbox', { name: /I agree to a live video call/i })).not.toBeChecked(),
    );
    await act(async () => {
      resolveToken?.(GRANT);
    });

    await waitFor(() =>
      expect(anam.reportAnamAttempt).toHaveBeenCalledWith({
        attemptId: GRANT.attemptId,
        action: 'stop',
        csrf: GRANT.csrf,
      }),
    );
    expect(sdk.createClient).not.toHaveBeenCalled();
    expect(screen.getByText(/Live Myra is ready when you are/i)).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /I agree to a live video call/i })).not.toBeChecked();
  });

  it('ends the live session and clears the transcript on a sign-in session change', async () => {    render(<AnamMyraPanel />);
    await enableConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.createClient).toHaveBeenCalledTimes(1));
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [
        { role: 'persona', content: 'Session-private live transcript' },
      ]);
    });
    expect(await screen.findByText('Session-private live transcript')).toBeInTheDocument();

    act(() => announceSessionChange());

    await waitFor(() => expect(sdk.client.stopStreaming).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByText(/Live session ended/i)).toBeInTheDocument());
    expect(anam.reportAnamAttempt).toHaveBeenCalledWith({
      attemptId: GRANT.attemptId,
      action: 'stop',
      csrf: GRANT.csrf,
    });
    expect(screen.queryByText('Session-private live transcript')).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /I agree to a live video call/i })).not.toBeChecked();
  });

  it('stays connecting until the connection event, then shows live and releases on End', async () => {
    render(<AnamMyraPanel />);
    await enableConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));

    await waitFor(() => expect(sdk.createClient).toHaveBeenCalledTimes(1));
    expect(sdk.createClient.mock.calls[0]?.[1]).toMatchObject({ api: { retry: { maxAttempts: 1 } } });
    expect(screen.getByText(/Connecting the live avatar/i)).toBeInTheDocument();
    expect(screen.queryByText(/^Live\./)).not.toBeInTheDocument();

    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    });
    await waitFor(() => expect(screen.getByText(/^Live\./)).toBeInTheDocument());
    expect(anam.reportAnamAttempt).toHaveBeenCalledWith({ attemptId: GRANT.attemptId, action: 'started', csrf: GRANT.csrf });

    await userEvent.click(screen.getByRole('button', { name: 'End live conversation' }));
    await waitFor(() => expect(screen.getByText(/Live session ended/i)).toBeInTheDocument());
    expect(sdk.client.stopStreaming).toHaveBeenCalled();
    expect(anam.reportAnamAttempt).toHaveBeenCalledWith({ attemptId: GRANT.attemptId, action: 'stop', csrf: GRANT.csrf });
  });

  it('keeps the provider details closed before, during and after a call', async () => {
    const { container } = render(<AnamMyraPanel />);
    const details = () => container.querySelector('details.anam-live-details') as HTMLDetailsElement;
    expect(details().open).toBe(false);
    await enableConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.createClient).toHaveBeenCalledTimes(1));
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    });
    expect(details().open).toBe(false);
    expect(screen.getByText('Privacy and details')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'End live conversation' }));
    await waitFor(() => expect(screen.getByText(/Live session ended/i)).toBeInTheDocument());
    expect(details().open).toBe(false);
  });

  it('cancels a late token when the panel unmounts before the client is created', async () => {
    let resolveToken: ((grant: typeof GRANT) => void) | undefined;
    anam.requestAnamToken.mockReturnValue(
      new Promise((resolve) => {
        resolveToken = resolve;
      }),
    );
    const { unmount } = render(<AnamMyraPanel />);
    await enableConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
    expect(anam.requestAnamToken).toHaveBeenCalledTimes(1);

    unmount();
    await act(async () => {
      resolveToken?.(GRANT);
    });

    await waitFor(() =>
      expect(anam.reportAnamAttempt).toHaveBeenCalledWith({ attemptId: GRANT.attemptId, action: 'stop', csrf: GRANT.csrf }),
    );
    expect(sdk.createClient).not.toHaveBeenCalled();
  });

  it('stops a client created during a pending start when the panel unmounts', async () => {
    let resolveStream: (() => void) | undefined;
    sdk.client.streamToVideoElement.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveStream = resolve;
        }),
    );
    const { unmount } = render(<AnamMyraPanel />);
    await enableConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.createClient).toHaveBeenCalledTimes(1));

    unmount();
    // The SDK's start is still pending; teardown must wait for it to settle
    // before stopping and releasing the server-side attempt guard.
    expect(sdk.client.stopStreaming).not.toHaveBeenCalled();
    await act(async () => {
      resolveStream?.();
    });
    await waitFor(() => expect(sdk.client.stopStreaming).toHaveBeenCalled());
    expect(anam.reportAnamAttempt).toHaveBeenCalledWith({ attemptId: GRANT.attemptId, action: 'stop', csrf: GRANT.csrf });
  });

  it('does not claim Live before the SDK connection event', async () => {
    render(<AnamMyraPanel />);
    await enableConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.createClient).toHaveBeenCalledTimes(1));
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByText(/^Live\./)).not.toBeInTheDocument();
    expect(screen.getByText(/Connecting the live avatar/i)).toBeInTheDocument();
  });

  it('renders transcript messages from the live session', async () => {
    render(<AnamMyraPanel />);
    await enableConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.createClient).toHaveBeenCalledTimes(1));
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [
        { role: 'persona', content: 'Hello from live Myra' },
      ]);
    });
    expect(await screen.findByText('Hello from live Myra')).toBeInTheDocument();
  });

  it('times out a startup that never establishes, then tears it down and releases the attempt', async () => {
    vi.useFakeTimers();
    try {
      let resolveStream: (() => void) | undefined;
      sdk.client.streamToVideoElement.mockImplementation(
        () =>
          new Promise<void>((resolve) => {
            resolveStream = resolve;
          }),
      );
      render(<AnamMyraPanel />);
      enableConsentSync();
      fireEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
      await act(async () => {
        await Promise.resolve();
      });
      expect(screen.getByText(/Connecting the live avatar/i)).toBeInTheDocument();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(25_000);
      });
      expect(screen.getByRole('status')).toHaveTextContent(/Ending the live session/i);

      await act(async () => {
        resolveStream?.();
        await Promise.resolve();
      });
      expect(sdk.client.stopStreaming).toHaveBeenCalled();
      expect(anam.reportAnamAttempt).toHaveBeenCalledWith({
        attemptId: GRANT.attemptId,
        action: 'stop',
        csrf: GRANT.csrf,
      });
      expect(screen.getByText("Myra's live video is not available right now.")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the attempt guard when live teardown rejects', async () => {
    sdk.client.stopStreaming.mockRejectedValueOnce(new Error('teardown-failed'));
    render(<AnamMyraPanel />);
    await enableConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.createClient).toHaveBeenCalledTimes(1));
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    });
    await userEvent.click(screen.getByRole('button', { name: 'End live conversation' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/may still be closing/i);
    expect(screen.getByRole('button', { name: 'Start a new live session' })).toBeDisabled();
    expect(anam.reportAnamAttempt).not.toHaveBeenCalledWith({
      attemptId: GRANT.attemptId,
      action: 'stop',
      csrf: GRANT.csrf,
    });
  });

  it('keeps the attempt guard when live teardown times out', async () => {
    vi.useFakeTimers();
    try {
      sdk.client.stopStreaming.mockImplementation(() => new Promise<void>(() => undefined));
      render(<AnamMyraPanel />);
      enableConsentSync();
      fireEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
      await act(async () => {
        await Promise.resolve();
      });
      await act(async () => {
        sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
      });
      fireEvent.click(screen.getByRole('button', { name: 'End live conversation' }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_001);
      });
      expect(screen.getByRole('alert')).toHaveTextContent(/may still be closing/i);
      expect(screen.getByRole('button', { name: 'Start a new live session' })).toBeDisabled();
      expect(anam.reportAnamAttempt).not.toHaveBeenCalledWith({
        attemptId: GRANT.attemptId,
        action: 'stop',
        csrf: GRANT.csrf,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  // Changed 2026-12-09 (live-Myra session reliability): the cap is now 270 s (4:30), not 150 s.
  // The 4:00 warning, the server-held cap and the Continue flow are covered in AnamMyraPanel.sessionLimit.test.tsx.
  it('ends the live session at the 270-second cap', async () => {
    vi.useFakeTimers();
    try {
      render(<AnamMyraPanel />);
      enableConsentSync();
      fireEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
      await act(async () => {
        await Promise.resolve();
      });
      await act(async () => {
        sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
      });
      for (let turn = 0; turn < 9; turn += 1) {
        await act(async () => {
          sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [{ id: `m${turn}`, role: 'user', content: 'still here' }]);
          await vi.advanceTimersByTimeAsync(29_000);
        });
      }
      expect(sdk.client.stopStreaming).not.toHaveBeenCalled();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000);
      });
      expect(sdk.client.stopStreaming).toHaveBeenCalled();
      expect(anam.reportAnamAttempt).toHaveBeenCalledWith({
        attemptId: GRANT.attemptId,
        action: 'stop',
        csrf: GRANT.csrf,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  // Provisional values chosen 2026-12-07: warn at 45 s of quiet, end at 60 s; end 30 s after the page is hidden.
  async function goLive(): Promise<void> {
    render(<AnamMyraPanel />);
    enableConsentSync();
    fireEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
    await act(async () => {
      await Promise.resolve();
    });
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    });
  }
  const wait = (seconds: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(seconds * 1000);
    });

  it('warns after a quiet spell and then ends the call to save minutes', async () => {
    vi.useFakeTimers();
    try {
      await goLive();
      await wait(46);
      expect(screen.getByRole('button', { name: 'Keep talking' })).toBeInTheDocument();
      expect(sdk.client.stopStreaming).not.toHaveBeenCalled();
      await wait(16);
      expect(sdk.client.stopStreaming).toHaveBeenCalled();
      expect(screen.getByText(/ended after a minute of quiet/i)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the call open when the user asks to keep talking', async () => {
    vi.useFakeTimers();
    try {
      await goLive();
      await wait(50);
      fireEvent.click(screen.getByRole('button', { name: 'Keep talking' }));
      await wait(40);
      expect(sdk.client.stopStreaming).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: 'Keep talking' })).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('ends the call shortly after the page is left hidden, but not for a quick glance away', async () => {
    vi.useFakeTimers();
    let visibility: DocumentVisibilityState = 'visible';
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
    const turn = (next: DocumentVisibilityState) =>
      act(async () => {
        visibility = next;
        document.dispatchEvent(new Event('visibilitychange'));
      });
    try {
      await goLive();
      await turn('hidden');
      await wait(10);
      await turn('visible');
      await wait(25);
      expect(sdk.client.stopStreaming).not.toHaveBeenCalled();
      await turn('hidden');
      await wait(31);
      expect(sdk.client.stopStreaming).toHaveBeenCalled();
    } finally {
      Reflect.deleteProperty(document, 'visibilityState');
      vi.useRealTimers();
    }
  });

  it('ends a live call when low-data mode is chosen', async () => {
    const view = render(<AnamMyraPanel />);
    await enableConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.createClient).toHaveBeenCalledTimes(1));
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
    });

    view.rerender(<AnamMyraPanel lowData />);

    await waitFor(() => expect(sdk.client.stopStreaming).toHaveBeenCalled());
  });

  it('registers the allowlisted guided-action tools when a live session starts', async () => {
    render(<AnamMyraPanel />);
    await enableConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.client.hasTool('navigate_to_section')).toBe(true));
    expect(sdk.client.hasTool('propose_draft_response')).toBe(true);
    expect(sdk.client.hasTool('propose_review_correction')).toBe(true);
  });

  it('queues a navigation tool call and only applies it after explicit confirmation', async () => {
    const seen: unknown[] = [];
    const unsubscribe = subscribeLiveAction((request) => {
      seen.push(request.action);
      return true;
    });
    try {
      render(<AnamMyraPanel />);
      await enableConsent();
      await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
      await waitFor(() => expect(sdk.client.hasTool('navigate_to_section')).toBe(true));
      await act(async () => {
        sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
        await sdk.client.tool('navigate_to_section', { section: 'document_review' });
      });
      expect(screen.getByRole('heading', { name: /myra is asking to make a change/i })).toBeInTheDocument();
      expect(screen.getByText(/open document review/i)).toBeInTheDocument();
      expect(seen).toHaveLength(0);
      await userEvent.click(screen.getByRole('button', { name: /confirm change/i }));
      expect(seen).toEqual([{ type: 'navigate', section: 'document_review' }]);
      expect(sdk.client.addContext).toHaveBeenCalledWith(expect.stringMatching(/user confirmed/i));
    } finally {
      unsubscribe();
    }
  });

  it('cancels a queued tool action without dispatching it', async () => {
    const seen: unknown[] = [];
    const unsubscribe = subscribeLiveAction((request) => {
      seen.push(request.action);
      return true;
    });
    try {
      render(<AnamMyraPanel />);
      await enableConsent();
      await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
      await waitFor(() => expect(sdk.client.hasTool('navigate_to_section')).toBe(true));
      await act(async () => {
        sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
        await sdk.client.tool('navigate_to_section', { section: 'privacy' });
      });
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(seen).toHaveLength(0);
      expect(sdk.client.addContext).toHaveBeenCalledWith(expect.stringMatching(/user declined/i));
    } finally {
      unsubscribe();
    }
  });

  it('rejects unsupported sections and previews a draft proposal before adding it', async () => {
    const seen: unknown[] = [];
    const closeDraftBox = registerDraftEditor();
    const unsubscribe = subscribeLiveAction((request) => {
      seen.push(request.action);
      return true;
    });
    try {
      render(<AnamMyraPanel />);
      await enableConsent();
      await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
      await waitFor(() => expect(sdk.client.hasTool('navigate_to_section')).toBe(true));
      await act(async () => {
        sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
        await sdk.client.tool('navigate_to_section', { section: 'external_url' });
        await sdk.client.tool('propose_draft_response', { text: 'Hello, I am asking about the notice.' });
      });
      expect(screen.queryByText(/external_url/i)).not.toBeInTheDocument();
      expect(screen.getByText('Hello, I am asking about the notice.')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: /confirm change/i }));
      expect(seen).toEqual([{ type: 'add-to-draft', text: 'Hello, I am asking about the notice.' }]);
    } finally {
      unsubscribe();
      closeDraftBox();
    }
  });

  it('removes tool handlers and queued actions when the live session ends', async () => {
    render(<AnamMyraPanel />);
    await enableConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.client.hasTool('navigate_to_section')).toBe(true));
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
      await sdk.client.tool('navigate_to_section', { section: 'privacy' });
    });
    expect(screen.getByRole('heading', { name: /myra is asking to make a change/i })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'End live conversation' }));
    await waitFor(() => expect(screen.getByText(/Live session ended/i)).toBeInTheDocument());
    expect(sdk.client.hasTool('navigate_to_section')).toBe(false);
    expect(screen.queryByRole('heading', { name: /myra is asking to make a change/i })).not.toBeInTheDocument();
    await act(async () => {
      await sdk.client.tool('navigate_to_section', { section: 'document_review' });
    });
    expect(screen.queryByRole('heading', { name: /myra is asking to make a change/i })).not.toBeInTheDocument();
  });

  it('refuses blank or oversized draft proposals and refuses replacing a pending action', async () => {
    render(<AnamMyraPanel />);
    await enableConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.client.hasTool('propose_draft_response')).toBe(true));
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
      await sdk.client.tool('propose_draft_response', { text: '   ' });
      await sdk.client.tool('propose_draft_response', { text: 'x'.repeat(4001) });
    });
    expect(screen.queryByRole('heading', { name: /myra is asking to make a change/i })).not.toBeInTheDocument();

    await act(async () => {
      await sdk.client.tool('navigate_to_section', { section: 'privacy' });
    });
    expect(screen.getByText(/open privacy and your data/i)).toBeInTheDocument();
    await act(async () => {
      await sdk.client.tool('navigate_to_section', { section: 'document_review' });
    });
    expect(screen.getByText(/open privacy and your data/i)).toBeInTheDocument();
    expect(screen.queryByText(/open document review/i)).not.toBeInTheDocument();
  });

  it('treats spoken confirmation as a review prompt and still requires the visible Confirm control', async () => {
    const seen: unknown[] = [];
    const unsubscribe = subscribeLiveAction((request) => {
      seen.push(request.action);
      return true;
    });
    try {
      render(<AnamMyraPanel />);
      await enableConsent();
      await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
      await waitFor(() => expect(sdk.client.hasTool('navigate_to_section')).toBe(true));
      await act(async () => {
        sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
        await sdk.client.tool('navigate_to_section', { section: 'privacy' });
        sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [
          { role: 'user', content: 'Yes, go ahead' },
        ]);
      });
      expect(screen.getByRole('heading', { name: /myra is asking to make a change/i })).toBeInTheDocument();
      expect(screen.getByText(/possible confirmation.*press confirm change/i)).toBeInTheDocument();
      expect(seen).toHaveLength(0);
      await userEvent.click(screen.getByRole('button', { name: /confirm change/i }));
      expect(seen).toEqual([{ type: 'navigate', section: 'privacy' }]);
    } finally {
      unsubscribe();
    }
  });

  it('cancels or corrects a pending action from speech without applying it', async () => {
    const seen: unknown[] = [];
    const unsubscribe = subscribeLiveAction((request) => {
      seen.push(request.action);
      return true;
    });
    try {
      render(<AnamMyraPanel />);
      await enableConsent();
      await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
      await waitFor(() => expect(sdk.client.hasTool('navigate_to_section')).toBe(true));
      await act(async () => {
        sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
        await sdk.client.tool('navigate_to_section', { section: 'privacy' });
        sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [
          { role: 'user', content: 'No, cancel that' },
        ]);
      });
      expect(screen.queryByRole('heading', { name: /myra is asking to make a change/i })).not.toBeInTheDocument();
      expect(screen.getByText(/cancelled by voice/i)).toBeInTheDocument();
      expect(sdk.client.addContext).toHaveBeenCalledWith(expect.stringMatching(/cancelled.*by voice/i));
      expect(seen).toHaveLength(0);

      await act(async () => {
        await sdk.client.tool('propose_draft_response', { text: 'A draft' });
        sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [
          { role: 'user', content: 'No, cancel that' },
          { role: 'user', content: 'Change it to something else' },
        ]);
      });
      expect(screen.queryByRole('heading', { name: /myra is asking to make a change/i })).not.toBeInTheDocument();
      expect(screen.getByText(/request to change this action/i)).toBeInTheDocument();
      expect(sdk.client.addContext).toHaveBeenCalledWith(expect.stringMatching(/asked to correct/i));
      expect(seen).toHaveLength(0);
    } finally {
      unsubscribe();
    }
  });

  it('does not ignore a later spoken cancellation after confirmation or ambiguity', async () => {
    render(<AnamMyraPanel />);
    await enableConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.client.hasTool('navigate_to_section')).toBe(true));
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
      await sdk.client.tool('navigate_to_section', { section: 'privacy' });
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [{ role: 'user', content: 'Yes, go ahead' }]);
    });
    expect(screen.getByRole('heading', { name: /myra is asking to make a change/i })).toBeInTheDocument();
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [
        { role: 'user', content: 'Yes, go ahead' },
        { role: 'user', content: 'No, cancel that' },
      ]);
    });
    expect(screen.queryByRole('heading', { name: /myra is asking to make a change/i })).not.toBeInTheDocument();
    expect(screen.getByText(/cancelled by voice/i)).toBeInTheDocument();
    expect(sdk.client.addContext).toHaveBeenCalledWith(expect.stringMatching(/cancelled.*by voice/i));

    await act(async () => {
      await sdk.client.tool('propose_draft_response', { text: 'A draft' });
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [
        { role: 'user', content: 'Yes, go ahead' },
        { role: 'user', content: 'No, cancel that' },
        { role: 'user', content: 'Maybe later' },
        { role: 'user', content: 'No, cancel that' },
      ]);
    });
    expect(screen.queryByRole('heading', { name: /myra is asking to make a change/i })).not.toBeInTheDocument();
    expect(screen.getByText(/cancelled by voice/i)).toBeInTheDocument();
  });

  it('processes a cancellation after the rolling caption window fills', async () => {
    render(<AnamMyraPanel />);
    await enableConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.client.hasTool('navigate_to_section')).toBe(true));
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
      await sdk.client.tool('navigate_to_section', { section: 'privacy' });
      const history = Array.from({ length: 30 }, (_, index) => ({
        id: 'user-' + index,
        role: 'user',
        content: 'Maybe later',
      }));
      history.push({ id: 'user-cancel', role: 'user', content: 'No, cancel that' });
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, history);
    });
    expect(screen.queryByRole('heading', { name: /myra is asking to make a change/i })).not.toBeInTheDocument();
    expect(screen.getByText(/cancelled by voice/i)).toBeInTheDocument();
  });

  it('detects a revised caption and processes batched cancellation before ambiguity', async () => {
    render(<AnamMyraPanel />);
    await enableConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.client.hasTool('navigate_to_section')).toBe(true));
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
      await sdk.client.tool('navigate_to_section', { section: 'privacy' });
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [
        { id: 'm1', role: 'user', content: 'Maybe later' },
        { id: 'm2', role: 'user', content: 'No, cancel that' },
        { id: 'm3', role: 'user', content: 'Maybe later' },
      ]);
    });
    expect(screen.queryByRole('heading', { name: /myra is asking to make a change/i })).not.toBeInTheDocument();
    expect(screen.getByText(/cancelled by voice/i)).toBeInTheDocument();

    await act(async () => {
      await sdk.client.tool('propose_draft_response', { text: 'A draft' });
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [
        { id: 'm1', role: 'user', content: 'Maybe later' },
        { id: 'm2', role: 'user', content: 'No, cancel that' },
        { id: 'm3', role: 'user', content: 'Maybe later' },
        { id: 'm4', role: 'user', content: 'Actually, change it' },
      ]);
    });
    expect(screen.queryByRole('heading', { name: /myra is asking to make a change/i })).not.toBeInTheDocument();
    expect(screen.getByText(/request to change this action/i)).toBeInTheDocument();
  });

  it('detects a revised caption for the same message id', async () => {
    render(<AnamMyraPanel />);
    await enableConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));
    await waitFor(() => expect(sdk.client.hasTool('navigate_to_section')).toBe(true));
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.CONNECTION_ESTABLISHED);
      await sdk.client.tool('navigate_to_section', { section: 'privacy' });
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [
        { id: 'revised', role: 'user', content: 'Maybe later' },
      ]);
    });
    expect(screen.getByRole('heading', { name: /myra is asking to make a change/i })).toBeInTheDocument();
    await act(async () => {
      sdk.client.emit(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, [
        { id: 'revised', role: 'user', content: 'No, cancel that' },
      ]);
    });
    expect(screen.queryByRole('heading', { name: /myra is asking to make a change/i })).not.toBeInTheDocument();
    expect(screen.getByText(/cancelled by voice/i)).toBeInTheDocument();
  });});

describe('AnamMyraPanel live minutes limit', () => {
  it('says the live minutes are used up and opens no call', async () => {
    anam.requestAnamToken.mockRejectedValueOnce(Object.assign(new Error('limit'), { name: 'AnamUsageLimitError' }));
    render(<AnamMyraPanel />);

    await enableConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Start conversation' }));

    expect(
      await screen.findByText(/Live calls are not available right now because the minutes for today are used up/i),
    ).toBeInTheDocument();
    expect(sdk.createClient).not.toHaveBeenCalled();
  });
});
