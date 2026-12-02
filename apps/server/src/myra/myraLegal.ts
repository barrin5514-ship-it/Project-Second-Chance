import type { ClaimAssessment, ClaimSupportEvaluator } from '../legal/claimSupport';
import type { LegalRetrievalService, RetrievedPassage } from '../legal/retrievalService';

export interface MyraCitation {
  readonly citationId: string;
  readonly authority: string;
  readonly title: string;
  readonly jurisdiction: 'GA' | 'NE';
  readonly versionLabel: string;
  readonly claim: string;
  readonly synthetic: true;
}

export interface MyraLegalResult {
  readonly status: 'ok' | 'abstained' | 'unavailable';
  readonly reason: string | null;
  readonly citations: readonly MyraCitation[];
  readonly uncertainty: readonly string[];
  readonly syntheticOnly: true;
}

export interface MyraLegalRequest {
  readonly query: string;
  readonly jurisdiction: 'GA' | 'NE';
  readonly asOf: string;
}

export interface MyraLegalRetriever {
  retrieve(request: MyraLegalRequest): MyraLegalResult;
}

interface ClaimSupportShape {
  readonly claimId: string;
  readonly approvedClaimText: string;
}

/** Reuses the legal route's approved-claim gating so Myra cannot invent legal conclusions. */
export function createMyraLegalRetriever(options: {
  service: LegalRetrievalService;
  claimSupport?: ClaimSupportEvaluator;
  maxResults?: number;
}): MyraLegalRetriever {
  const evaluate = (match: RetrievedPassage, request: MyraLegalRequest): ClaimAssessment | null =>
    options.claimSupport?.evaluateApprovedPassage({
      sourceVersionId: match.sourceVersionId,
      passageStart: match.passageStart,
      passageEnd: match.passageEnd,
      content: match.content,
      asOf: request.asOf,
      jurisdiction: request.jurisdiction,
      servedVersion: (sourceVersionId) => options.service.sourceVersion(sourceVersionId),
    }) ?? null;

  return {
    retrieve(request) {
      let result;
      try {
        result = options.service.search(
          { ...request, limit: options.maxResults ?? 3 },
          options.claimSupport === undefined
            ? {}
            : {
                evidence: (matches) =>
                  matches.some((match) => evaluate(match, request) !== null) ? 'accept' : 'insufficient',
              },
        );
      } catch {
        return { status: 'unavailable', reason: 'retrieval-unavailable', citations: [], uncertainty: [], syntheticOnly: true };
      }
      if (result.status === 'unavailable') {
        return { status: 'unavailable', reason: result.reason, citations: [], uncertainty: result.uncertainty, syntheticOnly: true };
      }
      if (result.status === 'abstained') {
        return { status: 'abstained', reason: result.reason, citations: [], uncertainty: result.uncertainty, syntheticOnly: true };
      }
      const citations: MyraCitation[] = [];
      for (const match of result.matches) {
        const assessment = evaluate(match, request);
        if (assessment === null || assessment.status !== 'supported') continue;
        const shape = assessment as ClaimAssessment & Partial<ClaimSupportShape>;
        if (typeof shape.claimId !== 'string' || typeof shape.approvedClaimText !== 'string') continue;
        if (!match.content.includes(shape.approvedClaimText)) continue;
        citations.push({
          citationId: `cit_${match.sourceVersionId}_${match.passageStart}_${match.passageEnd}`,
          authority: match.authority,
          title: match.title,
          jurisdiction: match.jurisdiction,
          versionLabel: match.versionLabel,
          claim: shape.approvedClaimText,
          synthetic: true,
        });
      }
      if (citations.length === 0) {
        return {
          status: 'abstained',
          reason: 'no-supported-claim',
          citations: [],
          uncertainty: [...result.uncertainty, 'No supported synthetic legal claim was found in the retrieved passages.'],
          syntheticOnly: true,
        };
      }
      return {
        status: 'ok',
        reason: null,
        citations,
        uncertainty: result.uncertainty,
        syntheticOnly: true,
      };
    },
  };
}
