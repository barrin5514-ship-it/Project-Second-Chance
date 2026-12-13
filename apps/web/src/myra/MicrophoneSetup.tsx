/**
 * The simple microphone controls shown above the live Myra consent box
 * (owner directive 2026-12-13, R5). It only opens the microphone when the
 * person presses Turn on microphone, and nothing it does contacts Anam.
 * See microphoneCheck.ts.
 */
import { useId, useState } from 'react';
import { useI18n } from '../i18n/useI18n';
import type { MicrophoneCheck } from './microphoneCheck';

export default function MicrophoneSetup({ check }: { check: MicrophoneCheck }): JSX.Element {
  const { t } = useI18n();
  const copy = t.live.mic;
  const selectId = `${useId().replace(/[^a-zA-Z0-9_-]/g, '')}-mic`;
  const helpId = `${selectId}-help`;
  const [pickerOpen, setPickerOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const percent = Math.round(Math.min(1, check.level * 4) * 100);

  return (
    <section className="anam-mic-setup" aria-label={copy.heading}>
      {check.status === 'idle' ? (
        <button type="button" className="anam-mic-enable" onClick={() => void check.enable()}>
          {copy.turnOn}
        </button>
      ) : null}

      {check.status === 'requesting' ? <p aria-live="polite">{copy.requesting}</p> : null}

      {check.status === 'error' && check.error !== null ? (
        <div className="anam-mic-error">
          <p role="alert">{copy.blocked}</p>
          <div className="anam-mic-error-actions">
            <button
              type="button"
              className="anam-mic-link"
              aria-expanded={helpOpen}
              aria-controls={helpId}
              onClick={() => setHelpOpen((open) => !open)}
            >
              {copy.howToAllow}
            </button>
            <button type="button" className="anam-mic-enable" onClick={() => void check.enable()}>
              {copy.retry}
            </button>
          </div>
          {helpOpen ? (
            <div id={helpId} className="anam-mic-help">
              <p>{copy.errors[check.error.kind]}</p>
              <p>{copy.browserSaid.replace('{detail}', check.error.detail)}</p>
            </div>
          ) : null}
        </div>
      ) : null}

      {check.status === 'ready' ? (
        <div className="anam-mic-ready">
          <div
            role="meter"
            aria-label={copy.level}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="anam-mic-meter"
          >
            <div className="anam-mic-meter-fill" data-heard={check.heard ? 'true' : 'false'} style={{ width: `${percent}%` }} />
          </div>
          {/* The icon is never the only signal: the words are always there. */}
          <p className="anam-mic-status" aria-live="polite">
            {check.heard ? copy.heard : copy.listening}
          </p>
          {check.devices.length > 1 ? (
            <button
              type="button"
              className="anam-mic-link"
              aria-expanded={pickerOpen}
              onClick={() => setPickerOpen((open) => !open)}
            >
              {copy.change}
            </button>
          ) : null}
          {check.devices.length > 1 && pickerOpen ? (
            <div className="anam-mic-picker">
              <label htmlFor={selectId}>{copy.choose}</label>{' '}
              <select id={selectId} value={check.deviceId ?? ''} onChange={(event) => void check.select(event.target.value)}>
                {check.devices.map((device) => (
                  <option key={device.id} value={device.id}>
                    {device.label}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <button type="button" className="button-secondary" onClick={check.release}>
            {copy.off}
          </button>
        </div>
      ) : null}
    </section>
  );
}
