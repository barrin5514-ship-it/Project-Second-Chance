import { useEffect, useId, useRef, useState } from 'react';
import DashIcon from '../dashboard/DashIcon';
import './pageGuidance.css';

interface PageGuide {
  readonly title: string;
  readonly intro: string;
  readonly steps: readonly string[];
  readonly link?: { readonly label: string; readonly href: string };
}

const GUIDES: Record<string, PageGuide> = {
  '/account': {
    title: 'Create an account or sign in',
    intro:
      'This page lets you create a fictional classroom account or sign in. Myra can read the steps aloud. Your password is never sent to Myra.',
    steps: [
      'Choose Create account if you are new, or Sign in if you already have a fictional account.',
      'Use an email ending in @example.test and a password with at least 15 characters.',
      'Type your own password privately. Myra will not ask you for it.',
      'Select the button once and wait for the page to respond.',
      'If something does not work, read the message and try again; no real email is sent.',
    ],
  },
  '/cases': {
    title: 'Your private cases',
    intro:
      'This page lists fictional cases and their synthetic documents. Myra can explain the controls and read these guide steps aloud, but the local guide cannot read your private case details.',
    steps: [
      'Choose a case to see its synthetic documents and current case details.',
      'Use the upload control only for a synthetic PDF that belongs in this fictional case.',
      'Use Download or Delete only when you understand which selected document the control will affect.',
      'Edit the case label or jurisdiction if you need to correct the displayed details.',
      'Open Document review from the dashboard when you want the document review workflow; this page does not provide legal advice.',
    ],
    link: { label: 'Open Document review', href: '/dashboard/review' },
  },
  '/legal': {
    title: 'Legal information',
    intro:
      'This page gives general legal information, not legal advice. Myra can read these guide steps aloud, but it cannot read the whole page or decide your case.',
    steps: [
      'Read the plain-language explanation and the limits beside it.',
      'Check which state or jurisdiction the information covers.',
      'Write down a question for a qualified human if the information does not fit.',
      'Use the Legal Support Center link below to find an official referral directory.',
      'Do not treat a general answer as a deadline, eligibility decision or outcome.',
    ],
    link: { label: 'Open the Legal Support Center', href: '/dashboard/legal-support' },
  },
};

const GENERAL_GUIDE: PageGuide = {
  title: 'Using this page',
  intro:
    'Myra can read this page’s purpose and a few supported steps aloud. The local guide does not start a live avatar, request your microphone or see private information.',
  steps: [
    'Read the page heading and the notice near the top.',
    'Use the main labelled controls in order; you can switch back to independent at any time.',
    'If you are unsure, ask for a qualified human instead of guessing.',
    'Do not enter real records or information about another person.',
  ],
};

function guideFor(pathname: string): PageGuide {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return GUIDES[clean] ?? GENERAL_GUIDE;
}

