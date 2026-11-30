/**
 * UI-side view of a document extraction, aligned with
 * docs/architecture/MYRA-L2-extraction-contract.md and the required parent
 * amendment in MYRA-L2-extraction-engine-contract.md §12.11 (page-relative
 * provenance, per-page states, typed warnings, completeness, unknownReason).
 *
 * UI-ONLY: the persistence/API routes are not implemented yet. These types
 * describe what the review screen renders; they are not an integrated,
 * server-verified contract.
 */

export type FieldKey =
  | 'document-type'
  | 'pre-adverse-notice-marker'
  | 'adverse-notice-marker'
  | 'case-number'
  | 'court-name'
  | 'organization-name'
  | 'stated-date'
  | 'quoted-passage';

export type PageState = 'text' | 'blank' | 'image-only' | 'unsupported' | 'uncertain';

export interface PageView {
  page: number;
  state: PageState;
  /** Present for `unsupported` and `uncertain` pages only. */
  reason?: string;
}

export interface FieldSource {
  /** Page-relative provenance (§12.11 item 3). */
  page: number;
  start: number;
  end: number;
  excerpt: string;
}

export type UnknownReason = 'not-found' | 'not-found-in-extracted-pages' | 'candidates-withheld';

export type FieldState = 'extracted' | 'corrected' | 'confirmed' | 'unknown';

export interface FieldView {
  id: string;
  key: FieldKey;
  state: FieldState;
  /** What the extractor found. Never overwritten by a correction. */
  originalValue: string | null;
  /** The owner's corrected value, kept separately from the original. */
  correctedValue: string | null;
  source: FieldSource | null;
  /** Present when the extractor found nothing for this key. */
  unknownReason?: UnknownReason;
  /** ISO form of a stated date when the engine could normalise it. Never a deadline. */
  normalizedDate?: string;
}

export type WarningView =
  | { code: 'pages-not-extracted' | 'blank-pages' | 'images-not-read' | 'annotations-not-extracted' | 'bidi-controls'; pages: number[] }
  | { code: 'field-value-too-long' | 'field-unsafe-value' | 'ambiguous-date' | 'invalid-date'; count: number; pages: number[] }
  | { code: 'no-usable-text' };

interface ExtractionBase {
  id: string;
  documentName: string;
  extractorVersion: string;
  documentSha256: string;
  dataVersion: number;
  updatedAt: number;
}

export interface ReadyExtraction extends ExtractionBase {
  status: 'ready';
  completeness: 'complete' | 'partial';
  pages: PageView[];
  fields: FieldView[];
  warnings: WarningView[];
}

export interface UnsupportedExtraction extends ExtractionBase {
  status: 'unsupported';
  pages: PageView[];
  warnings: WarningView[];
  failureReason?: string;
}

export interface ErrorExtraction extends ExtractionBase {
  status: 'error';
  failureKind: string;
}

export type Extraction = ReadyExtraction | UnsupportedExtraction | ErrorExtraction;

/**
 * Extractor-version invalidation notice (owner decision OD-3, review finding
 * F-08). After an engine upgrade the older results and the owner's reviews are
 * deleted, never migrated; the owner must be warned before reviews are
 * removed and must choose to re-run. UI-ONLY PROPOSAL: the persistence
 * contract requires a non-sensitive persisted notice but has not fixed its
 * API shape. It carries no values, no versions the user needs, only phase
 * and a count.
 */
export interface UpgradeInvalidationNotice {
  /** `removal-pending`: reviews still exist and are removed only on re-run. `removed`: already deleted. */
  phase: 'removal-pending' | 'removed';
  /** How many fields the owner had confirmed or corrected; null when not known. */
  reviewedFieldCount: number | null;
}

/**
 * Everything the review screen can be asked to show. `stale` means the
 * stored record no longer matches the document's checksum/version; `deleted`
 * means the document or case is gone. Neither may show old content.
 * `upgrade-invalidated` never carries outdated values either.
 */
export type ExtractionLoad =
  | { kind: 'loading' }
  | { kind: 'none' }
  | { kind: 'stale' }
  | { kind: 'deleted' }
  | { kind: 'unavailable' }
  | { kind: 'upgrade-invalidated'; notice: UpgradeInvalidationNotice }
  | { kind: 'loaded'; extraction: Extraction };

export type FieldChange =
  | { state: 'corrected'; value: string }
  | { state: 'confirmed' }
  | { state: 'unknown' };

export type FieldUpdateResult =
  | { ok: true; extraction: ReadyExtraction }
  | { ok: false; reason: 'conflict' | 'deleted' | 'invalid' | 'unavailable' };

/** Maximum corrected value length from the PATCH allowlist. */
export const MAX_CORRECTION_CHARS = 200;
