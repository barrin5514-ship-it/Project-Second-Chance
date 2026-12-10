import { format, useI18n } from '../../i18n/useI18n';
import type { WorkflowState } from './workflows';
import './assist.css';

/**
 * The visible face of a guided walkthrough: a polite live region that always
 * exists (so a screen reader announces progress, finishing and stopping), and,
 * while a walkthrough is active, Next step and Stop buttons. Nothing here
 * moves focus.
 */
export function WorkflowBar({
  state,
  ended,
  onNext,
  onStop,
  nextDisabled,
}: {
  state: WorkflowState;
  ended: 'stopped' | null;
  onNext: () => void;
  onStop: () => void;
  nextDisabled: boolean;
}): JSX.Element {
  const { lang, t } = useI18n();
  const active = state.status !== 'idle';
  const finished = state.status === 'finished';
  const progress =
    state.label === null || state.stepLabel === null
      ? ''
      : format(t.live.workflowProgress, {
          name: state.label[lang],
          step: state.index + 1,
          total: state.total,
          label: state.stepLabel[lang],
        });
  const announcement = finished ? t.live.workflowFinished : active ? progress : ended === 'stopped' ? t.live.workflowStopped : '';
  return (
    <div className="anam-workflow">
      <p className="anam-workflow-progress" role="status" aria-live="polite">
        {announcement}
      </p>
      {active ? (
        <section className="anam-workflow-controls" aria-label={t.live.workflowRegion}>
          {state.status === 'blocked' ? <p className="anam-workflow-blocked">{t.live.workflowBlocked}</p> : null}
          <div className="anam-workflow-buttons">
            {finished ? null : (
              <button type="button" onClick={onNext} disabled={nextDisabled}>
                {t.live.workflowNext}
              </button>
            )}
            <button type="button" className="button-secondary" onClick={onStop}>
              {t.live.workflowStop}
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
