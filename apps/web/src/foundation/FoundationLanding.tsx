import { useEffect, useRef, useState } from 'react';
import { fetchHealth, type HealthResponse } from '../api/health';
import DashIcon from '../dashboard/DashIcon';
import './foundation.css';

interface FoundationLandingProps {
  /** Injected by tests; production uses the validated same-origin client. */
  loadHealth?: () => Promise<HealthResponse>;
}

type HealthStatus = 'checking' | 'ready' | 'unavailable';
type IntroState = 'idle' | 'playing' | 'paused';

const STATUS_COPY: Record<HealthStatus, string> = {
  checking: 'Checking the local demo service…',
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
  { title: 'Understand documents', href: '/dashboard/review', icon: 'document' as const },
  { title: 'Find employment', href: '/dashboard/employment-notice', icon: 'briefcase' as const },
  { title: 'Access legal support', href: '/dashboard/legal-support', icon: 'court' as const },
  { title: 'Create an action plan', href: '/dashboard/action-plan', icon: 'plan' as const },
] as const;

/**
 * Public landing page. It introduces Myra and the four capabilities without
 * starting a live session, requesting the microphone or contacting a provider.
 * Narration uses the browser's local speech synthesis and always offers a
 * transcript; it is not the live Anam voice.
 */
export default function FoundationLanding({ loadHealth = fetchHealth }: FoundationLandingProps): JSX.Element {
  const [status, setStatus] = useState<HealthStatus>('checking');
  const [attempt, setAttempt] = useState(0);
  const [introState, setIntroState] = useState<IntroState>('idle');
  const [speechSupported, setSpeechSupported] = useState(false);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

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
    setSpeechSupported(typeof window !== 'undefined' && 'speechSynthesis' in window);
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stopSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    utteranceRef.current = null;
    setIntroState('idle');
  };

  const playIntro = () => {
    if (!speechSupported) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(MYRA_INTRO);
    utterance.rate = 0.92;
    utterance.pitch = 1;
    utterance.onend = () => setIntroState('idle');
    utterance.onerror = () => setIntroState('idle');
    utteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
    setIntroState('playing');
  };

  const pauseIntro = () => {
    if (!speechSupported) return;
    window.speechSynthesis.pause();
    setIntroState('paused');
  };

  const resumeIntro = () => {
    if (!speechSupported) return;
    window.speechSynthesis.resume();
    setIntroState('playing');
  };

  return (
    <main className="landing">
      <header className="landing-header">
        <a className="landing-brand" href="/" aria-label="Project Second Chance home">
          <span className="landing-brand-mark" aria-hidden="true">
            <DashIcon name="court" size={34} />
          </span>
          <span className="landing-brand-copy">
            <span className="landing-brand-title">Project Second Chance</span>
            <span className="landing-brand-subtitle">Clarity · Guidance · Next Steps</span>
          </span>
        </a>
        <a className="landing-signin" href="/account">
          Sign In
        </a>
      </header>

      <section className="landing-hero" aria-labelledby="landing-hero-heading">
        <div className="landing-hero-copy">
          <h1 id="landing-hero-heading">Navigate life’s next steps with clarity and support.</h1>
          <p className="landing-hero-lead">
            Helping people affected by the criminal justice system understand their options and move forward.
          </p>
          <a className="landing-get-started" href="/account">
            Get Started
            <DashIcon name="arrow" size={20} />
          </a>
        </div>

        <div className="landing-hero-portrait">
          <img
            className="landing-portrait"
            src="/myra-avatar.png"
            alt="Myra, the Project Second Chance AI guide"
            width="1152"
            height="768"
          />
        </div>

        <section className="landing-myra" id="myra-introduction" aria-labelledby="landing-myra-heading">
          <h2 id="landing-myra-heading">Meet Myra</h2>
          <p className="landing-myra-role">Your AI guidance assistant.</p>

          <div className="landing-audio-controls" role="group" aria-label="Introduction audio controls">
            {introState === 'playing' ? (
              <>
                <button type="button" className="landing-play" onClick={pauseIntro}>
                  Pause introduction
                </button>
                <button type="button" className="landing-audio-quiet" onClick={stopSpeech}>
                  Stop
                </button>
              </>
            ) : introState === 'paused' ? (
              <>
                <button type="button" className="landing-play" onClick={resumeIntro}>
                  Resume introduction
                </button>
                <button type="button" className="landing-audio-quiet" onClick={stopSpeech}>
                  Stop
                </button>
              </>
            ) : (
              <button
                type="button"
                className="landing-play"
                onClick={playIntro}
                disabled={!speechSupported}
              >
                <span aria-hidden="true">▶</span> Play Introduction
              </button>
            )}
          </div>

          <p className="landing-attribution">Powered by Anam AI</p>
          <p className="landing-audio-note" role="note">
            {speechSupported
              ? 'Browser narration is local and is not the live Anam voice.'
              : 'Audio is unavailable in this browser. The transcript is available below.'}
          </p>

          <details className="landing-transcript-details">
            <summary>Read introduction transcript</summary>
            <div className="landing-transcript" aria-label="Myra introduction transcript">
              <p>{MYRA_INTRO}</p>
            </div>
          </details>
          <a className="landing-live-link" href="/myra">
            Open live Myra <DashIcon name="arrow" size={15} />
          </a>
        </section>
      </section>

      <section className="landing-capabilities" aria-labelledby="landing-capabilities-heading">
        <h2 id="landing-capabilities-heading" className="visually-hidden">
          Ways Project Second Chance can help
        </h2>
        {CAPABILITIES.map((item) => (
          <a className="landing-capability" href={item.href} key={item.title}>
            <span className="landing-capability-icon" aria-hidden="true">
              <DashIcon name={item.icon} size={30} />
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
        <p>Fictional classroom demonstration · No real records · No false hope</p>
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
