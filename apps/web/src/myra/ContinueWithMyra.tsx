import { useId } from 'react';
import { useI18n } from '../i18n/useI18n';
import type { useContinuity } from './useContinuity';

/**
 * Offered after a conversation ended. It starts nothing: the person still ticks
 * the consent box and presses Start. The note is shown exactly as it would be
 * sent, and goes to Myra (and so to Anam) only if "Send this note to Myra" is ticked.
 */
export default function ContinueWithMyra({ continuity }: { continuity: ReturnType<typeof useContinuity> }): JSX.Element {
  const { t } = useI18n();
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!continuity.open) {
    return (
      <div className="anam-live-continue">
        <button type="button" className="button-secondary" onClick={continuity.begin}>
          {t.live.continueButton}
        </button>
      </div>
    );
  }
  return (
    <section className="anam-live-continue" aria-labelledby={`${id}-heading`}>
      <h3 id={`${id}-heading`}>{t.live.continueHeading}</h3>
      <p>{t.live.continueIntro}</p>
      {continuity.note !== null ? (
        <>
          <p id={`${id}-label`}>{t.live.continueNoteLabel}</p>
          <blockquote className="anam-live-action-preview" lang="en" aria-labelledby={`${id}-label`}>
            {continuity.note}
          </blockquote>
          {continuity.hasWords ? (
            <div className="anam-live-consent">
              <input
                id={`${id}-said`}
                type="checkbox"
                checked={continuity.includeSaid}
                onChange={(event) => continuity.setIncludeSaid(event.target.checked)}
              />
              <label htmlFor={`${id}-said`}>{t.live.continueIncludeSaid}</label>
            </div>
          ) : null}
          <div className="anam-live-consent">
            <input
              id={`${id}-send`}
              type="checkbox"
              checked={continuity.sendIt}
              onChange={(event) => continuity.setSendIt(event.target.checked)}
            />
            <label htmlFor={`${id}-send`}>{t.live.continueSendNote}</label>
          </div>
          <p className="anam-live-action-note">{t.live.continueAnamReceives}</p>
        </>
      ) : null}
      <p className="anam-live-action-note">{t.live.continueNext}</p>
      <button type="button" className="button-quiet" onClick={continuity.cancel}>
        {t.live.continueCancel}
      </button>
    </section>
  );
}
