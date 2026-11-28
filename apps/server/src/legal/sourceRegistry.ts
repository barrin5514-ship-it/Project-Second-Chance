/**
 * MYRA-L1-A1: legal-source domain contract.
 *
 * Synthetic fixture contract only. This module does not retrieve official
 * sources, does not provide legal advice, does not contact an AI provider and
 * is not exposed through an HTTP route.
 */
import { createHash } from 'node:crypto';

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
  readonly content: string;
  readonly excerpt: string;
  readonly checksum: string;
  readonly synthetic: boolean;
}

export interface ApplicableSourceQuery {
  readonly jurisdiction: Jurisdiction;
  readonly asOf: string;
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_INSTANT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})\.(\d{3})Z$/;
const SHA256 = /^sha256:[a-f0-9]{64}$/;
const JURISDICTIONS = new Set<Jurisdiction>(['GA', 'NE']);

export class LegalSourceValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LegalSourceValidationError';
  }
}

function validDateParts(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function parseDateOnly(value: string): number | null {
  const match = DATE_ONLY.exec(value);
  if (match === null) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!validDateParts(year, month, day)) return null;
  return Date.UTC(year, month - 1, day);
}

function parseInstant(value: string): number | null {
  const match = ISO_INSTANT.exec(value);
  if (match === null) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const millis = Number(match[7]);
  if (!validDateParts(year, month, day)) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;
  return Date.UTC(year, month - 1, day, hour, minute, second, millis);
}

function isDateOnly(value: string): boolean {
  return parseDateOnly(value) !== null;
}

function isInstant(value: string): boolean {
  return parseInstant(value) !== null;
}

function requireText(value: string, field: string): void {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new LegalSourceValidationError(`${field} is required`);
  }
}

function requireOptionalInstant(value: string | null | undefined, field: string): void {
  if (value !== null && value !== undefined && !isInstant(value)) {
    throw new LegalSourceValidationError(`${field} must be an ISO-8601 UTC instant`);
  }
}

function digest(content: string): string {
  return `sha256:${createHash('sha256').update(content, 'utf8').digest('hex')}`;
}

/** Code-unit ordering is a total order even for canonically equivalent IDs. */
function compareCodeUnits(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function validateUrl(value: string): void {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new LegalSourceValidationError('officialUrl must be a valid URL');
  }
  if (parsed.protocol !== 'https:') {
    throw new LegalSourceValidationError('officialUrl must use https');
  }
  if (parsed.hostname.length === 0 || parsed.username !== '' || parsed.password !== '') {
    throw new LegalSourceValidationError('officialUrl must name a public host without credentials');
  }
}

function validate(input: SourceVersionInput): SourceVersionInput {
  requireText(input.sourceId, 'sourceId');
  requireText(input.sourceVersionId, 'sourceVersionId');
  requireText(input.authority, 'authority');
  requireText(input.title, 'title');
  requireText(input.officialUrl, 'officialUrl');
  requireText(input.versionLabel, 'versionLabel');
  requireText(input.content, 'content');
  requireText(input.excerpt, 'excerpt');
  requireText(input.checksum, 'checksum');
  if (input.synthetic !== true && input.synthetic !== false) {
    throw new LegalSourceValidationError('synthetic must be boolean');
  }
  validateUrl(input.officialUrl);
  if (!JURISDICTIONS.has(input.jurisdiction)) {
    throw new LegalSourceValidationError('jurisdiction must be GA or NE');
  }
  if (!isInstant(input.retrievedAt)) {
    throw new LegalSourceValidationError('retrievedAt must be an ISO-8601 UTC instant');
  }
  requireOptionalInstant(input.reviewedAt ?? null, 'reviewedAt');
  if (input.reviewStatus !== 'reviewed' && input.reviewStatus !== 'pending') {
    throw new LegalSourceValidationError('reviewStatus is invalid');
  }
  if (input.reviewStatus === 'reviewed' && (input.reviewedAt === null || input.reviewedAt === undefined)) {
    throw new LegalSourceValidationError('reviewedAt is required for reviewed sources');
  }
  if (input.effectiveFrom !== null && !isDateOnly(input.effectiveFrom)) {
    throw new LegalSourceValidationError('effectiveFrom must be a valid date');
  }
  if (input.effectiveTo !== null && !isDateOnly(input.effectiveTo)) {
    throw new LegalSourceValidationError('effectiveTo must be a valid date');
  }
  if (
    input.effectiveFrom !== null &&
    input.effectiveTo !== null &&
    input.effectiveTo < input.effectiveFrom
  ) {
    throw new LegalSourceValidationError('effectiveTo cannot precede effectiveFrom');
  }
  if (!input.content.includes(input.excerpt)) {
    throw new LegalSourceValidationError('excerpt must be contained in content');
  }
  if (!SHA256.test(input.checksum)) {
    throw new LegalSourceValidationError('checksum must be sha256:<64 lowercase hex>');
  }
  if (input.checksum !== digest(input.content)) {
    throw new LegalSourceValidationError('checksum does not match content');
  }
  return Object.freeze({ ...input });
}

