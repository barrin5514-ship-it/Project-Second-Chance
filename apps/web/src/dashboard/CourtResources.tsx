import { useId } from 'react';
import CourtSearch from './CourtSearch';
import type { Language } from '../i18n/languages';
import { useI18n } from '../i18n/useI18n';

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

const en = {
  newTab: ' (opens in a new tab)',
  checked: (date: string): string => `Checked by the project on ${date}.`,
  boundary: 'Fictional court search demo only. No live court records are searched, and nothing here is a real court result.',
  howTitle: 'How to look yourself',
  steps: [
    'Pick the state where the case was handled. This guide covers Georgia and Nebraska only.',
    'Open that state’s official page below. It opens in a new tab.',
    'Follow the page’s own instructions. The court decides who can search and what it costs.',
    'A name match does not prove a record is yours. Compare the court, case number, dates and other details with your own papers.',
    'Write down the court and case number for yourself. This preview cannot save them.',
  ],
  pagesTitle: 'Official court record pages',
  change: 'Pages, rules and fees can change. The official page is what counts.',
  helpTitle: "Can't find anything or can't get access?",
  help: 'The clerk’s office of the court that handled the case may be able to help you search. A legal aid organization can help you understand what you find.',
  /** Empty in English: the notes recorded with each official page are used. */
  notes: {} as Record<string, readonly string[]>,
};

const COPY: Record<Language, typeof en> = {
  en,
  es: {
    newTab: ' (se abre en una pestaña nueva)',
    checked: (date) => `Revisado por el proyecto el ${date}.`,
    boundary:
      'Solo búsqueda judicial de demostración con datos ficticios. No se consultan registros reales y nada aquí es un resultado judicial real.',
    howTitle: 'Cómo buscar usted',
    steps: [
      'Elija el estado donde se tramitó el caso. Esta guía cubre solo Georgia y Nebraska.',
      'Abra abajo la página oficial de ese estado. Se abre en una pestaña nueva.',
      'Siga las instrucciones de la página. El tribunal decide quién puede buscar y cuánto cuesta.',
      'Una coincidencia de nombre no demuestra que un registro sea suyo. Compare el tribunal, el número de caso, las fechas y otros datos con sus papeles.',
      'Anote usted el tribunal y el número de caso. Esta vista no puede guardarlos.',
    ],
    pagesTitle: 'Páginas oficiales de registros judiciales',
    change: 'Las páginas, las reglas y las tarifas pueden cambiar. Lo que cuenta es la página oficial (en inglés).',
    helpTitle: '¿No encuentra nada o no tiene acceso?',
    help: 'La secretaría del tribunal que tramitó el caso quizá pueda ayudarle a buscar. Una organización de ayuda legal puede ayudarle a entender lo que encuentre.',
    notes: {
      Georgia: [
        'La página indica qué proveedor en línea usa cada tribunal. No hay un único buscador estatal.',
        'Para buscar necesita una cuenta con el proveedor de ese tribunal, y algunos pueden cobrar.',
      ],
      Nebraska: [
        'La página explica la búsqueda de casos en línea del estado y las formas de usarla.',
        'Las búsquedas pueden costar dinero. Lea las tarifas en la página antes de empezar.',
      ],
    },
  },
};

function formatChecked(iso: string, lang: Language): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(lang === 'es' ? 'es-US' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function LookupCard({ resource }: { resource: OfficialCourtLookup }): JSX.Element {
  const headingId = useId();
  const { lang } = useI18n();
  const copy = COPY[lang];
  return (
    <section className="dash-card court-card" aria-labelledby={headingId}>
      <h3 id={headingId}>{resource.state}</h3>
      <p>
        <a href={resource.url} target="_blank" rel="noopener noreferrer">
          {resource.name}
          <span className="visually-hidden">{copy.newTab}</span>
          <span aria-hidden="true"> ↗</span>
        </a>
      </p>
      <ul>
        {(copy.notes[resource.state] ?? resource.notes).map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
      <p className="court-checked">{copy.checked(formatChecked(resource.checkedOn, lang))}</p>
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
  const { lang } = useI18n();
  const copy = COPY[lang];
  return (
    <div className="court" lang={lang}>
      <p role="note" className="court-boundary">
        {copy.boundary}
      </p>

      <CourtSearch />

      <section aria-labelledby={stepsId}>
        <h2 id={stepsId}>{copy.howTitle}</h2>
        <ol className="dash-steps court-steps">
          {copy.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>

      <section aria-labelledby={pagesId}>
        <h2 id={pagesId}>{copy.pagesTitle}</h2>
        <div className="dash-grid court-grid">
          {OFFICIAL_COURT_LOOKUPS.map((resource) => (
            <LookupCard key={resource.state} resource={resource} />
          ))}
        </div>
        <p className="court-checked">{copy.change}</p>
      </section>

      <section className="review-notice" aria-labelledby={helpId}>
        <h3 id={helpId}>{copy.helpTitle}</h3>
        <p>{copy.help}</p>
      </section>
    </div>
  );
}
