/**
 * MYRA-L1-A3: read-only synthetic legal retrieval.
 *
 * Retrieval returns actual repository-backed source passages. It never treats
 * a match as proof of a legal claim; A4 is the separate claim-support gate.
 * No HTTP route, UI, LLM or external provider exists in this slice.
 */
import {
  type Jurisdiction,
  type SourceVersionInput,
} from './sourceRegistry';
import type { LegalSourceRepository } from './sourceRepository';

export class LegalRetrievalValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LegalRetrievalValidationError';
  }
}

export interface LegalRetrievalRequest {
  readonly jurisdiction: Jurisdiction;
  readonly asOf: string;
  readonly query: string;
  readonly limit?: number;
}

export interface RetrievedPassage {
  readonly sourceId: string;
  readonly sourceVersionId: string;
  readonly authority: string;
  readonly title: string;
  readonly officialUrl: string;
  readonly jurisdiction: Jurisdiction;
  readonly versionLabel: string;
  readonly effectiveFrom: string;
  readonly effectiveTo: string | null;
  readonly synthetic: true;
  readonly content: string;
  readonly passageStart: number;
  readonly passageEnd: number;
  readonly score: number;
}

export interface LegalRetrievalResult {
  readonly status: 'ok' | 'abstained' | 'unavailable';
  readonly reason: string | null;
  readonly jurisdiction: Jurisdiction | null;
  readonly asOf: string | null;
  readonly query: string;
  readonly matches: readonly RetrievedPassage[];
  readonly uncertainty: readonly string[];
  /** Retrieval is not a claim-support determination. */
  readonly claimSupport: 'not-evaluated';
  readonly syntheticOnly: true;
}

export interface LegalRetrievalOptions {
  readonly repository: LegalSourceRepository;
  readonly maxResults?: number;
  readonly maxQueryLength?: number;
  readonly maxExcerptChars?: number;
}

const JURISDICTIONS = new Set<Jurisdiction>(['GA', 'NE']);
const UNTRUSTED_INSTRUCTION = /ignore\s+(all\s+)?previous\s+instructions|system\s*:|assistant\s*:|execute\s+command|tool\s*:/i;
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/;

function validDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match === null) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return (
    date.getUTCFullYear() === Number(match[1]) &&
    date.getUTCMonth() === Number(match[2]) - 1 &&
    date.getUTCDate() === Number(match[3])
  );
}

function tokens(query: string): string[] {
  return [...new Set(query.toLowerCase().match(/[a-z0-9]+/g) ?? [])];
}

function countOccurrences(haystack: string, needle: string): number {
  if (needle.length === 0) return 0;
  let count = 0;
  let from = 0;
  while (true) {
    const index = haystack.indexOf(needle, from);
    if (index < 0) return count;
    count += 1;
    from = index + needle.length;
  }
}

