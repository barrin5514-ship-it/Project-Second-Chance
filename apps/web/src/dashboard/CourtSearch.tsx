import { useId, useState, useSyncExternalStore, type FormEvent } from 'react';
import type { Language } from '../i18n/languages';
import { useI18n } from '../i18n/useI18n';
import { courtFollowUp, setCourtFollowUp, subscribeCourtFollowUp } from '../saveResume/courtFollowUp';

export interface FictionalCourtCandidate {
  readonly candidateId: string;
  readonly state: 'GA' | 'NE';
  readonly court: string;
  readonly caseNumber: string;
  readonly name: string;
  readonly details: readonly string[];
  readonly isFictional: true;
}

export type CourtSearchOutcome =
  | { kind: 'matches'; candidates: readonly FictionalCourtCandidate[] }
  | { kind: 'no-results' }
  | { kind: 'unavailable' };

/** Clearly labeled synthetic fixtures only. Never real court records. */
export const FICTIONAL_COURT_CANDIDATES: readonly FictionalCourtCandidate[] = [
  {
    candidateId: 'demo-ga-001',
    state: 'GA',
    court: 'Fictional County Court',
    caseNumber: 'DEMO-001',
    name: 'Jordan A. Rivera',
    details: ['Fictional filing year 2021', 'Possible match only'],
    isFictional: true,
  },
  {
    candidateId: 'demo-ga-002',
    state: 'GA',
    court: 'Example City Court',
    caseNumber: 'DEMO-002',
    name: 'Jordan A. Rivera',
    details: ['Fictional filing year 2022', 'Possible match only'],
    isFictional: true,
  },
  {
    candidateId: 'demo-ne-001',
    state: 'NE',
    court: 'Sample District Court',
    caseNumber: 'DEMO-101',
    name: 'Alex Morgan',
    details: ['Fictional filing year 2020', 'Possible match only'],
    isFictional: true,
  },
];

export const FICTIONAL_COURT_BOUNDARY = 'Simulated search. These are not live court records';

export function searchFictionalCourt(input: { state: 'GA' | 'NE'; query: string }): Promise<CourtSearchOutcome> {
  const query = input.query.trim().toLowerCase();
  return Promise.resolve(
    query.length === 0
      ? { kind: 'no-results' }
      : (() => {
          const candidates = FICTIONAL_COURT_CANDIDATES.filter(
            (candidate) =>
              candidate.state === input.state &&
              `${candidate.name} ${candidate.court} ${candidate.caseNumber} ${candidate.details.join(' ')}`
                .toLowerCase()
                .includes(query),
          );
          return candidates.length > 0 ? { kind: 'matches', candidates } : { kind: 'no-results' };
        })(),
  );
}

const en = {
  tooShort: 'Enter at least two characters of a name or other detail.',
  title: 'Court Records',
  boundary: `${FICTIONAL_COURT_BOUNDARY}, and a name match is not proof that a record is yours.`,
  nothingUsed: 'No real records, identifiers or court systems are used. Nothing is saved.',
  state: 'State',
  georgia: 'Georgia',
  nebraska: 'Nebraska',
  query: 'Name or details',
  placeholder: 'For example: Rivera',
  search: 'Search sample records',
  matches: 'Possible matches in the sample data',
  notProof: 'A name match is not proof that a record is yours. Compare details.',
  candidates: 'Possible sample matches',
  badge: 'Sample record',
  select: 'Select this candidate',
  none: 'No matches were found in the sample data. That is not proof that no case exists. Check the official court pages below or ask the court clerk.',
  unavailable:
    'The sample search is unavailable right now. Nothing was changed or saved. Please use the official court pages below, or ask the court clerk.',
  guide: 'Myra’s help with your search',
  guideNeeds: 'Tell the search two things: which state handled the case, and a name or case number.',
  guideCoverage: 'This demonstration covers Georgia and Nebraska. For any other state, ask that state’s court clerk how to look up a case.',
  meaning: (court: string, caseNumber: string): string =>
    `This sample record names ${court} as the court and gives the case number ${caseNumber}. It does not show a result, a deadline or whether it is yours. Confirm those with the court.`,
  addToPlan: 'Add to my action plan',
  added: 'Added to your action plan for this visit. It is not saved to your account.',
  selected: 'Selected sample record',
  selectedNote:
    'Selected for this session only. Not attached to your account or saved, and not proof of identity. If you need to connect a real case, use the official court process and qualified help.',
  clear: 'Clear selection',
  noJuvenile: 'Juvenile records are not searched. Do not enter a child’s name or details.',
};

