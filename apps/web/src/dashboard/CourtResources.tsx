import { useId } from 'react';
import CourtSearch from './CourtSearch';

export interface OfficialCourtLookup {
  state: string;
  name: string;
  url: string;
  /** ISO date the project last checked this page. */
  checkedOn: string;
  /** Where the check is recorded. */
  sourceRef: string;
  notes: readonly string[];
}

/**
 * Official court-record pages recorded as verified in
 * docs/research/E0-S2-court-access-matrix.md (sources C1 and C6, checked
 * 2026-11-23). The Georgia fee note rests on source C3 (one provider's fee
 * terms, current applicability unconfirmed), hence "may". Fee amounts are
 * deliberately not repeated here: they change, and the official page is what
 * counts.
 */
export const OFFICIAL_COURT_LOOKUPS: readonly OfficialCourtLookup[] = [
  {
    state: 'Georgia',
    name: 'Judicial Council of Georgia: E-Access to Court Records',
    url: 'https://georgiacourts.gov/eaccess-court-records/',
    checkedOn: '2026-11-23',
    sourceRef: 'E0-S2 court access matrix, source C1',
    notes: [
      'The page lists which online provider each court uses. There is no single statewide search box.',
      'You need an account with that court’s provider to search, and some providers may charge fees.',
    ],
  },
  {
    state: 'Nebraska',
    name: 'Nebraska Judicial Branch: Case Information eServices',
    url: 'https://nebraskajudicial.gov/e-services/case-information-eservices',
    checkedOn: '2026-11-23',
    sourceRef: 'E0-S2 court access matrix, source C6',
    notes: [
      'The page explains the state’s online case search and the ways to use it.',
      'Searches can cost money. Read the fees on the page before you start.',
    ],
  },
];

function formatChecked(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function LookupCard({ resource }: { resource: OfficialCourtLookup }): JSX.Element {
  const headingId = useId();
  return (
    <section className="dash-card court-card" aria-labelledby={headingId}>
      <h3 id={headingId}>{resource.state}</h3>
      <p>
        <a href={resource.url} target="_blank" rel="noopener noreferrer">
          {resource.name}
          <span className="visually-hidden"> (opens in a new tab)</span>
          <span aria-hidden="true"> ↗</span>
        </a>
      </p>
      <ul>
        {resource.notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
      <p className="court-checked">{`Checked by the project on ${formatChecked(resource.checkedOn)}.`}</p>
    </section>
  );
}

/**
 * Guided official lookup (FR-26). Guidance only: no court search runs here,
 * nothing is fetched, and nothing typed is saved. Live court integration and
 * the fictional court search (FR-21–25) are separate, later work.
 */
export default function CourtResources(): JSX.Element {
  const stepsId = useId();
  const pagesId = useId();
  const helpId = useId();
  return (
    <div className="court">
      <p role="note" className="court-boundary">
        Fictional court search demo only. No live court records are searched, and nothing here is a real court result.
      </p>

      <CourtSearch />

      <section aria-labelledby={stepsId}>
        <h2 id={stepsId}>How to look yourself</h2>
        <ol className="dash-steps court-steps">
          <li>Pick the state where the case was handled. This guide covers Georgia and Nebraska only.</li>
          <li>Open that state’s official page below. It opens in a new tab.</li>
          <li>Follow the page’s own instructions. The court decides who can search and what it costs.</li>
          <li>
            A name match does not prove a record is yours. Compare the court, case number, dates and other details
            with your own papers.
          </li>
          <li>Write down the court and case number for yourself. This preview cannot save them.</li>
        </ol>
      </section>

      <section aria-labelledby={pagesId}>
        <h2 id={pagesId}>Official court record pages</h2>
        <div className="dash-grid court-grid">
          {OFFICIAL_COURT_LOOKUPS.map((resource) => (
            <LookupCard key={resource.state} resource={resource} />
          ))}
        </div>
        <p className="court-checked">Pages, rules and fees can change. The official page is what counts.</p>
      </section>

      <section className="review-notice" aria-labelledby={helpId}>
        <h3 id={helpId}>Can't find anything or can't get access?</h3>
        <p>
          The clerk’s office of the court that handled the case may be able to help you search. A legal aid
          organization can help you understand what you find.
        </p>
      </section>
    </div>
  );
}
