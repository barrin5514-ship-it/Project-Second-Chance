import { describe, expect, it } from 'vitest';
import { AUTHORITATIVE_LEGAL_SOURCES } from '../legal/authoritativeCorpus';
import { extractPdf } from '../private/extractionCore.mjs';
import { CASE_REVIEW_COPY, collectUserVisibleStrings } from './copy';
import { FORBIDDEN_CASE_LANGUAGE } from './forbiddenLanguage.testutil';
import { CASE_REVIEW_PACK_DOCUMENTS, packDocumentById } from './pack';
import {
  CASE_REVIEW_RULE_INPUT,
  RULE_SOURCES,
  evaluateIssues,
  type CaseRuleInput,
  type RuleDocument,
} from './rules';
import type { CaseReviewIssue, CaseReviewRuleId } from './types';

const FORBIDDEN = FORBIDDEN_CASE_LANGUAGE;

function cleanControl(): CaseRuleInput {
  const base = CASE_REVIEW_RULE_INPUT;
  const documents: RuleDocument[] = base.documents.filter(
    (document) => document.id !== 'notice-of-hearing-copy',
  );
  const controlDocument = (
    id: string,
    kind: RuleDocument['kind'],
    titleEn: string,
    titleEs: string,
  ): RuleDocument => ({
    id,
    kind,
    sha256: id.repeat(4).slice(0, 64).padEnd(64, '0'),
    keyFields: { caseNumber: base.caseNumber },
    evidence: [
      {
        documentId: id,
        page: 1,
        excerpt: `Fictional control ${kind} record.`,
      },
    ],
    titleEn,
    titleEs,
  });
  documents.push(
    controlDocument(
      'proof-of-service',
      'proof-of-service',
      'Proof of Service (Fictional)',
      'Prueba de notificación (ficticia)',
    ),
    controlDocument(
      'disposition-order',
      'disposition-order',
      'Disposition Order (Fictional)',
      'Orden de disposición (ficticia)',
    ),
  );
  return {
    caseNumber: base.caseNumber,
    documents,
    hearingDates: base.hearingDates.map((statement) => ({ ...statement, date: '2027-03-12' })),
    caseNumbers: base.caseNumbers.filter(
      (statement) => statement.documentId !== 'continuance-order',
    ),
    documentDates: [
      { ...base.documentDates[0]!, date: '2027-01-08' },
      { ...base.documentDates[1]!, date: '2027-01-10' },
    ],
    dependencies: base.dependencies,
    expectedRecords: base.expectedRecords,
  };
}

function ruleIds(issues: readonly CaseReviewIssue[]): Record<CaseReviewRuleId, CaseReviewIssue[]> {
  const out: Record<CaseReviewRuleId, CaseReviewIssue[]> = {
    'date-conflict': [],
    'case-number-mismatch': [],
    'duplicate-document': [],
    'missing-record': [],
    'sequence-anomaly': [],
  };
  for (const issue of issues) out[issue.ruleId].push(issue);
  return out;
}

