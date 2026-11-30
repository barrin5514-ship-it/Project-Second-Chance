import {
  MAX_CORRECTION_CHARS,
  type ExtractionLoad,
  type FieldChange,
  type FieldUpdateResult,
  type ReadyExtraction,
  type Extraction,
  type UnsupportedExtraction,
  type UpgradeInvalidationNotice,
} from './extractionTypes';

/**
 * The review screen's only data boundary. A real implementation will call the
 * contract routes (POST .../extractions, GET .../extractions/latest,
 * PATCH .../fields/:fieldId) once they exist. Until then the dashboard uses
 * the synthetic double below, which is UI-only and never touches the network.
 */
export interface ExtractionReviewClient {
  /** `ui-only-synthetic` is shown to the user; it is not integrated acceptance. */
  readonly mode: 'ui-only-synthetic' | 'api';
  loadLatest(caseId: string, documentId: string): Promise<ExtractionLoad>;
  requestExtraction(caseId: string, documentId: string): Promise<ExtractionLoad>;
  updateField(
    caseId: string,
    extractionId: string,
    fieldId: string,
    change: FieldChange,
    expectedDataVersion: number,
  ): Promise<FieldUpdateResult>;
  /** Dismisses a `removed` upgrade notice. A UI-only proposal; no route exists yet. */
  acknowledgeUpgradeNotice(caseId: string, documentId: string): Promise<ExtractionLoad>;
}

/** Fictional states the UI-only preview can show. */
export type SyntheticScenario = 'sample' | 'reader-updated' | 'no-readable-text';

/** A fictional document with no readable text (scanned pages only). */
export function syntheticUnsupportedNotice(): UnsupportedExtraction {
  return {
    id: 'ext-fictional-002',
    status: 'unsupported',
    documentName: 'Fictional scanned notice (sample).pdf',
    extractorVersion: 'myra-l2-engine/r4+pdfjs-dist@6.5.438',
    documentSha256: '1'.repeat(64),
    dataVersion: 1,
    updatedAt: Date.UTC(2026, 10, 30),
    pages: [
      { page: 1, state: 'image-only' },
      { page: 2, state: 'image-only' },
    ],
    warnings: [{ code: 'no-usable-text' }],
  };
}

/** One synthetic client per fictional preview state. UI-only. */
export function createSyntheticScenarioClient(scenario: SyntheticScenario): ExtractionReviewClient {
  switch (scenario) {
    case 'sample':
      return createSyntheticExtractionClient();
    case 'reader-updated':
      // Two reviewed fields existed under the older reader; they are removed
      // only when the user chooses to re-run.
      return createSyntheticExtractionClient(syntheticEmploymentNotice(), {
        upgradeNotice: { phase: 'removal-pending', reviewedFieldCount: 2 },
      });
    case 'no-readable-text':
      return createSyntheticExtractionClient(syntheticUnsupportedNotice(), { startLoaded: true });
  }
}

export interface SyntheticClientOptions {
  /** Start with an extractor-version upgrade notice instead of a record. */
  upgradeNotice?: UpgradeInvalidationNotice;
  /** Start with the record already extracted. */
  startLoaded?: boolean;
}

export const SYNTHETIC_CASE_ID = 'fictional-case-001';
export const SYNTHETIC_DOCUMENT_ID = 'fictional-notice-001';