/** Local, page-aware guidance for routes outside the dashboard shell. */
export default function PageGuidance(): JSX.Element {
  const [pathname, setPathname] = useState(() => (typeof window === 'undefined' ? '/' : window.location.pathname));
  const [mode, setMode] = useState<'unset' | 'guided' | 'independent' | 'completed'>('unset');
  const [stepIndex, setStepIndex] = useState(0);
  const [speechSupported, setSpeechSupported] = useState(false);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const choiceHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const independentRef = useRef<HTMLElement | null>(null);
  const previousModeRef = useRef(mode);
  const headingId = useId();
  const guide = guideFor(pathname);

  useEffect(() => {
    const update = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', update);
    setSpeechSupported('speechSynthesis' in window);
    return () => {
      window.removeEventListener('popstate', update);
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, []);

  useEffect(() => {
    if (previousModeRef.current === mode) return;
    previousModeRef.current = mode;
    if (mode === 'completed') headingRef.current?.focus();
    else if (mode === 'guided') headingRef.current?.focus();
    else if (mode === 'unset') choiceHeadingRef.current?.focus();
    else if (mode === 'independent') independentRef.current?.focus();
  }, [mode]);

  const stopSpeech = () => {
    if (speechSupported) window.speechSynthesis.cancel();
  };

  const choose = (next: 'guided' | 'independent') => {
    stopSpeech();
    setMode(next);
    setStepIndex(0);
  };

  useEffect(() => {
    const onVoiceMode = (event: Event) => {
      const mode = (event as CustomEvent<{ mode?: unknown }>).detail?.mode;
      if (mode !== 'guided' && mode !== 'independent') return;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
      setMode(mode);
      setStepIndex(0);
    };
    window.addEventListener('psc-guidance-mode', onVoiceMode);
    return () => window.removeEventListener('psc-guidance-mode', onVoiceMode);
  }, []);

  const read = (text: string) => {
    if (!speechSupported) return;
    stopSpeech();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.94;
    utteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  };

  if (mode === 'independent') {
    return (
      <aside
        ref={independentRef}
        tabIndex={-1}
        className="page-guidance page-guidance-independent"
        aria-label="Page guidance available"
      >
        <p>
          <DashIcon name="sparkle" size={16} /> Page guidance is available if you want it.
        </p>
        <button type="button" className="page-guidance-link" onClick={() => setMode('unset')}>
          Show page guidance
        </button>
      </aside>
    );
  }

  if (mode === 'completed') {
    return (
      <section className="page-guidance page-guidance-complete" aria-labelledby={headingId}>
        <h3 id={headingId} ref={headingRef} tabIndex={-1}>
          You finished this page guide.
        </h3>
        <p>Nothing was submitted or sent, and no live avatar session started.</p>
        <div className="page-guidance-actions">
          <button type="button" className="page-guidance-button" onClick={() => choose('guided')}>
            Restart guide
          </button>
          <button type="button" className="page-guidance-link" onClick={() => choose('independent')}>
            Explore on my own
          </button>
        </div>
      </section>
    );
  }

  if (mode === 'unset') {
    return (
      <section className="page-guidance page-guidance-choice" aria-label="Page guidance choice">
        <p className="page-guidance-kicker">Local page guidance</p>
        <h3 ref={choiceHeadingRef} tabIndex={-1}>{guide.title}</h3>
        <p>Would you like me to guide you through this page, or would you prefer to do it yourself?</p>
        <div className="page-guidance-actions">
          <button type="button" className="page-guidance-button" onClick={() => choose('guided')}>
            Guide me on this page
          </button>
          <button type="button" className="page-guidance-button" onClick={() => choose('independent')}>
            I’ll explore on my own
          </button>
        </div>
        {guide.link ? (
          <a className="page-guidance-destination" href={guide.link.href}>
            {guide.link.label}
          </a>
        ) : null}
      </section>
    );
  }

  const total = guide.steps.length;
  const current = guide.steps[stepIndex] ?? guide.steps[0]!;
  return (
    <section className="page-guidance page-guidance-panel" aria-labelledby={headingId}>
      <div className="page-guidance-panel-head">
        <div>
          <p className="page-guidance-kicker">
            Step {stepIndex + 1} of {total} · local browser narration
          </p>
          <h3 id={headingId} ref={headingRef} tabIndex={-1}>{guide.title}</h3>
        </div>
        <button type="button" className="page-guidance-link" onClick={() => choose('independent')}>
          Explore on my own
        </button>
      </div>
      <p>{guide.intro}</p>
      <ol className="page-guidance-steps" aria-label="Page guidance steps">
        {guide.steps.map((step, index) => (
          <li key={step} className={index === stepIndex ? 'is-current' : undefined} aria-current={index === stepIndex ? 'step' : undefined}>
            {step}
          </li>
        ))}
      </ol>
      <p className="page-guidance-current">
        <strong>Current step:</strong> {current}
      </p>
      <div className="page-guidance-actions">
        <button
          type="button"
          className="page-guidance-button"
          onClick={() => {
            if (stepIndex === total - 1) {
              stopSpeech();
              setMode('completed');
            } else {
              setStepIndex((index) => Math.min(total - 1, index + 1));
            }
          }}
        >
          {stepIndex === total - 1 ? 'Finish page guide' : 'Next step'}
        </button>
        <button
          type="button"
          className="page-guidance-link"
          onClick={() => setStepIndex((index) => Math.max(0, index - 1))}
          disabled={stepIndex === 0}
        >
          Previous step
        </button>
        <button type="button" className="page-guidance-link" onClick={() => read(`${guide.intro} ${current}`)} disabled={!speechSupported}>
          Read this step aloud
        </button>
        {guide.link ? (
          <a className="page-guidance-destination" href={guide.link.href}>
            {guide.link.label}
          </a>
        ) : null}
      </div>
    </section>
  );
}
