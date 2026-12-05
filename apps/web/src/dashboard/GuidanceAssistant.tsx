import { useEffect, useRef, useState } from 'react';
import DashIcon from './DashIcon';
import type { DashboardView } from './DashboardApp';
import './guidance.css';

interface GuidanceAssistantProps {
  currentView: DashboardView;
  navigate: (view: DashboardView) => void;
  /** Set from the onboarding choice so the visitor does not have to choose twice. */
  initialMode?: 'guided' | 'independent';
}

interface GuidanceStep {
  readonly title: string;
  readonly body: string;
  readonly view: DashboardView;
  readonly action: string;
}

const STEPS: readonly GuidanceStep[] = [
  {
    title: 'Start with the fictional notice',
    body: 'We will use the fictional employment notice in this preview. Open the document review when you are ready. You stay in control and can switch to exploring on your own at any time.',
    view: 'review',
    action: 'Open document review',
  },
  {
    title: 'Check what the review found',
    body: 'Each detail shows the page it came from. You can confirm it, correct it, or say it is not there. Nothing is sent or filed.',
    view: 'review',
    action: 'Take me to the review',
  },
  {
    title: 'Turn the review into next steps',
    body: 'When you have checked the details, open the action plan. It shows practical steps and where qualified human help may be appropriate. It never promises an outcome.',
    view: 'action-plan',
    action: 'Open the action plan',
  },
  {
    title: 'Find qualified human support',
    body: 'The Legal Support Center lists official civil legal-aid, public-defender and lawyer-referral directories. The separate court records page explains official court lookup. A directory or name match is not proof of eligibility or representation.',
    view: 'legal-support',
    action: 'Open legal support',
  },
  {
    title: 'Review your privacy choices',
    body: 'This page separates the local text guide from the optional live Anam avatar, explains consent and shows what you control. You can stop at any time.',
    view: 'privacy',
    action: 'Open privacy and my data',
  },
];

/**
 * Universal guidance choice and local guided walkthrough.
 *
 * This deliberately does not start a live avatar, request the microphone or
 * contact an AI provider. Narration uses the browser's local speech synthesis;
 * the live Anam Myra remains optional and separately consent-gated.
 */
