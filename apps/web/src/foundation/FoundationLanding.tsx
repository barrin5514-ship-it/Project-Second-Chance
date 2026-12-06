import { useEffect, useId, useRef, useState } from 'react';
import { fetchHealth, type HealthResponse } from '../api/health';
import DashIcon from '../dashboard/DashIcon';
import { setMyraSpeechActive } from '../voice/browserSpeech';
import VoiceControl from '../voice/VoiceControl';
import './foundation.css';

interface FoundationLandingProps {
  /** Injected by tests; production uses the validated same-origin client. */
  loadHealth?: () => Promise<HealthResponse>;
}

type HealthStatus = 'checking' | 'ready' | 'unavailable';

const STATUS_COPY: Record<HealthStatus, string> = {
  checking: 'Checking the local demo service...',
  ready: 'Local demo service available in fictional-data mode.',
  unavailable: 'The local demo service is unavailable right now.',
};

const MYRA_INTRO = [
  "Hello, I'm Myra. Welcome to Project Second Chance.",
  "Whether you're navigating the criminal justice system, rebuilding your life after incarceration, facing employment barriers, or struggling to understand important legal documents, we're here to offer clarity and support.",
  "You don't need to understand complicated legal language or be comfortable with technology. You can simply talk to me, and we can work through things together, one step at a time.",
  "I'm not an attorney, but I can help you understand information, explore resources and find qualified legal assistance.",
  "Whenever you're ready, we can get started.",
].join(' ');

const CAPABILITIES = [
  { title: 'Understand Documents', href: '/dashboard/review', icon: 'document' as const },
  { title: 'Find Employment', href: '/dashboard/employment-notice', icon: 'briefcase' as const },
  { title: 'Access Legal Support', href: '/dashboard/legal-support', icon: 'court' as const },
  { title: 'Create an Action Plan', href: '/dashboard/action-plan', icon: 'plan' as const },
] as const;

const CAPTIONS = [
  { start: 2, end: 6.2, text: "Hello, I'm Myra. Welcome to Project Second Chance." },
  {
    start: 6.2,
    end: 19.6,
    text: "Whether you're navigating the criminal justice system, rebuilding your life after incarceration, facing employment barriers, or struggling to understand important legal documents, we're here to offer clarity and support.",
  },
  {
    start: 19.6,
    end: 29.8,
    text: "You don't need to understand complicated legal language or be comfortable with technology. You can simply talk to me, and we can work through things together, one step at a time.",
  },
  {
    start: 29.8,
    end: 37,
    text: "I'm not an attorney, but I can help you understand information, explore resources and find qualified legal assistance.",
  },
  { start: 37, end: 41.2, text: "Whenever you're ready, we can get started." },
] as const;

function captionAt(time: number): string {
  return CAPTIONS.find((cue) => time >= cue.start && time < cue.end)?.text ?? '';
}

/**
 * Public landing page. It introduces Myra with a locally served prerecorded
 * Anam avatar video. It never starts a live session, requests the microphone or
 * contacts a provider. The transcript and captions remain available.
 */
