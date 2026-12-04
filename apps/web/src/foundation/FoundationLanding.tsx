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
  {
    title: 'Understand documents',
    copy: 'Upload a notice or letter and review a plain-language explanation, page by page.',
    href: '/dashboard/review',
    icon: 'document' as const,
  },
  {
    title: 'Find employment',
    copy: 'Explore employment resources and prepare a practical next-step plan.',
    href: '/dashboard/employment-notice',
    icon: 'briefcase' as const,
  },
  {
    title: 'Access legal support',
    copy: 'Find official legal-aid, public-defender and court-resource pathways.',
    href: '/dashboard/court-records',
    icon: 'court' as const,
  },
  {
    title: 'Create an action plan',
    copy: 'Turn what you have checked into clear, user-confirmed next steps.',
    href: '/dashboard/action-plan',
    icon: 'plan' as const,
  },
] as const;

/**
 * Public landing page. It introduces Myra and the four principal capabilities
 * without starting a live session, requesting the microphone or contacting an
 * AI provider. The spoken introduction uses the browser's local speech
 * synthesis and always shows a transcript; it is not the live Anam voice.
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
            <DashIcon name="court" size={26} />
          </span>
          <span className="landing-brand-text">
            <span className="landing-brand-title">Project Second Chance</span>
            <span className="landing-brand-subtitle">Clarity · Support · Next Steps</span>
          </span>
        </a>
        <nav className="landing-nav" aria-label="Main">
          <a href="#about">About</a>
          <a href="#capabilities">Resources</a>
          <a href="/dashboard/privacy">Privacy</a>
          <a className="landing-nav-signin" href="/account">Sign In</a>
        </nav>
      </header>

      <section className="landing-hero" aria-labelledby="landing-hero-heading">
        <div className="landing-hero-copy">
          <p className="landing-eyebrow">Your next chapter starts here</p>
          <h1 id="landing-hero-heading">Navigate life&rsquo;s next steps with clarity and support.</h1>
          <p className="landing-hero-lead">
            A free, accessible legal-information and guidance platform for people rebuilding their lives after
            incarceration, navigating a record, facing employment or housing barriers, or supporting someone who is.
          </p>
          <p className="landing-hero-audience">
            You do not need legal training or technology confidence to begin. Myra can guide you one step at a time,
            or you can explore on your own.
          </p>
          <div className="landing-hero-actions">
            <a className="landing-button landing-button-primary" href="/account">
              Get Started
              <DashIcon name="arrow" size={18} />
            </a>
            <a className="landing-button landing-button-secondary" href="#myra-introduction">
              Meet Myra
            </a>
          </div>
          <p className="landing-hero-note">
            Fictional classroom preview · No real records · Legal information, not legal advice
          </p>
        </div>

        <div className="landing-hero-media">
          <div className="landing-portrait-frame">
            <img
              className="landing-portrait"
              src="/myra-avatar.png"
              alt="Myra, the Project Second Chance AI guide"
              width="1152"
              height="768"
            />
            <div className="landing-portrait-caption">
              <span className="landing-portrait-name">Myra</span>
              <span>Your AI guidance assistant</span>
            </div>
          </div>
          <p className="landing-attribution">Avatar technology powered by Anam AI.</p>
        </div>
      </section>

      <section className="landing-about" id="about" aria-labelledby="landing-about-heading">
        <div className="landing-section-heading">
          <p className="landing-eyebrow landing-eyebrow-dark">A fairer starting point</p>
          <h2 id="landing-about-heading">Clear information. Real choices. No false hope.</h2>
        </div>
        <p>
          Project Second Chance helps people understand unfamiliar legal information, organize what they know, find
          qualified human support and identify practical next steps. It is designed for people who may be navigating
          the justice system, rebuilding after incarceration, facing a background record, or helping a loved one.
        </p>
        <p>
          We do not decide eligibility, predict outcomes, invent deadlines or replace a lawyer. We keep uncertainty
          visible and point toward verified human resources when the next step needs one.
        </p>
      </section>

      <section className="landing-capabilities" id="capabilities" aria-labelledby="landing-capabilities-heading">
        <div className="landing-section-heading">
          <p className="landing-eyebrow landing-eyebrow-dark">Start with what you need</p>
          <h2 id="landing-capabilities-heading">Four ways Project Second Chance can help</h2>
        </div>
        <div className="landing-capability-grid">
          {CAPABILITIES.map((item) => (
            <a className="landing-capability-card" href={item.href} key={item.title}>
              <span className="landing-capability-icon" aria-hidden="true">
                <DashIcon name={item.icon} size={28} />
              </span>
              <h3>{item.title}</h3>
              <p>{item.copy}</p>
              <span className="landing-card-link">
                Explore this section <DashIcon name="arrow" size={16} />
              </span>
            </a>
          ))}
        </div>
        <p className="landing-preview-note">
          These links open the current fictional-data preview. Capabilities shown are implemented to the extent
          described in the application; they are not claims of legal representation or guaranteed outcomes.
        </p>
      </section>

      <section className="landing-intro" id="myra-introduction" aria-labelledby="landing-intro-heading">
        <div className="landing-intro-inner">
          <div className="landing-intro-heading">
            <p className="landing-eyebrow">Meet Myra</p>
            <h2 id="landing-intro-heading">A calm guide, on your terms.</h2>
            <p>
              Myra can explain information aloud, ask one question at a time and help you move through supported
              steps. The live avatar and voice are optional; text and manual controls always remain available.
            </p>
          </div>

          <div className="landing-intro-card">
            <div className="landing-intro-card-heading">
              <span className="landing-wave-icon" aria-hidden="true">
                <DashIcon name="sparkle" size={24} />
              </span>
              <div>
                <h3>Myra&rsquo;s introduction</h3>
                <p>Narrated by your browser&rsquo;s local voice. Always available as text below.</p>
              </div>
            </div>

            <div className="landing-audio-controls" role="group" aria-label="Introduction audio controls">
              {introState === 'playing' ? (
                <>
                  <button type="button" className="landing-button landing-button-gold" onClick={pauseIntro}>
                    Pause
                  </button>
                  <button type="button" className="landing-button landing-button-quiet" onClick={stopSpeech}>
                    Stop
                  </button>
                </>
              ) : introState === 'paused' ? (
                <>
                  <button type="button" className="landing-button landing-button-gold" onClick={resumeIntro}>
                    Resume
                  </button>
                  <button type="button" className="landing-button landing-button-quiet" onClick={stopSpeech}>
                    Stop
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="landing-button landing-button-gold"
                  onClick={playIntro}
                  disabled={!speechSupported}
                >
                  Play introduction
                </button>
              )}
              <a className="landing-intro-live-link" href="/myra">
                Open live Myra <DashIcon name="arrow" size={16} />
              </a>
            </div>

            {!speechSupported ? (
              <p className="landing-audio-note" role="note">
                Audio narration is not available in this browser. The full transcript is below and Myra&rsquo;s live
                avatar can be opened separately.
              </p>
            ) : (
              <p className="landing-audio-note" role="note">
                Browser narration is not the live Anam voice. The live Myra avatar uses the owner-selected Anam persona
                and voice with consent and session limits.
              </p>
            )}

            <div className="landing-transcript" aria-label="Myra introduction transcript">
              <p className="landing-transcript-label">Transcript</p>
              <p>{MYRA_INTRO}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-trust" aria-labelledby="landing-trust-heading">
        <div>
          <p className="landing-eyebrow landing-eyebrow-dark">Privacy and boundaries</p>
          <h2 id="landing-trust-heading">You stay in control.</h2>
        </div>
        <div className="landing-trust-grid">
          <article>
            <h3>Your choices</h3>
            <p>
              Text and manual navigation always work. You choose whether to use voice or the live avatar, and you can
              end a session at any time.
            </p>
          </article>
          <article>
            <h3>Privacy first</h3>
            <p>
              This classroom build uses fictional data only. Read the{' '}
              <a href="/dashboard/privacy">Privacy and My Data page</a> for how local text guidance and Anam live
              sessions differ.
            </p>
          </article>
          <article>
            <h3>No false hope</h3>
            <p>
              Myra gives general legal information, not legal advice. It does not decide eligibility, deadlines or
              outcomes, and it helps you find qualified human support.
            </p>
          </article>
        </div>
      </section>

      <footer className="landing-footer">
        <div className="landing-footer-brand">
          <DashIcon name="court" size={22} />
          <span>Project Second Chance</span>
        </div>
        <p>
          Local fictional-data classroom demonstration. No hosting, deployment, real records or legal decisions. Not
          legal advice. Avatar technology powered by Anam AI.
        </p>
        <p role="status" aria-live="polite" aria-atomic="true" className="landing-health">
          {STATUS_COPY[status]}
        </p>
        {status === 'unavailable' ? (
          <button type="button" className="landing-button landing-button-quiet" onClick={() => setAttempt((n) => n + 1)}>
            Retry the local demo check
          </button>
        ) : null}
        <nav aria-label="Footer">
          <a href="/legal">Legal information</a>
          <a href="/dashboard/privacy">Privacy and My Data</a>
          <a href="/account">Create an account</a>
        </nav>
      </footer>
    </main>
  );
}