export class SourceRegistry {
  private readonly versions: readonly SourceVersionInput[];

  constructor(versions: readonly SourceVersionInput[]) {
    const ids = new Set<string>();
    const sources = new Map<string, { authority: string; officialUrl: string; jurisdiction: Jurisdiction }>();
    const validated: SourceVersionInput[] = [];
    for (const version of versions) {
      const safe = validate(version);
      if (ids.has(safe.sourceVersionId)) {
        throw new LegalSourceValidationError(`duplicate sourceVersionId: ${safe.sourceVersionId}`);
      }
      const existing = sources.get(safe.sourceId);
      if (existing !== undefined) {
        if (
          existing.authority !== safe.authority ||
          existing.officialUrl !== safe.officialUrl ||
          existing.jurisdiction !== safe.jurisdiction
        ) {
          throw new LegalSourceValidationError(`inconsistent source identity: ${safe.sourceId}`);
        }
      } else {
        sources.set(safe.sourceId, {
          authority: safe.authority,
          officialUrl: safe.officialUrl,
          jurisdiction: safe.jurisdiction,
        });
      }
      ids.add(safe.sourceVersionId);
      validated.push(safe);
    }
    this.versions = Object.freeze(validated);
  }

  /** Exact immutable source-version lookup for citation validation. */
  getVersion(sourceVersionId: string): SourceVersionInput | undefined {
    return this.versions.find((version) => version.sourceVersionId === sourceVersionId);
  }

  /** Reviewed, dated versions applicable on the requested civil date. */
  findApplicable(query: ApplicableSourceQuery): readonly SourceVersionInput[] {
    if (!JURISDICTIONS.has(query.jurisdiction)) {
      throw new LegalSourceValidationError('jurisdiction must be GA or NE');
    }
    if (!isDateOnly(query.asOf)) throw new LegalSourceValidationError('asOf must be a valid date');
    return this.versions
      .filter((version) => version.jurisdiction === query.jurisdiction)
      .filter((version) => version.reviewStatus === 'reviewed')
      .filter((version) => version.effectiveFrom !== null && version.effectiveFrom <= query.asOf)
      .filter((version) => version.effectiveTo === null || query.asOf <= version.effectiveTo)
      .sort((a, b) => {
        const byDate = (b.effectiveFrom ?? '').localeCompare(a.effectiveFrom ?? '');
        if (byDate !== 0) return byDate;
        const byLabel = b.versionLabel.localeCompare(a.versionLabel);
        return byLabel !== 0 ? byLabel : compareCodeUnits(a.sourceVersionId, b.sourceVersionId);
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
      .sort((a, b) => compareCodeUnits(a.sourceVersionId, b.sourceVersionId));
  }
}
