import { AUTHORITATIVE_LEGAL_SOURCES, type AuthoritativeSource } from '../legal/authoritativeCorpus';
import { CASE_REVIEW_COPY, fillTemplate } from './copy';
import { CASE_REVIEW_PACK, CASE_REVIEW_PACK_DOCUMENTS, packDocumentById } from './pack';
import type {
  CaseReviewCitation,
  CaseReviewDocumentKind,
  CaseReviewIssue,
  CaseReviewRuleId,
  EvidenceRef,
} from './types';

/**
 * Deterministic Case Review rules. Each rule has a static, reviewed map to zero
 * or more ids from the authoritative source catalog. No model is involved.
 */

export interface RuleDocument {
  readonly id: string;
  readonly kind: CaseReviewDocumentKind;
  readonly sha256: string;
  readonly keyFields: Readonly<Record<string, string>>;
  readonly evidence: readonly EvidenceRef[];
  readonly titleEn: string;
  readonly titleEs: string;
}

export interface HearingDateStatement {
  readonly documentId: string;
  readonly page: number;
  readonly excerpt: string;
  readonly date: string;
}

export interface CaseNumberStatement {
  readonly documentId: string;
  readonly page: number;
  readonly excerpt: string;
  readonly value: string;
}

export interface DatedDocumentStatement {
  readonly documentId: string;
  readonly page: number;
  readonly excerpt: string;
  readonly date: string;
}

export interface DocumentDependency {
  readonly documentId: string;
  readonly reliesOnDocumentId: string;
}

export interface ExpectedRecord {
  readonly kind: CaseReviewDocumentKind;
  readonly labelEn: string;
  readonly labelEs: string;
  readonly evidence: readonly EvidenceRef[];
}

export interface CaseRuleInput {
  readonly caseNumber: string;
  readonly documents: readonly RuleDocument[];
  readonly hearingDates: readonly HearingDateStatement[];
  readonly caseNumbers: readonly CaseNumberStatement[];
  readonly documentDates: readonly DatedDocumentStatement[];
  readonly dependencies: readonly DocumentDependency[];
  readonly expectedRecords: readonly ExpectedRecord[];
}

/** Static reviewed rule -> catalog source ids. Empty means no verified source. */
export const RULE_SOURCES: Readonly<Record<CaseReviewRuleId, readonly string[]>> = Object.freeze({
  'date-conflict': Object.freeze(['off-ga-courts']),
  'case-number-mismatch': Object.freeze(['off-ga-courts']),
  'duplicate-document': Object.freeze([]),
  'missing-record': Object.freeze(['off-ga-courts']),
  'sequence-anomaly': Object.freeze(['off-ga-courts']),
});

function catalogSource(sourceId: string): AuthoritativeSource {
  const found = AUTHORITATIVE_LEGAL_SOURCES.find((source) => source.sourceId === sourceId);
  // A static map entry that no longer exists is a programming error. Fail
  // closed rather than show an invented citation.
  if (found === undefined) throw new Error(`case-review-unknown-source:${sourceId}`);
  return found;
}

function citationsFor(ruleId: CaseReviewRuleId): CaseReviewCitation[] {
  return RULE_SOURCES[ruleId].map((sourceId) => {
    const source = catalogSource(sourceId);
    return {
      sourceId: source.sourceId,
      authority: source.authority,
      title: source.title,
      officialUrl: source.officialUrl,
      jurisdiction: source.jurisdiction,
    };
  });
}

function issueWithSource(input: {
  id: string;
  ruleId: CaseReviewRuleId;
  titleEn: string;
  titleEs: string;
  explanationEn: string;
  explanationEs: string;
  evidence: readonly EvidenceRef[];
}): CaseReviewIssue {
  const citations = citationsFor(input.ruleId);
  const verified = citations.length > 0;
  return Object.freeze({
    id: input.id,
    ruleId: input.ruleId,
    severity: 'review',
    titleEn: input.titleEn,
    titleEs: input.titleEs,
    // The "no verified source" sentence is NOT added here: the screen and the report each add it once, in one
    // place, so it is never printed twice (CR-13).
    explanationEn: input.explanationEn,
    explanationEs: input.explanationEs,
    evidence: Object.freeze([...input.evidence]),
    citations: Object.freeze(citations),
    citationStatus: verified ? 'verified-source' : 'none-available',
  });
}

