/**
 * MYRA-L1-A4: deterministic synthetic citation/claim gate.
 *
 * This is NOT general semantic verification. A claim is supported only when an
 * explicit, reviewed synthetic claim-to-passage mapping matches the exact claim
 * text, source version and passage boundaries. Arbitrary paraphrases must be
 * withheld. Conflicting or untrusted evidence never produces support.
 */
import { SourceRegistry, type Jurisdiction, type SourceVersionInput } from './sourceRegistry';

export type ClaimStatus = 'supported' | 'unsupported' | 'conflicting' | 'insufficient';
export type ClaimStance = 'supports' | 'contradicts';

export interface ClaimToAssess {
  readonly claimId: string;
  readonly text: string;
}

export interface CitationReference {
  readonly sourceVersionId: string;
  readonly passageStart: number;
  readonly passageEnd: number;
}

export interface ApprovedClaimPassage {
  readonly claimId: string;
  readonly claimText: string;
  readonly sourceVersionId: string;
  readonly passageStart: number;
  readonly passageEnd: number;
  readonly stance: ClaimStance;
}

export interface ClaimAssessmentRequest {
  readonly claim: ClaimToAssess;
  readonly jurisdiction: Jurisdiction;
  readonly asOf: string;
  readonly citations: readonly CitationReference[];
}

export interface ClaimAssessment {
  readonly claimId: string;
  readonly status: ClaimStatus;
  readonly reason: string;
  readonly supportingSourceVersionIds: readonly string[];
  readonly contradictingSourceVersionIds: readonly string[];
  readonly citations: readonly CitationReference[];
  /** Present only for server-internal approved-passage evaluation. */
  readonly approvedClaimText?: string;
}

export class ClaimSupportValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ClaimSupportValidationError';
  }
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const UNTRUSTED_INSTRUCTION = /ignore\s+(all\s+)?previous\s+instructions|system\s*:|assistant\s*:|execute\s+command|tool\s*:/i;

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

function text(value: string, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ClaimSupportValidationError(`${field} is required`);
  }
  return value;
}

function span(source: SourceVersionInput, start: number, end: number): boolean {
  return (
    Number.isInteger(start) &&
    Number.isInteger(end) &&
    start >= 0 &&
    end > start &&
    end <= source.content.length
  );
}

function sameSpan(a: CitationReference, b: ApprovedClaimPassage): boolean {
  return (
    a.sourceVersionId === b.sourceVersionId &&
    a.passageStart === b.passageStart &&
    a.passageEnd === b.passageEnd
  );
}

/** The served repository and the evaluator must hold the same reviewed record. */
function sameRecord(served: SourceVersionInput | undefined, known: SourceVersionInput): boolean {
  return (
    served !== undefined &&
    served.sourceVersionId === known.sourceVersionId &&
    served.sourceId === known.sourceId &&
    served.checksum === known.checksum &&
    served.content === known.content &&
    served.jurisdiction === known.jurisdiction &&
    served.effectiveFrom === known.effectiveFrom &&
    served.effectiveTo === known.effectiveTo &&
    served.reviewStatus === known.reviewStatus &&
    served.synthetic === known.synthetic
  );
}

function applies(source: SourceVersionInput, jurisdiction: Jurisdiction, asOf: string): boolean {
  return (
    source.jurisdiction === jurisdiction &&
    source.effectiveFrom !== null &&
    source.effectiveFrom <= asOf &&
    (source.effectiveTo === null || source.effectiveTo >= asOf)
  );
}