const COPY: Record<Language, typeof en> = {
  en,
  es: {
    tooShort: 'Escriba al menos dos caracteres de un nombre u otro dato.',
    title: 'Registros judiciales',
    boundary:
      'Búsqueda simulada. No son registros judiciales reales, y que coincida un nombre no demuestra que un registro sea suyo.',
    nothingUsed: 'No se usan registros, identificadores ni sistemas judiciales reales. No se guarda nada.',
    noJuvenile: 'No se buscan expedientes de menores. No escriba el nombre ni los datos de un menor.',
    state: 'Estado',
    georgia: 'Georgia',
    nebraska: 'Nebraska',
    query: 'Nombre o datos',
    placeholder: 'Por ejemplo: Rivera',
    search: 'Buscar registros de ejemplo',
    matches: 'Posibles coincidencias en los datos de ejemplo',
    notProof: 'Una coincidencia de nombre no prueba que un registro sea suyo. Compare los datos.',
    candidates: 'Posibles coincidencias de ejemplo',
    badge: 'Registro de ejemplo',
    select: 'Elegir este candidato',
    none: 'No se encontraron coincidencias en los datos de ejemplo. Eso no demuestra que no exista un caso. Consulte abajo las páginas oficiales o pregunte en la secretaría del tribunal.',
    unavailable:
      'La búsqueda de ejemplo no está disponible ahora. No se cambió ni se guardó nada. Use abajo las páginas oficiales de los tribunales o pregunte en la secretaría.',
    guide: 'La ayuda de Myra para su búsqueda',
    guideNeeds: 'La búsqueda necesita dos datos: qué estado tramitó el caso, y un nombre o número de caso.',
    guideCoverage:
      'Esta demostración cubre Georgia y Nebraska. Para cualquier otro estado, pregunte en la secretaría del tribunal de ese estado cómo consultar un caso.',
    meaning: (court, caseNumber) =>
      `Este registro de ejemplo indica que el tribunal es ${court} y que el número de caso es ${caseNumber}. No muestra un resultado, un plazo ni si es suyo. Confírmelo con el tribunal.`,
    addToPlan: 'Añadir a mi plan de acción',
    added: 'Añadido a su plan de acción para esta visita. No se guarda en su cuenta.',
    selected: 'Registro de ejemplo elegido',
    selectedNote:
      'Elegido solo para esta sesión. No se vincula a su cuenta ni se guarda, y no prueba su identidad. Para vincular un caso real, use el trámite oficial del tribunal y ayuda calificada.',
    clear: 'Quitar la selección',
  },
};

export interface CourtSearchProps {
  /** Injected by tests; production uses the in-memory fictional fixtures. */
  search?: (input: { state: 'GA' | 'NE'; query: string }) => Promise<CourtSearchOutcome>;
}

/**
 * FR-21–FR-25 fictional fallback. No official court system is contacted, no
 * identifier is stored, and a candidate is never identity verification or a
 * record attached to the account.
 */
