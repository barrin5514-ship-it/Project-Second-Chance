/**
 * The visible microphone check shown above the live Myra consent box. It only
 * opens the microphone when the person presses Enable, and nothing it does
 * contacts Anam. See microphoneCheck.ts.
 */
import { useId } from 'react';
import { useI18n } from '../i18n/useI18n';
import type { MicrophoneCheck } from './microphoneCheck';

export default function MicrophoneSetup({ check }: { check: MicrophoneCheck }): JSX.Element {
  const { t } = useI18n();
  const copy = t.live.mic;
  const selectId = `${useId().replace(/[^a-zA-Z0-9_-]/g, '')}-mic`;
  const percent = Math.round(Math.min(1, check.level * 4) * 100);

  return (
    <section className="anam-mic-setup" aria-label={copy.heading}>
      <h4 className="anam-mic-setup-heading">{copy.heading}</h4>
      <p className="anam-mic-setup-intro">{copy.intro}</p>

      {check.status === 'idle' ? (
        <button type="button" className="anam-mic-enable" onClick={() => void check.enable()}>
          {copy.enable}
        </button>
      ) : null}

      {check.status === 'requesting' ? <p aria-live="polite">{copy.requesting}</p> : null}

      {check.status === 'error' && check.error !== null ? (
        <>
          <div role="alert" className="anam-live-error">
            <p>{copy.errors[check.error.kind]}</p>
            <p>{copy.browserSaid.replace('{detail}', check.error.detail)}</p>
          </div>
          <button type="button" className="anam-mic-enable" onClick={() => void check.enable()}>
            {copy.retry}
          </button>
        </>
      ) : null}

      {check.status === 'ready' ? (
        <>
          <label htmlFor={selectId}>{copy.choose}</label>{' '}
          <select
            id={selectId}
            value={check.deviceId ?? ''}
            onChange={(event) => void check.select(event.target.value)}
          >
            {check.devices.map((device) => (
              <option key={device.id} value={device.id}>
                {device.label}
              </option>
            ))}
          </select>
          <div
            role="meter"
            aria-label={copy.level}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="anam-mic-meter"
            style={{ height: 12, background: '#e5e7eb', borderRadius: 6, overflow: 'hidden', margin: '8px 0', maxWidth: 320 }}
          >
            <div
              style={{
                width: `${percent}%`,
                height: '100%',
                background: check.heard ? '#15803d' : '#b45309',
                transition: 'width 80ms linear',
              }}
            />
          </div>
          <p aria-live="polite">
            {check.heard ? copy.heard : copy.speakPrompt}
          </p>
          <button type="button" className="button-secondary" onClick={check.release}>
            {copy.off}
          </button>
        </>
      ) : null}
    </section>
  );
}
