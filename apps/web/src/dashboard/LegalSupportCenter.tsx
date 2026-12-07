import { useId } from 'react';
import { useBrowserSpeech } from '../voice/browserSpeech';
import BrowserSpeechNote from '../voice/BrowserSpeechNote';
import DashIcon from './DashIcon';
import SavedResources from '../legal/SavedResources';
import './legalSupport.css';

interface LegalResource {
  readonly title: string;
  readonly description: string;
  readonly url: string;
  readonly bestFor: string;
  readonly limitation: string;
  readonly official: string;
}

const RESOURCES: readonly LegalResource[] = [
  {
    title: 'Find LSC-funded civil legal aid',
    description:
      'The Legal Services Corporation directory helps you find a nonprofit civil legal-aid office near you by address, city or ZIP code.',
    url: 'https://www.lsc.gov/about-lsc/what-legal-aid/find-legal-aid',
    bestFor: 'Civil legal problems such as housing, benefits, family or consumer issues.',
    limitation: 'Income and service limits vary. LSC-funded programs do not handle most criminal cases.',
    official: 'Legal Services Corporation (federal)',
  },
  {
    title: 'LawHelp.org',
    description:
      'A national nonprofit directory of free legal-aid organizations, legal-rights information, court forms and self-help tools in every state and territory.',
    url: 'https://www.lawhelp.org/',
    bestFor: 'Finding a local nonprofit legal-aid provider and plain-language information.',
    limitation: 'Services and eligibility vary by state and organization.',
    official: 'Pro Bono Net / LawHelp.org',
  },
  {
    title: 'USAGov legal-aid directory',
    description:
      'A government guide to free and low-cost legal help, including legal-aid programs and lawyer-referral options.',
    url: 'https://www.usa.gov/legal-aid',
    bestFor: 'A starting directory when you are not sure which kind of help you need.',
    limitation: 'A directory is not legal advice or a guarantee that a provider can take your case.',
    official: 'USAGov (federal)',
  },
  {
    title: 'ABA Free Legal Answers',
    description:
      'A virtual civil legal-advice clinic where eligible people can submit a question to a volunteer lawyer in their jurisdiction.',
    url: 'https://www.americanbar.org/groups/probono_public_service/projects_awards/free-legal-answers/',
    bestFor: 'Brief civil legal questions when you cannot afford a lawyer.',
    limitation: 'Not available in every state; income eligibility rules apply; it is not full representation.',
    official: 'American Bar Association',
  },
  {
    title: 'State and local lawyer-referral directory',
    description:
      'Find a state or local bar association referral service that can connect you with a lawyer, often including low-cost consultations.',
    url: 'https://www.americanbar.org/groups/lawyer_referral/resources/lawyer-referral-directory/',
    bestFor: 'Finding a private lawyer or a low-cost initial consultation.',
    limitation: 'Referral services may charge a small fee; a referral is not a promise of representation or a result.',
    official: 'American Bar Association',
  },
  {
    title: 'NLADA — legal aid and defender organizations',
    description:
      'A national organization connecting legal-aid and public-defense providers; use it to understand the kinds of defender and legal-aid services available.',
    url: 'https://www.nlada.org/',
    bestFor: 'Understanding public-defense and legal-aid services; finding organizational context.',
    limitation: 'NLADA is not a direct-representation hotline. For a criminal case, contact the court or local public-defender office on your papers.',
    official: 'National Legal Aid & Defender Association',
  },
];

const PREPARATION = [
  'Bring the notice, court papers or letter and any envelope that shows the date it was sent.',
  'Write down the court, case number and important dates exactly as they appear.',
  'Prepare one short question about what you most need help with.',
  'Ask whether the organization handles your kind of case and whether there are income or residency limits.',
  'Ask what information they need, how long they may take and what to do if they cannot help.',
  'Do not share passwords, full government identifiers or records that are not necessary for the question.',
] as const;

const SUMMARY =
  'This page lists official directories for civil legal aid, free legal answers and lawyer referrals, and explains how to prepare for a conversation. It does not decide whether you qualify, does not promise representation and does not share your information automatically.';

/** A directory of official legal-support pathways, plus the account's saved links. Nothing is sent to an organization. */
export default function LegalSupportCenter(): JSX.Element {
  const headingId = useId();
  const prepId = useId();
  const speechNoteId = useId();
  const speech = useBrowserSpeech();

  return (
    <div className="legal-support">
      <p role="note" className="legal-support-boundary">
        General legal information, not legal advice. This directory does not check eligibility, guarantee
        representation or share your information with any provider automatically. Confirm current hours, coverage and
        limits directly with each organization.
      </p>

      <section className="legal-support-intro" aria-labelledby={headingId}>
        <div>
          <p className="dash-eyebrow">Legal Support Center</p>
          <h2 id={headingId}>Find qualified human support</h2>
          <p>
            A directory is a starting point, not a decision about your case. Ask whether an organization handles your
            kind of matter, whether it serves your area, and what information it needs before you share details.
          </p>
        </div>
        <div className="legal-read-controls">
          {speech.speaking ? (
            <button type="button" className="dash-button legal-read" onClick={speech.stop}>
              Stop reading
            </button>
          ) : (
            <button
              type="button"
              className="dash-button legal-read"
              onClick={() => speech.speak(SUMMARY)}
              disabled={!speech.supported || speech.myraSpeaking}
              aria-describedby={speechNoteId}
            >
              <DashIcon name="sparkle" size={18} /> Read this introduction aloud with the browser voice
            </button>
          )}
          <BrowserSpeechNote id={speechNoteId} className="legal-read-note" myraSpeaking={speech.myraSpeaking} />
        </div>
      </section>

      <div className="legal-support-grid">
        {RESOURCES.map((resource, index) => (
          <section className="legal-resource" aria-labelledby={`resource-${index}`} key={resource.url}>
            <div className="legal-resource-heading">
              <span className="legal-resource-icon" aria-hidden="true">
                <DashIcon name="court" size={22} />
              </span>
              <div>
                <h3 id={`resource-${index}`}>{resource.title}</h3>
                <p className="legal-resource-official">{resource.official}</p>
              </div>
            </div>
            <p>{resource.description}</p>
            <p>
              <strong>Best for:</strong> {resource.bestFor}
            </p>
            <p className="legal-resource-limit">
              <strong>Keep in mind:</strong> {resource.limitation}
            </p>
            <a href={resource.url} target="_blank" rel="noopener noreferrer">
              Open the official directory
              <span className="visually-hidden"> (opens in a new tab)</span>
              <DashIcon name="arrow" size={16} />
            </a>
          </section>
        ))}
      </div>

      <SavedResources />

      <section className="legal-prep" aria-labelledby={prepId}>
        <h2 id={prepId}>Prepare for a conversation</h2>
        <ul>
          {PREPARATION.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p>
          If you cannot get through to an organization, the clerk of the court on your papers may be able to explain
          court processes. A public defender is appointed by the court for eligible criminal cases; this page cannot
          appoint one or decide eligibility.
        </p>
      </section>

      <section className="legal-source-note" aria-label="Resource verification note">
        <h2>Checking these directories</h2>
        <p>
          Official directories and organization names were identified from their official pages or official search
          results on 4 December 2026. Some sites block automated checks, so availability, hours, contact details and
          service limits must be confirmed in your browser. Nothing on this page is a partnership, referral guarantee,
          ranking or claim about a particular provider&rsquo;s results.
        </p>
      </section>
    </div>
  );
}
