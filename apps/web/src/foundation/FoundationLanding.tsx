import { useEffect, useId, useRef, useState } from 'react';
import { fetchHealth, type HealthResponse } from '../api/health';
import DashIcon from '../dashboard/DashIcon';
import LanguageSelector from '../i18n/LanguageSelector';
import { useI18n } from '../i18n/useI18n';
import type { Language } from '../i18n/languages';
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
  { key: 'documents', href: '/dashboard/review', icon: 'document' as const },
  { key: 'employment', href: '/dashboard/employment-notice', icon: 'briefcase' as const },
  { key: 'legal', href: '/dashboard/legal-support', icon: 'court' as const },
  { key: 'plan', href: '/dashboard/action-plan', icon: 'plan' as const },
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

const ATTRIBUTION: Record<Language, { recorded: string; footer: string }> = {
  en: {
    recorded: 'Powered by Anam AI · prerecorded with the saved Myra persona.',
    footer: 'Avatar technology powered by Anam AI.',
  },
  es: {
    recorded: 'Con tecnología de Anam AI · grabado antes con la persona guardada de Myra.',
    footer: 'Tecnología de avatar de Anam AI.',
  },
};

const VOICE_OFFER: Record<Language, { title: string; trigger: string; offer: string }> = {
  en: {
    title: 'Voice help',
    trigger: 'Open voice help: local browser voice controls, not Myra',
    offer:
      'Myra says in her introduction: “You can simply talk to me, and we can work through things together, one step at a time.” To talk with Myra herself, use Open live Myra. Voice help is a separate local browser feature, not Myra; open it whenever you want spoken navigation or read-aloud. The microphone is not turned on until you press Start listening.',
  },
  es: {
    title: 'Ayuda de voz',
    trigger: 'Abrir la ayuda de voz: controles de voz del navegador, no es Myra',
    offer:
      'En su presentación (en inglés), Myra dice que puede hablar con ella y avanzar paso a paso. Para hablar con Myra, abra la Myra en vivo. La ayuda de voz es una función aparte del navegador, no es Myra; ábrala cuando quiera moverse por voz o escuchar la página. El micrófono no se enciende hasta que pulse Empezar a escuchar.',
  },
};

/**
 * Public landing page. It introduces Myra with a locally served prerecorded
 * Anam avatar video. It never starts a live session, requests the microphone or
 * contacts a provider. The transcript and captions remain available.
 */
export default function FoundationLanding({ loadHealth = fetchHealth }: FoundationLandingProps): JSX.Element {
  const { lang, t } = useI18n();
  const voiceCopy = VOICE_OFFER[lang];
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
      <a className="psc-skip-link" href="#landing-content">{t.nav.skipToMain}</a>
      <header className="landing-header">
        <a className="landing-brand" href="/">
          <span className="landing-brand-mark" aria-hidden="true">
            <DashIcon name="court" size={44} />
          </span>
          <span className="landing-brand-copy">
            <span className="landing-brand-title">Project Second Chance</span>
            <span className="landing-brand-subtitle">{t.nav.brandSubtitle}</span>
          </span>
        </a>
        <nav className="landing-header-nav" aria-label={t.nav.primary}>
          <a href="/legal">{t.nav.about}</a>
          <a href="#capabilities">{t.nav.resources}</a>
          <a href="/dashboard/privacy">{t.nav.privacy}</a>
          <LanguageSelector className="landing-language" />
          <a className="landing-signin" href="/account?next=dashboard">
            {t.nav.signIn}
          </a>
        </nav>
      </header>

      <section id="landing-content" className="landing-hero" aria-labelledby="landing-hero-heading" tabIndex={-1}>
        <div className="landing-hero-copy">
          <p className="landing-eyebrow">{t.landing.eyebrow}</p>
          <h1 id="landing-hero-heading">{t.landing.heading}</h1>
          <p className="landing-hero-lead">{t.landing.lead}</p>
          <div className="landing-hero-actions">
            <a className="landing-get-started" href="/account?next=dashboard">
              {t.landing.getStarted}
              <DashIcon name="arrow" size={20} />
            </a>
            <a className="landing-meet-myra" href="#myra-introduction">
              {t.landing.meetMyra}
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
              aria-label={voiceCopy.trigger}
              aria-describedby="landing-voice-offer"
              title={voiceCopy.title}
            >
              <DashIcon name="mic" size={22} />
            </button>
            <p id="landing-voice-offer" className="visually-hidden" lang={lang}>
              {voiceCopy.offer}
            </p>
            <button
              type="button"
              className="landing-video-play"
              onClick={togglePlayback}
              onMouseEnter={clearHoverTimer}
              aria-label={playing ? t.landing.pauseIntroAria : t.landing.playIntroAria}
            >
              <span aria-hidden="true">{playing ? String.fromCharCode(10074, 10074) : String.fromCharCode(9654)}</span>
              <span className="landing-video-play-label">{playing ? t.landing.pause : t.landing.playIntro}</span>
            </button>
            <div className="landing-nameplate">
              <h2 id="landing-myra-heading">{t.landing.meetMyra}</h2>
              <p>{t.landing.myraTagline}</p>
            </div>
          </div>

          {playing && captionsOn && captionText.length > 0 ? (
            <div className="landing-caption-slot" aria-live="polite" lang="en">
              <p>{captionText}</p>
            </div>
          ) : null}

          <p className="landing-attribution">{ATTRIBUTION[lang].recorded}</p>

          <div className="landing-video-controls" role="group" aria-label={t.landing.playbackControls}>
            <button type="button" onClick={togglePlayback}>
              {playing ? t.landing.pause : t.landing.play}
            </button>
            <button type="button" onClick={() => void replay()}>
              {t.landing.replay}
            </button>
            <label className="landing-volume">
              {t.landing.volume}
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
              {captionsOn ? t.landing.captionsOn : t.landing.captionsOff}
            </button>
          </div>

          {t.landing.introLanguageNote.length > 0 ? (
            <p className="landing-language-note">{t.landing.introLanguageNote}</p>
          ) : null}

          {videoError ? (
            <p role="alert" className="landing-video-error">
              {t.landing.videoError}
            </p>
          ) : null}

          <details className="landing-transcript-details">
            <summary>{t.landing.readTranscript}</summary>
            <div className="landing-transcript" aria-label="Myra introduction transcript" lang="en">
              <p>{MYRA_INTRO}</p>
            </div>
          </details>
          <a className="landing-live-link" href="/myra">
            {t.landing.openLiveMyra} <DashIcon name="arrow" size={15} />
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
          {t.landing.capabilitiesHeading}
        </h2>
        {CAPABILITIES.map((item) => (
          <a className="landing-capability" href={item.href} key={item.key}>
            <span className="landing-capability-icon" aria-hidden="true">
              <DashIcon name={item.icon} size={64} />
            </span>
            <span className="landing-capability-label">{t.landing.capabilities[item.key]}</span>
          </a>
        ))}
      </section>

      <footer className="landing-footer">
        <nav aria-label={t.nav.footer}>
          <a href="/dashboard/privacy">{t.nav.privacy}</a>
          <span aria-hidden="true">|</span>
          <a href="/legal">{t.nav.about}</a>
          <span aria-hidden="true">|</span>
          <a href="/legal">{t.nav.legalInformation}</a>
        </nav>
        <p>{t.landing.fictionalDisclosure}</p>
        <p>{t.landing.legalDisclaimer}</p>
        <p className="landing-attribution">{ATTRIBUTION[lang].footer}</p>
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
