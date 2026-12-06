import { useEffect, useRef, useState } from 'react';
import DashIcon from './DashIcon';
import type { DashboardView } from './DashboardApp';
import { format, useI18n } from '../i18n/useI18n';
import './guidance.css';

interface GuidanceAssistantProps {
  currentView: DashboardView;
  navigate: (view: DashboardView) => void;
  /** Set from the onboarding choice so the visitor does not have to choose twice. */
  initialMode?: 'guided' | 'independent';
}

/** The page each guided step opens, in order; the copy comes from the catalog. */
const STEP_VIEWS: readonly DashboardView[] = ['review', 'review', 'action-plan', 'legal-support', 'privacy'];

/**
 * Local guided walkthrough, offered without asking. Working independently is
 * the default: the dashboard shows one compact line that starts the guided
 * steps, and never asks a guided-vs-independent question on each visit. An
 * onboarding or voice request for guided mode opens the steps directly.
 *
 * This deliberately does not start a live avatar, request the microphone or
 * contact an AI provider. The guided steps are shown as text and this
 * component never reads them aloud. Any browser read-aloud elsewhere on the
 * page is a separately labelled local control, not Myra. The live Anam Myra
 * remains optional and separately consent-gated.
 */
export default function GuidanceAssistant({ currentView, navigate, initialMode }: GuidanceAssistantProps): JSX.Element {
  const [mode, setMode] = useState<'guided' | 'independent'>(initialMode ?? 'independent');
  const [stepIndex, setStepIndex] = useState(0);
  const [completed, setCompleted] = useState(false);
  const completionHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const copy = useI18n().t.dashboardGuidance;
  const steps = STEP_VIEWS.map((view, index) => ({ ...copy.steps[index]!, view }));
  const step = steps[stepIndex] ?? steps[0]!;

  useEffect(() => {
    if (completed) completionHeadingRef.current?.focus();
  }, [completed]);

  const choose = (next: 'guided' | 'independent') => {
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
      setMode(mode);
      setCompleted(false);
      setStepIndex(0);
    };
    window.addEventListener('psc-guidance-mode', onVoiceMode);
    return () => window.removeEventListener('psc-guidance-mode', onVoiceMode);
  }, []);

  if (mode === 'independent') {
    return (
      <aside className="guidance-reopen" aria-label={copy.availableLabel}>
        <p>
          <DashIcon name="sparkle" size={18} /> {copy.available}
        </p>
        <button type="button" className="dash-link-button" onClick={() => choose('guided')}>
          {copy.guideMe}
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
          <p className="guidance-kicker">{copy.completeKicker}</p>
          <h2 id="guided-complete-heading" ref={completionHeadingRef} tabIndex={-1}>
            {copy.completeHeading}
          </h2>
          <p className="guided-panel-copy">{copy.completeBody}</p>
          <div className="guided-panel-actions">
            <button type="button" className="dash-button guidance-primary" onClick={() => choose('guided')}>
              {copy.restart}
            </button>
            <button type="button" className="dash-button guidance-secondary" onClick={() => choose('independent')}>
              {copy.explore}
            </button>
            <a className="guided-complete-link" href="/myra">
              {copy.openLive} <DashIcon name="arrow" size={16} />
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
        <span className="guided-panel-badge">{copy.badge}</span>
      </div>
      <div className="guided-panel-body">
        <div className="guided-panel-topline">
          <p className="guidance-kicker">
            {format(copy.stepOf, { current: stepIndex + 1, total: steps.length })}
          </p>
          <button type="button" className="guided-switch" onClick={() => choose('independent')}>
            {copy.explore}
          </button>
        </div>
        <h2 id="guided-panel-heading">{step.title}</h2>
        <p className="guided-panel-copy">{step.body}</p>
        <div className="guided-panel-actions">
          <button type="button" className="dash-button guidance-primary" onClick={() => navigate(step.view)}>
            {step.action}
          </button>
          {!isAtStepView ? <span className="guided-hint">{copy.notOnStep}</span> : null}
        </div>
        <div className="guided-panel-footer">
          <button
            type="button"
            className="dash-link-button"
            onClick={() => {
              setStepIndex((index) => Math.max(0, index - 1));
            }}
            disabled={stepIndex === 0}
          >
            {copy.previous}
          </button>
          <button
            type="button"
            className="dash-button guidance-next"
            onClick={() => {
              if (stepIndex === steps.length - 1) {
                setCompleted(true);
              } else {
                setStepIndex((index) => Math.min(steps.length - 1, index + 1));
              }
            }}
          >
            {stepIndex === steps.length - 1 ? copy.finish : copy.next}
          </button>
        </div>
        <p className="guided-note" role="note">
          {copy.noteBefore}
          <a href="/myra">{copy.noteLink}</a>
          {copy.noteAfter}
        </p>
      </div>
    </section>
  );
}
