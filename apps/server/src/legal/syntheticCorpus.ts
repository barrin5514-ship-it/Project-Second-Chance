import { createHash } from 'node:crypto';
import type { SourceVersionInput } from './sourceRegistry';

function checksum(content: string): string {
  return `sha256:${createHash('sha256').update(content, 'utf8').digest('hex')}`;
}

function source(input: {
  sourceId: string;
  sourceVersionId: string;
  authority: string;
  title: string;
  officialUrl: string;
  jurisdiction: 'GA' | 'NE';
  content: string;
  effectiveFrom: string;
  effectiveTo: string | null;
}): SourceVersionInput {
  return {
    ...input,
    versionLabel: 'synthetic-v1',
    retrievedAt: '2026-11-28T00:00:00.000Z',
    reviewedAt: '2026-11-28T00:00:00.000Z',
    reviewStatus: 'reviewed',
    excerpt: input.content,
    checksum: checksum(input.content),
    synthetic: true,
  };
}

/**
 * Clearly synthetic demonstration fixtures. They are not quotations from, or
 * representations of, any real statute, regulation or court source.
 */
export const SYNTHETIC_LEGAL_SOURCES: readonly SourceVersionInput[] = Object.freeze([
  source({
    sourceId: 'syn-ga-notice',
    sourceVersionId: 'syn-ga-notice-v1',
    authority: 'Synthetic Georgia Demonstration Authority',
    title: 'Synthetic employment notice demonstration',
    officialUrl: 'https://example.invalid/synthetic/georgia-notice',
    jurisdiction: 'GA',
    effectiveFrom: '2026-01-01',
    effectiveTo: null,
    content:
      'Synthetic Georgia demonstration text. A fictional notice example may describe a request for a copy. ' +
      'This is not an official source and must not be presented as real law.',
  }),
  source({
    sourceId: 'syn-ne-notice',
    sourceVersionId: 'syn-ne-notice-v1',
    authority: 'Synthetic Nebraska Demonstration Authority',
    title: 'Synthetic background-check demonstration',
    officialUrl: 'https://example.invalid/synthetic/nebraska-notice',
    jurisdiction: 'NE',
    effectiveFrom: '2026-01-01',
    effectiveTo: null,
    content:
      'Synthetic Nebraska demonstration text. A fictional background-check example may describe a request for a copy. ' +
      'This is not an official source and must not be presented as real law.',
  }),
]);