export default function GuidanceAssistant({ currentView, navigate, initialMode }: GuidanceAssistantProps): JSX.Element {
  const [mode, setMode] = useState<'unset' | 'guided' | 'independent'>(initialMode ?? 'unset');
  const [stepIndex, setStepIndex] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const completionHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const step = STEPS[stepIndex] ?? STEPS[0]!;

  useEffect(() => {
    setSpeechSupported(typeof window !== 'undefined' && 'speechSynthesis' in window);
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, []);

  useEffect(() => {
    if (completed) completionHeadingRef.current?.focus();
  }, [completed]);

  const stopSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    utteranceRef.current = null;
    setSpeaking(false);
  };

  const readStep = () => {
    if (!speechSupported) return;
    stopSpeech();
    const utterance = new SpeechSynthesisUtterance(`${step.title}. ${step.body}`);
    utterance.rate = 0.94;
    utterance.onend = () => {
      utteranceRef.current = null;
      setSpeaking(false);
    };
    utterance.onerror = () => {
      utteranceRef.current = null;
      setSpeaking(false);
    };
    utteranceRef.current = utterance;
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const choose = (next: 'guided' | 'independent') => {
    stopSpeech();
    setMode(next);
    if (next === 'guided') {
      setStepIndex(0);
      setCompleted(false);
    }
  };

  useEffect(() => {
    const onVoiceMode = (event: Event) => {
      const mode = (event as CustomEvent<{ mode?: unknown }>).detail?.mode;
      if (mode !== 'guided' && mode !== 'independent') return;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
      setMode(mode);
      setCompleted(false);
      setStepIndex(0);
    };
    window.addEventListener('psc-guidance-mode', onVoiceMode);
    return () => window.removeEventListener('psc-guidance-mode', onVoiceMode);
  }, []);

  if (mode === 'unset') {
    return (
      <section className="guidance-choice" aria-labelledby="guidance-choice-heading">
        <div className="guidance-choice-copy">
          <p className="guidance-kicker">Your choice</p>
          <h2 id="guidance-choice-heading">Would you like me to guide you through this, or would you prefer to do it yourself?</h2>
          <p>
            Either way, you can change your mind later. No one needs to tell us anything about how you prefer to read,
            write, type or use technology.
          </p>
        </div>
        <div className="guidance-choice-actions">
          <button type="button" className="dash-button guidance-primary" onClick={() => choose('guided')}>
            Guide me step by step
          </button>
          <button type="button" className="dash-button guidance-secondary" onClick={() => choose('independent')}>
            I&rsquo;ll explore on my own
          </button>
        </div>
      </section>
    );
  }

  if (mode === 'independent') {
    return (
      <aside className="guidance-reopen" aria-label="Guidance available">
        <p>
          <DashIcon name="sparkle" size={18} /> Guidance is available whenever you want it.
        </p>
        <button type="button" className="dash-link-button" onClick={() => setMode('unset')}>
          Show guidance choices
        </button>
      </aside>
    );
  }

  if (completed) {
    return (
      <section className="guided-panel guided-complete" aria-labelledby="guided-complete-heading">
        <div className="guided-complete-mark" aria-hidden="true">
          <DashIcon name="plan" size={30} />
        </div>
        <div>
          <p className="guidance-kicker">Guided tour complete</p>
          <h2 id="guided-complete-heading" ref={completionHeadingRef} tabIndex={-1}>You worked through the guided steps.</h2>
          <p className="guided-panel-copy">
            Nothing was submitted, filed or sent, and no live avatar session was started. You can restart the tour,
            explore on your own, or open the live Myra avatar separately when you are ready.
          </p>
          <div className="guided-panel-actions">
            <button type="button" className="dash-button guidance-primary" onClick={() => choose('guided')}>
              Restart guided tour
            </button>
            <button type="button" className="dash-button guidance-secondary" onClick={() => choose('independent')}>
              Explore on my own
            </button>
            <a className="guided-complete-link" href="/myra">
              Open live Myra <DashIcon name="arrow" size={16} />
            </a>
          </div>
        </div>
      </section>
    );
  }

  const isAtStepView = currentView === step.view;
  return (
    <section className="guided-panel" aria-labelledby="guided-panel-heading">
      <div className="guided-panel-media">
        <img src="/myra-avatar.png" alt="" width="160" height="160" className="guided-panel-portrait" />
        <span className="guided-panel-badge">Guided help</span>
      </div>
      <div className="guided-panel-body">
        <div className="guided-panel-topline">
          <p className="guidance-kicker">
            Step {stepIndex + 1} of {STEPS.length} &middot; Local browser narration
          </p>
          <button type="button" className="guided-switch" onClick={() => choose('independent')}>
            Explore on my own
          </button>
        </div>
        <h2 id="guided-panel-heading">{step.title}</h2>
        <p className="guided-panel-copy">{step.body}</p>
        <div className="guided-panel-actions">
          <button type="button" className="dash-button guidance-primary" onClick={() => navigate(step.view)}>
            {step.action}
          </button>
          {speaking ? (
            <button type="button" className="dash-button guidance-secondary" onClick={stopSpeech}>
              Stop reading
            </button>
          ) : (
            <button
              type="button"
              className="dash-button guidance-secondary"
              onClick={readStep}
              disabled={!speechSupported}
            >
              Read this step aloud
            </button>
          )}
          {!isAtStepView ? <span className="guided-hint">You are not on this step&rsquo;s page yet.</span> : null}
        </div>
        <div className="guided-panel-footer">
          <button
            type="button"
            className="dash-link-button"
            onClick={() => {
              stopSpeech();
              setStepIndex((index) => Math.max(0, index - 1));
            }}
            disabled={stepIndex === 0}
          >
            Previous step
          </button>
          <button
            type="button"
            className="dash-button guidance-next"
            onClick={() => {
              if (stepIndex === STEPS.length - 1) {
                stopSpeech();
                setCompleted(true);
              } else {
                stopSpeech();
                setStepIndex((index) => Math.min(STEPS.length - 1, index + 1));
              }
            }}
          >
            {stepIndex === STEPS.length - 1 ? 'Finish guided tour' : 'Next step'}
          </button>
        </div>
        <p className="guided-note" role="note">
          This guided walkthrough uses local browser narration and does not start the live avatar. For Myra&rsquo;s live
          Anam voice and avatar, use <a href="/myra">the separate consent-gated Myra page</a>.
        </p>
      </div>
    </section>
  );
}
