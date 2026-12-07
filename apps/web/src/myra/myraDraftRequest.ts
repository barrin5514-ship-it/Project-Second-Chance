/**
 * Recognises a request to draft, typed or said during a live conversation, in
 * English or Spanish. The app handles it because the persona's model was seen
 * not to call its drafting tool. Only the person's own words are ever offered
 * for the draft, and only after they press Confirm.
 */
const MAX_WORDS = 4000;

const LEAD = String.raw`^(?:(?:myra|okay|ok|hey|hi|so|well|please|bueno|hola|oye|por favor)[,.!\s]+)*`;
// The ways of asking that may come before the verb. A negation matches none of them.
const ASK = String.raw`(?:(?:can|could|would|will) you |i (?:want|need|would like) (?:you )?to |i'd like (?:you )?to |help me (?:to )?|let'?s |please |(?:puedes|puede|podrias|podria) |(?:quiero|necesito|me gustaria) (?:que )?|(?:ayudame|ayudeme|ayudarme) a |vamos a |por favor )*`;

const CREATE = new RegExp(
  LEAD +
    ASK +
    String.raw`(?:draft|write|prepare|compose|start|create|redacta|redactar|redacte|escribe|escribir|escriba|prepara|preparar|crea|crear|empieza|empezar)\s+(?:me )?(?:(?:a|an|the|my|una|un|la|el|mi) )?(?:short )?(?:response|reply|letter|message|draft|respuesta|carta|mensaje|borrador)\b`,
);
const ADD = new RegExp(
  LEAD +
    ASK +
    String.raw`(?:add|put|include|agrega|agregar|agregue|anade|anadir|pon|poner|incluye|incluir)\s+(?:this )?(?:to|in|into|a|en) (?:my|the|mi|el|la) (?:draft|response|reply|letter|borrador|respuesta|carta)\b`,
);
const MARKER = /\b(saying|that says|which says|to say|diciendo|que diga|que dice)\b/;

export function detectDraftRequest(text: string): { words: string | null } | null {
  const original = text.normalize('NFC').replace(/’/g, "'").replace(/^[¿¡\s]+/, '').trim();
  // Accents are removed for matching only; positions stay the same as in `original`.
  const plain = original.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const added = ADD.exec(plain);
  const command = added ?? CREATE.exec(plain);
  if (command === null) return null;
  let from = command[0].length;
  if (added === null) {
    const marker = MARKER.exec(plain.slice(from));
    if (marker === null) return { words: null };
    from += marker.index + marker[0].length;
  }
  const words = original
    .slice(from)
    .replace(/^[:,.\s]+/, '')
    .replace(/^(?:that|que)\s+/i, '')
    .trim();
  if (words.length > MAX_WORDS) return null;
  if (!/[\p{L}\p{N}]/u.test(words)) return { words: null };
  return { words: words.charAt(0).toUpperCase() + words.slice(1) };
}