function evidence(statement: {
  documentId: string;
  page: number;
  excerpt: string;
}): EvidenceRef {
  return { documentId: statement.documentId, page: statement.page, excerpt: statement.excerpt };
}

function dateConflict(input: CaseRuleInput): CaseReviewIssue[] {
  const byDate = new Map<string, HearingDateStatement>();
  for (const statement of input.hearingDates) {
    if (!byDate.has(statement.date)) byDate.set(statement.date, statement);
  }
  const statements = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  if (statements.length < 2) return [];
  const dateA = statements[0]!.date;
  const dateB = statements[1]!.date;
  const copy = CASE_REVIEW_COPY.issues['date-conflict'];
  return [
    issueWithSource({
      id: 'issue-date-conflict',
      ruleId: 'date-conflict',
      titleEn: copy.titleEn,
      titleEs: copy.titleEs,
      explanationEn: fillTemplate(copy.explanationEn, { dateA, dateB }),
      explanationEs: fillTemplate(copy.explanationEs, { dateA, dateB }),
      evidence: statements.map(evidence),
    }),
  ];
}

function caseNumberMismatch(input: CaseRuleInput): CaseReviewIssue[] {
  const copy = CASE_REVIEW_COPY.issues['case-number-mismatch'];
  const seen = new Set<string>();
  const issues: CaseReviewIssue[] = [];
  for (const statement of input.caseNumbers) {
    if (statement.value === input.caseNumber || seen.has(statement.value)) continue;
    seen.add(statement.value);
    issues.push(
      issueWithSource({
        // Opaque: an ordinal, never a value read from a document (CR-12). Concern ids reach the screen's
        // control names and Myra's tool results.
        id: `issue-case-number-mismatch-${issues.length + 1}`,
        ruleId: 'case-number-mismatch',
        titleEn: copy.titleEn,
        titleEs: copy.titleEs,
        explanationEn: fillTemplate(copy.explanationEn, {
          value: statement.value,
          caseNumber: input.caseNumber,
        }),
        explanationEs: fillTemplate(copy.explanationEs, {
          value: statement.value,
          caseNumber: input.caseNumber,
        }),
        evidence: [evidence(statement)],
      }),
    );
  }
  return issues;
}

export function duplicateGroupKey(document: RuleDocument): string {
  return JSON.stringify([
    document.sha256,
    Object.keys(document.keyFields)
      .sort()
      .map((key) => [key, document.keyFields[key]]),
  ]);
}

function duplicateDocuments(input: CaseRuleInput): CaseReviewIssue[] {
  const groups = new Map<string, RuleDocument[]>();
  for (const document of input.documents) {
    const key = duplicateGroupKey(document);
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [document]);
    else group.push(document);
  }
  const issues: CaseReviewIssue[] = [];
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const first = group[0]!;
    const copy = CASE_REVIEW_COPY.issues['duplicate-document'];
    issues.push(
      issueWithSource({
        id: `issue-duplicate-document-${issues.length + 1}`,
        ruleId: 'duplicate-document',
        titleEn: copy.titleEn,
        titleEs: copy.titleEs,
        explanationEn: fillTemplate(copy.explanationEn, { title: first.titleEn }),
        explanationEs: fillTemplate(copy.explanationEs, { title: first.titleEs }),
        evidence: group.flatMap((document) => document.evidence),
      }),
    );
  }
  return issues;
}

