/**
 * MYRA-L1-A1: legal-source domain contract.
 *
 * Synthetic fixture contract only. This module does not retrieve official
 * sources, does not provide legal advice, does not contact an AI provider and
 * is not exposed through an HTTP route.
 */
export type Jurisdiction = 'GA' | 'NE';
export type ReviewStatus = 'reviewed' | 'pending';

export interface SourceVersionInput {
  readonly sourceId: string;
  readonly sourceVersionId: string;
  readonly authority: string;
  readonly title: string;
  readonly officialUrl: string;
  readonly jurisdiction: Jurisdiction;
  readonly versionLabel: string;
  readonly retrievedAt: string;
  readonly reviewedAt?: string | null;
  readonly reviewStatus: ReviewStatus;
  readonly effectiveFrom: string | null;
  readonly effectiveTo: string | null;
  readonly excerpt: string;
  readonly checksum: string;
}

export interface ApplicableSourceQuery {
  readonly jurisdiction: Jurisdiction;
  readonly asOf: string;
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const JURISDICTIONS = new Set<Jurisdiction>(['GA', 'NE']);

export class LegalSourceValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LegalSourceValidationError';
  }
}

function isDateOnly(value: string): boolean {
  return DATE_ONLY.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00.000Z`));
}

function isInstant(value: string): boolean {
  return ISO_INSTANT.test(value) && Number.isFinite(Date.parse(value));
}

function requireText(value: string, field: string): void {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new LegalSourceValidationError(`${field} is required`);
  }
}

function requireOptionalInstant(value: string | null | undefined, field: string): void {
  if (value !== null && value !== undefined && !isInstant(value)) {
    throw new LegalSourceValidationError(`${field} must be an ISO-8601 instant`);
  }
}

function validate(input: SourceVersionInput): SourceVersionInput {
  requireText(input.sourceId, 'sourceId');
  requireText(input.sourceVersionId, 'sourceVersionId');
  requireText(input.authority, 'authority');
  requireText(input.title, 'title');
  requireText(input.officialUrl, 'officialUrl');
  requireText(input.versionLabel, 'versionLabel');
  requireText(input.excerpt, 'excerpt');
  requireText(input.checksum, 'checksum');
  if (!input.officialUrl.startsWith('https://')) {
    throw new LegalSourceValidationError('officialUrl must use https');
  }
  if (!JURISDICTIONS.has(input.jurisdiction)) {
    throw new LegalSourceValidationError('jurisdiction must be GA or NE');
  }
  if (!isDateOnly(input.retrievedAt.slice(0, 10)) || !isInstant(input.retrievedAt)) {
    throw new LegalSourceValidationError('retrievedAt must be an ISO-8601 instant');
  }
  requireOptionalInstant(input.reviewedAt ?? null, 'reviewedAt');
  if (input.reviewStatus !== 'reviewed' && input.reviewStatus !== 'pending') {
    throw new LegalSourceValidationError('reviewStatus is invalid');
  }
  if (input.effectiveFrom !== null && !isDateOnly(input.effectiveFrom)) {
    throw new LegalSourceValidationError('effectiveFrom must be a date');
  }
  if (input.effectiveTo !== null && !isDateOnly(input.effectiveTo)) {
    throw new LegalSourceValidationError('effectiveTo must be a date');
  }
  if (
    input.effectiveFrom !== null &&
    input.effectiveTo !== null &&
    input.effectiveTo < input.effectiveFrom
  ) {
    throw new LegalSourceValidationError('effectiveTo cannot precede effectiveFrom');
  }
  return Object.freeze({ ...input });
}

export class SourceRegistry {
  private readonly versions: readonly SourceVersionInput[];

  constructor(versions: readonly SourceVersionInput[]) {
    const ids = new Set<string>();
    const validated: SourceVersionInput[] = [];
    for (const version of versions) {
      const safe = validate(version);
      if (ids.has(safe.sourceVersionId)) {
        throw new LegalSourceValidationError(`duplicate sourceVersionId: ${safe.sourceVersionId}`);
      }
      ids.add(safe.sourceVersionId);
      validated.push(safe);
    }
    this.versions = Object.freeze(validated);
  }

  /** Reviewed, dated versions applicable on the requested civil date. */
  findApplicable(query: ApplicableSourceQuery): readonly SourceVersionInput[] {
    if (!JURISDICTIONS.has(query.jurisdiction)) {
      throw new LegalSourceValidationError('jurisdiction must be GA or NE');
    }
    if (!isDateOnly(query.asOf)) throw new LegalSourceValidationError('asOf must be a date');
    return this.versions
      .filter((version) => version.jurisdiction === query.jurisdiction)
      .filter((version) => version.reviewStatus === 'reviewed')
      .filter((version) => version.effectiveFrom !== null && version.effectiveFrom <= query.asOf)
      .filter((version) => version.effectiveTo === null || query.asOf <= version.effectiveTo)
      .sort((a, b) => {
        const byDate = (b.effectiveFrom ?? '').localeCompare(a.effectiveFrom ?? '');
        return byDate !== 0 ? byDate : b.versionLabel.localeCompare(a.versionLabel);
      });
  }

  /** Reviewed versions whose applicability cannot be established from metadata. */
  findUncertainVersions(query: { readonly jurisdiction: Jurisdiction }): readonly SourceVersionInput[] {
    if (!JURISDICTIONS.has(query.jurisdiction)) {
      throw new LegalSourceValidationError('jurisdiction must be GA or NE');
    }
    return this.versions
      .filter((version) => version.jurisdiction === query.jurisdiction)
      .filter((version) => version.reviewStatus === 'reviewed')
      .filter((version) => version.effectiveFrom === null)
      .sort((a, b) => a.sourceVersionId.localeCompare(b.sourceVersionId));
  }
}
