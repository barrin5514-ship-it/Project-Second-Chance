import { useId } from 'react';
import { format, useI18n } from '../../i18n/useI18n';
import { controlLabel } from './registry';
import './assist.css';

/**
 * The person's own switch for "Let Myra guide me around the site". Off by
 * default; only a click or key press here asks to turn it on, and one click
 * turns it off. It says in plain words what it allows and what it never does.
 */
export function AssistToggle({
  granted,
  onChange,
  brief = false,
}: {
  granted: boolean;
  onChange: (next: boolean) => void;
  /** Only her face is showing: keep the switch and badge, and leave the long note to assistive technology. */
  brief?: boolean;
}): JSX.Element {
  const { t } = useI18n();
  const noteId = useId();
  return (
    <div className="anam-assist" data-assist={granted ? 'on' : 'off'}>
      <div className="anam-assist-row">
        <label className="anam-assist-switch">
          <input
            type="checkbox"
            role="switch"
            checked={granted}
            aria-describedby={noteId}
            onChange={(event) => onChange(event.target.checked)}
          />
          <span>{t.live.assistLabel}</span>
        </label>
        {/* Outside the label so the switch keeps one name whether it is on or off. */}
        {granted ? <span className="anam-assist-badge">{t.live.assistOnBadge}</span> : null}
      </div>
      <details className="anam-assist-help">
        <summary aria-label={t.live.assistHelp}>?</summary>
        <p id={noteId} className={brief ? 'anam-assist-note visually-hidden' : 'anam-assist-note'}>
          {granted ? t.live.assistOnNote : t.live.assistOffNote}
        </p>
      </details>
    </div>
  );
}

/**
 * A polite live region, always present so a screen reader announces the text
 * when it appears. It names what Myra is pointing at, in the person's language.
 */
export function PointingNotice({ pointing }: { pointing: { readonly id: string } | null }): JSX.Element {
  const { lang, t } = useI18n();
  const label = pointing === null ? undefined : controlLabel(pointing.id, lang);
  return (
    <p className="anam-assist-pointing" role="status" aria-live="polite">
      {label === undefined ? '' : format(t.live.assistPointing, { label })}
    </p>
  );
}
