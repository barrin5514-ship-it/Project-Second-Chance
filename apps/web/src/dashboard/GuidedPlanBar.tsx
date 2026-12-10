import { useSyncExternalStore } from 'react';

import type { Language } from '../i18n/languages';
import { clearGuidedGoal, guidedGoal, markGuidedStepOpened, subscribeGuidedGoal } from '../myra/guidedGoalStore';
import { GUIDED_COPY } from '../myra/guidedGoals';
import { LIVE_SECTIONS } from '../myra/liveJourneyActions';
import { navigateApp } from '../shell/appNavigation';

/** The next step of the guide in progress, shown on the page the person is on. */
export default function GuidedPlanBar({ lang }: { lang: Language }): JSX.Element | null {
  const state = useSyncExternalStore(subscribeGuidedGoal, guidedGoal, guidedGoal);
  if (state === null) return null;
  const copy = GUIDED_COPY[lang];
  const goal = copy.goals[state.goal];
  const steps = goal.choices.find((item) => item.id === state.choice)?.steps;
  if (steps === undefined) return null;
  const index = steps.findIndex((_step, at) => !state.opened.includes(at));
  const step = steps[index];
  const here = step !== undefined && window.location.pathname === LIVE_SECTIONS[step.section]!.path;
  return (
    <section className="assistant-guide assistant-guide-bar" aria-label={copy.regionLabel}>
      <h2>
        {goal.title}
        {step === undefined ? null : <span> · {copy.stepOf(index + 1, steps.length)}</span>}
      </h2>
      <p>{step === undefined ? copy.lastStep : step.text}</p>
      <div className="assistant-guide-actions">
        {step === undefined ? null : (
          <button
            type="button"
            className="button-quiet"
            onClick={() => {
              markGuidedStepOpened(index);
              if (!here) navigateApp(LIVE_SECTIONS[step.section]!.path);
            }}
          >
            {here ? copy.showNext : copy.open(copy.pages[step.section]!)}
          </button>
        )}
        <button type="button" className="button-quiet" onClick={clearGuidedGoal}>
          {copy.close}
        </button>
      </div>
      <p className="assistant-guide-note">{copy.professional}</p>
    </section>
  );
}
