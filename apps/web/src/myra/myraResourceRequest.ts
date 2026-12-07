/**
 * Recognises a request for help from people or official pages, in English or
 * Spanish. The answer is a list of checked links shown on screen; nothing is
 * contacted and nothing is decided about eligibility.
 */
export type ResourceTopic = 'legal-help' | 'records' | 'court';

const CANNOT_AFFORD = /\b(?:can't|cannot) afford (?:a |an )?(?:lawyer|attorney)\b|\bno puedo pagar (?:a )?(?:un |una )?abogad/;
const NOT_WANTED = /\b(?:don't|do not|not|no)\b[^.?!]{0,20}\b(?:need|want|necesito|quiero|busco)\b/;
const ASKING =
  /\b(?:need|want|find|get|recommend|looking for|where|who|how do|how can|is there|show me|necesito|quiero|busco|donde|quien|como|recomiend\w*|consigo|muestr\w*)\b/;

const TOPICS: readonly (readonly [ResourceTopic, RegExp])[] = [
  [
    'court',
    /\bofficial court\b|\bcourt (?:website|websites|site|sites|help|self-help)\b|\bsitios?(?: web)? oficiales? (?:del|de la) (?:tribunal|corte)\b|\bayuda (?:del|de la) (?:tribunal|corte)\b/,
  ],
  [
    'records',
    /\bbackground (?:check|report)s?\b|\b(?:my|criminal) record\b|\bexpunge\w*\b|\bmis antecedentes\b|\bmi expediente\b/,
  ],
  ['legal-help', /\blawyers?\b|\battorneys?\b|\blegal (?:aid|help)\b|\babogad\w*|\b(?:ayuda|asistencia) legal\b/],
];

export function detectResourceRequest(text: string): ResourceTopic | null {
  const said = text.normalize('NFD').replace(/\p{M}/gu, '').replace(/’/g, "'").toLowerCase();
  if (CANNOT_AFFORD.test(said)) return 'legal-help';
  if (NOT_WANTED.test(said) || !ASKING.test(said)) return null;
  return TOPICS.find(([, subject]) => subject.test(said))?.[0] ?? null;
}
