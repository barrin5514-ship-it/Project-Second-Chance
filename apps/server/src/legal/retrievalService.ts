/**
 * MYRA-L1-A3: read-only synthetic legal retrieval.
 *
 * Retrieval returns actual repository-backed source passages. It never treats
 * a match as proof of a legal claim; A4 is the separate claim-support gate.
 * No HTTP route, UI, LLM or external provider exists in this slice.
 *
 * Adaptive retrieval: the server selects a local method (BM25, direct
 * parameterized SQLite term lookup or hybrid) from query characteristics and
 * falls back at most twice. Every method's candidates must belong to the
 * repository-validated eligible set before the shared A3 passage gates run.
 * With a server-side evidence gate, a method whose passages hold no approved
 * claim evidence also falls back; conflicts and integrity failures never do.
 * Corpus size and token-by-content work are bounded before any method runs.
 */
import {
  type Jurisdiction,
  type SourceVersionInput,
} from './sourceRegistry';
import {
  LegalSourceBoundError,
  LegalSourceIntegrityError,
  type LegalSourceRepository,
} from './sourceRepository';
import {
  LOCAL_STRATEGIES,
  MAX_RETRIEVAL_ATTEMPTS,
  selectRetrievalPlan,
  type RetrievalContext,
  type RetrievalMethod,
  type RetrievalStrategy,
  type ScoredCandidate,
} from './retrievalStrategies';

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
  /** Server-selected local method and bounded attempt trace; not sent to clients. */
  readonly retrieval: RetrievalTrace;
}

export interface RetrievalAttempt {
  readonly method: RetrievalMethod;
  readonly outcome: 'matched' | 'no-match' | 'failed' | 'insufficient-evidence';
}

export interface RetrievalTrace {
  readonly method: RetrievalMethod | null;
  readonly attempts: readonly RetrievalAttempt[];
}

export interface LegalRetrievalOptions {
  readonly repository: LegalSourceRepository;
  readonly maxResults?: number;
  readonly maxQueryLength?: number;
  readonly maxExcerptChars?: number;
  /** Bound on query tokens x eligible content characters scanned per request. */
  readonly maxRetrievalWork?: number;
  /** Server-side replacement of local strategy implementations (tests only). */
  readonly strategies?: Partial<Record<RetrievalMethod, RetrievalStrategy>>;
}

/**
 * Server-side claim-evidence check of one method's returned passages:
 * `accept` ends retrieval (supported, conflicting or otherwise assessed);
 * `insufficient` (no approved evidence in any passage) tries the next method;
 * `integrity-failure` stops retrieval. A throwing gate is an integrity failure.
 */
export type EvidenceVerdict = 'accept' | 'insufficient' | 'integrity-failure';
export type EvidenceGate = (matches: readonly RetrievedPassage[]) => EvidenceVerdict;

export interface LegalSearchOptions {
  readonly evidence?: EvidenceGate;
}

/** Local default: 1M eligible characters scanned for up to 20 query tokens. */
export const DEFAULT_MAX_RETRIEVAL_WORK = 20_000_000;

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

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function firstWordIndex(haystack: string, needle: string): number {
  const matcher = new RegExp(`\\b${escapeRegExp(needle)}\\b`, 'i');
  const match = matcher.exec(haystack);
  return match === null ? -1 : match.index;
}

function wordAt(haystack: string, needle: string, index: number): boolean {
  const matcher = new RegExp(`\\b${escapeRegExp(needle)}\\b`, 'gi');
  matcher.lastIndex = index;
  const match = matcher.exec(haystack);
  return match !== null && match.index === index;
}

