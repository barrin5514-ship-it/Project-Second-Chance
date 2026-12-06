import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { AnamEvent, createClient, type AnamClient } from '@anam-ai/js-sdk';
import { subscribeSessionChange } from '../session/sessionSignal';
import { setMyraSpeechActive } from '../voice/browserSpeech';
import { requestAnamToken, reportAnamAttempt } from './anamClient';
import {
  ANAM_DPA_URL,
  ANAM_PLAIN_LANGUAGE_SUMMARY,
  ANAM_PRIVACY_URL,
  ANAM_PROVIDER_NAME,
  ANAM_TERMS_URL,
} from './anamDisclosure';
import {
  describeLiveAction,
  dispatchLiveAction,
  isAllowedSection,
  REVIEW_CORRECTION_FIELDS,
  type LiveActionRequest,
} from './liveJourneyActions';
import { describeVerbalIntent, detectVerbalIntent } from './myraVerbalIntent';
import './anamTheme.css';

type Phase = 'idle' | 'connecting' | 'live' | 'stopping' | 'stopped' | 'error';

interface Caption {
  readonly id: string;
  readonly role: 'user' | 'myra';
  readonly text: string;
}

const MAX_SESSION_SECONDS = 150;
const STARTUP_TIMEOUT_MS = 25_000;
const STOP_TIMEOUT_MS = 10_000;

/**
 * Live Myra avatar panel. It does not start, connect or use the microphone
 * until the user explicitly presses Start. The API key stays on the server;
 * this component only receives a short-lived token. Free-tier limits are
 * respected by a 150-second cap, single session and no automatic session-start
 * retries. The SDK may restore a dropped WebRTC transport inside the same
 * session; that does not mint another token or start another billable session.
 */
