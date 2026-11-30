import {
  MAX_CORRECTION_CHARS,
  type ExtractionLoad,
  type FieldChange,
  type FieldUpdateResult,
  type ReadyExtraction,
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
  initial: ReadyExtraction = syntheticEmploymentNotice(),
): ExtractionReviewClient {
  let current: ReadyExtraction | null = null;
  const owns = (caseId: string, documentId?: string) =>
    caseId === SYNTHETIC_CASE_ID && (documentId === undefined || documentId === SYNTHETIC_DOCUMENT_ID);
  const snapshot = (): ExtractionLoad =>
    current === null ? { kind: 'none' } : { kind: 'loaded', extraction: structuredClone(current) };

  return {
    mode: 'ui-only-synthetic',
    async loadLatest(caseId, documentId) {
      if (!owns(caseId, documentId)) return { kind: 'deleted' };
      return snapshot();
    },
    async requestExtraction(caseId, documentId) {
      if (!owns(caseId, documentId)) return { kind: 'deleted' };
      // Idempotent: a second request returns the existing record.
      if (current === null) current = structuredClone(initial);
      return snapshot();
    },
    async updateField(caseId, extractionId, fieldId, change, expectedDataVersion) {
      if (!owns(caseId) || current === null || current.id !== extractionId) {
        return { ok: false, reason: 'deleted' };
      }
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
  };
}
