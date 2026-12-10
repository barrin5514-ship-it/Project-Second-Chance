import { createHash } from 'node:crypto';
import { buildDemoPdf, type DemoPdfPage } from '../demoDocuments/demoDocumentPdf';
import { CASE_REVIEW_COPY } from './copy';
import type { CaseReviewDocumentKind, CaseReviewEvent } from './types';

/**
 * The reviewed fictional Case Review pack. It is one invented case with seven
 * deterministic ASCII PDFs (the seventh is an exact copy of the first) and an
 * event index written next to the document text. Every excerpt in the index is
 * copied verbatim from the page it points at.
 */

export interface CasePackDocument {
  readonly id: string;
  readonly kind: CaseReviewDocumentKind;
  readonly titleEn: string;
  readonly titleEs: string;
  readonly originalName: string;
  readonly pages: readonly (readonly string[])[];
  readonly bytes: Buffer;
  readonly sha256: string;
}

export interface CasePackMetadata {
  readonly titleEn: string;
  readonly titleEs: string;
  readonly caseNumber: string;
  readonly courtNameEn: string;
  readonly courtNameEs: string;
  readonly partyEn: string;
  readonly partyEs: string;
  readonly documents: readonly {
    readonly id: string;
    readonly kind: CaseReviewDocumentKind;
    readonly titleEn: string;
    readonly titleEs: string;
    readonly pages: number;
  }[];
}

const FICTIONAL_BANNER = 'FICTIONAL DEMONSTRATION DOCUMENT - NOT A REAL LEGAL RECORD';
const FICTIONAL_FOOTER =
  'FICTIONAL - generated for demonstration only. Not a real notice or record.';

function page(lines: readonly string[]): DemoPdfPage {
  return [FICTIONAL_BANNER, ...lines, '', FICTIONAL_FOOTER];
}

interface PackDocumentDefinition {
  readonly id: string;
  readonly kind: CaseReviewDocumentKind;
  readonly copyKey: keyof typeof CASE_REVIEW_COPY.documents;
  readonly originalName: string;
  readonly pages: readonly DemoPdfPage[];
}

