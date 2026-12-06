import {
  MAX_CORRECTION_CHARS,
  MAX_MANUAL_PAGE,
  MAX_MANUAL_VALUE_CHARS,
  type ManualAssertionView,
  type ExtractionLoad,
  type FieldChange,
  type FieldUpdateResult,
  type ReadyExtraction,
  type Extraction,
  type UnsupportedExtraction,
  type UpgradeInvalidationNotice,
  type ManualAssertionChange,
  type ManualAssertionInput,
  type ManualListResult,
  type ManualMutationResult,
} from './extractionTypes';

/**
 * The review screen's only data boundary. `asReviewClient` in
 * extractionApiClient.ts adapts the API client (contract routes, verified on
 * the persistence branch) to it; the dashboard itself still uses the
 * synthetic double below, which is UI-only and never touches the network.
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
  /**
   * The user's explicit, destructive acknowledgement of an upgrade warning:
   * the outdated results (and any reviews of them) are deleted now. Returns the
   * fresh latest state. It never re-runs the review by itself.
   */
  acknowledgeUpgradeNotice(caseId: string, documentId: string): Promise<ExtractionLoad>;
  /** Details the user types in themselves (F-09). Absent when not offered. */
  readonly manual?: ManualEntryClient;
}

export interface ManualEntryClient {
  /** Confirmed assertions only; pending and revoked ones are never listed. */
  list(caseId: string, documentId: string): Promise<ManualListResult>;
  create(caseId: string, documentId: string, input: ManualAssertionInput): Promise<ManualMutationResult>;
  update(
    caseId: string,
    documentId: string,
    assertionId: string,
    change: ManualAssertionChange,
  ): Promise<ManualMutationResult>;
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
      // The user had reviewed results under the older reader; they are
      // deleted on acknowledgement or at the (fictional) retention deadline.
      return createSyntheticExtractionClient(syntheticEmploymentNotice(), {
        upgradeNotice: syntheticUpgradeNotice(),
      });
    case 'no-readable-text':
      return createSyntheticExtractionClient(syntheticUnsupportedNotice(), { startLoaded: true });
  }
}

/** A fictional CP-P8 warning in the verified `upgrade` shape. */
export function syntheticUpgradeNotice(): UpgradeInvalidationNotice {
  const deletionAt = Date.UTC(2026, 11, 31, 12, 0, 0);
  return {
    oldExtractorVersions: ['myra-l2-engine/r3+pdfjs-dist@6.5.438'],
    newExtractorVersion: 'myra-l2-engine/r4+pdfjs-dist@6.5.438',
    reviewLoss: true,
    deletionAt,
    deletionAtIso: new Date(deletionAt).toISOString(),
  };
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

const MANUAL_FIELD_KEYS = new Set<string>([
  'document-type',
  'pre-adverse-notice-marker',
  'adverse-notice-marker',
  'case-number',
  'court-name',
  'organization-name',
  'stated-date',
  'quoted-passage',
]);

/**
 * In-memory, UI-only manual-entry double mirroring CP-P9: new and edited
 * assertions are pending, only confirmed ones are listed, versions are
 * optimistic and revocation removes an assertion from the list.
 */
export function createSyntheticManualClient(): ManualEntryClient {
  const store = new Map<string, ManualAssertionView>();
  let next = 0;
  const owns = (caseId: string, documentId: string) =>
    caseId === SYNTHETIC_CASE_ID && documentId === SYNTHETIC_DOCUMENT_ID;
  const validPage = (page: unknown) =>
    typeof page === 'number' && Number.isSafeInteger(page) && page >= 1 && page <= MAX_MANUAL_PAGE;
  const clean = (value: unknown): string | null => {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return trimmed.length === 0 || trimmed.length > MAX_MANUAL_VALUE_CHARS ? null : trimmed;
  };

  return {
    async list(caseId, documentId) {
      if (!owns(caseId, documentId)) return { ok: false, reason: 'deleted' };
      const assertions = [...store.values()].filter((a) => a.confirmationState === 'confirmed').map((a) => ({ ...a }));
      return { ok: true, assertions };
    },
    async create(caseId, documentId, input) {
      if (!owns(caseId, documentId)) return { ok: false, reason: 'deleted' };
      const value = clean(input.value);
      if (!MANUAL_FIELD_KEYS.has(input.fieldId) || !validPage(input.page) || value === null) {
        return { ok: false, reason: 'invalid' };
      }
      next += 1;
      const assertion: ManualAssertionView = {
        id: `man_fictional_${String(next).padStart(12, '0')}`,
        fieldId: input.fieldId,
        page: input.page,
        value,
        confirmationState: 'pending',
        revision: 1,
        dataVersion: 1,
        source: 'manual_assertion',
        notIndependentlyVerified: true,
      };
      store.set(assertion.id, assertion);
      return { ok: true, assertion: { ...assertion } };
    },
    async update(caseId, documentId, assertionId, change) {
      if (!owns(caseId, documentId)) return { ok: false, reason: 'deleted' };
      const existing = store.get(assertionId);
      if (existing === undefined) return { ok: false, reason: 'deleted' };
      if (change.expectedDataVersion !== existing.dataVersion) return { ok: false, reason: 'conflict' };
      if (change.action === 'delete') {
        store.delete(assertionId);
        return { ok: true, assertion: null };
      }
      const updated: ManualAssertionView = {
        ...existing,
        revision: existing.revision + 1,
        dataVersion: existing.dataVersion + 1,
      };
      if (change.action !== 'edit') {
        updated.confirmationState = change.action === 'confirm' ? 'confirmed' : 'revoked';
      } else {
        if (change.value === undefined && change.page === undefined) return { ok: false, reason: 'invalid' };
        if (change.value !== undefined) {
          const value = clean(change.value);
          if (value === null) return { ok: false, reason: 'invalid' };
          updated.value = value;
        }
        if (change.page !== undefined) {
          if (!validPage(change.page)) return { ok: false, reason: 'invalid' };
          updated.page = change.page;
        }
        // An edit needs a fresh confirmation.
        updated.confirmationState = 'pending';
      }
      store.set(assertionId, updated);
      return { ok: true, assertion: { ...updated } };
    },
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
    manual: createSyntheticManualClient(),
    async loadLatest(caseId, documentId) {
      if (!owns(caseId, documentId)) return { kind: 'deleted' };
      return snapshot();
    },
    async requestExtraction(caseId, documentId) {
      if (!owns(caseId, documentId)) return { kind: 'deleted' };
      // Like the server's 409: no re-run while the warning stands.
      if (notice !== null) return snapshot();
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
      // Explicit acknowledgement deletes the outdated record and its reviews,
      // never migrating them (OD-3). It does not re-run the review.
      if (notice !== null) {
        notice = null;
        current = null;
      }
      return snapshot();
    },
  };
}
