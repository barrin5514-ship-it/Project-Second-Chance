import { ClaimSupportEvaluator, type ApprovedClaimPassage } from './claimSupport';
import { SYNTHETIC_LEGAL_SOURCES } from './syntheticCorpus';

const ga = SYNTHETIC_LEGAL_SOURCES[0]!;
const ne = SYNTHETIC_LEGAL_SOURCES[1]!;
const gaClaim = 'A fictional notice example may describe a request for a copy.';
const neClaim = 'A fictional background-check example may describe a request for a copy.';
const gaStart = ga.content.indexOf(gaClaim);
const gaEnd = gaStart + gaClaim.length;
const neStart = ne.content.indexOf(neClaim);
const neEnd = neStart + neClaim.length;

/** Server-owned synthetic mappings. Clients cannot submit or alter these. */
export const SYNTHETIC_CLAIM_MAPPINGS: readonly ApprovedClaimPassage[] = Object.freeze([
  Object.freeze({
    claimId: 'syn-ga-copy-request',
    claimText: gaClaim,
    sourceVersionId: ga.sourceVersionId,
    passageStart: gaStart,
    passageEnd: gaEnd,
    stance: 'supports' as const,
  }),
  Object.freeze({
    claimId: 'syn-ne-copy-request',
    claimText: neClaim,
    sourceVersionId: ne.sourceVersionId,
    passageStart: neStart,
    passageEnd: neEnd,
    stance: 'supports' as const,
  }),
]);

export function createSyntheticClaimSupportEvaluator(): ClaimSupportEvaluator {
  return new ClaimSupportEvaluator({
    sources: SYNTHETIC_LEGAL_SOURCES,
    mappings: SYNTHETIC_CLAIM_MAPPINGS,
  });
}
