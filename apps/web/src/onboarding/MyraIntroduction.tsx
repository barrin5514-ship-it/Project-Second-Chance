import { useEffect, useId, useRef } from 'react';
import MyraPortrait from '../dashboard/MyraPortrait';
import { ANAM_DPA_URL, ANAM_PRIVACY_URL, ANAM_PROVIDER_NAME, ANAM_TERMS_URL } from '../myra/anamDisclosure';
import { format, useI18n } from '../i18n/useI18n';
import '../myra/myraIdle.css';
import './myraIntro.css';

interface MyraIntroductionProps {
  /** "Meet Myra": opens her panel. Never starts a session or a microphone. */
  onMeet: () => void;
  /** "Skip for now": carries on with the written guide. Escape does the same. */
  onSkip: () => void;
}

/**
 * The first-visit introduction. Ordinary page content in the page slot, not a
 * modal: there is nothing to trap focus in and every control is in the normal
 * tab order. It repeats the live-avatar disclosure (the copy the live panel
 * already shows) but is not a consent: it offers no checkbox, ticks nothing, and
 * its two choices record only that the introduction was seen.
 */
export default function MyraIntroduction({ onMeet, onSkip }: MyraIntroductionProps): JSX.Element {
  const { t } = useI18n();
  const copy = t.myraIntro;
  const live = t.live;
  const headingId = useId();
  const meetHintId = useId();
  const skipHintId = useId();
  const skipRef = useRef(onSkip);
  skipRef.current = onSkip;

  // Escape means "skip for now" from anywhere on the page, so nobody is stuck here.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) skipRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <main className="foundation-page myra-intro" aria-labelledby={headingId} data-myra-intro="">
      <div className="myra-intro-card">
        <MyraPortrait size={120} label={copy.portraitLabel} className="myra-intro-portrait" />
        <h1 id={headingId} tabIndex={-1}>
          {copy.heading}
        </h1>
        <p className="myra-intro-lead">{copy.lead}</p>
        <p>{copy.optional}</p>
        <p className="myra-intro-badge">{t.companion.disclosure}</p>

        <section className="myra-intro-disclosure" aria-label={copy.disclosureHeading}>
          <h2>{copy.disclosureHeading}</h2>
          <p>
            <strong>{live.disclosureLead}</strong>
            {format(live.disclosure, { provider: ANAM_PROVIDER_NAME })}
          </p>
          <p>{live.detailsSummary}</p>
          <ul>
            {live.detailsItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p>
            {live.policiesBefore}
            <a href={ANAM_PRIVACY_URL} hrefLang="en" rel="noreferrer noopener" target="_blank">
              {live.privacyPolicy}
            </a>
            {live.policiesBetweenFirst}
            <a href={ANAM_TERMS_URL} hrefLang="en" rel="noreferrer noopener" target="_blank">
              {live.terms}
            </a>
            {live.policiesBetweenSecond}
            <a href={ANAM_DPA_URL} hrefLang="en" rel="noreferrer noopener" target="_blank">
              {live.dpa}
            </a>
            {live.policiesAfter}
          </p>
          <p>{copy.consentNote}</p>
        </section>

        <p className="myra-intro-record">{copy.recordNote}</p>

        <div className="myra-intro-actions">
          <button type="button" className="myra-intro-meet" aria-describedby={meetHintId} onClick={onMeet}>
            {copy.meet}
          </button>
          <button type="button" className="myra-intro-skip" aria-describedby={skipHintId} onClick={onSkip}>
            {copy.skip}
          </button>
        </div>
        <p id={meetHintId} className="myra-intro-hint">
          {copy.meetHint}
        </p>
        <p id={skipHintId} className="myra-intro-hint">
          {copy.skipHint} {copy.escapeHint}
        </p>
      </div>
    </main>
  );
}