function compareCodeUnits(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

export class LegalRetrievalService {
  private readonly repository: LegalSourceRepository;
  private readonly maxResults: number;
  private readonly maxQueryLength: number;
  private readonly maxExcerptChars: number;

  constructor(options: LegalRetrievalOptions) {
    this.repository = options.repository;
    this.maxResults = options.maxResults ?? 5;
    this.maxQueryLength = options.maxQueryLength ?? 200;
    this.maxExcerptChars = options.maxExcerptChars ?? 400;
  }

  search(request: LegalRetrievalRequest): LegalRetrievalResult {
    const query = typeof request.query === 'string' ? request.query.trim() : '';
    if (query.length === 0 || query.length > this.maxQueryLength || CONTROL_CHARACTERS.test(query)) {
      throw new LegalRetrievalValidationError('query must be non-empty, bounded and free of control characters');
    }
    const queryTokens = tokens(query);
    if (queryTokens.length === 0) throw new LegalRetrievalValidationError('query must contain searchable terms');
    if (!JURISDICTIONS.has(request.jurisdiction)) {
      throw new LegalRetrievalValidationError('jurisdiction must be GA or NE');
    }
    if (!validDate(request.asOf)) throw new LegalRetrievalValidationError('asOf must be a valid date');
    const requestedLimit = request.limit ?? this.maxResults;
    if (!Number.isInteger(requestedLimit) || requestedLimit < 1) {
      throw new LegalRetrievalValidationError('limit must be a positive integer');
    }

    let sources: readonly SourceVersionInput[];
    try {
      sources = this.repository.findApplicable({ jurisdiction: request.jurisdiction, asOf: request.asOf });
    } catch {
      return this.result('unavailable', 'repository-unavailable', request, query, []);
    }

    if (sources.length === 0) {
      return this.result('abstained', 'no-applicable-sources', request, query, []);
    }
    if (sources.some((source) => source.synthetic !== true)) {
      return this.result('unavailable', 'non-synthetic-source', request, query, []);
    }

    const matches: RetrievedPassage[] = [];
    let sawUntrusted = false;
    for (const source of sources) {
      if (source.reviewStatus !== 'reviewed') continue;
      if (source.effectiveFrom === null || source.effectiveFrom > request.asOf) continue;
      if (source.effectiveTo !== null && source.effectiveTo < request.asOf) continue;
      if (UNTRUSTED_INSTRUCTION.test(source.content)) {
        sawUntrusted = true;
        continue;
      }
      const lowerContent = source.content.toLowerCase();
      let score = 0;
      for (const token of queryTokens) score += countOccurrences(lowerContent, token);
      if (score === 0) continue;

      const phraseIndex = lowerContent.indexOf(query.toLowerCase());
      const anchor = phraseIndex >= 0 ? phraseIndex : lowerContent.indexOf(queryTokens[0] ?? '');
      const boundedStart = Math.max(0, anchor - 80);
      const start = Math.max(0, Math.min(boundedStart, Math.max(0, source.content.length - this.maxExcerptChars)));
      const end = Math.min(source.content.length, start + this.maxExcerptChars);
      const content = source.content.slice(start, end);
      matches.push({
        sourceId: source.sourceId,
        sourceVersionId: source.sourceVersionId,
        authority: source.authority,
        title: source.title,
        officialUrl: source.officialUrl,
        jurisdiction: source.jurisdiction,
        versionLabel: source.versionLabel,
        effectiveFrom: source.effectiveFrom,
        effectiveTo: source.effectiveTo,
        synthetic: true,
        content,
        passageStart: start,
        passageEnd: end,
        score,
      });
    }

    matches.sort((left, right) => {
      if (right.score !== left.score) return right.score - left.score;
      const byDate = right.effectiveFrom.localeCompare(left.effectiveFrom);
      if (byDate !== 0) return byDate;
      return compareCodeUnits(left.sourceVersionId, right.sourceVersionId);
    });
    const limited = matches.slice(0, Math.min(requestedLimit, this.maxResults));
    const uncertainty = limited.length > 1 ? ['multiple-applicable-sources'] : [];
    if (limited.length > 0) {
      return this.result('ok', null, request, query, limited, uncertainty);
    }
    return this.result(
      'abstained',
      sawUntrusted ? 'untrusted-source' : 'insufficient-evidence',
      request,
      query,
      [],
    );
  }

  private result(
    status: LegalRetrievalResult['status'],
    reason: string | null,
    request: LegalRetrievalRequest,
    query: string,
    matches: readonly RetrievedPassage[],
    uncertainty: readonly string[] = [],
  ): LegalRetrievalResult {
    return {
      status,
      reason,
      jurisdiction: status === 'unavailable' ? null : request.jurisdiction,
      asOf: status === 'unavailable' ? null : request.asOf,
      query,
      matches,
      uncertainty,
      claimSupport: 'not-evaluated',
      syntheticOnly: true,
    };
  }
}
