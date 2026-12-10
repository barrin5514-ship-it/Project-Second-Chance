import { useSyncExternalStore } from 'react';

import type { Language } from '../i18n/languages';
import { chooseGuidedAnswer, clearGuidedGoal, guidedGoal, markGuidedStepOpened, subscribeGuidedGoal } from '../myra/guidedGoalStore';
import { GUIDED_COPY } from '../myra/guidedGoals';
import { LIVE_SECTIONS } from '../myra/liveJourneyActions';
import { navigateApp } from '../shell/appNavigation';

/** The written assistant's guide in progress: one question, then ordered steps. */
export default function GuidedPlan({ lang }: { lang: Language }): JSX.Element | null {
  const state = useSyncExternalStore(subscribeGuidedGoal, guidedGoal, guidedGoal);
  if (state === null) return null;
  const copy = GUIDED_COPY[lang];
  const goal = copy.goals[state.goal];
  const choice = goal.choices.find((item) => item.id === state.choice) ?? null;
  return (
    <section className="assistant-guide" aria-label={copy.regionLabel}>
      <h3>{goal.title}</h3>
      <p>{goal.intro}</p>
      {choice === null ? (
        <>
          <p>
            <strong>{goal.question}</strong>
          </p>
          <div className="assistant-topics">
            {goal.choices.map((item) => (
              <button key={item.id} type="button" className="assistant-topic" onClick={() => chooseGuidedAnswer(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <ol className="assistant-guide-steps">
            {choice.steps.map((step, index) => (
              <li key={`${choice.id}-${index}`}>
                <p>
                  {step.text}
                  {state.opened.includes(index) ? <span className="assistant-guide-done"> ✓ {copy.opened}</span> : null}
                </p>
                <button
                  type="button"
                  className="button-quiet"
                  onClick={() => {
                    markGuidedStepOpened(index);
                    navigateApp(LIVE_SECTIONS[step.section]!.path);
                  }}
                >
                  {copy.open(copy.pages[step.section]!)}
                </button>
              </li>
            ))}
          </ol>
          <button type="button" className="button-quiet" onClick={() => chooseGuidedAnswer(null)}>
            {copy.changeAnswer}
          </button>
        </>
      )}
      <p className="assistant-guide-note">{copy.professional}</p>
      <p className="assistant-guide-note">{copy.nothingSaved}</p>
      <button type="button" className="button-quiet" onClick={clearGuidedGoal}>
        {copy.close}
      </button>
    </section>
  );
}
