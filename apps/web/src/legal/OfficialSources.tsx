import { useState } from 'react';
import type { Language } from '../i18n/languages';
import { requestOfficialSources, OfficialApiError, type OfficialResponse } from './officialClient';
import { useSavedResources } from './savedResourcesClient';
import { SAVED_COPY } from './savedResourcesCopy';
import './savedResources.css';

export interface OfficialSourcesProps {
  readonly query: string;
  readonly language: Language;
  readonly client?: (input: { query: string; language: Language }) => Promise<OfficialResponse>;
}

const COPY = {
  en: {
    heading: 'Official sources',
    intro:
      'Search curated official court, government and legal-aid pages for this question. These are short descriptions of official pages, not legal advice, and eligibility or deadlines must be confirmed with the source.',
    find: 'Find official sources',
    searching: 'Searching official sources…',
    badge: 'Official source',
    open: 'Open official page',
    limits: 'Limits',
    insufficient:
      'No official source matched this question. Nothing was invented; try different words or contact a legal-aid organization.',
    unavailable: 'Official sources are unavailable right now. No answer was produced.',
    signIn: 'Sign in is required to search official sources.',
    disclaimer: 'Official-source summaries for general legal information only. Not legal advice.',
  },
  es: {
    heading: 'Fuentes oficiales',
    intro:
      'Busque en páginas oficiales seleccionadas de tribunales, gobierno y ayuda legal para esta pregunta. Son descripciones breves de páginas oficiales, no asesoría legal, y la elegibilidad o los plazos deben confirmarse con la fuente.',
    find: 'Buscar fuentes oficiales',
    searching: 'Buscando fuentes oficiales…',
    badge: 'Fuente oficial',
    open: 'Abrir página oficial',
    limits: 'Límites',
    insufficient:
      'Ninguna fuente oficial coincidió con esta pregunta. No se inventó nada; pruebe otras palabras o comuníquese con una organización de ayuda legal.',
    unavailable: 'Las fuentes oficiales no están disponibles en este momento. No se produjo ninguna respuesta.',
    signIn: 'Inicie sesión para buscar fuentes oficiales.',
    disclaimer: 'Resúmenes de fuentes oficiales solo para información legal general. No es asesoría legal.',
  },
} as const;

type Status = 'idle' | 'loading' | 'ok' | 'insufficient' | 'error';

export default function OfficialSources({ query, language, client = requestOfficialSources }: OfficialSourcesProps): JSX.Element {
  const copy = COPY[language];
  const [status, setStatus] = useState<Status>('idle');
  const [response, setResponse] = useState<OfficialResponse | null>(null);
  const [message, setMessage] = useState<string>('');

  const disabled = query.trim().length === 0 || status === 'loading';
  // Asked only once there is something to save; signed-out visitors get no control.
  const saved = useSavedResources(status === 'ok');
  const savedCopy = SAVED_COPY[language];

  async function search(): Promise<void> {
    setStatus('loading');
    setMessage('');
    try {
      const result = await client({ query: query.trim(), language });
      setResponse(result);
      setStatus(result.status === 'ok' ? 'ok' : 'insufficient');
    } catch (error) {
      const code = error instanceof OfficialApiError ? error.code : (error as { code?: string } | null)?.code;
      setMessage(code === 'sign-in-required' ? copy.signIn : copy.unavailable);
      setStatus('error');
    }
  }

  return (
    <section className="legal-official" aria-labelledby="legal-official-heading" lang={language}>
      <h2 id="legal-official-heading">{copy.heading}</h2>
      <p className="legal-boundary">{copy.intro}</p>
      <button
        type="button"
        className="legal-official-search"
        onClick={() => void search()}
        disabled={disabled}
        aria-describedby="legal-official-intro"
      >
        {status === 'loading' ? copy.searching : copy.find}
      </button>
      <p id="legal-official-intro" className="legal-boundary">{copy.disclaimer}</p>
      <p role="status" aria-live="polite">
        {status === 'loading' ? copy.searching : ''}
      </p>
      {status === 'insufficient' ? <p role="status">{copy.insufficient}</p> : null}
      {status === 'error' ? <p role="alert">{message}</p> : null}
      {saved.failed ? <p role="alert">{savedCopy.failed}</p> : null}
      {saved.status === 'unavailable' ? <p>{savedCopy.unavailable}</p> : null}
      <p className="visually-hidden" role="status">
        {saved.changed === null ? '' : savedCopy[saved.changed]}
      </p>
      {status === 'ok' && response !== null ? (
        <ol className="legal-official-list">
          {response.matches.map((match) => (
            <li key={match.citationId} className="legal-official-card" lang={language}>
              <p className="legal-official-badge">{copy.badge}</p>
              <h3>{match.title}</h3>
              <p><strong>{match.authority}</strong></p>
              <p lang={language}>{match.summary}</p>
              <p className="legal-official-limits">
                <strong>{copy.limits}:</strong> {match.limitations}
              </p>
              {saved.status === 'ready' ? (
                saved.items.some((item) => item.sourceId === match.sourceId) ? (
                  <button
                    type="button"
                    className="legal-official-save"
                    aria-disabled={saved.busy.has(match.sourceId)}
                    aria-label={`${savedCopy.remove} ${match.title}`}
                    onClick={() => saved.remove(match.sourceId)}
                  >
                    {savedCopy.remove}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="legal-official-save"
                    aria-disabled={saved.busy.has(match.sourceId)}
                    aria-label={`${savedCopy.save} ${match.title}`}
                    onClick={() => saved.save(match.sourceId)}
                  >
                    {savedCopy.save}
                  </button>
                )
              ) : null}
              <a
                href={match.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${copy.open}: ${match.title}`}
              >
                {copy.open}
              </a>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}
