import { useId } from 'react';
import { useBrowserSpeech } from '../voice/browserSpeech';
import BrowserSpeechNote from '../voice/BrowserSpeechNote';
import DashIcon from './DashIcon';
import SavedResources from '../legal/SavedResources';
import { useI18n } from '../i18n/useI18n';
import ChildSupportNotes from '../legal/ChildSupportNotes';
import { REFERRAL_TOPICS, TOPIC_COPY, referralPagesFor } from '../legal/topicReferrals';
import { LEGAL_SUPPORT_COPY, type LegalSupportCopy, type SupportResource } from './legalSupportCopy';
import './legalSupport.css';

function ResourceCard({
  resource,
  copy,
  linkText,
}: {
  resource: SupportResource;
  copy: LegalSupportCopy;
  linkText: string;
}): JSX.Element {
  const headingId = useId();
  return (
    <section className="legal-resource" aria-labelledby={headingId}>
      <div className="legal-resource-heading">
        <span className="legal-resource-icon" aria-hidden="true">
          <DashIcon name="court" size={22} />
        </span>
        <div>
          <h3 id={headingId}>{resource.title}</h3>
          <p className="legal-resource-official">{resource.official}</p>
        </div>
      </div>
      <p>{resource.description}</p>
      <p>
        <strong>{copy.bestFor}</strong> {resource.bestFor}
      </p>
      <p className="legal-resource-limit">
        <strong>{copy.keepInMind}</strong> {resource.limitation}
      </p>
      {resource.pageNote !== undefined ? <p className="legal-resource-official">{resource.pageNote}</p> : null}
      <a href={resource.url} target="_blank" rel="noopener noreferrer">
        {linkText}
        <span className="visually-hidden">{copy.newTab}</span>
        <DashIcon name="arrow" size={16} />
      </a>
    </section>
  );
}

/** A directory of official legal-support pathways, plus the account's saved links. Nothing is sent to an organization. */
export default function LegalSupportCenter(): JSX.Element {
  const headingId = useId();
  const urgentId = useId();
  const topicsId = useId();
  const recordsId = useId();
  const prepId = useId();
  const speechNoteId = useId();
  const speech = useBrowserSpeech();
  const { lang } = useI18n();
  const copy = LEGAL_SUPPORT_COPY[lang];

  return (
    <div className="legal-support" lang={lang}>
      <p role="note" className="legal-support-boundary">
        {copy.boundary}
      </p>

      <section className="legal-support-intro" aria-labelledby={headingId}>
        <div>
          <p className="dash-eyebrow">{copy.eyebrow}</p>
          <h2 id={headingId}>{copy.heading}</h2>
          <p>{copy.intro}</p>
        </div>
        <div className="legal-read-controls">
          {speech.speaking ? (
            <button type="button" className="dash-button legal-read" onClick={speech.stop}>
              {copy.stopReading}
            </button>
          ) : (
            <button
              type="button"
              className="dash-button legal-read"
              onClick={() => speech.speak(copy.summary)}
              disabled={!speech.supported || speech.myraSpeaking}
              aria-describedby={speechNoteId}
            >
              <DashIcon name="sparkle" size={18} /> {copy.readIntro}
            </button>
          )}
          <BrowserSpeechNote id={speechNoteId} className="legal-read-note" myraSpeaking={speech.myraSpeaking} />
        </div>
      </section>

      <section className="legal-prep legal-urgent" aria-labelledby={urgentId}>
        <h2 id={urgentId}>{copy.urgentHeading}</h2>
        <ul>
          {copy.urgent.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>

      <section className="legal-topics" aria-labelledby={topicsId}>
        <h2 id={topicsId}>{copy.topicsHeading}</h2>
        <p>{copy.topicsIntro}</p>
        {REFERRAL_TOPICS.map((topic) => (
          <details key={topic} className="legal-topic">
            <summary data-myra-control={`legal.topic.${topic}`}>{TOPIC_COPY[lang][topic].label}</summary>
            <p>{TOPIC_COPY[lang][topic].note}</p>
            {topic === 'child-support' ? <ChildSupportNotes /> : null}
            <div className="legal-support-grid">
              {referralPagesFor(topic).map((page) => (
                <ResourceCard key={page.sourceId} resource={page[lang]} copy={copy} linkText={copy.openPage} />
              ))}
            </div>
            <p className="legal-topic-aid">
              {copy.topicsAid}{' '}
              {/* The first two directories: the LSC finder and LawHelp.org. */}
              {copy.directories.slice(0, 2).map((resource) => (
                <a key={resource.url} href={resource.url} target="_blank" rel="noopener noreferrer">
                  {resource.title}
                  <span className="visually-hidden">{copy.newTab}</span>
                </a>
              ))}
            </p>
          </details>
        ))}
      </section>

      <div className="legal-support-grid">
        {copy.directories.map((resource) => (
          <ResourceCard key={resource.url} resource={resource} copy={copy} linkText={copy.openDirectory} />
        ))}
      </div>

      <section className="legal-records" aria-labelledby={recordsId}>
        <h2 id={recordsId}>{copy.recordsHeading}</h2>
        <div className="legal-support-grid">
          {copy.records.map((resource) => (
            <ResourceCard key={resource.url} resource={resource} copy={copy} linkText={copy.openPage} />
          ))}
        </div>
      </section>

      <SavedResources />

      <section className="legal-prep" aria-labelledby={prepId}>
        <h2 id={prepId}>{copy.prepHeading}</h2>
        <ul>
          {copy.preparation.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p>{copy.prepNote}</p>
      </section>

      <section className="legal-source-note" aria-label={copy.checkLabel}>
        <h2>{copy.checkHeading}</h2>
        <p>{copy.checkNote}</p>
      </section>
    </div>
  );
}
