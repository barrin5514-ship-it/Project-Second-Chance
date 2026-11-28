import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { LegalSourceValidationError, SourceRegistry, type SourceVersionInput } from './sourceRegistry';

function checksum(content: string): string {
  return `sha256:${createHash('sha256').update(content, 'utf8').digest('hex')}`;
}

function fixture(overrides: Partial<SourceVersionInput> = {}): SourceVersionInput {
  const content = 'Synthetic fixture content. It is not real legal text.';
  const excerpt = 'Synthetic fixture content.';
  return {
    sourceId: 'syn-ga-notice',
    sourceVersionId: 'syn-ga-notice-2026-01',
    authority: 'Synthetic Georgia Authority',
    title: 'Synthetic notice guidance',
    officialUrl: 'https://example.invalid/ga/notice-guidance',
    jurisdiction: 'GA',
    versionLabel: '2026-01',
    retrievedAt: '2026-01-10T00:00:00.000Z',
    reviewedAt: '2026-01-12T00:00:00.000Z',
    reviewStatus: 'reviewed',
    effectiveFrom: '2026-01-01',
    effectiveTo: '2026-12-31',
    content,
    excerpt,
    checksum: checksum(content),
    synthetic: true,
    ...overrides,
  };
}

describe('SourceRegistry', () => {
  it('loads a reviewed version and returns it for its jurisdiction and effective date', () => {
    const registry = new SourceRegistry([fixture()]);
    const matches = registry.findApplicable({ jurisdiction: 'GA', asOf: '2026-06-01' });
    expect(matches.map((version) => version.sourceVersionId)).toEqual(['syn-ga-notice-2026-01']);
    expect(matches[0]?.synthetic).toBe(true);
  });

  it('supports a positive Nebraska lookup and filters another jurisdiction', () => {
    const ne = fixture({
      sourceId: 'syn-ne-notice',
      sourceVersionId: 'syn-ne-notice-2025-01',
      authority: 'Synthetic Nebraska Authority',
      officialUrl: 'https://example.invalid/ne/notice-guidance',
      jurisdiction: 'NE',
      versionLabel: '2025-01',
      effectiveFrom: '2025-01-01',
      effectiveTo: '2025-12-31',
    });
    const registry = new SourceRegistry([fixture(), ne]);
    expect(registry.findApplicable({ jurisdiction: 'NE', asOf: '2025-06-01' })).toHaveLength(1);
    expect(registry.findApplicable({ jurisdiction: 'NE', asOf: '2026-06-01' })).toEqual([]);
    expect(registry.findApplicable({ jurisdiction: 'GA', asOf: '2026-06-01' })).toHaveLength(1);
  });

  it('uses inclusive effective-from and effective-to boundaries', () => {
    const registry = new SourceRegistry([fixture()]);
    expect(registry.findApplicable({ jurisdiction: 'GA', asOf: '2026-01-01' })).toHaveLength(1);
    expect(registry.findApplicable({ jurisdiction: 'GA', asOf: '2026-12-31' })).toHaveLength(1);
    expect(registry.findApplicable({ jurisdiction: 'GA', asOf: '2027-01-01' })).toEqual([]);
    expect(registry.findApplicable({ jurisdiction: 'GA', asOf: '2025-12-31' })).toEqual([]);
  });

  it('excludes versions that have not completed review', () => {
    const registry = new SourceRegistry([fixture({ reviewStatus: 'pending', reviewedAt: null })]);
    expect(registry.findApplicable({ jurisdiction: 'GA', asOf: '2026-06-01' })).toEqual([]);
  });

  it('returns unknown-effective-date versions separately and never treats them as applicable', () => {
    const registry = new SourceRegistry([fixture({ effectiveFrom: null })]);
    expect(registry.findApplicable({ jurisdiction: 'GA', asOf: '2026-06-01' })).toEqual([]);
    expect(registry.findUncertainVersions({ jurisdiction: 'GA' })).toHaveLength(1);
  });

  it('rejects duplicate source-version identities and inconsistent source identity', () => {
    expect(() => new SourceRegistry([fixture(), fixture()])).toThrow(LegalSourceValidationError);
    expect(() => new SourceRegistry([
      fixture(),
      fixture({
        sourceVersionId: 'syn-ne-alias',
        sourceId: 'syn-ga-notice',
        jurisdiction: 'NE',
      }),
    ])).toThrow(LegalSourceValidationError);
  });

  it('rejects missing required metadata', () => {
    for (const field of ['sourceId', 'sourceVersionId', 'authority', 'title', 'versionLabel', 'content', 'excerpt', 'checksum'] as const) {
      expect(() => new SourceRegistry([fixture({ [field]: ' ' } as Partial<SourceVersionInput>)])).toThrow(
        LegalSourceValidationError,
      );
    }
    expect(() => new SourceRegistry([fixture({ officialUrl: ' ' })])).toThrow(LegalSourceValidationError);
    expect(() => new SourceRegistry([fixture({ synthetic: 'yes' as never })])).toThrow(LegalSourceValidationError);
  });

  it('rejects malformed and non-HTTPS URLs', () => {
    expect(() => new SourceRegistry([fixture({ officialUrl: 'https://' })])).toThrow(LegalSourceValidationError);
    expect(() => new SourceRegistry([fixture({ officialUrl: 'http://example.invalid/x' })])).toThrow(LegalSourceValidationError);
    expect(() => new SourceRegistry([fixture({ officialUrl: 'https://user:pass@example.invalid/x' })])).toThrow(LegalSourceValidationError);
  });

  it('rejects impossible calendar dates instead of normalizing them', () => {
    expect(() => new SourceRegistry([fixture({ effectiveFrom: '2026-02-30' })]).findApplicable({
      jurisdiction: 'GA',
      asOf: '2026-06-01',
    })).toThrow(LegalSourceValidationError);
    expect(() => new SourceRegistry([fixture({ retrievedAt: '2026-02-30T00:00:00.000Z' })])).toThrow(
      LegalSourceValidationError,
    );
    expect(() => new SourceRegistry([fixture()]).findApplicable({
      jurisdiction: 'GA',
      asOf: '2026-02-31',
    })).toThrow(LegalSourceValidationError);
    expect(new SourceRegistry([fixture({ effectiveFrom: '2024-02-29' })]).findApplicable({
      jurisdiction: 'GA',
      asOf: '2024-03-01',
    })).toHaveLength(1);
  });

  it('rejects checksum mismatch and excerpt not present in content', () => {
    expect(() => new SourceRegistry([fixture({ checksum: `sha256:${'0'.repeat(64)}` })])).toThrow(
      LegalSourceValidationError,
    );
    expect(() => new SourceRegistry([fixture({ excerpt: 'Not in the source content' })])).toThrow(
      LegalSourceValidationError,
    );
  });

  it('requires a review timestamp for a reviewed version', () => {
    expect(() => new SourceRegistry([fixture({ reviewedAt: null })])).toThrow(LegalSourceValidationError);
    expect(() => new SourceRegistry([fixture({ reviewedAt: '2026-13-01T00:00:00.000Z' })])).toThrow(
      LegalSourceValidationError,
    );
  });

  it('rejects invalid query jurisdiction and date', () => {
    const registry = new SourceRegistry([fixture()]);
    expect(() => registry.findApplicable({ jurisdiction: 'XX' as never, asOf: '2026-06-01' })).toThrow(
      LegalSourceValidationError,
    );
    expect(() => registry.findApplicable({ jurisdiction: 'GA', asOf: '2026-02-30' })).toThrow(
      LegalSourceValidationError,
    );
  });

  it('is deterministic independent of insertion order for tied versions', () => {
    const a = fixture({ sourceVersionId: 'syn-ga-a' });
    const b = fixture({ sourceVersionId: 'syn-ga-b' });
    const forward = new SourceRegistry([a, b]).findApplicable({ jurisdiction: 'GA', asOf: '2026-06-01' });
    const reverse = new SourceRegistry([b, a]).findApplicable({ jurisdiction: 'GA', asOf: '2026-06-01' });
    expect(forward.map((version) => version.sourceVersionId)).toEqual([
      'syn-ga-a',
      'syn-ga-b',
    ]);
    expect(reverse.map((version) => version.sourceVersionId)).toEqual([
      'syn-ga-a',
      'syn-ga-b',
    ]);
  });

  it('uses a total code-unit ordering for canonically equivalent IDs', () => {
    const composed = fixture({ sourceVersionId: 'syn-ga-é' });
    const decomposed = fixture({ sourceVersionId: 'syn-ga-e\u0301' });
    const forward = new SourceRegistry([composed, decomposed]).findApplicable({
      jurisdiction: 'GA',
      asOf: '2026-06-01',
    });
    const reverse = new SourceRegistry([decomposed, composed]).findApplicable({
      jurisdiction: 'GA',
      asOf: '2026-06-01',
    });
    expect(forward.map((version) => version.sourceVersionId)).toEqual(
      reverse.map((version) => version.sourceVersionId),
    );
  });

  it('is deterministic for newer versions with distinct dates', () => {
    const newer = fixture({
      sourceVersionId: 'syn-ga-notice-2026-06',
      versionLabel: '2026-06',
      effectiveFrom: '2026-06-01',
      effectiveTo: null,
    });
    const registry = new SourceRegistry([fixture(), newer]);
    expect(registry.findApplicable({ jurisdiction: 'GA', asOf: '2026-07-01' }).map((version) => version.versionLabel)).toEqual([
      '2026-06',
      '2026-01',
    ]);
  });
});
