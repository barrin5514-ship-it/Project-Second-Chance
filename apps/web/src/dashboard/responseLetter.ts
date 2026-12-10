/**
 * Writes the response letter from the person's reviewed details and what they
 * told us: why they changed each value, and what they want to happen. It adds
 * no facts, claims or dates of its own, and no model or service is used.
 */
import type { Language } from '../i18n/languages';
import type { FieldView } from './extractionTypes';
import { JOURNEY_COPY } from './journeyCopy';

export type CorrectionReason = 'notice-wrong' | 'read-wrong';
export type DraftOutcome = 'correct-records' | 'send-copy' | 'more-time' | 'let-know';
export interface LetterChoices {
  readonly reasons: Readonly<Record<string, CorrectionReason | undefined>>;
  readonly outcome: DraftOutcome | undefined;
}

/** A value the person changed from what was found: it needs their reason. */
export function needsReason(field: FieldView): boolean {
  return field.state === 'corrected' && field.originalValue !== null && field.originalValue !== field.correctedValue;
}

const LETTER = {
  en: {
    subjectWrong: 'Subject: Request to correct inaccurate information',
    subject: 'Subject: About the notice I received',
    salutation: 'Dear Sir or Madam,',
    opening: 'I am writing regarding the notice I received.',
    found: (n: number) =>
      `After reviewing it, I identified ${n === 1 ? 'an inaccuracy' : `${n} inaccuracies`} that I would like to bring to your attention.`,
    original: 'Originally listed',
    corrected: 'Corrected information',
    asListed: 'These details are as listed in the notice:',
    added: 'I am also providing:',
    outcome: {
      'correct-records': (n: number) =>
        n === 0
          ? 'I respectfully request that you confirm in writing the information you hold about me.'
          : `I respectfully request that you review ${n === 1 ? 'this discrepancy' : 'these discrepancies'}, update your records accordingly, and send me written confirmation once the ${n === 1 ? 'correction has' : 'corrections have'} been made.`,
      'send-copy': (n: number) =>
        `Please send me a copy of the information you relied on when preparing this notice.${n === 0 ? '' : ` Please also review the ${n === 1 ? 'discrepancy' : 'discrepancies'} above.`}`,
      'more-time': (n: number) =>
        `I respectfully request additional time to review this matter and respond${n === 0 ? '' : ` while the ${n === 1 ? 'discrepancy' : 'discrepancies'} above ${n === 1 ? 'is' : 'are'} reviewed`}.`,
      'let-know': (n: number) =>
        n === 0 ? '' : `I wanted you to be aware of ${n === 1 ? 'this discrepancy' : 'these discrepancies'}.`,
    },
    closing: 'Please let me know if any additional information or supporting documentation is required.',
    thanks: 'Thank you for your time and attention to this matter.',
    signOff: 'Sincerely,',
    name: '[Your name]',
  },
  es: {
    subjectWrong: 'Asunto: Solicitud para corregir información inexacta',
    subject: 'Asunto: Sobre el aviso que recibí',
    salutation: 'A quien corresponda:',
    opening: 'Le escribo en relación con el aviso que recibí.',
    found: (n: number) =>
      `Después de revisarlo, encontré ${n === 1 ? 'un error' : `${n} errores`} que deseo señalar a su atención.`,
    original: 'Como aparecía originalmente',
    corrected: 'Información correcta',
    asListed: 'Estos datos son tal como aparecen en el aviso:',
    added: 'También proporciono:',
    outcome: {
      'correct-records': (n: number) =>
        n === 0
          ? 'Solicito respetuosamente que me confirmen por escrito la información que tienen sobre mí.'
          : `Solicito respetuosamente que revisen ${n === 1 ? 'esta discrepancia' : 'estas discrepancias'}, actualicen sus registros y me envíen confirmación por escrito cuando ${n === 1 ? 'se haya hecho la corrección' : 'se hayan hecho las correcciones'}.`,
      'send-copy': (n: number) =>
        `Les pido que me envíen una copia de la información en la que se basaron para preparar este aviso.${n === 0 ? '' : ` Les pido también que revisen ${n === 1 ? 'la discrepancia anterior' : 'las discrepancias anteriores'}.`}`,
      'more-time': (n: number) =>
        `Solicito respetuosamente más tiempo para revisar este asunto y responder${n === 0 ? '' : ` mientras se ${n === 1 ? 'revisa la discrepancia anterior' : 'revisan las discrepancias anteriores'}`}.`,
      'let-know': (n: number) =>
        n === 0 ? '' : `Quería que tuvieran conocimiento de ${n === 1 ? 'esta discrepancia' : 'estas discrepancias'}.`,
    },
    closing: 'Quedo a su disposición si necesitan información o documentos adicionales.',
    thanks: 'Gracias por su tiempo y atención.',
    signOff: 'Atentamente,',
    name: '[Su nombre]',
  },
} as const;

/** Lines before which words added later belong, in either language. */
export const LETTER_CLOSINGS: readonly string[] = [
  LETTER.en.closing,
  LETTER.es.closing,
  LETTER.en.name,
  LETTER.es.name,
];

export function composeLetter(fields: readonly FieldView[], choices: LetterChoices, lang: Language): string | null {
  const { outcome } = choices;
  const reviewed = fields.filter((field) => field.state === 'confirmed' || field.state === 'corrected');
  if (reviewed.length === 0 || outcome === undefined) return null;
  if (reviewed.some((field) => needsReason(field) && choices.reasons[field.id] === undefined)) return null;

  const copy = LETTER[lang];
  const labels = JOURNEY_COPY[lang].fields;
  const valueOf = (field: FieldView) => (field.state === 'corrected' ? field.correctedValue : field.originalValue) ?? '';
  const wrong = reviewed.filter((field) => needsReason(field) && choices.reasons[field.id] === 'notice-wrong');
  const added = reviewed.filter((field) => field.state === 'corrected' && field.originalValue === null);
  const asListed = reviewed.filter((field) => !wrong.includes(field) && !added.includes(field));
  const list = (heading: string, items: readonly FieldView[]) =>
    items.length === 0 ? '' : [heading, ...items.map((field) => `- ${labels[field.key]}: ${valueOf(field)}`)].join('\n');

  return [
    wrong.length > 0 ? copy.subjectWrong : copy.subject,
    copy.salutation,
    wrong.length > 0 ? `${copy.opening} ${copy.found(wrong.length)}` : copy.opening,
    ...wrong.map(
      (field) =>
        `${labels[field.key]}\n- ${copy.original}: ${field.originalValue}\n- ${copy.corrected}: ${valueOf(field)}`,
    ),
    list(copy.asListed, asListed),
    list(copy.added, added),
    copy.outcome[outcome](wrong.length),
    copy.closing,
    copy.thanks,
    `${copy.signOff}\n${copy.name}`,
  ]
    .filter((part) => part !== '')
    .join('\n\n');
}