function compareCodeUnits(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

/**
 * A method's candidates must be eligible, unaltered and finitely positively
 * scored, or the whole retrieval fails closed (null). Duplicates keep their
 * highest score, and passages are built from the validated eligible record.
 */
function acceptCandidates(
  candidates: readonly ScoredCandidate[],
  eligibleById: ReadonlyMap<string, SourceVersionInput>,
): readonly ScoredCandidate[] | null {
  if (!Array.isArray(candidates)) return null;
  const best = new Map<string, ScoredCandidate>();
  for (const candidate of candidates as readonly unknown[]) {
    if (typeof candidate !== 'object' || candidate === null) return null;
    const { source, score } = candidate as Partial<ScoredCandidate>;
    const eligible = typeof source?.sourceVersionId === 'string' ? eligibleById.get(source.sourceVersionId) : undefined;
    if (
      source === undefined ||
      eligible === undefined ||
      typeof score !== 'number' ||
      !Number.isFinite(score) ||
      score <= 0 ||
      source.synthetic !== true ||
      source.checksum !== eligible.checksum ||
      source.content !== eligible.content
    ) {
      return null;
    }
    const previous = best.get(eligible.sourceVersionId);
    if (previous === undefined || score > previous.score) {
      best.set(eligible.sourceVersionId, { source: eligible, score });
    }
  }
  return [...best.values()];
}

export class LegalRetrievalService {
  private readonly repository: LegalSourceRepository;
  private readonly maxResults: number;
  private readonly maxQueryLength: number;
  private readonly maxExcerptChars: number;
  private readonly maxRetrievalWork: number;
  private readonly strategies: Readonly<Record<RetrievalMethod, RetrievalStrategy>>;

  constructor(options: LegalRetrievalOptions) {
    this.repository = options.repository;
    this.maxResults = options.maxResults ?? 5;
    this.maxQueryLength = options.maxQueryLength ?? 200;
    this.maxExcerptChars = options.maxExcerptChars ?? 400;
    this.maxRetrievalWork = options.maxRetrievalWork ?? DEFAULT_MAX_RETRIEVAL_WORK;
    this.strategies = { ...LOCAL_STRATEGIES, ...options.strategies };
    for (const [name, value] of [
      ['maxResults', this.maxResults],
      ['maxQueryLength', this.maxQueryLength],
      ['maxExcerptChars', this.maxExcerptChars],
      ['maxRetrievalWork', this.maxRetrievalWork],
    ] as const) {
      if (!Number.isInteger(value) || !Number.isFinite(value) || value < 1) {
        throw new LegalRetrievalValidationError(`${name} must be a positive finite integer`);
      }
    }
  }

  search(request: LegalRetrievalRequest, options: LegalSearchOptions = {}): LegalRetrievalResult {
    if (typeof request.asOf !== 'string') {
      throw new LegalRetrievalValidationError('asOf must be a date string');
    }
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
    const suppliedLimit = Object.prototype.hasOwnProperty.call(request, 'limit');
    const requestedLimit = suppliedLimit ? request.limit : this.maxResults;
    if (
      requestedLimit === undefined ||
      typeof requestedLimit !== 'number' ||
      !Number.isInteger(requestedLimit) ||
      requestedLimit < 1
    ) {
      throw new LegalRetrievalValidationError('limit must be a positive integer when supplied');
    }

    let sources: readonly SourceVersionInput[];
    try {
      sources = this.repository.findApplicable({ jurisdiction: request.jurisdiction, asOf: request.asOf });
    } catch (error) {
      if (error instanceof LegalSourceBoundError) {
        return this.result('unavailable', 'resource-bound-exceeded', request, query, []);
      }
      return this.result('unavailable', 'repository-unavailable', request, query, []);
    }

    if (sources.length === 0) {
      return this.result('abstained', 'no-applicable-sources', request, query, []);
    }
    if (sources.some((source) => source.synthetic !== true)) {
      return this.result('unavailable', 'non-synthetic-source', request, query, []);
    }

    // Eligibility gate: jurisdiction, effective date, reviewed and synthetic.
    // Frozen snapshots: a strategy cannot mutate the integrity baseline it is
    // compared against, and passages are built only from these records.
    const eligible: readonly SourceVersionInput[] = Object.freeze(
      sources
        .filter((source) =>
          source.jurisdiction === request.jurisdiction &&
          source.reviewStatus === 'reviewed' &&
          source.effectiveFrom !== null &&
          source.effectiveFrom <= request.asOf &&
          (source.effectiveTo === null || source.effectiveTo >= request.asOf))
        .map((source) => Object.freeze({ ...source })),
    );
    // Synchronous BM25/SQLite work cannot be interrupted, so it is bounded up front.
    let eligibleChars = 0;
    for (const source of eligible) eligibleChars += source.content.length;
    if (eligibleChars * queryTokens.length > this.maxRetrievalWork) {
      return this.result('unavailable', 'resource-bound-exceeded', request, query, []);
    }
    const eligibleById = new Map(eligible.map((source) => [source.sourceVersionId, source]));
    const context: RetrievalContext = {
      repository: this.repository,
      jurisdiction: request.jurisdiction,
      asOf: request.asOf,
      tokens: queryTokens,
      eligible,
    };

    const attempts: RetrievalAttempt[] = [];
    let insufficient: { method: RetrievalMethod; matches: readonly RetrievedPassage[]; uncertainty: readonly string[] } | null = null;
    let sawUntrusted = false;
    let sawTooSmall = false;
    for (const method of selectRetrievalPlan(queryTokens).slice(0, MAX_RETRIEVAL_ATTEMPTS)) {
      let candidates: readonly ScoredCandidate[];
      try {
        candidates = this.strategies[method](context);
      } catch (error) {
        attempts.push({ method, outcome: 'failed' });
        // Corrupt persisted data is never retried around.
        if (error instanceof LegalSourceIntegrityError) return this.integrityFailure(request, query, attempts);
        continue;
      }
      const accepted = acceptCandidates(candidates, eligibleById);
      if (accepted === null) {
        attempts.push({ method, outcome: 'failed' });
        return this.integrityFailure(request, query, attempts);
      }
      const matches: RetrievedPassage[] = [];
      for (const candidate of accepted) {
        const built = this.passage(candidate, queryTokens);
        if (built === 'untrusted') sawUntrusted = true;
        else if (built === 'too-small') sawTooSmall = true;
        else if (built !== null) matches.push(built);
      }
      if (matches.length === 0) {
        attempts.push({ method, outcome: 'no-match' });
        continue;
      }
      matches.sort((left, right) => {
        if (right.score !== left.score) return right.score - left.score;
        const byDate = right.effectiveFrom.localeCompare(left.effectiveFrom);
        if (byDate !== 0) return byDate;
        return compareCodeUnits(left.sourceVersionId, right.sourceVersionId);
      });
      const limited = matches.slice(0, Math.min(requestedLimit, this.maxResults));
      const uncertainty = matches.length > 1 ? ['multiple-applicable-sources'] : [];
      if (options.evidence !== undefined) {
        let verdict: EvidenceVerdict;
        try {
          verdict = options.evidence(limited);
        } catch {
          verdict = 'integrity-failure';
        }
        if (verdict === 'integrity-failure') {
          attempts.push({ method, outcome: 'failed' });
          return this.integrityFailure(request, query, attempts);
        }
        if (verdict === 'insufficient') {
          attempts.push({ method, outcome: 'insufficient-evidence' });
          insufficient ??= { method, matches: limited, uncertainty };
          continue;
        }
      }
      attempts.push({ method, outcome: 'matched' });
      return this.result('ok', null, request, query, limited, uncertainty, { method, attempts });
    }

    // No method found approved evidence: the first matched result is returned
    // unchanged, and the router withholds every claim in it.
    if (insufficient !== null) {
      return this.result('ok', null, request, query, insufficient.matches, insufficient.uncertainty, {
        method: insufficient.method,
        attempts,
      });
    }
    const trace: RetrievalTrace = { method: null, attempts };
    // A failed method could have held evidence: never report that as no-match.
    if (attempts.length === 0 || attempts.some((attempt) => attempt.outcome === 'failed')) {
      return this.result('unavailable', 'retrieval-unavailable', request, query, [], [], trace);
    }
    return this.result(
      'abstained',
      sawUntrusted ? 'untrusted-source' : sawTooSmall ? 'excerpt-bound-too-small' : 'insufficient-evidence',
      request,
      query,
      [],
      [],
      trace,
    );
  }

  /** The A3 passage gates, shared by every method. */
  private passage(
    candidate: ScoredCandidate,
    queryTokens: readonly string[],
  ): RetrievedPassage | 'untrusted' | 'too-small' | null {
    const { source, score } = candidate;
    const lowerContent = source.content;
    // Only an untrusted source that would have matched explains an abstention.
    if (UNTRUSTED_INSTRUCTION.test(source.content)) return 'untrusted';

    // Anchor on an actual matched token, not a phrase offset: punctuation
    // before a token must not shift the passage and truncate that token.
    const indexedTokens = queryTokens
      .map((token) => ({ token, index: firstWordIndex(lowerContent, token) }))
      .filter((entry) => entry.index >= 0)
      .sort((left, right) => {
        const byLength = right.token.length - left.token.length;
        if (byLength !== 0) return byLength;
        if (left.index !== right.index) return left.index - right.index;
        return compareCodeUnits(left.token, right.token);
      });
    const anchorEntry = indexedTokens[0];
    const anchor = anchorEntry?.index ?? -1;
    if (anchor < 0 || anchorEntry === undefined || source.effectiveFrom === null) return null;
    const matchedLength = anchorEntry.token.length;
    if (matchedLength > this.maxExcerptChars) return 'too-small';
    const latestStart = Math.max(0, source.content.length - this.maxExcerptChars);
    let start = Math.max(0, Math.min(anchor - 80, latestStart));
    if (start > anchor) start = anchor;
    if (start + this.maxExcerptChars < anchor + matchedLength) {
      start = Math.max(0, anchor + matchedLength - this.maxExcerptChars);
    }
    if (start > anchor) start = anchor;
    const end = Math.min(source.content.length, start + this.maxExcerptChars);
    // The configured bound cannot contain the complete matched token.
    if (end < anchor + matchedLength) return 'too-small';
    return {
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
      content: source.content.slice(start, end),
      passageStart: start,
      passageEnd: end,
      score,
    };
  }

  private integrityFailure(
    request: LegalRetrievalRequest,
    query: string,
    attempts: readonly RetrievalAttempt[],
  ): LegalRetrievalResult {
    return this.result('unavailable', 'source-integrity-failure', request, query, [], [], { method: null, attempts });
  }

  /** A stored source version, validated by the repository; throws if corrupt. */
  sourceVersion(sourceVersionId: string): SourceVersionInput | undefined {
    return this.repository.getVersion(sourceVersionId);
  }

  private result(
    status: LegalRetrievalResult['status'],
    reason: string | null,
    request: LegalRetrievalRequest,
    query: string,
    matches: readonly RetrievedPassage[],
    uncertainty: readonly string[] = [],
    retrieval: RetrievalTrace = { method: null, attempts: [] },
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
      retrieval,
    };
  }
}
