/**
 * What a person may write when correcting a timeline event. The server checks
 * the same things again (it is the authority); this keeps a mistake from being
 * sent at all and lets the screen say what to change. Lengths here must never
 * be longer than the server's.
 */
import type { CorrectionInput } from './types';

export type CorrectionProblem = 'too-long' | 'long-word' | 'unsafe-characters' | 'looks-like-id-number' | 'bad-date';

export interface CorrectionDraft {
  readonly date: string;
  readonly label: string;
  readonly note: string;
}

export type CorrectionCheck =
  | { readonly ok: true; readonly input: CorrectionInput }
  | {
      readonly ok: false;
      readonly problems: Partial<Record<'date' | 'label' | 'note' | 'form', CorrectionProblem | 'nothing-to-save'>>;
    };

export const LABEL_MAX = 120;
export const NOTE_MAX = 500;
/** One word longer than this cannot be printed whole in the report, so it is refused (the server agrees). */
export const WORD_MAX = 40;

/** Control characters, bidirectional controls and zero-width characters. */
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/;
/** A line break is fine in a note; every other control character is not. */
const HIDDEN_EXCEPT_NEWLINE = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u061c\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/;
/** Typographic dashes and quotes become plain ones (the server does the same); the report prints Latin-1 only. */
const DASHES = /[\u2010-\u2015\u2212]/g;
const SINGLE_QUOTES = /[\u2018\u2019\u201a\u201b]/g;
const DOUBLE_QUOTES = /[\u201c\u201d\u201e\u201f]/g;
const PRINTABLE = /^[\x20-\x7e\u00a0-\u00ff\n]*$/;
/** Soft hyphen is Latin-1 but invisible. */
const INVISIBLE_LATIN1 = /\u00ad/;
const plainText = (text: string): string =>
  text.replace(DASHES, '-').replace(SINGLE_QUOTES, "'").replace(DOUBLE_QUOTES, '"');
/** A separator is a space, hyphen, dot, slash or underscore, up to three in a row (the server uses the same). */
const SSN_LIKE = /(?<!\d)\d{3}[\s\-./_]{0,3}\d{2}[\s\-./_]{0,3}\d{4}(?!\d)/;
const CARD_LIKE = /(?<!\d)(?:\d[\s\-./_]{0,3}){13,19}(?!\d)/;

/** Every kind of space (including non-breaking) and line break is one space, as the server stores it. */
const oneSpaced = (text: string): string => text.replace(/\s+/g, ' ');

function problemWith(text: string, multiline: boolean, max: number): CorrectionProblem | null {
  if ((multiline ? HIDDEN_EXCEPT_NEWLINE : HIDDEN).test(text) || INVISIBLE_LATIN1.test(text)) return 'unsafe-characters';
  if (!PRINTABLE.test(plainText(text))) return 'unsafe-characters';
  if (text.length > max) return 'too-long';
  if (SSN_LIKE.test(oneSpaced(text)) || CARD_LIKE.test(oneSpaced(text))) return 'looks-like-id-number';
  if (oneSpaced(text).split(' ').some((word) => word.length > WORD_MAX)) return 'long-word';
  return null;
}

function realDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match === null) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < 1900 || year > 2100) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function checkCorrection(draft: CorrectionDraft): CorrectionCheck {
  const date = draft.date.trim();
  // Checked as typed (so a stray control character is still seen), saved with one canonical spacing.
  const labelTyped = plainText(draft.label).trim();
  const noteTyped = plainText(draft.note).replace(/\r\n?/g, '\n').trim();
  const label = oneSpaced(labelTyped);
  const note = oneSpaced(noteTyped);
  const problems: Extract<CorrectionCheck, { ok: false }>['problems'] = {};

  if (date !== '' && !realDate(date)) problems.date = 'bad-date';
  const labelProblem = labelTyped === '' ? null : problemWith(labelTyped, false, LABEL_MAX);
  if (labelProblem !== null) problems.label = labelProblem;
  const noteProblem = noteTyped === '' ? null : problemWith(noteTyped, true, NOTE_MAX);
  if (noteProblem !== null) problems.note = noteProblem;

  if (Object.keys(problems).length > 0) return { ok: false, problems };
  if (date === '' && label === '' && note === '') return { ok: false, problems: { form: 'nothing-to-save' } };
  return {
    ok: true,
    input: {
      ...(date === '' ? {} : { date }),
      ...(label === '' ? {} : { label }),
      ...(note === '' ? {} : { note }),
    },
  };
}