function missingRecords(input: CaseRuleInput): CaseReviewIssue[] {
  const present = new Set(input.documents.map((document) => document.kind));
  const copy = CASE_REVIEW_COPY.issues['missing-record'];
  const issues: CaseReviewIssue[] = [];
  for (const expected of input.expectedRecords) {
    if (present.has(expected.kind)) continue;
    // A missing record still needs page evidence for why it is expected, so a
    // rule cannot emit an unevidenced concern.
    if (expected.evidence.length === 0) {
      throw new Error(`case-review-missing-record-needs-evidence:${expected.kind}`);
    }
    issues.push(
      issueWithSource({
        id: `issue-missing-record-${expected.kind}`,
        ruleId: 'missing-record',
        titleEn: fillTemplate(copy.titleEn, { labelEn: expected.labelEn, labelEs: expected.labelEs }),
        titleEs: fillTemplate(copy.titleEs, { labelEn: expected.labelEn, labelEs: expected.labelEs }),
        explanationEn: fillTemplate(copy.explanationEn, {
          labelEn: expected.labelEn,
          labelEs: expected.labelEs,
        }),
        explanationEs: fillTemplate(copy.explanationEs, {
          labelEn: expected.labelEn,
          labelEs: expected.labelEs,
        }),
        evidence: expected.evidence,
      }),
    );
  }
  return issues;
}

function sequenceAnomaly(input: CaseRuleInput): CaseReviewIssue[] {
  const copy = CASE_REVIEW_COPY.issues['sequence-anomaly'];
  const issues: CaseReviewIssue[] = [];
  for (const dependency of input.dependencies) {
    const document = input.documents.find((item) => item.id === dependency.documentId);
    const reference = input.documents.find((item) => item.id === dependency.reliesOnDocumentId);
    const documentDate = input.documentDates.find(
      (item) => item.documentId === dependency.documentId,
    );
    const referenceDate = input.documentDates.find(
      (item) => item.documentId === dependency.reliesOnDocumentId,
    );
    if (
      document === undefined ||
      reference === undefined ||
      documentDate === undefined ||
      referenceDate === undefined
    ) {
      continue;
    }
    if (documentDate.date >= referenceDate.date) continue;
    issues.push(
      issueWithSource({
        id: `issue-sequence-anomaly-${issues.length + 1}`,
        ruleId: 'sequence-anomaly',
        titleEn: copy.titleEn,
        titleEs: copy.titleEs,
        explanationEn: fillTemplate(copy.explanationEn, {
          documentTitle: document.titleEn,
          documentDate: documentDate.date,
          referenceTitle: reference.titleEn,
          referenceDate: referenceDate.date,
        }),
        explanationEs: fillTemplate(copy.explanationEs, {
          documentTitle: document.titleEs,
          documentDate: documentDate.date,
          referenceTitle: reference.titleEs,
          referenceDate: referenceDate.date,
        }),
        evidence: [evidence(documentDate), evidence(referenceDate)],
      }),
    );
  }
  return issues;
}

/** Pure rule evaluation; the order is stable so previews stay deterministic. */
export function evaluateIssues(input: CaseRuleInput): CaseReviewIssue[] {
  return [
    ...dateConflict(input),
    ...caseNumberMismatch(input),
    ...duplicateDocuments(input),
    ...missingRecords(input),
    ...sequenceAnomaly(input),
  ];
}

function firstLine(documentId: string, prefix: string): string {
  return firstMatchingLine(documentId, [prefix]);
}

function firstMatchingLine(documentId: string, prefixes: readonly string[]): string {
  const document = packDocumentById(documentId);
  if (document === null) throw new Error(`case-review-pack-document-missing:${documentId}`);
  for (const page of document.pages) {
    const found = page.find((line) => prefixes.some((prefix) => line.startsWith(prefix)));
    if (found !== undefined) return found;
  }
  throw new Error(`case-review-pack-line-missing:${documentId}:${prefixes.join('|')}`);
}

function pageOfLine(documentId: string, line: string): number {
  const document = packDocumentById(documentId);
  if (document === null) throw new Error(`case-review-pack-document-missing:${documentId}`);
  const index = document.pages.findIndex((page) => page.includes(line));
  if (index < 0) throw new Error(`case-review-pack-page-missing:${documentId}`);
  return index + 1;
}

