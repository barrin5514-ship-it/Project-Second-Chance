import { Fragment, useId, useState, type ReactNode } from 'react';
import { ANAM_DPA_URL, ANAM_PRIVACY_URL, ANAM_PROVIDER_NAME, ANAM_TERMS_URL } from '../myra/anamDisclosure';
import { format, useI18n } from '../i18n/useI18n';

export interface PrivacyControlsProps {
  /** Present only when the review is an in-page fictional double that can be cleared. */
  onClearPreview?: () => void;
  /** True when the dashboard is connected to the local API and stored documents exist. */
  live?: boolean;
}

/**
 * Fills {name} placeholders with English-only terms (control names, Anam's
 * feature name), each marked lang="en" so a translated page reads them as English.
 */
function withEnglishTerms(template: string, terms: Readonly<Record<string, string>>): ReactNode {
  return template.split(/\{(\w+)\}/).map((part, index) =>
    index % 2 === 1 && Object.prototype.hasOwnProperty.call(terms, part) ? (
      <span key={index} lang="en">
        {terms[part]}
      </span>
    ) : (
      <Fragment key={index}>{index % 2 === 1 ? `{${part}}` : part}</Fragment>
    ),
  );
}

/**
 * Privacy and data page. It distinguishes the local text guide from the
 * optional live Anam avatar and states only what each actually does. Live
 * Anam disclosures reflect Anam's current documentation: recording and
 * transcripts are requested off, but this is not Zero Data Retention and the
 * rest of the session report may still be kept by Anam.
 */
export default function PrivacyControls({ onClearPreview, live = false }: PrivacyControlsProps): JSX.Element {
  const aiId = useId();
  const textId = useId();
  const docsId = useId();
  const clearId = useId();
  const toldId = useId();
  const [cleared, setCleared] = useState(false);
  const { lang, t } = useI18n();
  const p = t.privacy;

  return (
    <div className="privacy">
      <section className="dash-card privacy-section" aria-labelledby={aiId}>
        <h2 id={aiId}>{p.liveHeading}</h2>
        <p className="privacy-state">
          <span className="privacy-state-label">{p.statusLabel}</span>{' '}
          <strong className="privacy-off">{p.liveStatus}</strong>
        </p>
        <p>{format(p.liveIntro, { provider: ANAM_PROVIDER_NAME })}</p>
        {/* The English catalog summary matches ANAM_PLAIN_LANGUAGE_SUMMARY verbatim. */}
        <p>{t.live.detailsSummary}</p>
        <h3>{p.receivesHeading}</h3>
        <ul>
          {p.receives.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <h3>{p.notReceivesHeading}</h3>
        <ul>
          {p.notReceives.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <h3>{p.retentionHeading}</h3>
        <p>{withEnglishTerms(p.retention, { zdr: p.zdr })}</p>
        <h3>{p.controlsHeading}</h3>
        <p>{p.controls}</p>
        {/* Anam's policies are published in English; hrefLang says so. */}
        <p>
          {p.policiesBefore}
          <a href={ANAM_PRIVACY_URL} hrefLang="en" rel="noreferrer noopener" target="_blank">
            {t.live.privacyPolicy}
          </a>
          {p.policiesBetweenFirst}
          <a href={ANAM_TERMS_URL} hrefLang="en" rel="noreferrer noopener" target="_blank">
            {t.live.terms}
          </a>
          {p.policiesBetweenSecond}
          <a href={ANAM_DPA_URL} hrefLang="en" rel="noreferrer noopener" target="_blank">
            {t.live.dpa}
          </a>
          {p.policiesAfter}
        </p>
      </section>

      <section className="dash-card privacy-section" aria-labelledby={textId}>
        <h2 id={textId}>{p.textHeading}</h2>
        <p className="privacy-state">
          <span className="privacy-state-label">{p.statusLabel}</span>{' '}
          <strong className="privacy-off">{p.textStatus}</strong>
        </p>
        <p>{p.textBody}</p>
        <p>{p.textSeparate}</p>
        <h3 id={toldId}>{p.toldHeading}</h3>
        <ul aria-labelledby={toldId}>
          {p.told.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p>{p.sayNo}</p>
        <h3>{p.voiceHeading}</h3>
        <p>
          {lang === 'en'
            ? withEnglishTerms(p.voice, { voiceHelp: p.voiceHelp, startListening: p.startListening })
            : format(p.voice, { voiceHelp: p.voiceHelp, startListening: p.startListening })}
        </p>
      </section>

      <section className="dash-card privacy-section" aria-labelledby={docsId}>
        <h2 id={docsId}>{p.docsHeading}</h2>
        {live ? (
          <>
            <p>{p.docsLiveBody}</p>
            <p>
              <a href="/cases">{p.docsLiveLink}</a>
            </p>
            <p className="privacy-note">{p.docsLiveNote}</p>
          </>
        ) : (
          <>
            <p>{p.docsPreviewBody}</p>
            <p>
              {p.docsPreviewDelete} <span className="pending-badge">{p.notConnected}</span>
            </p>
          </>
        )}
        <p>{p.savedResources}</p>
      </section>

      <section className="dash-card privacy-section" aria-labelledby={clearId}>
        <h2 id={clearId}>{live ? p.clearHeadingLive : p.clearHeadingPreview}</h2>
        {live ? (
          <p>{p.clearLiveBody}</p>
        ) : onClearPreview !== undefined ? (
          <>
            <p>{p.clearBody}</p>
            <button
              type="button"
              data-myra-control="privacy.clear-preview"
              onClick={() => {
                onClearPreview();
                setCleared(true);
              }}
            >
              {p.clearButton}
            </button>
          </>
        ) : (
          <p>{p.clearUnavailable}</p>
        )}
        <p
          role="status"
          className="privacy-cleared"
          data-myra-control="privacy.clear-status"
          data-myra-state={cleared ? 'cleared' : 'idle'}
        >
          {cleared ? p.cleared : ''}
        </p>
      </section>
    </div>
  );
}
