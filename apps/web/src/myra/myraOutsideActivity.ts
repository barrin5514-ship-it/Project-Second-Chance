/**
 * Recognises, in English or Spanish, when the person says they have done
 * something outside the app: sent a reply, been to court, or spoken with legal
 * help. It only ever leads to a question the person must confirm. Anything
 * negated, planned, asked or merely prepared is left alone, and a miss costs
 * nothing: the step can still be ticked on the action plan.
 */
export type OutsideStep = 'send-reply' | 'attend-court' | 'qualified-help';

const STEPS: readonly OutsideStep[] = ['send-reply', 'attend-court', 'qualified-help'];

const END = String.raw`(?!\p{L})`;
const LEAD = String.raw`^(?:(?:myra|okay|ok|hey|hi|so|well|yes|yeah|bueno|hola|oye|pues|sí|si)[,.!\s]+)*`;
const I = String.raw`i(?: have|'ve)? (?:already |just |also |finally )?`;

const SAID: Record<OutsideStep, readonly string[]> = {
  'send-reply': [
    I + String.raw`(?:sent|mailed|emailed|e-mailed|posted|delivered|dropped off|handed in) (?:my|the|that|a) (?:\p{L}+ )?(?:reply|response|letter)`,
    // Without the accent, "envie" and "mande" can be commands, so "ya" is then required.
    String.raw`(?:yo )?(?:(?:ya )?(?:envié|mandé|entregué|he enviado|he mandado|he entregado)|ya (?:envie|mande|entregue)) (?:mi|la|una) (?:\p{L}+ )?(?:respuesta|carta)`,
  ],
  'attend-court': [
    I + String.raw`(?:went to|attended|been to|gone to|appeared (?:in|at)) (?:(?:my|the|a) )?(?:court date|court hearing|hearing|court)`,
    String.raw`(?:yo )?(?:ya )?(?:fui|asistí|he ido|he asistido) (?:a|al) (?:(?:la|el|mi|una|un) )?(?:cita (?:en|con) (?:(?:el|la) )?)?(?:corte|tribunal|juzgado|audiencia)`,
  ],
  'qualified-help': [
    I + String.raw`(?:(?:spoke|spoken|talked|met) (?:with|to)|contacted|called|emailed|visited) (?:(?:a|an|my|the) )?(?:lawyer|attorney|legal aid)`,
    String.raw`(?:yo )?(?:ya )?(?:me )?(?:hablé|llamé|contacté|comuniqué|reuní|he hablado|he llamado|he contactado|he comunicado|he reunido) (?:(?:con|a) )?(?:(?:un|una|mi|el|la) )?(?:abogado|abogada|ayuda legal|asistencia legal)`,
  ],
};

const ASKED: Record<OutsideStep, readonly RegExp[]> = {
  'send-reply': [
    /(?:have you|did you)\b[^?]*\b(?:sent|send|mailed|mail|emailed|email)\b[^?]*\b(?:reply|response|letter)\b/,
    /(?<!\p{L})(?:enviado|mandado|entregado|envió|mandó|entregó)(?!\p{L})[^?]*(?:respuesta|carta)/u,
  ],
  'attend-court': [
    /(?:have you|did you)\b[^?]*\b(?:been|gone|go|attend|attended|appear|appeared)\b[^?]*\b(?:court|hearing)\b/,
    /(?<!\p{L})(?:ha ido|ha asistido|fue|asistió)(?!\p{L})[^?]*(?:corte|tribunal|juzgado|audiencia)/u,
  ],
  'qualified-help': [
    /(?:have you|did you)\b[^?]*\b(?:spoken|speak|talked|talk|met|meet|contacted|contact|called|call|been in touch)\b[^?]*\b(?:lawyer|attorney|legal aid)\b/,
    /(?<!\p{L})(?:ha hablado|habló|ha llamado|llamó|ha contactado|contactó|se ha comunicado|se comunicó)(?!\p{L})[^?]*(?:abogad|ayuda legal|asistencia legal)/u,
  ],
};

const NEGATION = /(?<!\p{L})(?:not|never|no|nunca)(?!\p{L})|n't(?!\p{L})/u;
const YES = String.raw`(?:yes|yeah|yep|yup|sí|si|ya|claro|i have|i did|ya lo hice|lo hice)`;
const PLAIN_YES = new RegExp(String.raw`^${YES}(?:[,.!\s]+${YES})*[.!\s]*$`);

const plain = (text: string): string => text.normalize('NFC').replace(/’/g, "'").toLowerCase().trim().replace(/^¡\s*/, '');

export function detectOutsideStatement(text: string): OutsideStep | null {
  const said = plain(text);
  if (/[?¿]/.test(said) || NEGATION.test(said)) return null;
  return STEPS.find((step) => SAID[step].some((pattern) => new RegExp(LEAD + pattern + END, 'u').test(said))) ?? null;
}

/** The one step Myra asked about, or null when it is none or more than one. */
export function detectOutsideQuestion(text: string): OutsideStep | null {
  const questions = plain(text).match(/[^.!?¿]*\?/g) ?? [];
  const found = STEPS.filter((step) => questions.some((question) => ASKED[step].some((pattern) => pattern.test(question))));
  return found.length === 1 ? found[0]! : null;
}

export function isPlainYes(text: string): boolean {
  return PLAIN_YES.test(plain(text));
}