function ruleDocument(documentId: string): RuleDocument {
  const document = packDocumentById(documentId);
  if (document === null) throw new Error(`case-review-pack-document-missing:${documentId}`);
  const keyFields: Record<string, string> = {};
  for (const page of document.pages) {
    for (const line of page) {
      if (line.startsWith('Case Number: ')) keyFields['caseNumber'] = line.slice(13);
      if (line.startsWith('Case Reference: ')) keyFields['caseReference'] = line.slice(16);
      if (line.startsWith('Court: ')) keyFields['court'] = line.slice(7);
      if (line.startsWith('Hearing Date: ')) keyFields['hearingDate'] = line.slice(14);
    }
  }
  const number = firstMatchingLine(documentId, ['Case Number: ', 'Case Reference: ']);
  return {
    id: document.id,
    kind: document.kind,
    sha256: document.sha256,
    keyFields,
    evidence: [
      {
        documentId,
        page: pageOfLine(documentId, number),
        excerpt: number,
      },
    ],
    titleEn: document.titleEn,
    titleEs: document.titleEs,
  };
}

function statement(documentId: string, prefix: string): {
  documentId: string;
  page: number;
  excerpt: string;
} {
  const excerpt = firstLine(documentId, prefix);
  return { documentId, page: pageOfLine(documentId, excerpt), excerpt };
}

/**
 * The reviewed rule facts for the shipped pack. These are deliberately
 * separate from the event index: dates are compared only within the same role
 * (an initial hearing date is not compared with a continuance's new date).
 */
export const CASE_REVIEW_RULE_INPUT: CaseRuleInput = Object.freeze({
  caseNumber: CASE_REVIEW_PACK.caseNumber,
  documents: Object.freeze(
    CASE_REVIEW_PACK_DOCUMENTS.map((document) => ruleDocument(document.id)),
  ),
  hearingDates: Object.freeze([
    {
      ...statement('notice-of-hearing', 'Hearing Date: '),
      date: '2027-03-12',
    },
    {
      ...statement('order-setting-hearing', 'Hearing Date: '),
      date: '2027-04-02',
    },
  ]),
  caseNumbers: Object.freeze(
    CASE_REVIEW_PACK_DOCUMENTS.map((document) => {
      const line = firstLine(
        document.id,
        document.id === 'employment-adverse-action-letter'
          ? 'Case Reference: '
          : 'Case Number: ',
      );
      return {
        documentId: document.id,
        page: pageOfLine(document.id, line),
        excerpt: line,
        value: line.slice(line.indexOf(':') + 2),
      };
    }),
  ),
  documentDates: Object.freeze([
    { ...statement('charging-summary', 'Filed: '), date: '2027-01-08' },
    { ...statement('order-setting-hearing', 'Order Date: '), date: '2027-01-05' },
  ]),
  dependencies: Object.freeze([
    Object.freeze({
      documentId: 'order-setting-hearing',
      reliesOnDocumentId: 'charging-summary',
    }),
  ]),
  expectedRecords: Object.freeze([
    Object.freeze({
      kind: 'proof-of-service',
      labelEn: CASE_REVIEW_COPY.documents['proof-of-service'].titleEn,
      labelEs: CASE_REVIEW_COPY.documents['proof-of-service'].titleEs,
      evidence: Object.freeze([
        {
          documentId: 'charging-summary',
          page: pageOfLine(
            'charging-summary',
            'Proof of service: not included in this fictional packet.',
          ),
          excerpt: 'Proof of service: not included in this fictional packet.',
        },
      ]),
    }),
    Object.freeze({
      kind: 'disposition-order',
      labelEn: CASE_REVIEW_COPY.documents['disposition-order'].titleEn,
      labelEs: CASE_REVIEW_COPY.documents['disposition-order'].titleEs,
      evidence: Object.freeze([
        {
          documentId: 'charging-summary',
          page: pageOfLine(
            'charging-summary',
            'Disposition order: none in this fictional packet.',
          ),
          excerpt: 'Disposition order: none in this fictional packet.',
        },
      ]),
    }),
  ]),
});