export default function FoundationLanding({ loadHealth = fetchHealth }: FoundationLandingProps): JSX.Element {
  const [status, setStatus] = useState<HealthStatus>('checking');
  const [attempt, setAttempt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [captionText, setCaptionText] = useState('');
  const [videoError, setVideoError] = useState(false);
  const [voiceInviteActive, setVoiceInviteActive] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const reduceMotionRef = useRef(false);
  const userPausedRef = useRef(false);
  const hoverTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    setStatus('checking');
    loadHealth().then(
      () => {
        if (active) setStatus('ready');
      },
      () => {
        if (active) setStatus('unavailable');
      },
    );
    return () => {
      active = false;
    };
  }, [loadHealth, attempt]);

  useEffect(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      reduceMotionRef.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    const markInteracted = () => setHasInteracted(true);
    window.addEventListener('pointerdown', markInteracted, { once: true });
    window.addEventListener('keydown', markInteracted, { once: true });
    return () => {
      window.removeEventListener('pointerdown', markInteracted);
      window.removeEventListener('keydown', markInteracted);
      if (hoverTimerRef.current !== null) window.clearTimeout(hoverTimerRef.current);
      videoRef.current?.pause();
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (video === null) return;
    video.volume = volume;
    const track = video.textTracks[0];
    // Native cues are hidden: the app renders one readable caption bar above
    // the integrated nameplate so cues cannot be obscured by the overlay.
    if (track !== undefined) track.mode = 'hidden';
    setCaptionText(captionsOn ? captionAt(video.currentTime) : '');
  }, [volume, captionsOn]);

  // Myra's prerecorded introduction is Myra speaking: browser read-aloud is
  // cancelled and refused while it plays so the voices never overlap.
  const speechSourceId = useId();
  useEffect(() => {
    setMyraSpeechActive(speechSourceId, playing);
  }, [playing, speechSourceId]);
  useEffect(() => () => setMyraSpeechActive(speechSourceId, false), [speechSourceId]);

  const startPlayback = async (): Promise<void> => {
    const video = videoRef.current;
    if (video === null) return;
    userPausedRef.current = false;
    setHasInteracted(true);
    if (video.ended) video.currentTime = 0;
    try {
      await video.play();
      setVideoError(false);
    } catch {
      setVideoError(true);
    }
  };

  const clearHoverTimer = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  };

  const togglePlayback = () => {
    const video = videoRef.current;
    if (video === null) return;
    clearHoverTimer();
    if (video.paused) void startPlayback();
    else {
      userPausedRef.current = true;
      video.pause();
    }
  };

  const replay = async (): Promise<void> => {
    const video = videoRef.current;
    if (video === null) return;
    clearHoverTimer();
    video.pause();
    video.currentTime = 0;
    await startPlayback();
  };

  /**
   * Deliberate hover support: only after the visitor has interacted, never on
   * keyboard focus, never after an explicit pause, and only after a short dwell
   * so moving the pointer to the play control does not start and then toggle
   * playback. This avoids surprising audio and preserves pause control.
   */
  const scheduleHoverPlayback = () => {
    const video = videoRef.current;
    clearHoverTimer();
    if (
      video === null ||
      !hasInteracted ||
      userPausedRef.current ||
      reduceMotionRef.current ||
      !video.paused ||
      video.ended
    ) {
      return;
    }
    hoverTimerRef.current = window.setTimeout(() => {
      hoverTimerRef.current = null;
      const current = videoRef.current;
      if (current !== null && current.paused && !userPausedRef.current && !current.ended) {
        void startPlayback();
      }
    }, 700);
  };

  return (
    <main id="landing-main" className="landing" tabIndex={-1}>
      <a className="psc-skip-link" href="#landing-content">Skip to main content</a>
      <header className="landing-header">
        <a className="landing-brand" href="/" aria-label="Project Second Chance home">
          <span className="landing-brand-mark" aria-hidden="true">
            <DashIcon name="court" size={44} />
          </span>
          <span className="landing-brand-copy">
            <span className="landing-brand-title">Project Second Chance</span>
            <span className="landing-brand-subtitle">Guidance &middot; Resources &middot; Opportunity</span>
          </span>
        </a>
        <nav className="landing-header-nav" aria-label="Primary">
          <a href="/legal">About</a>
          <a href="#capabilities">Resources</a>
          <a href="/dashboard/privacy">Privacy</a>
          <a className="landing-signin" href="/account">
            Sign In
          </a>
        </nav>
      </header>

      <section id="landing-content" className="landing-hero" aria-labelledby="landing-hero-heading" tabIndex={-1}>
        <div className="landing-hero-copy">
          <p className="landing-eyebrow">Your next chapter starts here</p>
          <h1 id="landing-hero-heading">Navigate life&rsquo;s next steps with clarity and support.</h1>
          <p className="landing-hero-lead">
            Understand documents, explore resources, find legal assistance and create a practical plan with Myra,
            your AI guidance assistant.
          </p>
          <div className="landing-hero-actions">
            <a className="landing-get-started" href="/account">
              Get Started
              <DashIcon name="arrow" size={20} />
            </a>
            <a className="landing-meet-myra" href="#myra-introduction">
              Meet Myra
              <span aria-hidden="true">&#9654;</span>
            </a>
          </div>
        </div>

        <section className="landing-myra" id="myra-introduction" aria-labelledby="landing-myra-heading">
          <div
            className="landing-video-frame"
            onMouseEnter={scheduleHoverPlayback}
            onMouseLeave={clearHoverTimer}
            data-playing={playing ? 'true' : 'false'}
          >
            <video
              ref={videoRef}
              className="landing-video"
              poster="/myra-intro-poster.jpg"
              preload="metadata"
              playsInline
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onEnded={() => {
                setPlaying(false);
                setVoiceInviteActive(false);
                userPausedRef.current = true;
                setCaptionText('');
              }}
              onTimeUpdate={(event) => {
                const time = event.currentTarget.currentTime;
                setVoiceInviteActive(time >= 19.6 && time < 30);
                if (!captionsOn) return;
                setCaptionText(captionAt(time));
              }}
              onError={() => setVideoError(true)}
              onClick={togglePlayback}
              aria-label="Prerecorded Myra introduction"
            >
              <source src="/myra-intro.mp4" type="video/mp4" />
              <track default kind="captions" src="/myra-intro.vtt" srcLang="en" label="English" />
            </video>
            <button
              type="button"
              className="landing-voice-trigger"
              data-invite={voiceInviteActive ? 'true' : undefined}
              onClick={() => window.dispatchEvent(new CustomEvent('psc-open-voice-help'))}
              aria-label="Open voice help: local browser voice controls, not Myra"
              aria-describedby="landing-voice-offer"
              title="Voice help"
            >
              <DashIcon name="mic" size={22} />
            </button>
            <p id="landing-voice-offer" className="visually-hidden">
              Myra says in her introduction: “You can simply talk to me, and we can work through things together, one step
              at a time.” To talk with Myra herself, use Open live Myra. Voice help is a separate local browser feature,
              not Myra; open it whenever you want spoken navigation or read-aloud. The microphone is not turned on until
              you press Start listening.
            </p>
            <button
              type="button"
              className="landing-video-play"
              onClick={togglePlayback}
              onMouseEnter={clearHoverTimer}
              aria-label={playing ? 'Pause Myra introduction' : 'Play Myra introduction'}
            >
              <span aria-hidden="true">{playing ? String.fromCharCode(10074, 10074) : String.fromCharCode(9654)}</span>
              <span className="landing-video-play-label">{playing ? 'Pause' : 'Play introduction'}</span>
            </button>
            <div className="landing-nameplate">
              <h2 id="landing-myra-heading">Meet Myra</h2>
              <p>Your AI guidance assistant.</p>
            </div>
          </div>

          {playing && captionsOn && captionText.length > 0 ? (
            <div className="landing-caption-slot" aria-live="polite">
              <p>{captionText}</p>
            </div>
          ) : null}

          <p className="landing-attribution">Powered by Anam AI &middot; prerecorded with the saved Myra persona.</p>

          <div className="landing-video-controls" role="group" aria-label="Introduction playback controls">
            <button type="button" onClick={togglePlayback}>
              {playing ? 'Pause' : 'Play'}
            </button>
            <button type="button" onClick={() => void replay()}>
              Replay
            </button>
            <label className="landing-volume">
              Volume
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={volume}
                onChange={(event) => setVolume(Number(event.target.value))}
              />
            </label>
            <button type="button" aria-pressed={captionsOn} onClick={() => setCaptionsOn((current) => !current)}>
              Captions {captionsOn ? 'on' : 'off'}
            </button>
          </div>

          {videoError ? (
            <p role="alert" className="landing-video-error">
              The prerecorded introduction could not play. Read the full transcript below; the text guide and live Myra
              remain separately available.
            </p>
          ) : null}

          <details className="landing-transcript-details">
            <summary>Read introduction transcript</summary>
            <div className="landing-transcript" aria-label="Myra introduction transcript">
              <p>{MYRA_INTRO}</p>
            </div>
          </details>
          <a className="landing-live-link" href="/myra">
            Open live Myra <DashIcon name="arrow" size={15} />
          </a>
          <VoiceControl
            pageLabel="Welcome to Project Second Chance"
            startCollapsed
            listenForOpenSignal
            anchorId="landing-voice-help"
          />
        </section>
      </section>

      <section className="landing-capabilities" id="capabilities" aria-labelledby="landing-capabilities-heading">
        <h2 id="landing-capabilities-heading" className="visually-hidden">
          Ways Project Second Chance can help
        </h2>
        {CAPABILITIES.map((item) => (
          <a className="landing-capability" href={item.href} key={item.title}>
            <span className="landing-capability-icon" aria-hidden="true">
              <DashIcon name={item.icon} size={64} />
            </span>
            <span className="landing-capability-label">{item.title}</span>
          </a>
        ))}
      </section>

      <footer className="landing-footer">
        <nav aria-label="Footer">
          <a href="/dashboard/privacy">Privacy</a>
          <span aria-hidden="true">|</span>
          <a href="/legal">About</a>
          <span aria-hidden="true">|</span>
          <a href="/legal">Legal information, not legal advice</a>
        </nav>
        <p>Fictional classroom demonstration &middot; No real records &middot; No false hope</p>
        <p>Myra gives general legal information and does not decide eligibility, deadlines or outcomes.</p>
        <p className="landing-attribution">Avatar technology powered by Anam AI.</p>
        <p role="status" aria-live="polite" aria-atomic="true" className="landing-health">
          {STATUS_COPY[status]}
        </p>
        {status === 'unavailable' ? (
          <button type="button" className="landing-audio-quiet" onClick={() => setAttempt((n) => n + 1)}>
            Retry the local demo check
          </button>
        ) : null}
      </footer>
    </main>
  );
}