export default function CourtSearch({ search = searchFictionalCourt }: CourtSearchProps): JSX.Element {
  const searchId = useId();
  const queryId = useId();
  const resultsId = useId();
  const errorId = useId();
  const [stateCode, setStateCode] = useState<'GA' | 'NE'>('GA');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<CourtSearchOutcome | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<FictionalCourtCandidate | null>(null);
  const [inputError, setInputError] = useState(false);
  const { lang } = useI18n();
  const copy = COPY[lang];
  const followUp = useSyncExternalStore(subscribeCourtFollowUp, courtFollowUp);
  const added = selected !== null && followUp?.caseNumber === selected.caseNumber;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const normalized = query.trim();
    if (normalized.length < 2) {
      setInputError(true);
      setOutcome(null);
      return;
    }
    setInputError(false);
    setSelectedId(null);
    setSelected(null);
    setBusy(true);
    try {
      setOutcome(await search({ state: stateCode, query: normalized }));
    } catch {
      setOutcome({ kind: 'unavailable' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="dash-card court-search" aria-labelledby={searchId}>
      <h2 id={searchId}>{copy.title}</h2>
      <p role="note" className="court-boundary">
        {copy.boundary}
      </p>
      <p className="court-checked">{copy.nothingUsed}</p>
      <p className="court-checked">{copy.noJuvenile}</p>

      <div role="group" aria-labelledby={`${searchId}-guide`} className="court-guide">
        <h3 id={`${searchId}-guide`}>{copy.guide}</h3>
        <p>{copy.guideNeeds}</p>
        <p>{copy.guideCoverage}</p>
      </div>

      <form onSubmit={(event) => void submit(event)} noValidate>
        <div className="court-search-fields">
          <label>
            {copy.state}
            <select value={stateCode} onChange={(event) => setStateCode(event.target.value === 'NE' ? 'NE' : 'GA')}>
              <option value="GA">{copy.georgia}</option>
              <option value="NE">{copy.nebraska}</option>
            </select>
          </label>
          <label htmlFor={queryId}>{copy.query}</label>
          <input
            id={queryId}
            value={query}
            maxLength={100}
            placeholder={copy.placeholder}
            aria-invalid={inputError}
            aria-describedby={inputError ? errorId : undefined}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className="field-actions">
          <button type="submit" disabled={busy}>
            {copy.search}
          </button>
        </div>
      </form>

      {inputError ? (
        <p id={errorId} role="alert" className="review-alert">
          {copy.tooShort}
        </p>
      ) : null}

      <div id={resultsId} aria-live="polite">
        {outcome?.kind === 'matches' ? (
          <>
            <h3>{copy.matches}</h3>
            <p className="review-notice-inline">{copy.notProof}</p>
            <fieldset className="court-candidates">
              <legend>{copy.candidates}</legend>
              {outcome.candidates.map((candidate) => (
                <label key={candidate.candidateId} className="court-candidate">
                  <input
                    type="radio"
                    name="court-candidate"
                    value={candidate.candidateId}
                    checked={selectedId === candidate.candidateId}
                    onChange={() => setSelectedId(candidate.candidateId)}
                  />
                  <span>
                    {candidate.name} — {candidate.court} — {candidate.caseNumber}
                  </span>
                  <span className="manual-badge">{copy.badge}</span>
                  <span className="court-candidate-details">{candidate.details.join(' · ')}</span>
                </label>
              ))}
            </fieldset>
            <div className="field-actions">
              <button
                type="button"
                disabled={selectedId === null}
                onClick={() => {
                  const candidate = outcome.candidates.find((item) => item.candidateId === selectedId) ?? null;
                  setSelected(candidate);
                }}
              >
                {copy.select}
              </button>
            </div>
          </>
        ) : null}

        {outcome?.kind === 'no-results' ? (
          <p role="status" className="review-status">
            {copy.none}
          </p>
        ) : null}

        {outcome?.kind === 'unavailable' ? (
          <p role="alert" className="review-alert">
            {copy.unavailable}
          </p>
        ) : null}
      </div>

      {selected !== null ? (
        <section className="review-notice court-selected" aria-labelledby={`${resultsId}-selected`}>
          <h3 id={`${resultsId}-selected`}>{copy.selected}</h3>
          <p>
            {selected.name} — {selected.court} — {selected.caseNumber}
          </p>
          <p className="manual-badge">{copy.badge}</p>
          <p>{copy.meaning(selected.court, selected.caseNumber)}</p>
          <p>{copy.selectedNote}</p>
          <button
            type="button"
            aria-disabled={added}
            onClick={() => setCourtFollowUp({ court: selected.court, caseNumber: selected.caseNumber })}
          >
            {copy.addToPlan}
          </button>{' '}
          <button
            type="button"
            className="button-quiet"
            onClick={() => {
              setSelected(null);
              setSelectedId(null);
            }}
          >
            {copy.clear}
          </button>
          <p role="status" className="court-added">
            {added ? copy.added : ''}
          </p>
        </section>
      ) : null}
    </section>
  );
}
