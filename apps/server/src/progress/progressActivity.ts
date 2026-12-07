import { demoDocumentById } from '../demoDocuments/demoDocumentCatalog';
import type { EmploymentDraftStore } from '../drafts/employmentDraftStore';
import type { ExtractionStore } from '../private/extractionStore';
import type { ExtractionReviewStore } from '../private/extractionReviewStore';
import type { SavedResourceStore } from '../resources/savedResourceStore';
import type { ProgressStore } from './progressStore';

/**
 * Server-held demonstration-document open metadata. It deliberately exposes no
 * document bytes or plaintext: these facts only prove which catalog document
 * the signed-in account opened.
 */
export interface OpenedDemoDocument {
  readonly demoId: string;
  readonly caseId: string;
  readonly documentId: string;
}

export interface ProgressActivityDependencies {
  /** Missing when private demonstration documents cannot be read. */
  readonly demoDocuments?: {
    listOpened(ownerId: string): OpenedDemoDocument[];
  };
  /** Missing when extraction is unavailable/disabled; all reads fail closed. */
  readonly extractions?: Pick<ExtractionStore, 'readLatest'>;
  readonly reviews?: Pick<ExtractionReviewStore, 'readAll'>;
  readonly drafts?: Pick<EmploymentDraftStore, 'read'>;
  readonly resources?: Pick<SavedResourceStore, 'list'>;
  readonly progress?: Pick<ProgressStore, 'hasDonePlanStep'>;
}

export interface ProgressActivityFacts {
  /** The account opened at least one catalog demonstration document. */
  documentOpened(ownerId: string): boolean;
  /** The owned catalog document's latest extraction is ready and fully reviewed. */
  reviewComplete(ownerId: string, documentId: string): boolean;
  /** Any of the account's opened catalog documents is fully reviewed. */
  reviewCompleteAnyOpened(ownerId: string): boolean;
  /** The employment draft exists and its current approval matches its text. */
  draftApproved(ownerId: string): boolean;
  /** The account has at least one saved catalog resource. */
  resourceSaved(ownerId: string): boolean;
  /** The account has at least one explicit done plan tick on any subject. */
  planTickDone(ownerId: string): boolean;
  /** The document id is this account's opened employment demonstration document. */
  openedEmploymentDocument(ownerId: string, documentId: string): boolean;
}

/** A missing, disabled or throwing store makes its fact false, never an error. */
function safely<T>(read: () => T, fallback: T): T {
  try {
    return read();
  } catch {
    return fallback;
  }
}

/**
 * Completion is derived at read time from data the server already holds.
 * Nothing here writes progress, so repeated reads cannot duplicate a completion
 * and there is no activity journal to recover. Every read is scoped to the
 * signed-in owner; no account or document id is taken from the client beyond
 * the validated plan subject.
 */
export function createProgressActivityFacts(
  dependencies: ProgressActivityDependencies,
): ProgressActivityFacts {
  function openedDocuments(ownerId: string): OpenedDemoDocument[] {
    const rows = safely(() => dependencies.demoDocuments?.listOpened(ownerId) ?? [], []);
    return Array.isArray(rows) ? rows : [];
  }

  function catalogRow(ownerId: string, documentId: string): OpenedDemoDocument | null {
    const row = openedDocuments(ownerId).find((candidate) => candidate.documentId === documentId);
    if (row === undefined) return null;
    // A mapping that no longer names a server catalog document proves nothing.
    return demoDocumentById(row.demoId) === null ? null : row;
  }

  function documentOpened(ownerId: string): boolean {
    return openedDocuments(ownerId).some((row) => demoDocumentById(row.demoId) !== null);
  }

  function reviewComplete(ownerId: string, documentId: string): boolean {
    return safely(() => {
      const row = catalogRow(ownerId, documentId);
      if (row === null) return false;
      const extractions = dependencies.extractions;
      const reviews = dependencies.reviews;
      if (extractions === undefined || reviews === undefined) return false;

      const latest = extractions.readLatest({
        ownerId,
        caseId: row.caseId,
        documentId: row.documentId,
      });
      if (latest === null || latest.status !== 'ready') return false;
      if (latest.outcome.status !== 'ready') return false;

      // "Found details" are exactly the extracted fields. Unknown fields were
      // not found, so reviewing them is not required for this fact.
      const found = latest.outcome.fields.filter(
        (field) => field.state === 'extracted' && typeof field.id === 'string',
      );
      if (found.length === 0) return false;

      const history = reviews.readAll({
        ownerId,
        caseId: row.caseId,
        documentId: row.documentId,
        extractionId: latest.id,
      });
      if (history === null) return false;

      return found.every((field) => {
        const latestReview = history.latest.get(field.id);
        return latestReview?.action === 'confirm' || latestReview?.action === 'correct';
      });
    }, false);
  }

  function draftApproved(ownerId: string): boolean {
    return safely(() => {
      const draft = dependencies.drafts?.read(ownerId) ?? null;
      // The draft store validates that the stored approval binding still
      // matches the current text before reporting approved.
      return draft !== null && draft.approval.approved === true;
    }, false);
  }

  function resourceSaved(ownerId: string): boolean {
    return safely(() => (dependencies.resources?.list(ownerId) ?? []).length > 0, false);
  }

  function planTickDone(ownerId: string): boolean {
    return safely(() => dependencies.progress?.hasDonePlanStep(ownerId) === true, false);
  }

  function openedEmploymentDocument(ownerId: string, documentId: string): boolean {
    return safely(() => {
      const row = openedDocuments(ownerId).find(
        (candidate) => candidate.documentId === documentId,
      );
      if (row === undefined) return false;
      return demoDocumentById(row.demoId)?.kind === 'employment-notice';
    }, false);
  }

  return {
    documentOpened,
    reviewComplete,
    reviewCompleteAnyOpened(ownerId) {
      return openedDocuments(ownerId).some(
        (row) =>
          demoDocumentById(row.demoId) !== null && reviewComplete(ownerId, row.documentId),
      );
    },
    draftApproved,
    resourceSaved,
    planTickDone,
    openedEmploymentDocument,
  };
}