const DEFINITIONS: readonly PackDocumentDefinition[] = Object.freeze([
  Object.freeze({
    id: 'notice-of-hearing',
    kind: 'notice-of-hearing',
    copyKey: 'notice-of-hearing',
    originalName: 'case-review-notice-of-hearing.pdf',
    pages: Object.freeze([
      page([
        'NOTICE OF HEARING',
        'State v. Casey Ortiz (fictional)',
        'Court: Cedar County Fictional Superior Court',
        'Case Number: FICT-CR-2027-0412',
        'Hearing Date: March 12, 2027',
        'Location: Cedar County Fictional Courthouse, Room 4',
        '',
        'This page is a synthetic example used to demonstrate document review.',
        'It is not a real court filing, hearing, deadline or legal record.',
        'The court, case number, party and date are invented for this demonstration.',
      ]),
    ]),
  }),
  Object.freeze({
    id: 'charging-summary',
    kind: 'charging-summary',
    copyKey: 'charging-summary',
    originalName: 'case-review-charging-summary.pdf',
    pages: Object.freeze([
      page([
        'CHARGING SUMMARY',
        'State v. Casey Ortiz (fictional)',
        'Court: Cedar County Fictional Superior Court',
        'Case Number: FICT-CR-2027-0412',
        'Filed: January 8, 2027',
        '',
        'The State alleges a single fictional charge for demonstration purposes.',
        'This allegation is invented and is not a finding by any court.',
        'No person, court or agency named here is real.',
      ]),
      page([
        'CHARGING SUMMARY - CONTINUED',
        'Parties: State (fictional) v. Casey Ortiz (fictional)',
        'This page lists records that are deliberately absent from the fictional packet.',
        'Proof of service: not included in this fictional packet.',
        'Disposition order: none in this fictional packet.',
        '',
        'These notes are part of the synthetic example, not a real court record.',
      ]),
    ]),
  }),
  Object.freeze({
    id: 'order-setting-hearing',
    kind: 'order-setting-hearing',
    copyKey: 'order-setting-hearing',
    originalName: 'case-review-order-setting-hearing.pdf',
    pages: Object.freeze([
      page([
        'ORDER SETTING HEARING',
        'State v. Casey Ortiz (fictional)',
        'Court: Cedar County Fictional Superior Court',
        'Case Number: FICT-CR-2027-0412',
        'Order Date: January 5, 2027',
        'Hearing Date: April 2, 2027',
        '',
        'This fictional order was issued before the charging summary it relies on.',
        'The dates are deliberately different from the notice of hearing.',
        'It is not a real court order or deadline.',
      ]),
    ]),
  }),
  Object.freeze({
    id: 'probation-conditions-order',
    kind: 'probation-conditions-order',
    copyKey: 'probation-conditions-order',
    originalName: 'case-review-probation-conditions-order.pdf',
    pages: Object.freeze([
      page([
        'PROBATION CONDITIONS ORDER',
        'State v. Casey Ortiz (fictional)',
        'Court: Cedar County Fictional Superior Court',
        'Case Number: FICT-CR-2027-0412',
        'Order Date: February 20, 2027',
        '',
        'Condition 1: Report to the fictional supervision office as directed.',
        'These conditions are invented for demonstration only.',
      ]),
      page([
        'PROBATION CONDITIONS ORDER - CONTINUED',
        'Condition 2: Follow the fictional supervision rules described in this packet.',
        '',
        'This page is a synthetic example, not a real supervision order.',
        'The office and conditions named here are invented.',
      ]),
    ]),
  }),
  Object.freeze({
    id: 'employment-adverse-action-letter',
    kind: 'employment-adverse-action-letter',
    copyKey: 'employment-adverse-action-letter',
    originalName: 'case-review-employment-adverse-action-letter.pdf',
    pages: Object.freeze([
      page([
        'EMPLOYMENT ADVERSE-ACTION LETTER',
        'Fictional Employer: Northstar Fictional Logistics, Inc.',
        'Case Reference: FICT-CR-2027-0412',
        'Letter Date: March 1, 2027',
        '',
        'The fictional employer states that it took an employment action after a background check.',
        'This letter is not a real employment record or decision.',
        'The employer and the action described here are invented.',
      ]),
    ]),
  }),
  Object.freeze({
    id: 'continuance-order',
    kind: 'continuance-order',
    copyKey: 'continuance-order',
    originalName: 'case-review-continuance-order.pdf',
    pages: Object.freeze([
      page([
        'CONTINUANCE ORDER',
        'State v. Casey Ortiz (fictional)',
        'Court: Cedar County Fictional Superior Court',
        'Case Number: FICT-CR-2027-0142',
        'Order Date: March 20, 2027',
        'New Hearing Date: May 7, 2027',
        '',
        'This order is fictional. The case number on this copy differs from the charging summary.',
        'It is not a real court order, hearing or deadline.',
      ]),
    ]),
  }),
  Object.freeze({
    id: 'notice-of-hearing-copy',
    kind: 'notice-of-hearing-copy',
    copyKey: 'notice-of-hearing-copy',
    originalName: 'case-review-notice-of-hearing-second-copy.pdf',
    // Exact same bytes as the notice: the planted duplicate.
    pages: Object.freeze([
      page([
        'NOTICE OF HEARING',
        'State v. Casey Ortiz (fictional)',
        'Court: Cedar County Fictional Superior Court',
        'Case Number: FICT-CR-2027-0412',
        'Hearing Date: March 12, 2027',
        'Location: Cedar County Fictional Courthouse, Room 4',
        '',
        'This page is a synthetic example used to demonstrate document review.',
        'It is not a real court filing, hearing, deadline or legal record.',
        'The court, case number, party and date are invented for this demonstration.',
      ]),
    ]),
  }),
]);

function buildDocument(definition: PackDocumentDefinition): CasePackDocument {
  const bytes = buildDemoPdf(definition.pages);
  const copy = CASE_REVIEW_COPY.documents[definition.copyKey];
  return Object.freeze({
    id: definition.id,
    kind: definition.kind,
    titleEn: copy.titleEn,
    titleEs: copy.titleEs,
    originalName: definition.originalName,
    pages: definition.pages,
    bytes,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  });
}

export const CASE_REVIEW_PACK_DOCUMENTS: readonly CasePackDocument[] = Object.freeze(
  DEFINITIONS.map(buildDocument),
);

const event = (
  id: string,
  documentId: string,
  pageNumber: number,
  excerpt: string,
  date: string | null,
  kind: CaseReviewEvent['kind'],
  copyKey: keyof typeof CASE_REVIEW_COPY.events,
): CaseReviewEvent => {
  const labels = CASE_REVIEW_COPY.events[copyKey];
  return Object.freeze({
    id,
    documentId,
    page: pageNumber,
    excerpt,
    date,
    kind,
    labelEn: labels.labelEn,
    labelEs: labels.labelEs,
    plainEn: labels.plainEn,
    plainEs: labels.plainEs,
    source: 'case-index',
  });
};

