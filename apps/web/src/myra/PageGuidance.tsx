import { useEffect, useId, useRef, useState } from 'react';
import DashIcon from '../dashboard/DashIcon';
import { useBrowserSpeech } from '../voice/browserSpeech';
import BrowserSpeechNote from '../voice/BrowserSpeechNote';
import { APP_NAVIGATION_EVENT } from '../shell/appNavigation';
import { format, useI18n } from '../i18n/useI18n';
import type { Messages } from '../i18n/messages/en';
import './pageGuidance.css';

interface PageGuide {
  readonly title: string;
  readonly intro: string;
  readonly steps: readonly string[];
  readonly link?: { readonly label: string; readonly href: string };
}

type GuideKey = keyof Messages['guidance']['guides'];

/** Routes with their own guide; the copy comes from the selected language's catalog. */
const GUIDE_ROUTES: Record<string, { readonly key: GuideKey; readonly href?: string }> = {
  '/account': { key: 'account' },
  '/cases': { key: 'cases', href: '/dashboard/review' },
  '/legal': { key: 'legal', href: '/dashboard/legal-support' },
};

function guideFor(pathname: string, t: Messages): PageGuide {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const route = GUIDE_ROUTES[clean] ?? { key: 'general' as const };
  const copy = t.guidance.guides[route.key];
  return {
    title: copy.title,
    intro: copy.intro,
    steps: copy.steps,
    ...(route.href !== undefined && copy.link.length > 0 ? { link: { label: copy.link, href: route.href } } : {}),
  };
}

/** Local, page-aware guidance for routes outside the dashboard shell. */
export default function PageGuidance(): JSX.Element {
  const [pathname, setPathname] = useState(() => (typeof window === 'undefined' ? '/' : window.location.pathname));
  const [mode, setMode] = useState<'unset' | 'guided' | 'independent' | 'completed'>('unset');
  const [stepIndex, setStepIndex] = useState(0);
  const speech = useBrowserSpeech();
  const noteId = useId();
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const choiceHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const independentRef = useRef<HTMLElement | null>(null);
  const previousModeRef = useRef(mode);
  const headingId = useId();
  const { t } = useI18n();
  const guide = guideFor(pathname, t);

  useEffect(() => {
    const update = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', update);
    // The persistent shell swaps pages in-document without a popstate.
    window.addEventListener(APP_NAVIGATION_EVENT, update);
    return () => {
      window.removeEventListener('popstate', update);
      window.removeEventListener(APP_NAVIGATION_EVENT, update);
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

  const { stop: stopSpeech } = speech;

  const choose = (next: 'guided' | 'independent') => {
    stopSpeech();
    setMode(next);
    setStepIndex(0);
  };

  useEffect(() => {
    const onVoiceMode = (event: Event) => {
      const mode = (event as CustomEvent<{ mode?: unknown }>).detail?.mode;
      if (mode !== 'guided' && mode !== 'independent') return;
      stopSpeech();
      setMode(mode);
      setStepIndex(0);
    };
    window.addEventListener('psc-guidance-mode', onVoiceMode);
    return () => window.removeEventListener('psc-guidance-mode', onVoiceMode);
  }, [stopSpeech]);

  if (mode === 'independent') {
    return (
      <aside
        ref={independentRef}
        tabIndex={-1}
        className="page-guidance page-guidance-independent"
        aria-label={t.guidance.availableLabel}
      >
        <p>
          <DashIcon name="sparkle" size={16} /> {t.guidance.available}
        </p>
        <button type="button" className="page-guidance-link" onClick={() => setMode('unset')}>
          {t.guidance.show}
        </button>
      </aside>
    );
  }

  if (mode === 'completed') {
    return (
      <section className="page-guidance page-guidance-complete" aria-labelledby={headingId}>
        <h3 id={headingId} ref={headingRef} tabIndex={-1}>
          {t.guidance.finished}
        </h3>
        <p>{t.guidance.finishedDetail}</p>
        <div className="page-guidance-actions">
          <button type="button" className="page-guidance-button" onClick={() => choose('guided')}>
            {t.guidance.restart}
          </button>
          <button type="button" className="page-guidance-link" onClick={() => choose('independent')}>
            {t.guidance.explore}
          </button>
        </div>
      </section>
    );
  }

  if (mode === 'unset') {
    return (
      <section className="page-guidance page-guidance-choice" aria-label={t.guidance.choiceLabel}>
        <p className="page-guidance-kicker">{t.guidance.kicker}</p>
        <h3 ref={choiceHeadingRef} tabIndex={-1}>{guide.title}</h3>
        <p>{t.guidance.question}</p>
        <div className="page-guidance-actions">
          <button type="button" className="page-guidance-button" onClick={() => choose('guided')}>
            {t.guidance.guideMe}
          </button>
          <button type="button" className="page-guidance-button" onClick={() => choose('independent')}>
            {t.guidance.exploreChoice}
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
            {format(t.guidance.stepOf, { current: stepIndex + 1, total })}
          </p>
          <h3 id={headingId} ref={headingRef} tabIndex={-1}>{guide.title}</h3>
        </div>
        <button type="button" className="page-guidance-link" onClick={() => choose('independent')}>
          {t.guidance.explore}
        </button>
      </div>
      <p>{guide.intro}</p>
      <ol className="page-guidance-steps" aria-label={t.guidance.stepsLabel}>
        {guide.steps.map((step, index) => (
          <li key={step} className={index === stepIndex ? 'is-current' : undefined} aria-current={index === stepIndex ? 'step' : undefined}>
            {step}
          </li>
        ))}
      </ol>
      <p className="page-guidance-current">
        <strong>{t.guidance.currentStep}</strong> {current}
      </p>
      <div className="page-guidance-actions">
        <button
          type="button"
          className="page-guidance-button"
          onClick={() => {
            stopSpeech();
            if (stepIndex === total - 1) {
              setMode('completed');
            } else {
              setStepIndex((index) => Math.min(total - 1, index + 1));
            }
          }}
        >
          {stepIndex === total - 1 ? t.guidance.finish : t.guidance.next}
        </button>
        <button
          type="button"
          className="page-guidance-link"
          onClick={() => {
            stopSpeech();
            setStepIndex((index) => Math.max(0, index - 1));
          }}
          disabled={stepIndex === 0}
        >
          {t.guidance.previous}
        </button>
        {speech.speaking ? (
          <button type="button" className="page-guidance-link" onClick={stopSpeech}>
            {t.guidance.stopReading}
          </button>
        ) : (
          <button
            type="button"
            className="page-guidance-link"
            onClick={() => speech.speak(`${guide.intro} ${current}`)}
            disabled={!speech.supported || speech.myraSpeaking}
            aria-describedby={noteId}
          >
            {t.guidance.readAloud}
          </button>
        )}
        {guide.link ? (
          <a className="page-guidance-destination" href={guide.link.href}>
            {guide.link.label}
          </a>
        ) : null}
      </div>
      <BrowserSpeechNote id={noteId} className="page-guidance-speech-note" myraSpeaking={speech.myraSpeaking} />
    </section>
  );
}
