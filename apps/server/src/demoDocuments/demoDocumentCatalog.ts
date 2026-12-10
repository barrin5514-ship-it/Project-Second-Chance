import { createHash } from 'node:crypto';
import { CASE_REVIEW_PACK_SHA256S } from '../caseReview/pack';
import { buildDemoPdf, type DemoPdfPage } from './demoDocumentPdf';

/**
 * Fixed, server-generated demonstration catalog. Every document is fictional,
 * is never uploaded by a person, and repeats a fictional-notice line on every
 * page. The SHA-256 of each exact PDF byte sequence is the fail-closed
 * extraction allow-list: a document whose stored plaintext hash is not in this
 * set is not eligible for extraction, even when it is a normal private upload.
 */
export type DemoDocumentKind = 'employment-notice' | 'court-notice' | 'appointment-notice';

export interface DemoDocument {
  readonly id: string;
  readonly kind: DemoDocumentKind;
  readonly titleEn: string;
  readonly titleEs: string;
  readonly summaryEn: string;
  readonly summaryEs: string;
  /** Safe download name for the stored private document. */
  readonly originalName: string;
  /** Deterministic server-generated PDF bytes (fictional content only). */
  readonly bytes: Buffer;
  /** Lower-case SHA-256 of the exact plaintext bytes; the extraction gate key. */
  readonly sha256: string;
}

export interface DemoDocumentMetadata {
  readonly id: string;
  readonly kind: DemoDocumentKind;
  readonly titleEn: string;
  readonly titleEs: string;
  readonly summaryEn: string;
  readonly summaryEs: string;
}

const FICTIONAL_BANNER = 'FICTIONAL DEMONSTRATION DOCUMENT - NOT A REAL LEGAL RECORD';
const FICTIONAL_FOOTER = 'FICTIONAL - generated for demonstration only. Not a real notice or record.';

function page(lines: readonly string[]): DemoPdfPage {
  return [FICTIONAL_BANNER, ...lines, '', FICTIONAL_FOOTER];
}

interface DemoDocumentDefinition {
  readonly id: string;
  readonly kind: DemoDocumentKind;
  readonly titleEn: string;
  readonly titleEs: string;
  readonly summaryEn: string;
  readonly summaryEs: string;
  readonly originalName: string;
  readonly pages: readonly DemoPdfPage[];
}

const DEFINITIONS: readonly DemoDocumentDefinition[] = Object.freeze([
  Object.freeze({
    id: 'demo-pre-adverse-notice',
    kind: 'employment-notice',
    titleEn: 'Employment Pre-Adverse-Action Notice (Fictional)',
    titleEs: 'Aviso previo a una acción adversa laboral (ficticio)',
    summaryEn:
      'A fictional pre-adverse-action notice from a made-up employer. It has a made-up reference number and notice date to practise checking.',
    summaryEs:
      'Un aviso ficticio, previo a una acción adversa, de un empleador inventado. Contiene un número de referencia y una fecha de aviso ficticios para practicar la revisión.',
    originalName: 'demo-pre-adverse-notice.pdf',
    pages: Object.freeze([
      page([
        'PRE-ADVERSE ACTION NOTICE',
        'Fictional Employment Notice',
        'Document Type: Investigative Consumer Report',
        'Employer: Northstar Fictional Logistics, Inc.',
        'Reference Number: FICT-2026-0417',
        'Notice Date: June 1, 2026',
        '',
        'This page is a synthetic example used to demonstrate document review.',
        'It is not a real employment record, decision, notice or deadline.',
        'No person, employer, agency or court named here is real.',
      ]),
    ]),
  }),
  Object.freeze({
    id: 'demo-court-hearing-notice',
    kind: 'court-notice',
    titleEn: 'Court Hearing Notice (Fictional)',
    titleEs: 'Aviso de audiencia judicial (ficticio)',
    summaryEn:
      'A fictional court hearing notice from a made-up court. It has a made-up case number and hearing date to practise checking.',
    summaryEs:
      'Un aviso ficticio de audiencia judicial de un tribunal inventado. Contiene un número de caso y una fecha de audiencia ficticios para practicar la revisión.',
    originalName: 'demo-court-hearing-notice.pdf',
    pages: Object.freeze([
      page([
        'COURT HEARING NOTICE',
        'Fictional Court Example',
        'Court: Fulton County Fictional Superior Court',
        'Case Number: FICT-2027-0088',
        'Hearing Date: March 12, 2027',
        '',
        'This page is a synthetic example used to demonstrate document review.',
        'It is not a real court filing, hearing, deadline or legal record.',
        'The court, case number and date are invented for this demonstration.',
      ]),
    ]),
  }),
  Object.freeze({
    id: 'demo-reentry-appointment-notice',
    kind: 'appointment-notice',
    titleEn: 'Reentry Appointment Notice (Fictional)',
    titleEs: 'Aviso de cita de reintegración (ficticio)',
    summaryEn:
      'A fictional appointment notice from a made-up reentry office. It has a made-up reference number and appointment date to practise checking.',
    summaryEs:
      'Un aviso ficticio de cita de una oficina de reintegración inventada. Contiene un número de referencia y una fecha de cita ficticios para practicar la revisión.',
    originalName: 'demo-reentry-appointment-notice.pdf',
    pages: Object.freeze([
      page([
        'REENTRY APPOINTMENT NOTICE',
        'Fictional Support Office Example',
        'Issued by: Second Chance Fictional Reentry Office',
        'Reference Number: REENTRY-2026-0091',
        'Appointment Date: September 9, 2026',
        '',
        'This page is a synthetic example used to demonstrate document review.',
        'It is not a real appointment, benefits record, deadline or legal record.',
        'The office, reference number and date are invented for this demonstration.',
      ]),
    ]),
  }),
]);

function withBytes(definition: DemoDocumentDefinition): DemoDocument {
  const bytes = buildDemoPdf(definition.pages);
  return Object.freeze({
    id: definition.id,
    kind: definition.kind,
    titleEn: definition.titleEn,
    titleEs: definition.titleEs,
    summaryEn: definition.summaryEn,
    summaryEs: definition.summaryEs,
    originalName: definition.originalName,
    bytes,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  });
}

export const DEMO_DOCUMENTS: readonly DemoDocument[] = Object.freeze(
  DEFINITIONS.map((definition) => withBytes(definition)),
);

const BY_ID = new Map(DEMO_DOCUMENTS.map((document) => [document.id, document] as const));
// The reviewed Case Review pack is the only addition to the extraction
// allow-list. A person's own upload still fails closed unless its exact bytes
// match one of the server-generated fictional documents above or in the pack.
const CATALOG_HASHES = new Set<string>([
  ...DEMO_DOCUMENTS.map((document) => document.sha256),
  ...CASE_REVIEW_PACK_SHA256S,
]);

export function demoDocumentById(id: string): DemoDocument | null {
  return BY_ID.get(id) ?? null;
}

/** The extraction gate: only exact catalog plaintext hashes are eligible. */
export function isDemoDocumentSha256(sha256: string): boolean {
  return typeof sha256 === 'string' && CATALOG_HASHES.has(sha256);
}

export function demoDocumentMetadata(document: DemoDocument): DemoDocumentMetadata {
  return {
    id: document.id,
    kind: document.kind,
    titleEn: document.titleEn,
    titleEs: document.titleEs,
    summaryEn: document.summaryEn,
    summaryEs: document.summaryEs,
  };
}