/** A fictional pre-adverse action notice. Every name and number is invented. */
export function syntheticEmploymentNotice(): ReadyExtraction {
  return {
    id: 'ext-fictional-001',
    status: 'ready',
    completeness: 'partial',
    documentName: 'Fictional pre-adverse action notice (sample).pdf',
    extractorVersion: 'myra-l2-engine/r3+pdfjs-dist@6.5.438',
    documentSha256: '0'.repeat(64),
    dataVersion: 1,
    updatedAt: Date.UTC(2026, 10, 30),
    pages: [
      { page: 1, state: 'text' },
      { page: 2, state: 'image-only' },
      { page: 3, state: 'uncertain', reason: 'unmapped-glyphs' },
    ],
    warnings: [{ code: 'pages-not-extracted', pages: [2, 3] }],
    fields: [
      {
        id: 'f-1-0-25-pre-adverse-notice-marker',
        key: 'pre-adverse-notice-marker',
        state: 'extracted',
        originalValue: 'Pre-Adverse Action Notice',
        correctedValue: null,
        source: { page: 1, start: 0, end: 25, excerpt: 'Pre-Adverse Action Notice' },
      },
      {
        id: 'f-1-40-71-organization-name',
        key: 'organization-name',
        state: 'extracted',
        originalValue: 'Example Widgets Co. (fictional)',
        correctedValue: null,
        source: { page: 1, start: 40, end: 71, excerpt: 'Example Widgets Co. (fictional)' },
      },
      {
        id: 'f-1-90-103-stated-date',
        key: 'stated-date',
        state: 'extracted',
        originalValue: 'March 3, 2026',
        correctedValue: null,
        normalizedDate: '2026-03-03',
        source: { page: 1, start: 90, end: 103, excerpt: 'March 3, 2026' },
      },
      {
        id: 'u-case-number',
        key: 'case-number',
        state: 'unknown',
        originalValue: null,
        correctedValue: null,
        source: null,
        unknownReason: 'not-found-in-extracted-pages',
      },
    ],
  };
}

/**
 * In-memory, UI-only double. Mirrors the contract's correction semantics so
 * the screen can be exercised: originals are never overwritten, optimistic
 * `dataVersion` is required, corrected values are bounded.
 */
export function createSyntheticExtractionClient(
  initial: Extraction = syntheticEmploymentNotice(),
  options: SyntheticClientOptions = {},
): ExtractionReviewClient {
  let current: Extraction | null = options.startLoaded === true ? structuredClone(initial) : null;
  let notice: UpgradeInvalidationNotice | null = options.upgradeNotice ?? null;
  const owns = (caseId: string, documentId?: string) =>
    caseId === SYNTHETIC_CASE_ID && (documentId === undefined || documentId === SYNTHETIC_DOCUMENT_ID);
  const snapshot = (): ExtractionLoad => {
    // Outdated results are never returned while a notice is pending.
    if (notice !== null) return { kind: 'upgrade-invalidated', notice: { ...notice } };
    return current === null ? { kind: 'none' } : { kind: 'loaded', extraction: structuredClone(current) };
  };

  return {
    mode: 'ui-only-synthetic',
    async loadLatest(caseId, documentId) {
      if (!owns(caseId, documentId)) return { kind: 'deleted' };
      return snapshot();
    },
    async requestExtraction(caseId, documentId) {
      if (!owns(caseId, documentId)) return { kind: 'deleted' };
      // An explicit re-run is the only thing that clears an upgrade notice:
      // the outdated record and its reviews are dropped, never migrated (OD-3).
      if (notice !== null) {
        notice = null;
        current = null;
      }
      // Idempotent: a second request returns the existing record.
      if (current === null) current = structuredClone(initial);
      return snapshot();
    },
    async updateField(caseId, extractionId, fieldId, change, expectedDataVersion) {
      if (!owns(caseId) || current === null || current.id !== extractionId) {
        return { ok: false, reason: 'deleted' };
      }
      // Unsupported/error records have no reviewable fields, and fields are
      // never created (contract: PATCH on them is refused).
      if (current.status !== 'ready') return { ok: false, reason: 'invalid' };
      const field = current.fields.find((f) => f.id === fieldId);
      if (field === undefined) return { ok: false, reason: 'invalid' };
      if (change.state === 'corrected') {
        const value = change.value.trim();
        if (value.length === 0 || value.length > MAX_CORRECTION_CHARS) {
          return { ok: false, reason: 'invalid' };
        }
      }
      if (expectedDataVersion !== current.dataVersion) return { ok: false, reason: 'conflict' };

      const next = structuredClone(current);
      const target = next.fields.find((f) => f.id === fieldId)!;
      target.state = change.state;
      // originalValue and source are never touched.
      target.correctedValue = change.state === 'corrected' ? change.value.trim() : null;
      next.dataVersion += 1;
      next.updatedAt = Date.now();
      current = next;
      return { ok: true, extraction: structuredClone(next) };
    },
    async acknowledgeUpgradeNotice(caseId, documentId) {
      if (!owns(caseId, documentId)) return { kind: 'deleted' };
      // Only an already-completed removal can be dismissed; a pending one
      // stays until the user re-runs, so the warning cannot be skipped.
      if (notice?.phase === 'removed') notice = null;
      return snapshot();
    },
  };
}