export default function AnamMyraPanel({
  compact = false,
  onActiveChange,
}: {
  compact?: boolean;
  /** Reports whether a live session may be holding the microphone (connecting, live, stopping or unconfirmed teardown). */
  onActiveChange?: (active: boolean) => void;
}): JSX.Element {
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [remaining, setRemaining] = useState(MAX_SESSION_SECONDS);
  const [text, setText] = useState('');
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [consented, setConsented] = useState(false);
  const [guardHeld, setGuardHeld] = useState(false);
  const [pendingAction, setPendingAction] = useState<LiveActionRequest | null>(null);
  const pendingActionRef = useRef<LiveActionRequest | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const captionsRef = useRef<Caption[]>([]);
  const historyRef = useRef<Caption[]>([]);
  const processedVoiceRef = useRef<Map<string, string>>(new Map());
  const clientRef = useRef<AnamClient | null>(null);
  const attemptRef = useRef<{ id: string; csrf: string } | null>(null);
  const toolUnregisterRef = useRef<Array<() => void>>([]);
  const toolActionGenerationRef = useRef(0);
  const sessionTimerRef = useRef<number | null>(null);
  const startupTimerRef = useRef<number | null>(null);
  const stopTimeoutRef = useRef<number | null>(null);
  const startupPromiseRef = useRef<Promise<void> | null>(null);
  const startupWatchdogRef = useRef<number | null>(null);
  const cancelPhaseRef = useRef<'stopped' | 'error'>('stopped');
  const stoppingRef = useRef(false);
  // Set once a live teardown fails or times out. The client is dropped at that
  // point, so no later stop can confirm teardown; only a reload clears it.
  const teardownUnconfirmedRef = useRef(false);
  const generationRef = useRef(0);
  const mountedRef = useRef(true);
  const videoId = `anam-myra-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const clearTimers = useCallback(() => {
    if (sessionTimerRef.current !== null) {
      window.clearInterval(sessionTimerRef.current);
      sessionTimerRef.current = null;
    }
    if (startupTimerRef.current !== null) {
      window.clearTimeout(startupTimerRef.current);
      startupTimerRef.current = null;
    }
    if (stopTimeoutRef.current !== null) {
      window.clearTimeout(stopTimeoutRef.current);
      stopTimeoutRef.current = null;
    }
    if (startupWatchdogRef.current !== null) {
      window.clearTimeout(startupWatchdogRef.current);
      startupWatchdogRef.current = null;
    }
  }, []);

  const clearToolHandlers = useCallback(() => {
    for (const unregister of toolUnregisterRef.current) {
      try {
        unregister();
      } catch {
        // A closing SDK client may already have dropped its handlers.
      }
    }
    toolUnregisterRef.current = [];
  }, []);

  /**
   * Release the one-attempt slot only after teardown has actually completed.
   * Keeping the guarded slot on a failed teardown prevents a second live
   * session from starting while the first may still be alive.
   */
  const releaseAttempt = useCallback(async () => {
    const attempt = attemptRef.current;
    attemptRef.current = null;
    if (attempt !== null) {
      await reportAnamAttempt({ attemptId: attempt.id, action: 'stop', csrf: attempt.csrf });
    }
  }, []);

  const stopStreamingBounded = useCallback(async (client: AnamClient): Promise<boolean> => {
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error('stop-timeout')), STOP_TIMEOUT_MS);
        stopTimeoutRef.current = timer;
        void client.stopStreaming().then(
          () => {
            window.clearTimeout(timer);
            resolve();
          },
          () => {
            window.clearTimeout(timer);
            reject(new Error('stop-failed'));
          },
        );
      });
      return true;
    } catch {
      return false;
    }
  }, []);

  /**
   * Finish a cancelled startup only after the SDK's pending start settles. The
   * SDK can resolve stopStreaming() before its internal streaming client exists,
   * so the attempt guard must stay held until this late teardown actually ends.
   */
  const settleAfterStartup = useCallback(async (
    client: AnamClient,
    attempt: { id: string; csrf: string } | null,
    next: 'stopped' | 'error',
  ) => {
    if (stoppingRef.current) return;
    stoppingRef.current = true;
    if (startupWatchdogRef.current !== null) {
      window.clearTimeout(startupWatchdogRef.current);
      startupWatchdogRef.current = null;
    }
    const cleaned = await stopStreamingBounded(client);
    if (cleaned) {
      if (attempt !== null && attemptRef.current?.id === attempt.id) {
        attemptRef.current = null;
        await reportAnamAttempt({ attemptId: attempt.id, action: 'stop', csrf: attempt.csrf });
      }
      if (mountedRef.current) {
        setGuardHeld(false);
        setConsented(false);
        if (next === 'error') {
          setError('The live avatar did not start. The text guide below still works.');
        }
        setPhase(next);
      }
    } else if (mountedRef.current) {
      setGuardHeld(true);
      setError('The live session may still be closing. Reload the page before starting another live session.');
      setPhase('error');
    }
    stoppingRef.current = false;
  }, [stopStreamingBounded]);

  const stopInternal = useCallback(async (next: Phase, message?: string) => {
    generationRef.current += 1;
    toolActionGenerationRef.current += 1;
    clearTimers();
    clearToolHandlers();
    pendingActionRef.current = null;
    setPendingAction(null);
    setVoiceNotice(null);
    const client = clientRef.current;
    const attempt = attemptRef.current;

    // The SDK can still be creating its internal streaming client. Stopping it
    // now may resolve without ending that pending start, so keep the attempt
    // guard and wait for start() to settle before tearing down and releasing.
    if (startupPromiseRef.current !== null) {
      cancelPhaseRef.current = next === 'error' ? 'error' : 'stopped';
      if (mountedRef.current) {
        setPhase('stopping');
        setMuted(false);
        setConsented(false);
        setGuardHeld(true);
      }
      startupWatchdogRef.current = window.setTimeout(() => {
        if (!mountedRef.current) return;
        setGuardHeld(true);
        setError('The live session may still be closing. Reload the page before starting another live session.');
        setPhase('error');
      }, 30_000);
      return;
    }

    if (stoppingRef.current) return;
    stoppingRef.current = true;
    if (mountedRef.current) {
      setPhase('stopping');
      setMuted(false);
      setConsented(false);
    }
    // With no client left after an unconfirmed teardown (for example a later
    // sign-in or sign-out), there is nothing to stop, which is not a confirmed
    // teardown: keep the attempt guard and browser speech held.
    let cleanupFailed = client === null && teardownUnconfirmedRef.current;
    if (client !== null) {
      cleanupFailed = !(await stopStreamingBounded(client));
    }
    if (cleanupFailed) teardownUnconfirmedRef.current = true;
    clientRef.current = null;
    if (!cleanupFailed) {
      if (attempt !== null) await releaseAttempt();
      if (mountedRef.current) {
        setGuardHeld(false);
        if (next === 'error') {
          setError(message ?? 'The live avatar is unavailable right now. The text guide below still works.');
          setPhase('error');
        } else {
          setPhase(next);
        }
      }
    } else if (mountedRef.current) {
      // Do not release the guard or claim a clean stop: the provider may still
      // have an active session. A page reload is required before another start.
      setGuardHeld(true);
      setError('The live session may still be closing. Reload the page before starting another live session.');
      setPhase('error');
    }
    stoppingRef.current = false;
  }, [clearTimers, clearToolHandlers, releaseAttempt, stopStreamingBounded]);

  // Authentication/session changes are a privacy boundary: never leave a live
  // Anam session, a pending token request or its transcript attached to a
  // different sign-in state.
  useEffect(
    () =>
      subscribeSessionChange(() => {
        // Always invalidate the generation, including the window before the
        // token response has created any client/attempt/startup reference.
        generationRef.current += 1;
        toolActionGenerationRef.current += 1;
        clearTimers();
        clearToolHandlers();
        pendingActionRef.current = null;
        setPendingAction(null);
        setConsented(false);
        setCaptions([]);
        historyRef.current = [];
        processedVoiceRef.current = new Map();
        setText('');
        if (clientRef.current !== null || attemptRef.current !== null || startupPromiseRef.current !== null) {
          void stopInternal('stopped');
        } else {
          setPhase('idle');
          setError(null);
        }
      }),
    [clearTimers, stopInternal],
  );

  // Myra may speak from the moment a live session starts connecting until its
  // teardown is confirmed. Browser read-aloud is cancelled and refused for that
  // whole span, including a failed or timed-out teardown (guardHeld), which may
  // leave the session open. Unmount releases it only after teardown completes.
  const speechSourceId = useId();
  const guardHeldRef = useRef(false);
  useEffect(() => {
    guardHeldRef.current = guardHeld;
    setMyraSpeechActive(
      speechSourceId,
      guardHeld || phase === 'connecting' || phase === 'live' || phase === 'stopping',
    );
  }, [guardHeld, phase, speechSourceId]);

  const active = guardHeld || phase === 'connecting' || phase === 'live' || phase === 'stopping';
  useEffect(() => {
    onActiveChange?.(active);
  }, [active, onActiveChange]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      generationRef.current += 1;
      toolActionGenerationRef.current += 1;
      clearTimers();
      clearToolHandlers();
      const client = clientRef.current;
      const attempt = attemptRef.current;
      const startup = startupPromiseRef.current;
      clientRef.current = null;
      attemptRef.current = null;
      // An earlier teardown already failed or timed out and nothing is left to
      // retry: the session may still be open, so browser speech stays blocked.
      const teardownUnconfirmed = guardHeldRef.current && client === null && startup === null;
      // Do not report the attempt stopped or release browser speech until any
      // pending SDK startup has settled and teardown has actually completed. If
      // teardown fails or never settles, keep the server-side attempt guard (it
      // expires server-side) and keep browser speech blocked.
      void (async () => {
        if (startup !== null) {
          try {
            await startup;
          } catch {
            // A failed startup still needs a teardown attempt below.
          }
        }
        if (client !== null) {
          const cleaned = await stopStreamingBounded(client);
          if (!cleaned) return;
        }
        if (teardownUnconfirmed) return;
        setMyraSpeechActive(speechSourceId, false);
        if (attempt !== null) {
          await reportAnamAttempt({ attemptId: attempt.id, action: 'stop', csrf: attempt.csrf });
        }
      })();
    };
  }, [clearTimers, clearToolHandlers, speechSourceId, stopStreamingBounded]);

  const start = useCallback(async () => {
    if (stoppingRef.current) return;
    if (phase === 'connecting' || phase === 'live' || phase === 'stopping') return;
    if (!consented) return;
    if (attemptRef.current !== null || guardHeld) {
      setError('The previous live session is still closing. Reload the page before starting another one.');
      return;
    }

    const generation = generationRef.current + 1;
    generationRef.current = generation;
    setPhase('connecting');
    setError(null);
    setMuted(false);
    setCaptions([]);
    historyRef.current = [];
    processedVoiceRef.current = new Map();
    setRemaining(MAX_SESSION_SECONDS);

    startupTimerRef.current = window.setTimeout(() => {
      if (generation !== generationRef.current) return;
      void stopInternal('error', 'The live avatar did not connect in time. The text guide below still works.');
    }, STARTUP_TIMEOUT_MS);

    try {
      const grant = await requestAnamToken();
      if (generation !== generationRef.current || !mountedRef.current) {
        // The user closed/stopped while the token was in flight. Never create a
        // late client; release the minted attempt immediately.
        void reportAnamAttempt({ attemptId: grant.attemptId, action: 'stop', csrf: grant.csrf });
        return;
      }
      attemptRef.current = { id: grant.attemptId, csrf: grant.csrf };
      const client = createClient(grant.token, {
        // Session-start HTTP retry is disabled. Transport reconnection by the
        // SDK stays inside the same already-started session; it does not mint a
        // new token or create another billable session.
        api: { retry: { maxAttempts: 1 } },
        metrics: { disableClientMetrics: true },
      });
      clientRef.current = client;

      // These handlers only run if the owner-configured Anam persona exposes
      // the matching client tools. They queue an action for explicit user
      // confirmation; the tool never changes the page or a field by itself.
      if (typeof client.registerToolCallHandler === 'function') {
        toolActionGenerationRef.current += 1;
        const toolGeneration = toolActionGenerationRef.current;
        const queueAction = (request: LiveActionRequest): boolean => {
          if (
            toolGeneration !== toolActionGenerationRef.current ||
            generation !== generationRef.current ||
            !mountedRef.current ||
            pendingActionRef.current !== null
          ) {
            return false;
          }
          processedVoiceRef.current = new Map(
            historyRef.current.filter((caption) => caption.role === 'user').map((caption) => [caption.id, caption.text]),
          );
          setVoiceNotice(null);
          pendingActionRef.current = request;
          setPendingAction(request);
          return true;
        };
        toolUnregisterRef.current.push(
          client.registerToolCallHandler('navigate_to_section', {
            onStart: async (payload) => {
              const section = payload.arguments?.section;
              if (!isAllowedSection(section)) {
                return JSON.stringify({ status: 'rejected', reason: 'unsupported_section' });
              }
              const accepted = queueAction({
                action: { type: 'navigate', section },
                description: describeLiveAction({ type: 'navigate', section }),
              });
              return accepted
                ? JSON.stringify({ status: 'awaiting_user_confirmation' })
                : JSON.stringify({ status: 'rejected', reason: 'action_not_available' });
            },
          }),
          client.registerToolCallHandler('propose_draft_response', {
            onStart: async (payload) => {
              const text = payload.arguments?.text;
              if (typeof text !== 'string' || text.trim().length === 0 || text.length > 4000) {
                return JSON.stringify({ status: 'rejected', reason: 'invalid_text' });
              }
              const action = { type: 'fill-draft-response' as const, text: text.trim() };
              const accepted = queueAction({ action, description: describeLiveAction(action) });
              return accepted
                ? JSON.stringify({ status: 'awaiting_user_confirmation' })
                : JSON.stringify({ status: 'rejected', reason: 'action_not_available' });
            },
          }),
          client.registerToolCallHandler('propose_review_correction', {
            onStart: async (payload) => {
              const field = payload.arguments?.field;
              const text = payload.arguments?.text;
              if (
                !REVIEW_CORRECTION_FIELDS.includes(field as (typeof REVIEW_CORRECTION_FIELDS)[number]) ||
                typeof text !== 'string' ||
                text.trim().length === 0 ||
                text.length > 2000
              ) {
                return JSON.stringify({ status: 'rejected', reason: 'invalid_correction' });
              }
              const action = {
                type: 'prefill-review-correction' as const,
                field: field as (typeof REVIEW_CORRECTION_FIELDS)[number],
                text: text.trim(),
              };
              const accepted = queueAction({ action, description: describeLiveAction(action) });
              return accepted
                ? JSON.stringify({ status: 'awaiting_user_confirmation' })
                : JSON.stringify({ status: 'rejected', reason: 'action_not_available' });
            },
          }),
        );
      }

      client.addListener(AnamEvent.CONNECTION_ESTABLISHED, () => {
        if (generation !== generationRef.current || !mountedRef.current) return;
        if (startupTimerRef.current !== null) {
          window.clearTimeout(startupTimerRef.current);
          startupTimerRef.current = null;
        }
        if (startupWatchdogRef.current !== null) {
          window.clearTimeout(startupWatchdogRef.current);
          startupWatchdogRef.current = null;
        }
        startupPromiseRef.current = null;
        setPhase('live');
        void reportAnamAttempt({ attemptId: grant.attemptId, action: 'started', csrf: grant.csrf });
        const deadline = Date.now() + MAX_SESSION_SECONDS * 1000;
        sessionTimerRef.current = window.setInterval(() => {
          const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
          if (mountedRef.current) setRemaining(seconds);
          if (seconds <= 0) void stopInternal('stopped');
        }, 1000);
      });
      client.addListener(AnamEvent.CONNECTION_CLOSED, () => {
        if (generation !== generationRef.current) return;
        generationRef.current += 1;
        toolActionGenerationRef.current += 1;
        clearTimers();
        clearToolHandlers();
        pendingActionRef.current = null;
        setPendingAction(null);
        startupPromiseRef.current = null;
        clientRef.current = null;
        attemptRef.current = null;
        const attempt = { id: grant.attemptId, csrf: grant.csrf };
        void reportAnamAttempt({ attemptId: attempt.id, action: 'stop', csrf: attempt.csrf });
        if (mountedRef.current) {
          setPhase('stopped');
          setMuted(false);
          setConsented(false);
          setGuardHeld(false);
          historyRef.current = [];
          processedVoiceRef.current = new Map();
        }
      });
      client.addListener(AnamEvent.MIC_PERMISSION_DENIED, () => {
        if (generation !== generationRef.current) return;
        void stopInternal('error', 'Microphone permission was denied. You can still use the text guide below.');
      });
      client.addListener(AnamEvent.MESSAGE_HISTORY_UPDATED, (messages) => {
        if (generation !== generationRef.current || !mountedRef.current) return;
        const next = messages
          .filter((message) => typeof message.content === 'string' && message.content.trim().length > 0)
          .map((message, index) => ({
            id: typeof message.id === 'string' && message.id.length > 0 ? message.id : `message-${index}`,
            role: message.role === 'user' ? ('user' as const) : ('myra' as const),
            text: message.content.trim().slice(0, 2000),
          }));
        historyRef.current = next;
        captionsRef.current = next.slice(-30);
        setCaptions(captionsRef.current);
      });

      // This only initiates the connection. The panel does not claim "live"
      // until CONNECTION_ESTABLISHED fires; the startup timer above bounds it.
      const streamPromise = client.streamToVideoElement(videoId);
      startupPromiseRef.current = streamPromise;
      let streamFailed = false;
      try {
        await streamPromise;
      } catch {
        streamFailed = true;
      }
      if (startupPromiseRef.current === streamPromise) startupPromiseRef.current = null;

      if (generation !== generationRef.current) {
        if (mountedRef.current) {
          // Cancellation happened while the SDK was creating its session. Do
          // not release the attempt until this late startup is torn down.
          await settleAfterStartup(client, attemptRef.current, cancelPhaseRef.current);
        }
        return;
      }
      if (streamFailed) await stopInternal('error');
    } catch {
      if (generation === generationRef.current) {
        await stopInternal('error');
      }
    }
  }, [clearTimers, consented, guardHeld, phase, settleAfterStartup, stopInternal, videoId]);

  const toggleMute = () => {
    const client = clientRef.current;
    if (client === null) return;
    const state = muted ? client.unmuteInputAudio() : client.muteInputAudio();
    setMuted(state.isMuted);
  };

  const sendText = (event: FormEvent) => {
    event.preventDefault();
    const value = text.trim();
    const client = clientRef.current;
    if (value.length === 0 || client === null || phase !== 'live') return;
    try {
      client.sendUserMessage(value);
      setCaptions((current) => [...current, { id: 'typed-' + String(Date.now()), role: 'user' as const, text: value }].slice(-30));
      setText('');
    } catch {
      setError('That text could not be sent to the live avatar. Try again or use the text guide below.');
    }
  };

  useEffect(() => {
    if (pendingAction === null) return;
    const newUserCaptions = historyRef.current.filter(
      (caption) => caption.role === 'user' && processedVoiceRef.current.get(caption.id) !== caption.text,
    );
    if (newUserCaptions.length === 0) return;
    let terminalIntent: 'cancel' | 'correction' | null = null;
    let confirmed = false;
    for (const caption of newUserCaptions) {
      processedVoiceRef.current.set(caption.id, caption.text);
      const intent = detectVerbalIntent(caption.text);
      if (intent === 'cancel' || intent === 'correction') {
        terminalIntent = intent;
        break;
      }
      if (intent === 'confirm') confirmed = true;
    }
    if (terminalIntent === null) {
      if (confirmed) setVoiceNotice(describeVerbalIntent('confirm'));
      return;
    }
    // Cancellation/correction is safe to apply immediately because it changes
    // nothing. Myra is told what the user said so she can correct her proposal.
    pendingActionRef.current = null;
    setPendingAction(null);
    setVoiceNotice(describeVerbalIntent(terminalIntent));
    const client = clientRef.current;
    try {
      if (client !== null && typeof client.addContext === 'function') {
        client.addContext(
          terminalIntent === 'cancel'
            ? 'The user cancelled the pending app action by voice. Nothing was changed.'
            : 'The user asked to correct the pending app action by voice. Nothing was applied. Offer a corrected proposal and ask again.',
        );
      }
    } catch {
      // The pending action is already dismissed locally.
    }
  }, [captions, pendingAction]);

  const confirmPendingAction = () => {
    const request = pendingActionRef.current;
    if (request === null) return;
    pendingActionRef.current = null;
    setPendingAction(null);
    const handled = dispatchLiveAction(request);
    const client = clientRef.current;
    try {
      if (client !== null && typeof client.addContext === 'function') {
        client.addContext(
          handled
            ? `The user confirmed this app action: ${request.description}. It was applied in the application.`
            : `The user confirmed this app action, but it was not available on the current page: ${request.description}.`,
        );
      }
    } catch {
      // The visual confirmation already succeeded or failed independently.
    }
    if (!handled) {
      setError('That action was not available on this page. Nothing was changed.');
    }
  };

  const cancelPendingAction = () => {
    const request = pendingActionRef.current;
    pendingActionRef.current = null;
    setPendingAction(null);
    setVoiceNotice(null);
    const client = clientRef.current;
    try {
      if (client !== null && typeof client.addContext === 'function') {
        client.addContext(`The user declined this app action: ${request?.description ?? 'the proposed action'}. Nothing was changed.`);
      }
    } catch {
      // Cancellation is complete in the UI even if context delivery fails.
    }
  };

  return (
    <section className="anam-live" aria-label="Live Myra avatar" data-anam-phase={phase}>
      <p className="anam-live-disclosure">
        <strong>Live Anam AI avatar</strong> &middot; Myra&rsquo;s face and voice are generated by {ANAM_PROVIDER_NAME}. The
        microphone is used only after you press Start. Your camera stays off. Synthetic demonstration only; legal
        information, not legal advice. Free-tier session capped at 2:30.
      </p>

      <div className="anam-live-stage">
        <video
          className="anam-live-video"
          id={videoId}
          autoPlay
          playsInline
          aria-label="Myra, a live AI avatar"
        />
        {phase !== 'live' ? (
          <div className="anam-live-placeholder" aria-hidden="true">
            <img className="anam-live-placeholder-portrait" src="/myra-avatar.png" alt="" width="196" height="196" />
            <span>
              {phase === 'connecting' && 'Connecting live Myra...'}
              {phase === 'stopping' && 'Ending live conversation...'}
              {(phase === 'idle' || phase === 'stopped' || phase === 'error') && 'Live Myra is not connected'}
            </span>
          </div>
        ) : null}
      </div>

      <p className="anam-live-status" role="status" aria-live="polite">
        {phase === 'idle' && 'Not connected. Starting is your choice.'}
        {phase === 'connecting' && 'Connecting the live avatar and requesting microphone permission...'}
        {phase === 'live' && `Live. ${muted ? 'Microphone muted.' : 'Microphone on.'} ${remaining}s remaining.`}
        {phase === 'stopping' && 'Ending the live session and releasing the connection...'}
        {phase === 'stopped' && 'Live session ended. The text guide below remains available.'}
        {phase === 'error' && (guardHeld ? 'Live session may still be closing. Reload before starting again.' : 'Live avatar unavailable. The text guide below remains available.')}
      </p>

      {error !== null ? <p role="alert" className="anam-live-error">{error}</p> : null}

      <details className="anam-live-details" open>
        <summary>What Anam receives and keeps</summary>
        <p>{ANAM_PLAIN_LANGUAGE_SUMMARY}</p>
        <ul>
          <li>Anam receives microphone audio while the session is connected and unmuted, plus any text you send.</li>
          <li>This app does not turn on your camera. The video you see is Myra&rsquo;s generated avatar.</li>
          <li>
            This app asks Anam to turn off recording and transcripts. Anam&rsquo;s documentation explains that this is
            not Zero Data Retention and that other session information may still be kept.
          </li>
          <li>
            Project Second Chance does not save live audio, video or captions on its servers. Captions stay in this
            browser tab until you clear them or leave the page.
          </li>
          <li>
            The live avatar is not case-aware: it does not receive your case details, documents or permissions from the
            local text guide.
          </li>
        </ul>
        <p>
          Read Anam&rsquo;s{' '}
          <a href={ANAM_PRIVACY_URL} rel="noreferrer noopener" target="_blank">
            Privacy Policy
          </a>
          ,{' '}
          <a href={ANAM_TERMS_URL} rel="noreferrer noopener" target="_blank">
            Terms of Service
          </a>{' '}
          and{' '}
          <a href={ANAM_DPA_URL} rel="noreferrer noopener" target="_blank">
            Data Processing Addendum
          </a>
          . Anam&rsquo;s policies apply in addition to this app&rsquo;s synthetic-only rules.
        </p>
      </details>

      {phase !== 'live' && phase !== 'connecting' && phase !== 'stopping' ? (
        <div className="anam-live-consent">
          <input
            id={`${videoId}-consent`}
            type="checkbox"
            checked={consented}
            onChange={(event) => setConsented(event.target.checked)}
          />
          <label htmlFor={`${videoId}-consent`}>
            I agree to a live Anam avatar session. I understand that Anam receives my microphone audio and typed
            messages to create Myra&rsquo;s voice and animated face; my camera stays off; this is an AI, not a person;
            I will use synthetic information only and will not enter real personal or legal information; and I can
            end the session at any time.
          </label>
        </div>
      ) : null}

      <div className="anam-live-controls">
        {phase === 'live' ? (
          <>
            <button type="button" className="button-secondary" onClick={toggleMute}>
              {muted ? 'Unmute microphone' : 'Mute microphone'}
            </button>
            <button type="button" onClick={() => void stopInternal('stopped')}>
              End live conversation
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => void start()}
            disabled={!consented || phase === 'connecting' || phase === 'stopping' || guardHeld}
          >
            {phase === 'connecting'
              ? 'Connecting...'
              : phase === 'stopping'
                ? 'Ending...'
                : phase === 'error' || phase === 'stopped'
                  ? 'Start a new live session'
                  : 'Start live conversation'}
          </button>
        )}
      </div>

      {phase === 'live' ? (
        <form className="anam-live-text" aria-label="Send a text message to the live Myra" onSubmit={sendText}>
          <label htmlFor={`${videoId}-text`}>Type to Myra instead of speaking</label>
          <div className="anam-live-text-row">
            <input
              id={`${videoId}-text`}
              value={text}
              maxLength={500}
              autoComplete="off"
              placeholder="Ask about a notice or what to do next"
              onChange={(event) => setText(event.target.value)}
            />
            <button type="submit" disabled={text.trim().length === 0}>Send</button>
          </div>
        </form>
      ) : null}

      {phase === 'live' && pendingAction !== null ? (
        <section className="anam-live-action" aria-labelledby="anam-live-action-heading">
          <h3 id="anam-live-action-heading">Myra is asking to make a change</h3>
          <p>{pendingAction.description}.</p>
          {pendingAction.action.type === 'fill-draft-response' ? (
            <blockquote className="anam-live-action-preview">{pendingAction.action.text}</blockquote>
          ) : null}
          {pendingAction.action.type === 'prefill-review-correction' ? (
            <blockquote className="anam-live-action-preview">{pendingAction.action.text}</blockquote>
          ) : null}
          <p className="anam-live-action-note">
            Nothing changes until you confirm. You can speak your answer, but the app still asks you to review and
            press Confirm change. You can also cancel.
          </p>
          <div className="anam-live-action-buttons">
            <button type="button" className="button-secondary" onClick={cancelPendingAction}>
              Cancel
            </button>
            <button type="button" onClick={confirmPendingAction}>
              Confirm change
            </button>
          </div>
        </section>
      ) : null}

      {phase === 'live' && voiceNotice !== null ? (
        <p className="anam-live-voice-notice" role="status" aria-live="polite">
          {voiceNotice}
        </p>
      ) : null}

      {captions.length > 0 ? (
        <>
          <div className="anam-live-captions" aria-live="polite" aria-label="Live Myra captions">
            {captions.map((caption, index) => (
              <p key={`${caption.role}-${index}`} className={caption.role === 'user' ? 'anam-live-caption-user' : 'anam-live-caption-myra'}>
                <span className="visually-hidden">{caption.role === 'user' ? 'You: ' : 'Myra: '}</span>
                {caption.text}
              </p>
            ))}
          </div>
          {phase !== 'live' ? (
            <button type="button" className="button-quiet" onClick={() => setCaptions([])}>
              Clear live transcript
            </button>
          ) : null}
        </>
      ) : null}

      <p className="anam-live-limits">
        <strong>Local text guide:</strong> the written guide below uses pre-written or local simulated answers and does
        not use your microphone or contact Anam. <strong>Live avatar:</strong> only starts if you tick the box and press
        Start. Ending the live session stops new audio and closes the connection, but it cannot erase information Anam
        already received. Do not share real personal information.
      </p>
    </section>
  );
}
