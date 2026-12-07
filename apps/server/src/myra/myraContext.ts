import type { ManualAssertionStore } from '../private/manualAssertionStore';
import type { ExtractionStore, StoredExtraction } from '../private/extractionStore';
import type { ExtractionReviewStore } from '../private/extractionReviewStore';
import type { PrivateStore } from '../private/privateStore';

export type MyraContextBasis = 'user-confirmed' | 'user-corrected' | 'manual-assertion';

export interface MyraContextEntry {
  readonly documentId: string;
  readonly key: string;
  readonly basis: MyraContextBasis;
  readonly value: string;
  /** Page is present only when the value is still quoted document evidence. */
  readonly page: number | null;
  readonly source: 'document' | 'manual_assertion';
  readonly notIndependentlyVerified?: true;
}

export interface MyraContext {
  readonly caseId: string;
  readonly entries: readonly MyraContextEntry[];
  readonly truncated: boolean;
}

export interface MyraContextReaderDeps {
  readonly store: PrivateStore;
  readonly extractionStore: Pick<ExtractionStore, 'readLatest'>;
  readonly reviewStore: Pick<ExtractionReviewStore, 'readAll'>;
  readonly manualAssertions?: Pick<ManualAssertionStore, 'listConfirmed'>;
  /**
   * Fail-closed extraction eligibility for the document plaintext. Context is
   * derived extraction data, so a non-catalog document must not contribute even
   * if a legacy extraction row exists.
   */
  readonly documentAllowed: (documentSha256: string) => boolean;
}

const MAX_ENTRIES = 50;

/**
 * Reads only information the owner explicitly confirmed or corrected, plus
 * confirmed manual assertions. It never returns unresolved extraction values.
 * Returns null for a missing/foreign/not-ready case.
 */
export function createMyraContextReader(deps: MyraContextReaderDeps) {
  return (ownerId: string, caseId: string): MyraContext | null => {
    const found = deps.store.getCase(ownerId, caseId);
    if (found === null || found.status !== 'ready') return null;
    const allowed = (sha256: string): boolean => {
      try {
        return deps.documentAllowed(sha256);
      } catch {
        return false;
      }
    };
    const documents = deps.store
      .listDocuments(ownerId, caseId)
      .filter((document) => document.status === 'ready' && allowed(document.sha256))
      .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
    const entries: MyraContextEntry[] = [];
    let truncated = false;
    const push = (entry: MyraContextEntry): boolean => {
      if (entries.length >= MAX_ENTRIES) {
        truncated = true;
        return false;
      }
      entries.push(entry);
      return true;
    };

    for (const document of documents) {
      let stored: StoredExtraction | null;
      try {
        stored = deps.extractionStore.readLatest({ ownerId, caseId, documentId: document.id });
      } catch {
        return null;
      }
      if (stored !== null && stored.status === 'ready' && stored.outcome.status === 'ready') {
        let reviews;
        try {
          reviews = deps.reviewStore.readAll({
            ownerId,
            caseId,
            documentId: document.id,
            extractionId: stored.id,
          });
        } catch {
          return null;
        }
        if (reviews === null) return null;
        for (const field of stored.outcome.fields) {
          const latest = reviews.latest.get(field.id);
          if (latest === undefined || (latest.action !== 'confirm' && latest.action !== 'correct')) continue;
          if (latest.action === 'confirm') {
            if (field.state !== 'extracted') continue;
            if (!push({
              documentId: document.id,
              key: field.key,
              basis: 'user-confirmed',
              value: latest.value ?? field.value,
              page: field.source.page,
              source: 'document',
            })) break;
          } else {
            if (latest.value === null || latest.value.trim().length === 0) continue;
            if (!push({
              documentId: document.id,
              key: field.key,
              basis: 'user-corrected',
              value: latest.value,
              page: null,
              source: 'document',
            })) break;
          }
        }
      }

      const manual = deps.manualAssertions?.listConfirmed({ ownerId, caseId, documentId: document.id }) ?? [];
      for (const assertion of manual) {
        if (!push({
          documentId: document.id,
          key: assertion.fieldId,
          basis: 'manual-assertion',
          value: assertion.value,
          page: assertion.page,
          source: 'manual_assertion',
          notIndependentlyVerified: true,
        })) break;
      }
      if (truncated) break;
    }
    return { caseId, entries, truncated };
  };
}