export const CASE_REVIEW_EVENTS: readonly CaseReviewEvent[] = Object.freeze([
  event(
    'ev-notice-hearing-date',
    'notice-of-hearing',
    1,
    'Hearing Date: March 12, 2027',
    '2027-03-12',
    'court-finding',
    'ev-notice-hearing-date',
  ),
  event(
    'ev-notice-case-number',
    'notice-of-hearing',
    1,
    'Case Number: FICT-CR-2027-0412',
    null,
    'confirmed',
    'ev-notice-case-number',
  ),
  event(
    'ev-charge-filed',
    'charging-summary',
    1,
    'Filed: January 8, 2027',
    '2027-01-08',
    'confirmed',
    'ev-charge-filed',
  ),
  event(
    'ev-charge-allegation',
    'charging-summary',
    1,
    'The State alleges a single fictional charge for demonstration purposes.',
    null,
    'allegation',
    'ev-charge-allegation',
  ),
  event(
    'ev-order-issued',
    'order-setting-hearing',
    1,
    'Order Date: January 5, 2027',
    '2027-01-05',
    'court-finding',
    'ev-order-issued',
  ),
  event(
    'ev-order-hearing-date',
    'order-setting-hearing',
    1,
    'Hearing Date: April 2, 2027',
    '2027-04-02',
    'court-finding',
    'ev-order-hearing-date',
  ),
  event(
    'ev-probation-condition',
    'probation-conditions-order',
    1,
    'Condition 1: Report to the fictional supervision office as directed.',
    null,
    'court-finding',
    'ev-probation-condition',
  ),
  event(
    'ev-employment-date',
    'employment-adverse-action-letter',
    1,
    'Letter Date: March 1, 2027',
    '2027-03-01',
    'confirmed',
    'ev-employment-date',
  ),
  event(
    'ev-employment-action',
    'employment-adverse-action-letter',
    1,
    'The fictional employer states that it took an employment action after a background check.',
    null,
    'uncertain',
    'ev-employment-action',
  ),
  event(
    'ev-continuance-case-number',
    'continuance-order',
    1,
    'Case Number: FICT-CR-2027-0142',
    null,
    'court-finding',
    'ev-continuance-case-number',
  ),
  event(
    'ev-continuance-hearing-date',
    'continuance-order',
    1,
    'New Hearing Date: May 7, 2027',
    '2027-05-07',
    'court-finding',
    'ev-continuance-hearing-date',
  ),
  event(
    'ev-copy-hearing-date',
    'notice-of-hearing-copy',
    1,
    'Hearing Date: March 12, 2027',
    '2027-03-12',
    'confirmed',
    'ev-copy-hearing-date',
  ),
  event(
    'ev-missing-proof-of-service',
    'charging-summary',
    2,
    'Proof of service: not included in this fictional packet.',
    null,
    'uncertain',
    'ev-missing-proof-of-service',
  ),
  event(
    'ev-missing-disposition',
    'charging-summary',
    2,
    'Disposition order: none in this fictional packet.',
    null,
    'uncertain',
    'ev-missing-disposition',
  ),
]);

export const CASE_REVIEW_PACK: CasePackMetadata = Object.freeze({
  titleEn: CASE_REVIEW_COPY.pack.titleEn,
  titleEs: CASE_REVIEW_COPY.pack.titleEs,
  caseNumber: CASE_REVIEW_COPY.pack.caseNumber,
  courtNameEn: CASE_REVIEW_COPY.pack.courtNameEn,
  courtNameEs: CASE_REVIEW_COPY.pack.courtNameEs,
  partyEn: CASE_REVIEW_COPY.pack.partyEn,
  partyEs: CASE_REVIEW_COPY.pack.partyEs,
  documents: Object.freeze(
    CASE_REVIEW_PACK_DOCUMENTS.map((document) =>
      Object.freeze({
        id: document.id,
        kind: document.kind,
        titleEn: document.titleEn,
        titleEs: document.titleEs,
        pages: document.pages.length,
      }),
    ),
  ),
});

/** Unique hashes of the exact pack bytes; the extraction allow-list addition. */
export const CASE_REVIEW_PACK_SHA256S: readonly string[] = Object.freeze([
  ...new Set(CASE_REVIEW_PACK_DOCUMENTS.map((document) => document.sha256)),
]);

const BY_ID = new Map(CASE_REVIEW_PACK_DOCUMENTS.map((document) => [document.id, document] as const));

export function packDocumentById(id: string): CasePackDocument | null {
  return BY_ID.get(id) ?? null;
}
