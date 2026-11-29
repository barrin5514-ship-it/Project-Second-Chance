/**
 * MYRA adaptive retrieval: local, deterministic candidate strategies.
 *
 * Every strategy scores only the eligible synthetic sources it is given or
 * that the repository-owned parameterized query returns. Strategies produce
 * candidates, never claim support; the service still applies its integrity,
 * untrusted-content, excerpt and limit gates to whatever a strategy returns.
 * No external service, provider or client-supplied SQL/method is involved.
 */
import type { Jurisdiction, SourceVersionInput } from './sourceRegistry';
import {
  LegalSourceIntegrityError,
  MAX_TERM_SEARCH_TERM_LENGTH,
  MAX_TERM_SEARCH_TERMS,
  type LegalSourceRepository,
} from './sourceRepository';

export type RetrievalMethod = 'bm25' | 'sqlite-term' | 'hybrid';

export interface RetrievalContext {
  readonly repository: LegalSourceRepository;
  readonly jurisdiction: Jurisdiction;
  readonly asOf: string;
  readonly tokens: readonly string[];
  readonly eligible: readonly SourceVersionInput[];
}

export interface ScoredCandidate {
  readonly source: SourceVersionInput;
  readonly score: number;
}

export type RetrievalStrategy = (context: RetrievalContext) => readonly ScoredCandidate[];

export const BM25_K1 = 1.2;
export const BM25_B = 0.75;
/** Reciprocal-rank-fusion constant for the hybrid strategy. */
export const RRF_K = 60;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Same token-boundary semantics as the A3 retrieval gate. */
export function termFrequency(content: string, token: string): number {
  if (token.length === 0) return 0;
  return (content.match(new RegExp(`\\b${escapeRegExp(token)}\\b`, 'gi')) ?? []).length;
}

function documentLength(content: string): number {
  return (content.match(/\w+/g) ?? []).length;
}

