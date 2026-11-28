import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ClaimSupportValidationError } from './claimSupport';
import { createSyntheticClaimSupportEvaluator, SYNTHETIC_CLAIM_MAPPINGS } from './syntheticClaims';
import { SYNTHETIC_LEGAL_SOURCES } from './syntheticCorpus';
import type { SourceVersionInput } from './sourceRegistry';

function withContent(index: number, content: string): SourceVersionInput[] {
  return SYNTHETIC_LEGAL_SOURCES.map((entry, i) =>
    i === index
      ? { ...entry, content, excerpt: content, checksum: `sha256:${createHash('sha256').update(content, 'utf8').digest('hex')}` }
      : entry,
  );
}

describe('synthetic claim mappings', () => {
  it('derives each approved span from the reviewed source text', () => {
    for (const mapping of SYNTHETIC_CLAIM_MAPPINGS) {
      const corpus = SYNTHETIC_LEGAL_SOURCES.find((entry) => entry.sourceVersionId === mapping.sourceVersionId);
      expect(corpus?.content.slice(mapping.passageStart, mapping.passageEnd)).toBe(mapping.claimText);
    }
  });

  it('fails initialization when an approved claim is absent from its source', () => {
    const ga = SYNTHETIC_LEGAL_SOURCES[0]!;
    const sources = withContent(0, ga.content.replace('request for a copy', 'request for a file'));
    expect(() => createSyntheticClaimSupportEvaluator(sources)).toThrow(ClaimSupportValidationError);
  });

  it('fails initialization when an approved claim marker is ambiguous', () => {
    const ga = SYNTHETIC_LEGAL_SOURCES[0]!;
    const claim = 'A fictional notice example may describe a request for a copy.';
    const sources = withContent(0, `${ga.content} ${claim}`);
    expect(() => createSyntheticClaimSupportEvaluator(sources)).toThrow(ClaimSupportValidationError);
  });
});
