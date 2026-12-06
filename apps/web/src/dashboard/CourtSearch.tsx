import { useId, useState, type FormEvent } from 'react';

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

export const FICTIONAL_COURT_BOUNDARY = 'FICTIONAL COURT SEARCH — NOT LIVE RECORDS';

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
  const [inputError, setInputError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const normalized = query.trim();
    if (normalized.length < 2) {
      setInputError('Enter at least two characters of a name or other detail.');
      setOutcome(null);
      return;
    }
    setInputError(null);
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
      <h2 id={searchId}>Fictional court search (demo)</h2>
      <p role="note" className="court-boundary">
        {FICTIONAL_COURT_BOUNDARY}. Search the project's small fictional demonstration data. This is not a live court
        search, and a name match is not proof that a record is yours.
      </p>
      <p className="court-checked">No real records, identifiers or court systems are used. Nothing is saved.</p>

      <form onSubmit={(event) => void submit(event)} noValidate>
        <div className="court-search-fields">
          <label>
            State
            <select value={stateCode} onChange={(event) => setStateCode(event.target.value === 'NE' ? 'NE' : 'GA')}>
              <option value="GA">Georgia (fictional demo)</option>
              <option value="NE">Nebraska (fictional demo)</option>
            </select>
          </label>
          <label htmlFor={queryId}>Name or details</label>
          <input
            id={queryId}
            value={query}
            maxLength={100}
            placeholder="For example: Rivera"
            aria-invalid={inputError !== null}
            aria-describedby={inputError !== null ? errorId : undefined}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className="field-actions">
          <button type="submit" disabled={busy}>
            Search fictional records
          </button>
        </div>
      </form>

      {inputError !== null ? (
        <p id={errorId} role="alert" className="review-alert">
          {inputError}
        </p>
      ) : null}

      <div id={resultsId} aria-live="polite">
        {outcome?.kind === 'matches' ? (
          <>
            <h3>Possible matches in this fictional data</h3>
            <p className="review-notice-inline">A name match is not proof that a record is yours. Compare details.</p>
            <fieldset className="court-candidates">
              <legend>Possible fictional candidates</legend>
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
                  <span className="manual-badge">Fictional demonstration record</span>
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
                Select this candidate
              </button>
            </div>
          </>
        ) : null}

        {outcome?.kind === 'no-results' ? (
          <p role="status" className="review-status">
            No fictional matches were found in this demonstration data. That is not proof that no case exists. Check
            the official court pages below or ask the court clerk.
          </p>
        ) : null}

        {outcome?.kind === 'unavailable' ? (
          <p role="alert" className="review-alert">
            The fictional search is unavailable right now. Nothing was changed or saved.
          </p>
        ) : null}
      </div>

      {selected !== null ? (
        <section className="review-notice court-selected" aria-labelledby={`${resultsId}-selected`}>
          <h3 id={`${resultsId}-selected`}>Selected fictional candidate</h3>
          <p>
            {selected.name} — {selected.court} — {selected.caseNumber}
          </p>
          <p className="manual-badge">Fictional demonstration record</p>
          <p>
            Selected for this session only. Not attached to your account or saved, and not proof of identity. If you
            need to connect a real case, use the official court process and qualified help.
          </p>
          <button
            type="button"
            className="button-quiet"
            onClick={() => {
              setSelected(null);
              setSelectedId(null);
            }}
          >
            Clear selection
          </button>
        </section>
      ) : null}
    </section>
  );
}