function compareCodeUnits(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

/** Total deterministic order: score, newer effective date, version id. */
export function compareCandidates(left: ScoredCandidate, right: ScoredCandidate): number {
  if (right.score !== left.score) return right.score - left.score;
  const byDate = (right.source.effectiveFrom ?? '').localeCompare(left.source.effectiveFrom ?? '');
  if (byDate !== 0) return byDate;
  return compareCodeUnits(left.source.sourceVersionId, right.source.sourceVersionId);
}

/** Okapi BM25 over the eligible set, with Lucene's non-negative IDF. */
export function bm25Candidates(context: RetrievalContext): readonly ScoredCandidate[] {
  const docs = context.eligible;
  const total = docs.length;
  if (total === 0) return [];
  const lengths = docs.map((doc) => documentLength(doc.content));
  const avgdl = lengths.reduce((sum, length) => sum + length, 0) / total || 1;
  const frequencies = docs.map((doc) => context.tokens.map((token) => termFrequency(doc.content, token)));
  const documentFrequency = context.tokens.map((_, index) =>
    frequencies.reduce((count, row) => count + (row[index]! > 0 ? 1 : 0), 0),
  );
  const idf = documentFrequency.map((n) => Math.log(1 + (total - n + 0.5) / (n + 0.5)));
  const candidates: ScoredCandidate[] = [];
  docs.forEach((doc, docIndex) => {
    let score = 0;
    const norm = BM25_K1 * (1 - BM25_B + (BM25_B * lengths[docIndex]!) / avgdl);
    frequencies[docIndex]!.forEach((tf, termIndex) => {
      if (tf === 0) return;
      score += idf[termIndex]! * ((tf * (BM25_K1 + 1)) / (tf + norm));
    });
    if (score > 0) candidates.push({ source: doc, score });
  });
  return candidates.sort(compareCandidates);
}

/**
 * Direct SQLite retrieval through the repository-owned parameterized query.
 * The SQL prefilter is substring-based, so each row is re-verified on token
 * boundaries; score is total matched-term occurrences (the A3 measure).
 */
export function sqliteTermCandidates(context: RetrievalContext): readonly ScoredCandidate[] {
  const rows = context.repository.searchApplicableTerms({
    jurisdiction: context.jurisdiction,
    asOf: context.asOf,
    terms: context.tokens,
  });
  const candidates: ScoredCandidate[] = [];
  for (const row of rows) {
    let score = 0;
    for (const token of context.tokens) score += termFrequency(row.content, token);
    if (score > 0) candidates.push({ source: row, score });
  }
  return candidates.sort(compareCandidates);
}

/** Competition ranks: equal scores share a rank so ties stay ties. */
function ranks(candidates: readonly ScoredCandidate[]): Map<string, number> {
  const result = new Map<string, number>();
  candidates.forEach((candidate, index) => {
    const previous = candidates[index - 1];
    const rank = previous !== undefined && previous.score === candidate.score
      ? result.get(previous.source.sourceVersionId)!
      : index + 1;
    result.set(candidate.source.sourceVersionId, rank);
  });
  return result;
}

/**
 * Dedupe keeps one record per version, so every component candidate is
 * checked against the eligible snapshot first: an inconsistent duplicate
 * must not be hidden behind a consistent one.
 */
function requireEligible(candidates: readonly ScoredCandidate[], context: RetrievalContext): void {
  const eligibleById = new Map(context.eligible.map((source) => [source.sourceVersionId, source]));
  for (const { source } of candidates) {
    const eligible = eligibleById.get(source.sourceVersionId);
    if (eligible === undefined || source.checksum !== eligible.checksum || source.content !== eligible.content) {
      throw new LegalSourceIntegrityError('hybrid component candidate differs from the eligible snapshot');
    }
  }
}

/** Reciprocal rank fusion of BM25 and SQLite term candidates, deduplicated. */
export function hybridCandidates(context: RetrievalContext): readonly ScoredCandidate[] {
  const lists = [bm25Candidates(context), sqliteTermCandidates(context)];
  for (const list of lists) requireEligible(list, context);
  const fused = new Map<string, { source: SourceVersionInput; score: number }>();
  for (const list of lists) {
    const listRanks = ranks(list);
    for (const { source } of list) {
      const id = source.sourceVersionId;
      const entry = fused.get(id) ?? { source, score: 0 };
      entry.score += 1 / (RRF_K + listRanks.get(id)!);
      fused.set(id, entry);
    }
  }
  return [...fused.values()].sort(compareCandidates);
}

export const LOCAL_STRATEGIES: Readonly<Record<RetrievalMethod, RetrievalStrategy>> = Object.freeze({
  bm25: bm25Candidates,
  'sqlite-term': sqliteTermCandidates,
  hybrid: hybridCandidates,
});

/** At most the selected method plus two fallbacks. */
export const MAX_RETRIEVAL_ATTEMPTS = 3;

/**
 * Server-owned method selection from query characteristics:
 * one term -> direct SQLite term lookup; two or three -> hybrid;
 * four or more -> BM25. Methods that use the bounded SQL term query are
 * ineligible when the query exceeds its term-count or term-length bound.
 */
export function selectRetrievalPlan(tokens: readonly string[]): readonly RetrievalMethod[] {
  let plan: RetrievalMethod[];
  if (tokens.length <= 1) plan = ['sqlite-term', 'bm25', 'hybrid'];
  else if (tokens.length <= 3) plan = ['hybrid', 'bm25', 'sqlite-term'];
  else plan = ['bm25', 'hybrid', 'sqlite-term'];
  if (
    tokens.length > MAX_TERM_SEARCH_TERMS ||
    tokens.some((token) => token.length > MAX_TERM_SEARCH_TERM_LENGTH)
  ) {
    plan = plan.filter((method) => method === 'bm25');
  }
  return plan.slice(0, MAX_RETRIEVAL_ATTEMPTS);
}
