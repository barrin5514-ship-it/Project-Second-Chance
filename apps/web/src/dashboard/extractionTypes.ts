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
  /** The server will redo this read if asked (a timeout); absent when it will not. */
  retryable?: boolean;
}

export type Extraction = ReadyExtraction | UnsupportedExtraction | ErrorExtraction;

/**
 * Extractor-version invalidation warning (owner decision OD-3, review finding
 * F-08, CP-P8 Option B retention). Matches the verified `upgrade` object on
 * GET .../extractions/latest and the 409 body of POST .../extractions. Older
 * results and their reviews are deleted, never migrated: on the user's
 * explicit acknowledgement, or automatically at `deletionAt`. The warning is
 * persistent and cannot be dismissed. It carries no extracted values.
 */
export interface UpgradeInvalidationNotice {
  /** Reader generation(s) whose results are pending deletion. */
  oldExtractorVersions: string[];
  newExtractorVersion: string;
  /** True when the user's own checks or corrections will be deleted too. */
  reviewLoss: boolean;
  /** Retention deadline, epoch milliseconds. */
  deletionAt: number;
  /** The same instant as an ISO-8601 UTC string. */
  deletionAtIso: string;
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
  /** Extraction is disabled or unsupported on this server (fail-closed). */
  | { kind: 'not-available-on-server' }
  /** The upgrade acknowledgement deleted the earlier review; the current state could not be read. */
  | { kind: 'acknowledged-unrefreshed' }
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

/**
 * A detail the user typed in themselves (F-09, CP-P9). It is never an
 * extracted field and is never independently checked against the document.
 * Only `confirmed` assertions may reach context-facing views.
 */
export interface ManualAssertionView {
  id: string;
  fieldId: FieldKey;
  /** The page the user says the detail is on, 1..50. */
  page: number;
  value: string;
  confirmationState: 'pending' | 'confirmed' | 'revoked';
  revision: number;
  dataVersion: number;
  source: 'manual_assertion';
  notIndependentlyVerified: true;
}

export interface ManualAssertionInput {
  fieldId: FieldKey;
  page: number;
  value: string;
}

export type ManualAssertionChange =
  | { action: 'confirm' | 'revoke' | 'delete'; expectedDataVersion: number }
  | { action: 'edit'; expectedDataVersion: number; value?: string; page?: number };

/** `assertion: null` means the assertion was deleted. */
export type ManualMutationResult =
  | { ok: true; assertion: ManualAssertionView | null }
  | { ok: false; reason: 'conflict' | 'deleted' | 'invalid' | 'limit' | 'unavailable' };

export type ManualListResult =
  | { ok: true; assertions: ManualAssertionView[] }
  | { ok: false; reason: 'deleted' | 'unavailable' };

/** CP-P9 value bound: 1..1,000 UTF-16 code units. */
export const MAX_MANUAL_VALUE_CHARS = 1000;
export const MAX_MANUAL_PAGE = 50;
