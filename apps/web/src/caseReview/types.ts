/**
 * Types for the Case Review screen. They follow the API contract in
 * docs/planning/CASE-REVIEW-SPEC-2026-12-09.md exactly. Where the spec names a
 * field but not its shape (overview, inventory, missing, duplicates, report
 * sections) the shape here is the smallest one the screen needs; each such
 * choice is listed as a request in docs/evidence/CASE-REVIEW-WEB-2026-12-09.md.
 *
 * Everything here is fictional demonstration data. Nothing is legal advice.
 */

export type EventKind = 'allegation' | 'court-finding' | 'confirmed' | 'uncertain';
export const EVENT_KINDS: readonly EventKind[] = ['allegation', 'court-finding', 'confirmed', 'uncertain'];

export type EventSource = 'case-index' | 'extracted';

/** The person's own correction, kept apart from the indexed value. Never shown as verified. */
export interface EventCorrection {
  readonly date?: string | null;
  readonly label?: string;
  readonly note?: string;
  readonly correctedAt: string;
}

export interface CaseEvent {
  readonly id: string;
  readonly documentId: string;
  readonly page: number;
  /** The exact words from the page. */
  readonly excerpt: string;
  /** ISO date (YYYY-MM-DD) or null when the document states none. */
  readonly date: string | null;
  readonly kind: EventKind;
  readonly labelEn: string;
  readonly labelEs: string;
  readonly plainEn: string;
  readonly plainEs: string;
  readonly source: EventSource;
  readonly corrected: EventCorrection | null;
}

export interface Evidence {
  readonly documentId: string;
  readonly page: number;
  readonly excerpt: string;
}

export interface Citation {
  readonly sourceId: string;
  readonly authority: string;
  readonly title: string;
  readonly officialUrl: string;
  readonly jurisdiction: string;
}

export type CitationStatus = 'verified-source' | 'none-available';

export interface CaseIssue {
  readonly id: string;
  readonly ruleId: string;
  readonly severity: 'review';
  readonly titleEn: string;
  readonly titleEs: string;
  readonly explanationEn: string;
  readonly explanationEs: string;
  readonly evidence: readonly Evidence[];
  readonly citations: readonly Citation[];
  readonly citationStatus: CitationStatus;
}

export interface CaseOverview {
  readonly titleEn: string;
  readonly titleEs: string;
  readonly summaryEn: string;
  readonly summaryEs: string;
}

export interface InventoryItem {
  readonly id: string;
  readonly titleEn: string;
  readonly titleEs: string;
  readonly pages: number;
  readonly documentType: string | null;
  readonly caseNumber: string | null;
  readonly courtName: string | null;
}

export interface MissingItem {
  readonly id: string;
  readonly titleEn: string;
  readonly titleEs: string;
  readonly explanationEn: string;
  readonly explanationEs: string;
}

export interface DuplicateGroup {
  readonly documentIds: readonly string[];
}

/** GET /api/case-review/:caseId */
export interface CaseReviewData {
  readonly caseId: string;
  readonly overview: CaseOverview;
  readonly inventory: readonly InventoryItem[];
  readonly events: readonly CaseEvent[];
  readonly issues: readonly CaseIssue[];
  readonly missing: readonly MissingItem[];
  readonly duplicates: readonly DuplicateGroup[];
  readonly limitsEn: string;
  readonly limitsEs: string;
}

export interface OpenResult {
  readonly caseId: string;
  readonly created: boolean;
}

/** PUT body: only the fields the person changed. */
export interface CorrectionInput {
  readonly date?: string;
  readonly label?: string;
  readonly note?: string;
}

export interface ReportSection {
  readonly id: string;
  readonly title: string;
  readonly lines: readonly string[];
}

export interface ReportPreview {
  readonly digest: string;
  readonly sections: readonly ReportSection[];
}

export type ReportLanguage = 'en' | 'es';

/** Closed failure set: nothing here carries server text. */
export type CaseReviewFailure =
  | 'signed-out'
  | 'not-found'
  | 'changed'
  | 'invalid'
  | 'rate-limited'
  | 'unavailable';

export class CaseReviewError extends Error {
  constructor(readonly code: CaseReviewFailure) {
    super(code);
    this.name = 'CaseReviewError';
  }
}

/** What the screen needs from the server. The real client and the test fake both implement it. */
export interface CaseReviewApi {
  /**
   * Remembers which signed-in session this page started with. Every later request carries that reference and
   * every reply must belong to it, so a page left open across an account change cannot act on the new account.
   * Safe to call more than once; the first answer is kept.
   */
  pin?(): Promise<void>;
  open(): Promise<OpenResult>;
  load(caseId: string): Promise<CaseReviewData>;
  saveCorrection(caseId: string, eventId: string, input: CorrectionInput): Promise<CaseEvent>;
  restore(caseId: string, eventId: string): Promise<void>;
  preview(caseId: string, lang: ReportLanguage): Promise<ReportPreview>;
  approve(caseId: string, digest: string): Promise<void>;
  /** The PDF itself, only for the approved digest. A changed case is `changed` (409). */
  download(caseId: string, lang: ReportLanguage, digest: string): Promise<Blob>;
}
