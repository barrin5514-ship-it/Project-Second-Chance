import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { AnamEvent, createClient, type AnamClient } from '@anam-ai/js-sdk';
import { requestAnamToken, reportAnamAttempt } from './anamClient';
import './anamTheme.css';

type Phase = 'idle' | 'connecting' | 'live' | 'stopped' | 'error';

interface Caption {
  readonly role: 'user' | 'myra';
  readonly text: string;
}

const MAX_SESSION_SECONDS = 150;

/**
 * Live Myra avatar panel. It does not start, connect or use the microphone
 * until the user explicitly presses Start. The API key stays on the server;
 * this component only receives a short-lived token. Free-tier limits are
 * respected by a 150-second cap, single session and no automatic retries.
 */
export default function AnamMyraPanel({ compact = false }: { compact?: boolean }): JSX.Element {
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [remaining, setRemaining] = useState(MAX_SESSION_SECONDS);
  const [text, setText] = useState('');
  const [captions, setCaptions] = useState<Caption[]>([]);
  const clientRef = useRef<AnamClient | null>(null);
  const attemptRef = useRef<{ id: string; csrf: string } | null>(null);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const videoId = `anam-myra-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const markStopped = useCallback(() => {
    const attempt = attemptRef.current;
    attemptRef.current = null;
    if (attempt !== null) void reportAnamAttempt({ attemptId: attempt.id, action: 'stop', csrf: attempt.csrf });
  }, []);

  const stop = useCallback(async (next: Phase = 'stopped') => {
    clearTimer();
    const client = clientRef.current;
    clientRef.current = null;
    markStopped();
    if (mountedRef.current) {
      setPhase(next);
      setMuted(false);
    }
    if (client !== null) {
      try {
        await client.stopStreaming();
      } catch {
        // The connection may already be gone; local state is still released.
      }
    }
  }, [clearTimer, markStopped]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimer();
      const client = clientRef.current;
      clientRef.current = null;
      if (client !== null) void client.stopStreaming().catch(() => undefined);
      markStopped();
    };
  }, [clearTimer, markStopped]);

  const start = useCallback(async () => {
    if (phase === 'connecting' || phase === 'live') return;
    setPhase('connecting');
    setError(null);
    setMuted(false);
    setCaptions([]);
    setRemaining(MAX_SESSION_SECONDS);
    try {
      const grant = await requestAnamToken();
      attemptRef.current = { id: grant.attemptId, csrf: grant.csrf };
      const client = createClient(grant.token, {
        api: { retry: { maxAttempts: 1 } },
        metrics: { disableClientMetrics: true },
      });
      clientRef.current = client;

      client.addListener(AnamEvent.CONNECTION_ESTABLISHED, () => {
        if (!mountedRef.current) return;
        setPhase('live');
        void reportAnamAttempt({ attemptId: grant.attemptId, action: 'started', csrf: grant.csrf });
        const deadline = Date.now() + MAX_SESSION_SECONDS * 1000;
        clearTimer();
        timerRef.current = window.setInterval(() => {
          const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
          if (mountedRef.current) setRemaining(seconds);
          if (seconds <= 0) void stop('stopped');
        }, 1000);
      });
      client.addListener(AnamEvent.CONNECTION_CLOSED, () => {
        clearTimer();
        if (!mountedRef.current) return;
        setPhase('stopped');
        setMuted(false);
        markStopped();
      });
      client.addListener(AnamEvent.MIC_PERMISSION_DENIED, () => {
        if (!mountedRef.current) return;
        setError('Microphone permission was denied. You can still use the text guide below.');
        setPhase('error');
        void stop('error');
      });
      client.addListener(AnamEvent.MESSAGE_HISTORY_UPDATED, (messages) => {
        if (!mountedRef.current) return;
        setCaptions(
          messages
            .filter((message) => typeof message.content === 'string' && message.content.trim().length > 0)
            .slice(-30)
            .map((message) => ({
              role: message.role === 'user' ? 'user' : 'myra',
              text: message.content.trim().slice(0, 2000),
            })),
        );
      });

      await client.streamToVideoElement(videoId);
      if (mountedRef.current) setPhase((current) => (current === 'connecting' ? 'live' : current));
    } catch {
      await stop('error');
      if (mountedRef.current) {
        setError('The live avatar is unavailable right now. The text guide below still works.');
      }
    }
  }, [clearTimer, markStopped, phase, stop, videoId]);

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
      setCaptions((current) => [...current, { role: 'user' as const, text: value }].slice(-30));
      setText('');
    } catch {
      setError('That text could not be sent to the live avatar. Try again or use the text guide below.');
    }
  };

  return (
    <section className="anam-live" aria-label="Live Myra avatar" data-anam-phase={phase}>
      <p className="anam-live-disclosure">
        <strong>Live AI avatar</strong> · connected through Anam. The microphone is used only after you press
        Start. Synthetic demonstration only; legal information, not legal advice. Free-tier session capped at 2:30.
      </p>

      <div className="anam-live-stage">
        <video
          ref={videoRef}
          id={videoId}
          className="anam-live-video"
          autoPlay
          playsInline
          aria-label="Myra, a live AI avatar"
        />
        {phase !== 'live' ? (
          <div className="anam-live-placeholder" aria-hidden="true">
            <span>{phase === 'connecting' ? 'Connecting live Myra…' : 'Live Myra is not connected'}</span>
          </div>
        ) : null}
      </div>

      <p className="anam-live-status" role="status" aria-live="polite">
        {phase === 'idle' && 'Not connected. Starting is your choice.'}
        {phase === 'connecting' && 'Connecting the live avatar and requesting microphone permission…'}
        {phase === 'live' && `Live. ${muted ? 'Microphone muted.' : 'Microphone on.'} ${remaining}s remaining.`}
        {phase === 'stopped' && 'Live session ended. The text guide below remains available.'}
        {phase === 'error' && 'Live avatar unavailable. The text guide below remains available.'}
      </p>

      {error !== null ? <p role="alert" className="anam-live-error">{error}</p> : null}

      <div className="anam-live-controls">
        {phase === 'live' ? (
          <>
            <button type="button" className="button-secondary" onClick={toggleMute}>
              {muted ? 'Unmute microphone' : 'Mute microphone'}
            </button>
            <button type="button" onClick={() => void stop()}>
              End live conversation
            </button>
          </>
        ) : (
          <button type="button" onClick={() => void start()} disabled={phase === 'connecting'}>
            {phase === 'connecting' ? 'Connecting…' : phase === 'error' || phase === 'stopped' ? 'Start a new live session' : 'Start live conversation'}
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

      {captions.length > 0 ? (
        <div className="anam-live-captions" aria-live="polite" aria-label="Live Myra captions">
          {captions.map((caption, index) => (
            <p key={`${caption.role}-${index}`} className={caption.role === 'user' ? 'anam-live-caption-user' : 'anam-live-caption-myra'}>
              <span className="visually-hidden">{caption.role === 'user' ? 'You: ' : 'Myra: '}</span>
              {caption.text}
            </p>
          ))}
        </div>
      ) : null}

      <p className="anam-live-limits">
        Text guide below is the fallback. Do not share real personal information. Anam may retain session data under
        its own policies; no recordings or transcripts are requested by this app.
      </p>
    </section>
  );
}
