/**
 * Authoritative legal retrieval — separate from the synthetic demonstration
 * path. Results are labelled `origin: 'authoritative'` and `synthetic: false`
 * and always carry a real https official URL. When nothing matches, the
 * service abstains rather than inventing a source.
 */
import {
  AUTHORITATIVE_LEGAL_SOURCES,
  type AuthoritativeSource,
  type Scenario,
} from './authoritativeCorpus';

export type SupportedLanguage = 'en' | 'es';

export const AUTHORITATIVE_DISCLAIMER_EN =
  'Official-source summaries for general legal information only. Not legal advice, and not a decision about eligibility, deadlines or outcomes.';
export const AUTHORITATIVE_DISCLAIMER_ES =
  'Resúmenes de fuentes oficiales solo para información legal general. No es asesoría legal ni una decisión sobre elegibilidad, plazos o resultados.';

export interface AuthoritativeMatch {
  readonly citationId: string;
  readonly sourceId: string;
  readonly authority: string;
  readonly title: string;
  readonly officialUrl: string;
  readonly jurisdiction: 'GA' | 'NE' | 'US';
  readonly scenarios: readonly Scenario[];
  readonly summary: string;
  readonly limitations: string;
  readonly reviewedAt: string;
  readonly origin: 'authoritative';
  readonly synthetic: false;
}

export interface AuthoritativeResult {
  readonly status: 'ok' | 'insufficient';
  readonly reason: string | null;
  readonly language: SupportedLanguage;
  readonly disclaimer: string;
  readonly matches: readonly AuthoritativeMatch[];
}

export interface AuthoritativeRequest {
  readonly query: string;
  readonly lang: SupportedLanguage;
  readonly jurisdiction?: 'GA' | 'NE' | 'US';
  readonly limit?: number;
}

export class AuthoritativeValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthoritativeValidationError';
  }
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'this', 'that', 'from', 'have', 'need', 'help', 'your',
  'what', 'when', 'where', 'about', 'how', 'can', 'you', 'are', 'was', 'not',
  'con', 'los', 'las', 'del', 'para', 'por', 'que', 'una', 'uno', 'como', 'este',
  'esta', 'esto', 'sus', 'mas', 'pero', 'sobre', 'cuando', 'donde',
]);

function tokens(query: string): string[] {
  return query
    .toLowerCase()
    .normalize('NFKC')
    .split(/[^a-záéíóúüñ0-9]+/i)
    .filter((token) => token.length >= 3 && !STOPWORDS.has(token));
}

export class AuthoritativeLegalService {
  constructor(private readonly sources: readonly AuthoritativeSource[] = AUTHORITATIVE_LEGAL_SOURCES) {}

  search(request: AuthoritativeRequest): AuthoritativeResult {
    if (request.lang !== 'en' && request.lang !== 'es') {
      throw new AuthoritativeValidationError('lang must be en or es');
    }
    const query = request.query.trim();
    if (query.length === 0 || query.length > 200) {
      throw new AuthoritativeValidationError('query must be 1-200 characters');
    }
    const limit = request.limit ?? 3;
    if (!Number.isInteger(limit) || limit < 1 || limit > 5) {
      throw new AuthoritativeValidationError('limit must be 1-5');
    }
    const wanted = tokens(query);
    const scored = this.sources
      .filter((source) => request.jurisdiction === undefined || source.jurisdiction === request.jurisdiction)
      .map((source) => {
        // Topical terms and scenario names outrank incidental prose matches
        // (for example "ayuda" inside "autoayuda"), so the most relevant official
        // source is returned first instead of an alphabetical near-tie.
        const topical = [...source.topics, ...source.scenarios].join(' ').toLowerCase();
        const identity = [source.title, source.authority].join(' ').toLowerCase();
        const prose = [source.summaryEn, source.summaryEs].join(' ').toLowerCase();
        const score = wanted.reduce((total, token) => {
          if (topical.includes(token)) return total + 3;
          if (identity.includes(token)) return total + 2;
          if (prose.includes(token)) return total + 1;
          return total;
        }, 0);
        return { source, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((left, right) => {
        if (right.score !== left.score) return right.score - left.score;
        return left.source.sourceId.localeCompare(right.source.sourceId);
      })
      .slice(0, limit);

    const disclaimer = request.lang === 'es' ? AUTHORITATIVE_DISCLAIMER_ES : AUTHORITATIVE_DISCLAIMER_EN;
    if (scored.length === 0) {
      return Object.freeze({ status: 'insufficient', reason: 'no-authoritative-match', language: request.lang, disclaimer, matches: [] });
    }
    const matches = scored.map(({ source }) => Object.freeze({
      citationId: `official_${source.sourceId}`,
      sourceId: source.sourceId,
      authority: source.authority,
      title: source.title,
      officialUrl: source.officialUrl,
      jurisdiction: source.jurisdiction,
      scenarios: source.scenarios,
      summary: request.lang === 'es' ? source.summaryEs : source.summaryEn,
      limitations: request.lang === 'es' ? source.limitationsEs : source.limitationsEn,
      reviewedAt: source.reviewedAt,
      origin: 'authoritative' as const,
      synthetic: false as const,
    }));
    return Object.freeze({ status: 'ok', reason: null, language: request.lang, disclaimer, matches });
  }
}
