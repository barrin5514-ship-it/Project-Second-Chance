/**
 * Shared data model for the fictional Myra Case Review.
 *
 * Everything here is server-owned synthetic data. The deterministic rules turn
 * reviewed pack facts into "potential concern to review" questions; they never
 * produce a finding, an outcome or a legal conclusion.
 */

export type CaseReviewLang = 'en' | 'es';

export type CaseReviewDocumentKind =
  | 'notice-of-hearing'
  | 'charging-summary'
  | 'order-setting-hearing'
  | 'probation-conditions-order'
  | 'employment-adverse-action-letter'
  | 'continuance-order'
  | 'notice-of-hearing-copy'
  | 'proof-of-service'
  | 'disposition-order';

export type CaseReviewEventKind = 'allegation' | 'court-finding' | 'confirmed' | 'uncertain';

export type CaseReviewEventSource = 'case-index' | 'extracted';

export type CaseReviewRuleId =
  | 'date-conflict'
  | 'case-number-mismatch'
  | 'duplicate-document'
  | 'missing-record'
  | 'sequence-anomaly';

export type CaseReviewCitationStatus = 'verified-source' | 'none-available';

export interface EvidenceRef {
  readonly documentId: string;
  readonly page: number;
  readonly excerpt: string;
}

export interface CaseReviewCitation {
  readonly sourceId: string;
  readonly authority: string;
  readonly title: string;
  readonly officialUrl: string;
  readonly jurisdiction: string;
}

export interface CaseReviewCorrectionView {
  readonly date?: string;
  readonly label?: string;
  readonly note?: string;
  readonly correctedAt: number;
  readonly correctedByYou: true;
}

export interface CaseReviewEvent {
  readonly id: string;
  readonly documentId: string;
  readonly page: number;
  readonly excerpt: string;
  readonly date: string | null;
  readonly kind: CaseReviewEventKind;
  readonly labelEn: string;
  readonly labelEs: string;
  readonly plainEn: string;
  readonly plainEs: string;
  readonly source: CaseReviewEventSource;
  readonly corrected?: CaseReviewCorrectionView;
}

export interface CaseReviewIssue {
  readonly id: string;
  readonly ruleId: CaseReviewRuleId;
  readonly severity: 'review';
  readonly titleEn: string;
  readonly titleEs: string;
  readonly explanationEn: string;
  readonly explanationEs: string;
  readonly evidence: readonly EvidenceRef[];
  readonly citations: readonly CaseReviewCitation[];
  readonly citationStatus: CaseReviewCitationStatus;
}

export interface CaseReviewExtractedField {
  readonly key: string;
  readonly value: string;
  readonly page: number;
}

export interface CaseReviewInventoryItem {
  readonly id: string;
  readonly documentId: string;
  readonly kind: CaseReviewDocumentKind;
  readonly titleEn: string;
  readonly titleEs: string;
  readonly pages: number;
  readonly sha256: string;
  readonly source: 'case-index';
  readonly extracted: readonly CaseReviewExtractedField[] | null;
}

export interface CaseReviewMissingItem {
  readonly kind: CaseReviewDocumentKind;
  readonly labelEn: string;
  readonly labelEs: string;
}

export interface CaseReviewDuplicateItem {
  readonly sha256: string;
  readonly documentIds: readonly string[];
  readonly titleEn: string;
  readonly titleEs: string;
}

export interface CaseReviewOverview {
  readonly titleEn: string;
  readonly titleEs: string;
  readonly caseNumber: string;
  readonly courtName: string;
  readonly courtNameEs: string;
  readonly partyName: string;
  readonly partyNameEs: string;
  readonly documentCount: number;
  readonly eventCount: number;
  readonly issueCount: number;
  readonly missingCount: number;
  readonly duplicateCount: number;
}

export interface CaseReviewView {
  readonly caseId: string;
  readonly overview: CaseReviewOverview;
  readonly inventory: readonly CaseReviewInventoryItem[];
  readonly events: readonly CaseReviewEvent[];
  readonly issues: readonly CaseReviewIssue[];
  readonly missing: readonly CaseReviewMissingItem[];
  readonly duplicates: readonly CaseReviewDuplicateItem[];
  readonly limitsEn: readonly string[];
  readonly limitsEs: readonly string[];
}

export interface ReportSection {
  readonly id: string;
  readonly title: string;
  readonly lines: readonly string[];
}

export interface CaseReviewReportPreview {
  readonly digest: string;
  readonly lang: CaseReviewLang;
  readonly sections: readonly ReportSection[];
}
