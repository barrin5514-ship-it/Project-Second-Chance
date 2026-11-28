import {
  ClaimSupportEvaluator,
  ClaimSupportValidationError,
  type ApprovedClaimPassage,
  type ClaimStance,
} from './claimSupport';
import type { SourceVersionInput } from './sourceRegistry';
import { SYNTHETIC_LEGAL_SOURCES } from './syntheticCorpus';

interface SyntheticClaimDefinition {
  readonly claimId: string;
  readonly claimText: string;
  readonly sourceVersionId: string;
  readonly stance: ClaimStance;
}

/** Reviewed synthetic claims; spans are derived from source text, never hardcoded. */
const SYNTHETIC_CLAIM_DEFINITIONS: readonly SyntheticClaimDefinition[] = Object.freeze([
  {
    claimId: 'syn-ga-copy-request',
    claimText: 'A fictional notice example may describe a request for a copy.',
    sourceVersionId: 'syn-ga-notice-v1',
    stance: 'supports',
  },
  {
    claimId: 'syn-ne-copy-request',
    claimText: 'A fictional background-check example may describe a request for a copy.',
    sourceVersionId: 'syn-ne-notice-v1',
    stance: 'supports',
  },
]);

/** Locates each claim marker exactly once in its reviewed source; fails initialization otherwise. */
function deriveMappings(sources: readonly SourceVersionInput[]): readonly ApprovedClaimPassage[] {
  return Object.freeze(SYNTHETIC_CLAIM_DEFINITIONS.map((definition) => {
    const source = sources.find((entry) => entry.sourceVersionId === definition.sourceVersionId);
    if (source === undefined) throw new ClaimSupportValidationError('synthetic claim source is missing');
    const passageStart = source.content.indexOf(definition.claimText);
    if (passageStart < 0) throw new ClaimSupportValidationError('synthetic claim text is absent from its source');
    if (source.content.indexOf(definition.claimText, passageStart + 1) >= 0) {
      throw new ClaimSupportValidationError('synthetic claim text is ambiguous in its source');
    }
    return Object.freeze({ ...definition, passageStart, passageEnd: passageStart + definition.claimText.length });
  }));
}

/** Server-owned synthetic mappings. Clients cannot submit or alter these. */
export const SYNTHETIC_CLAIM_MAPPINGS: readonly ApprovedClaimPassage[] = deriveMappings(SYNTHETIC_LEGAL_SOURCES);

export function createSyntheticClaimSupportEvaluator(
  sources: readonly SourceVersionInput[] = SYNTHETIC_LEGAL_SOURCES,
): ClaimSupportEvaluator {
  return new ClaimSupportEvaluator({
    sources,
    mappings: sources === SYNTHETIC_LEGAL_SOURCES ? SYNTHETIC_CLAIM_MAPPINGS : deriveMappings(sources),
  });
}
