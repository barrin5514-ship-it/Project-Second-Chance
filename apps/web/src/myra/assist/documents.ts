/**
 * The document types Myra may open for the person on the Document assistance
 * page. Each maps onto a fictional sample-document kind the app already offers
 * (apps/server demo-document catalog). Nothing new is invented here:
 *
 *   court_hearing_notice -> kind 'court-notice'       "Court Hearing Notice (Fictional)"
 *   employment_notice    -> kind 'employment-notice'  "Employment Pre-Adverse-Action Notice (Fictional)"
 *   reentry_document     -> kind 'appointment-notice' "Reentry Appointment Notice (Fictional)"
 *
 * The labels repeat the catalog's own titles so the confirmation card names the
 * same sample the page does. The app has no other reentry document type.
 */
export type DocumentTypeId = 'court_hearing_notice' | 'employment_notice' | 'reentry_document';

export interface DocumentTypeSpec {
  readonly id: DocumentTypeId;
  /** The sample-document kind the page already uses. */
  readonly kind: 'court-notice' | 'employment-notice' | 'appointment-notice';
  /** The registered point-only control of the button that opens this sample. */
  readonly control: string;
  readonly label: { readonly en: string; readonly es: string };
}

const SPECS: readonly DocumentTypeSpec[] = [
  {
    id: 'court_hearing_notice',
    kind: 'court-notice',
    control: 'docs.type.court-notice',
    label: { en: 'Court Hearing Notice (Fictional)', es: 'Aviso de audiencia judicial (ficticio)' },
  },
  {
    id: 'employment_notice',
    kind: 'employment-notice',
    control: 'docs.type.employment-notice',
    label: {
      en: 'Employment Pre-Adverse-Action Notice (Fictional)',
      es: 'Aviso previo a una acción adversa laboral (ficticio)',
    },
  },
  {
    id: 'reentry_document',
    kind: 'appointment-notice',
    control: 'docs.type.appointment-notice',
    label: { en: 'Reentry Appointment Notice (Fictional)', es: 'Aviso de cita de reintegración (ficticio)' },
  },
];

const REGISTRY: Readonly<Record<string, DocumentTypeSpec>> = Object.freeze(
  Object.fromEntries(SPECS.map((spec) => [spec.id, Object.freeze(spec)])),
);

export const DOCUMENT_TYPE_IDS: readonly DocumentTypeId[] = Object.freeze(SPECS.map((spec) => spec.id));

export function lookupDocumentType(value: unknown): DocumentTypeSpec | undefined {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(REGISTRY, value) ? REGISTRY[value] : undefined;
}
