import { describe, expect, it } from 'vitest';
import { LegalSourceValidationError, SourceRegistry } from './sourceRegistry';

const synthetic = {
  sourceId: 'syn-ga-notice',
  sourceVersionId: 'syn-ga-notice-2026-01',
  authority: 'Synthetic Georgia Authority',
  title: 'Synthetic notice guidance',
  officialUrl: 'https://example.invalid/ga/notice-guidance',
  jurisdiction: 'GA' as const,
  versionLabel: '2026-01',
  retrievedAt: '2026-01-10T00:00:00.000Z',
  reviewedAt: '2026-01-12T00:00:00.000Z',
  reviewStatus: 'reviewed' as const,
  effectiveFrom: '2026-01-01',
  effectiveTo: '2026-12-31',
  excerpt: 'Synthetic fixture excerpt, not a real legal claim.',
  checksum: 'sha256:synthetic-fixture',
};

const syntheticNebraska = {
  ...synthetic,
  sourceId: 'syn-ne-notice',
  sourceVersionId: 'syn-ne-notice-2025-01',
  authority: 'Synthetic Nebraska Authority',
  title: 'Synthetic Nebraska notice guidance',
  officialUrl: 'https://example.invalid/ne/notice-guidance',
  jurisdiction: 'NE' as const,
  versionLabel: '2025-01',
  effectiveFrom: '2025-01-01',
  effectiveTo: '2025-12-31',
};

describe('SourceRegistry', () => {
  it('loads a reviewed version and returns it for its jurisdiction and effective date', () => {
    const registry = new SourceRegistry([synthetic]);
    const matches = registry.findApplicable({ jurisdiction: 'GA', asOf: '2026-06-01' });
    expect(matches.map((version) => version.sourceVersionId)).toEqual(['syn-ga-notice-2026-01']);
  });

  it('does not return a version for another jurisdiction', () => {
    const registry = new SourceRegistry([synthetic, syntheticNebraska]);
    const matches = registry.findApplicable({ jurisdiction: 'NE', asOf: '2026-06-01' });
    expect(matches).toEqual([]);
  });

  it('uses inclusive effective-from and effective-to boundaries', () => {
    const registry = new SourceRegistry([synthetic]);
    expect(registry.findApplicable({ jurisdiction: 'GA', asOf: '2026-01-01' })).toHaveLength(1);
    expect(registry.findApplicable({ jurisdiction: 'GA', asOf: '2026-12-31' })).toHaveLength(1);
    expect(registry.findApplicable({ jurisdiction: 'GA', asOf: '2027-01-01' })).toEqual([]);
    expect(registry.findApplicable({ jurisdiction: 'GA', asOf: '2025-12-31' })).toEqual([]);
  });

  it('excludes versions that have not completed review', () => {
    const registry = new SourceRegistry([{ ...synthetic, reviewStatus: 'pending' }]);
    expect(registry.findApplicable({ jurisdiction: 'GA', asOf: '2026-06-01' })).toEqual([]);
  });

  it('returns unknown-effective-date versions separately and never treats them as applicable', () => {
    const registry = new SourceRegistry([{ ...synthetic, effectiveFrom: null }]);
    expect(registry.findApplicable({ jurisdiction: 'GA', asOf: '2026-06-01' })).toEqual([]);
    expect(registry.findUncertainVersions({ jurisdiction: 'GA' })).toHaveLength(1);
  });

  it('rejects duplicate source-version identities', () => {
    expect(() => new SourceRegistry([synthetic, { ...synthetic }])).toThrow(LegalSourceValidationError);
  });

  it('rejects missing or invalid required metadata', () => {
    expect(() => new SourceRegistry([{ ...synthetic, authority: ' ' }])).toThrow(LegalSourceValidationError);
    expect(() => new SourceRegistry([{ ...synthetic, officialUrl: 'http://example.invalid/x' }])).toThrow(LegalSourceValidationError);
    expect(() => new SourceRegistry([{ ...synthetic, effectiveTo: '2025-12-31' }])).toThrow(LegalSourceValidationError);
    expect(() => new SourceRegistry([{ ...synthetic, jurisdiction: 'XX' as never }])).toThrow(LegalSourceValidationError);
  });

  it('is deterministic when several versions are applicable', () => {
    const newer = { ...synthetic, sourceVersionId: 'syn-ga-notice-2026-06', versionLabel: '2026-06', effectiveFrom: '2026-06-01', effectiveTo: null as string | null };
    const registry = new SourceRegistry([synthetic, newer]);
    const matches = registry.findApplicable({ jurisdiction: 'GA', asOf: '2026-07-01' });
    expect(matches.map((version) => version.versionLabel)).toEqual(['2026-06', '2026-01']);
  });
});