describe('deterministic Case Review rules', () => {
  it('finds every planted defect with exactly its rule and nothing else', () => {
    const issues = evaluateIssues(CASE_REVIEW_RULE_INPUT);
    const grouped = ruleIds(issues);
    expect(issues).toHaveLength(6);
    expect(grouped['date-conflict']).toHaveLength(1);
    expect(grouped['case-number-mismatch']).toHaveLength(1);
    expect(grouped['duplicate-document']).toHaveLength(1);
    expect(grouped['missing-record']).toHaveLength(2);
    expect(grouped['sequence-anomaly']).toHaveLength(1);

    const dateConflict = grouped['date-conflict'][0]!;
    expect(dateConflict.evidence.map((item) => item.documentId).sort()).toEqual([
      'notice-of-hearing',
      'order-setting-hearing',
    ]);
    expect(dateConflict.explanationEn).toContain('2027-03-12');
    expect(dateConflict.explanationEn).toContain('2027-04-02');

    const mismatch = grouped['case-number-mismatch'][0]!;
    expect(mismatch.evidence).toEqual([
      expect.objectContaining({ documentId: 'continuance-order' }),
    ]);
    expect(mismatch.explanationEn).toContain('FICT-CR-2027-0142');
    expect(mismatch.explanationEn).toContain('FICT-CR-2027-0412');

    const duplicate = grouped['duplicate-document'][0]!;
    expect(duplicate.evidence.map((item) => item.documentId).sort()).toEqual([
      'notice-of-hearing',
      'notice-of-hearing-copy',
    ]);

    const missingKinds = grouped['missing-record'].map((issue) => issue.id).sort();
    expect(missingKinds).toEqual([
      'issue-missing-record-disposition-order',
      'issue-missing-record-proof-of-service',
    ]);

    const sequence = grouped['sequence-anomaly'][0]!;
    expect(sequence.evidence.map((item) => item.documentId).sort()).toEqual([
      'charging-summary',
      'order-setting-hearing',
    ]);
    expect(sequence.explanationEn).toContain('2027-01-05');
    expect(sequence.explanationEn).toContain('2027-01-08');

    for (const issue of issues) {
      expect(issue.severity).toBe('review');
      expect(issue.titleEn.length).toBeGreaterThan(0);
      expect(issue.titleEs.length).toBeGreaterThan(0);
      expect(issue.explanationEn.length).toBeGreaterThan(0);
      expect(issue.explanationEs.length).toBeGreaterThan(0);
    }
  });

  it('reports no concern on a clean control case and never matches on hash alone', () => {
    expect(evaluateIssues(cleanControl())).toEqual([]);

    const control = cleanControl();
    const first = control.documents[0]!;
    const sameBytesDifferentKey: RuleDocument = {
      ...first,
      id: 'different-key-fields',
      keyFields: { caseNumber: 'FICT-CR-2027-9999' },
      evidence: [
        { documentId: 'different-key-fields', page: 1, excerpt: 'A different fictional record.' },
      ],
    };
    const withLookalike: CaseRuleInput = {
      ...control,
      documents: [...control.documents, sameBytesDifferentKey],
    };
    expect(evaluateIssues(withLookalike)).toEqual([]);
  });

  it('still finds a genuine duplicate pair beside a same-byte document with different key fields', () => {
    const control = cleanControl();
    const first = control.documents[0]!;
    const exactCopy: RuleDocument = {
      ...first,
      id: 'exact-copy',
      evidence: [
        { documentId: 'exact-copy', page: 1, excerpt: first.evidence[0]!.excerpt },
      ],
    };
    const differentKeyFields: RuleDocument = {
      ...first,
      id: 'different-key-fields',
      keyFields: { caseNumber: 'FICT-CR-2027-9999' },
      evidence: [
        {
          documentId: 'different-key-fields',
          page: 1,
          excerpt: 'A different fictional record.',
        },
      ],
    };
    const issues = evaluateIssues({
      ...control,
      documents: [...control.documents, exactCopy, differentKeyFields],
    });
    const duplicates = issues.filter((issue) => issue.ruleId === 'duplicate-document');
    expect(duplicates).toHaveLength(1);
    expect(duplicates[0]!.evidence.map((item) => item.documentId).sort()).toEqual(
      [first.id, 'exact-copy'].sort(),
    );
  });

  it('never emits an issue without page evidence that appears verbatim in the pack PDF', async () => {
    const issues = evaluateIssues(CASE_REVIEW_RULE_INPUT);
    expect(issues.length).toBeGreaterThan(0);
    for (const issue of issues) {
      expect(issue.evidence.length).toBeGreaterThan(0);
      for (const item of issue.evidence) {
        const document = packDocumentById(item.documentId);
        expect(document, issue.id).not.toBeNull();
        expect(document!.pages[item.page - 1]).toContain(item.excerpt);
        const outcome = await extractPdf(new Uint8Array(document!.bytes));
        expect(outcome.status).toBe('ready');
        if (outcome.status !== 'ready') throw new Error('expected ready pack document');
        expect(outcome.pages[item.page - 1]!.text).toContain(item.excerpt);
      }
    }
  });

  it('only cites ids that exist in the authoritative catalog and states when no source applies', () => {
    const catalog = new Map(AUTHORITATIVE_LEGAL_SOURCES.map((source) => [source.sourceId, source]));
    expect(Object.keys(RULE_SOURCES).sort()).toEqual([
      'case-number-mismatch',
      'date-conflict',
      'duplicate-document',
      'missing-record',
      'sequence-anomaly',
    ]);
    for (const sourceIds of Object.values(RULE_SOURCES)) {
      for (const sourceId of sourceIds) expect(catalog.has(sourceId)).toBe(true);
    }

    const issues = evaluateIssues(CASE_REVIEW_RULE_INPUT);
    for (const issue of issues) {
      for (const citation of issue.citations) {
        const source = catalog.get(citation.sourceId);
        expect(source, issue.id).toBeDefined();
        expect(citation).toEqual({
          sourceId: source!.sourceId,
          authority: source!.authority,
          title: source!.title,
          officialUrl: source!.officialUrl,
          jurisdiction: source!.jurisdiction,
        });
      }
      expect(issue.citationStatus).toBe(
        issue.citations.length > 0 ? 'verified-source' : 'none-available',
      );
    }

    const duplicate = issues.find((issue) => issue.ruleId === 'duplicate-document')!;
    expect(duplicate.citations).toEqual([]);
    expect(duplicate.citationStatus).toBe('none-available');
    // The no-source sentence is added once, where the concern is shown, never inside the explanation (CR-13).
    for (const issue of issues) {
      expect(issue.explanationEn).not.toContain(CASE_REVIEW_COPY.noSourceEn);
      expect(issue.explanationEs).not.toContain(CASE_REVIEW_COPY.noSourceEs);
    }
  });

  it('gives every concern an opaque id that carries no value from a document (CR-12)', () => {
    const input = CASE_REVIEW_RULE_INPUT;
    const issues = evaluateIssues(input);
    expect(issues.length).toBeGreaterThan(3);
    const fromDocuments = [
      input.caseNumber,
      ...input.caseNumbers.map((statement) => statement.value),
      ...input.documents.flatMap((document) => [document.id, document.sha256.slice(0, 12), document.sha256]),
      ...input.dependencies.flatMap((dependency) => [dependency.documentId, dependency.reliesOnDocumentId]),
    ];
    for (const issue of issues) {
      expect(issue.id, issue.id).toMatch(/^issue-[a-z]+(?:-[a-z]+)*(?:-\d+)?$/);
      for (const value of fromDocuments) expect(issue.id, `${issue.id} contains ${value}`).not.toContain(value);
    }
    expect(new Set(issues.map((issue) => issue.id)).size).toBe(issues.length);
    // Stable: the same input always gives the same ids.
    expect(evaluateIssues(input).map((issue) => issue.id)).toEqual(issues.map((issue) => issue.id));
  });

  it('contains no forbidden outcome or status language in any en/es string or pack PDF text', async () => {
    for (const value of collectUserVisibleStrings(CASE_REVIEW_COPY)) {
      expect(value).not.toMatch(FORBIDDEN);
    }
    for (const document of CASE_REVIEW_PACK_DOCUMENTS) {
      for (const page of document.pages) {
        for (const line of page) expect(line).not.toMatch(FORBIDDEN);
      }
      const outcome = await extractPdf(new Uint8Array(document.bytes));
      expect(outcome.status).toBe('ready');
      if (outcome.status !== 'ready') throw new Error('expected ready pack document');
      for (const page of outcome.pages) expect(page.text).not.toMatch(FORBIDDEN);
    }
  });
});