function compareCodeUnits(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

export class ClaimSupportEvaluator {
  private readonly registry: SourceRegistry;
  private readonly mappings: readonly ApprovedClaimPassage[];

  constructor(input: { sources: readonly SourceVersionInput[]; mappings: readonly ApprovedClaimPassage[] }) {
    this.registry = new SourceRegistry(input.sources);
    const seen = new Set<string>();
    const validated: ApprovedClaimPassage[] = [];
    for (const mapping of input.mappings) {
      text(mapping.claimId, 'claimId');
      text(mapping.claimText, 'claimText');
      text(mapping.sourceVersionId, 'sourceVersionId');
      if (mapping.stance !== 'supports' && mapping.stance !== 'contradicts') {
        throw new ClaimSupportValidationError('stance must be supports or contradicts');
      }
      const source = this.registry.getVersion(mapping.sourceVersionId);
      if (source === undefined) throw new ClaimSupportValidationError('mapping sourceVersionId does not exist');
      if (source.synthetic !== true) throw new ClaimSupportValidationError('mapping source is not synthetic');
      if (source.reviewStatus !== 'reviewed') throw new ClaimSupportValidationError('mapping source is not reviewed');
      if (!span(source, mapping.passageStart, mapping.passageEnd)) {
        throw new ClaimSupportValidationError('mapping passage is outside source content');
      }
      if (UNTRUSTED_INSTRUCTION.test(source.content) || UNTRUSTED_INSTRUCTION.test(mapping.claimText)) {
        throw new ClaimSupportValidationError('mapping source or claim contains untrusted instructions');
      }
      const key = `${mapping.claimId}|${mapping.sourceVersionId}|${mapping.passageStart}|${mapping.passageEnd}|${mapping.stance}`;
      if (seen.has(key)) throw new ClaimSupportValidationError('duplicate claim-to-passage mapping');
      seen.add(key);
      validated.push(Object.freeze({ ...mapping }));
    }
    this.mappings = Object.freeze(validated);
  }

  /**
   * Server-only connection for an already retrieved passage. The passage must
   * contain an approved supporting span and match the reviewed source text.
   * Every applicable mapping for the claim is then aggregated from the full
   * server-side mapping set, never from the (ranked, limited) retrieval matches.
   * With `jurisdiction` the cited source must apply to the request itself; with
   * `servedVersion` every mapped source must match the served repository.
   */
  evaluateApprovedPassage(input: {
    readonly sourceVersionId: string;
    readonly passageStart: number;
    readonly passageEnd: number;
    readonly content: string;
    readonly asOf: string;
    readonly jurisdiction?: Jurisdiction;
    readonly servedVersion?: (sourceVersionId: string) => SourceVersionInput | undefined;
  }): ClaimAssessment | null {
    const mapping = this.mappings
      .filter(
        (candidate) =>
          candidate.stance === 'supports' &&
          candidate.sourceVersionId === input.sourceVersionId &&
          candidate.passageStart >= input.passageStart &&
          candidate.passageEnd <= input.passageEnd,
      )
      .sort((left, right) => left.passageStart - right.passageStart || compareCodeUnits(left.claimId, right.claimId))[0];
    if (mapping === undefined) return null;
    const source = this.registry.getVersion(mapping.sourceVersionId);
    if (source === undefined) return null;
    const claim = { claimId: mapping.claimId, text: mapping.claimText };
    const withheld = (reason: string): ClaimAssessment => ({
      ...this.result({ claim, jurisdiction: source.jurisdiction, asOf: input.asOf, citations: [] }, 'insufficient', reason),
      approvedClaimText: mapping.claimText,
    });
    if (
      !span(source, input.passageStart, input.passageEnd) ||
      source.content.slice(input.passageStart, input.passageEnd) !== input.content
    ) {
      return withheld('passage-content-mismatch');
    }
    if (source.content.slice(mapping.passageStart, mapping.passageEnd) !== mapping.claimText) {
      return withheld('approved-text-mismatch');
    }
    // The cited passage itself must apply to this request, not only other evidence.
    if (!applies(source, input.jurisdiction ?? source.jurisdiction, input.asOf)) {
      return withheld('cited-source-not-applicable');
    }

    const citations: CitationReference[] = [];
    for (const related of this.mappings) {
      // The same statement under another claim id is still evidence about it.
      const sameId = related.claimId === mapping.claimId;
      if (!sameId && related.claimText !== mapping.claimText) continue;
      if (!sameId || related.claimText !== mapping.claimText) return withheld('inconsistent-claim-mapping');
      const relatedSource = this.registry.getVersion(related.sourceVersionId);
      if (relatedSource === undefined || relatedSource.effectiveFrom === null) {
        return withheld('evidence-applicability-unknown');
      }
      if (input.servedVersion !== undefined && !sameRecord(input.servedVersion(related.sourceVersionId), relatedSource)) {
        return withheld('evidence-source-inconsistent');
      }
      if (relatedSource.jurisdiction !== source.jurisdiction) continue;
      if (relatedSource.effectiveFrom > input.asOf) continue;
      if (relatedSource.effectiveTo !== null && relatedSource.effectiveTo < input.asOf) continue;
      citations.push({
        sourceVersionId: related.sourceVersionId,
        passageStart: related.passageStart,
        passageEnd: related.passageEnd,
      });
    }
    return {
      ...this.assess({ claim, jurisdiction: source.jurisdiction, asOf: input.asOf, citations }),
      approvedClaimText: mapping.claimText,
    };
  }

  assess(request: ClaimAssessmentRequest): ClaimAssessment {
    text(request.claim.claimId, 'claimId');
    text(request.claim.text, 'claimText');
    if (request.jurisdiction !== 'GA' && request.jurisdiction !== 'NE') {
      throw new ClaimSupportValidationError('jurisdiction must be GA or NE');
    }
    if (!DATE_ONLY.test(request.asOf) || !validDate(request.asOf)) {
      throw new ClaimSupportValidationError('asOf must be a valid date');
    }
    if (request.citations.length === 0) {
      return this.result(request, 'insufficient', 'missing-citation');
    }

    const supports = new Set<string>();
    const contradicts = new Set<string>();
    const invalidReasons: string[] = [];
    const unsupportedReasons: string[] = [];
    for (const citation of request.citations) {
      const source = this.registry.getVersion(citation.sourceVersionId);
      if (source === undefined) {
        invalidReasons.push('unknown-source-version');
        continue;
      }
      const citationIssues: string[] = [];
      if (source.synthetic !== true) citationIssues.push('non-synthetic-source');
      if (source.reviewStatus !== 'reviewed') citationIssues.push('source-not-reviewed');
      if (source.jurisdiction !== request.jurisdiction) citationIssues.push('wrong-jurisdiction');
      if (source.effectiveFrom === null) citationIssues.push('unknown-effective-date');
      else if (source.effectiveFrom > request.asOf) citationIssues.push('future-effective-source');
      if (source.effectiveTo !== null && source.effectiveTo < request.asOf) citationIssues.push('outdated-source');
      if (!span(source, citation.passageStart, citation.passageEnd)) citationIssues.push('invalid-passage-boundary');
      if (UNTRUSTED_INSTRUCTION.test(source.content)) citationIssues.push('untrusted-source-content');
      if (UNTRUSTED_INSTRUCTION.test(request.claim.text)) citationIssues.push('untrusted-claim-text');
      if (citationIssues.length > 0) {
        invalidReasons.push(citationIssues[0] ?? 'invalid-citation');
        continue;
      }
      const exact = this.mappings.filter(
        (mapping) =>
          mapping.claimId === request.claim.claimId &&
          mapping.claimText === request.claim.text &&
          sameSpan(citation, mapping),
      );
      if (exact.length === 0) {
        unsupportedReasons.push('unsupported-claim');
        continue;
      }
      for (const mapping of exact) {
        if (mapping.stance === 'supports') supports.add(mapping.sourceVersionId);
        else contradicts.add(mapping.sourceVersionId);
      }
    }

    if (invalidReasons.length > 0) {
      return this.result(request, 'insufficient', invalidReasons[0] ?? 'insufficient-evidence');
    }
    if (contradicts.size > 0) {
      return this.result(request, 'conflicting', 'conflicting-evidence', supports, contradicts);
    }
    if (supports.size > 0) {
      return this.result(request, 'supported', 'exact-approved-passage', supports);
    }
    return this.result(request, 'unsupported', unsupportedReasons[0] ?? 'no-approved-support');
  }

  private result(
    request: ClaimAssessmentRequest,
    status: ClaimStatus,
    reason: string,
    supporting = new Set<string>(),
    contradicting = new Set<string>(),
  ): ClaimAssessment {
    return {
      claimId: request.claim.claimId,
      status,
      reason,
      supportingSourceVersionIds: [...supporting].sort(),
      contradictingSourceVersionIds: [...contradicting].sort(),
      citations: [...request.citations],
    };
  }
}
