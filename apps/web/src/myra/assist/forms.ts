/**
 * The fields Myra may fill in for the person, and the checks on the words she
 * proposes. A field is named only by one of the fixed ids below; the app
 * decides everything else (which element, which page). Myra never sends a
 * selector, and nothing she proposes is written until the person presses
 * Confirm on the card that shows the exact value.
 *
 * Out of scope on purpose: dates, deadlines and legal conclusions (the
 * stated-date and quoted-passage review fields), anything that identifies a
 * person beyond what the page itself asks for, passwords, and manual-entry
 * statements (they carry their own provenance and page numbers).
 */
import { MAX_CORRECTION_CHARS } from '../../dashboard/extractionTypes';
import type { LiveSection } from '../liveJourneyActions';

export type FieldId =
  | 'review.organization-name'
  | 'review.case-number'
  | 'review.court-name'
  | 'employment.draft-response';

export interface FieldSpec {
  readonly id: FieldId;
  /** A correction replaces the field's value in the open editor; a draft addition appends to the draft box. */
  readonly kind: 'correction' | 'draft-append';
  readonly pages: readonly LiveSection[];
  readonly label: { readonly en: string; readonly es: string };
  readonly maxLength: number;
  readonly multiline: boolean;
  /** Registered anchor ids the executor reads back (never sent by Myra). */
  readonly anchors: {
    /** The fieldset (review) that carries data-myra-state; absent for the draft. */
    readonly field?: string;
    /** The input or textarea whose value is read back. */
    readonly input: string;
    /** The Correct this / Enter it yourself button, for review fields. */
    readonly open?: string;
    /** A status element that carries the page's own save state. */
    readonly status?: string;
  };
  /** The existing review field key, for review fields. */
  readonly reviewKey?: 'organization-name' | 'case-number' | 'court-name';
}

const review = (
  key: 'organization-name' | 'case-number' | 'court-name',
  en: string,
  es: string,
): FieldSpec => ({
  id: `review.${key}` as FieldId,
  kind: 'correction',
  pages: ['document_review', 'employment_notice'],
  label: { en, es },
  maxLength: MAX_CORRECTION_CHARS,
  multiline: false,
  reviewKey: key,
  anchors: {
    field: `review.field.${key}`,
    input: `review.input.${key}`,
    open: `review.edit.${key}`,
  },
});

const SPECS: readonly FieldSpec[] = [
  review('organization-name', 'Organization name', 'Nombre de la organización'),
  review('case-number', 'Case or reference number', 'Número de caso o de referencia'),
  review('court-name', 'Court name', 'Nombre del tribunal'),
  {
    id: 'employment.draft-response',
    kind: 'draft-append',
    pages: ['employment_notice'],
    label: { en: 'Draft response', es: 'Borrador de respuesta' },
    maxLength: 4000,
    multiline: true,
    anchors: { input: 'employment.draft-text', status: 'employment.draft-status' },
  },
];

export const FIELD_REGISTRY: Readonly<Record<string, FieldSpec>> = Object.freeze(
  Object.fromEntries(SPECS.map((spec) => [spec.id, Object.freeze(spec)])),
);

export const FIELD_IDS: readonly FieldId[] = Object.freeze(SPECS.map((spec) => spec.id));

export function lookupField(value: unknown): FieldSpec | undefined {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(FIELD_REGISTRY, value)
    ? FIELD_REGISTRY[value]
    : undefined;
}

export type FieldCheck =
  | { readonly ok: true; readonly value: string }
  | { readonly ok: false; readonly reason: 'not_text' | 'empty' | 'too_long' | 'unsafe' };

// Control characters other than a tab, and text-direction overrides/isolates.
// eslint-disable-next-line no-control-regex
const CONTROLS = /[\u0000-\u0008\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/;
const SSN_LIKE = /\b\d{3}[- ]?\d{2}[- ]?\d{4}\b/;
const CARD_LIKE = /(?:\d[ -]?){13,19}/;
const SECRET_WORDS = /\b(?:password|passcode|passwd|pin)\b/i;

/**
 * Checks the words before they reach a card: text only, within the field's
 * limit, no passwords or card/ID-like numbers, no hidden characters. Fails
 * closed, so a plain nine-digit case number is also held back; the person
 * can type that one themselves.
 */
export function validateFieldText(spec: FieldSpec, text: unknown): FieldCheck {
  if (typeof text !== 'string') return { ok: false, reason: 'not_text' };
  const value = text.replace(/\r\n?/g, '\n').trim();
  if (value.length === 0) return { ok: false, reason: 'empty' };
  if (value.length > spec.maxLength) return { ok: false, reason: 'too_long' };
  if (CONTROLS.test(value)) return { ok: false, reason: 'unsafe' };
  if (!spec.multiline && /[\r\n]/.test(value)) return { ok: false, reason: 'unsafe' };
  if (SSN_LIKE.test(value) || CARD_LIKE.test(value) || SECRET_WORDS.test(value)) return { ok: false, reason: 'unsafe' };
  return { ok: true, value };
}
