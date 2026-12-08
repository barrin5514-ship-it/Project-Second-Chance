/**
 * Recognises a request for help from people or official pages, in English or
 * Spanish. The answer is a list of checked links shown on screen; nothing is
 * contacted and nothing is decided about eligibility.
 */
import type { ReferralTopic } from '../legal/topicReferrals';

export type ResourceTopic = 'legal-help' | 'records' | 'court' | ReferralTopic;

const CANNOT_AFFORD = /\b(?:can't|cannot) afford (?:a |an )?(?:lawyer|attorney)\b|\bno puedo pagar (?:a )?(?:un |una )?abogad/;
const NOT_WANTED = /\b(?:don't|do not|not|no)\b[^.?!]{0,20}\b(?:need|want|necesito|quiero|busco)\b/;
const ASKING =
  /\b(?:need|want|find|get|recommend|looking for|where|who|how do|how can|is there|show me|necesito|quiero|busco|donde|quien|como|recomiend\w*|consigo|muestr\w*)\b/;

/** Said about oneself, a problem is enough: "my wages are being garnished". */
const ABOUT_ME = /\b(?:i|i'm|im|my|me|we|our|yo|mi|mis|tengo|nos|estoy|recibi|creo|quiero|necesito)\b/;

/**
 * Words that look like a topic and are about something else: someone being held,
 * or a separation notice from work. Only the word "custody" is taken out, so
 * "immigration" still names its topic. "My children are in the custody of the
 * state" is left alone.
 */
const NOT_THESE = new RegExp(
  [
    // Held: "in police custody", "under custody"; not "in custody of the state".
    String.raw`(?<=\b(?:in|into|under) (?:the )?(?:police |ice |immigration |federal |jail |sheriff )?)custody\b(?! of\b)`,
    String.raw`(?<=\b(?:police|ice|immigration|federal|jail|sheriff) )custody\b`,
    String.raw`\bcustody(?= of (?:the )?(?:police|sheriff|immigration|ice|jail|marshals?|authorities)\b)`,
    String.raw`\bcustodia(?= (?:policial|(?:de|del) (?:la |las |los )?(?:policia|sheriff|inmigracion|ice|autoridades))\b)`,
    String.raw`(?<=\b(?:en|bajo) )custodia\b(?! (?:de|del|estatal)\b)`,
    String.raw`\bseparation notice\b`,
  ].join('|'),
  'g',
);

/** Who could be holding someone, and words that make "custody" a family matter. */
const AN_AUTHORITY =
  /\b(?:police|policia|policial|sheriff|marshals?|officers?|agentes?|immigration|inmigracion|ice|federal|authorities|autoridades|jail|prison|carcel|detention|detained|detencion|detenid[oa]s?)\b/;
const FAMILY =
  /\b(?:kids?|child(?:ren)?|son|daughter|baby|grand(?:son|daughter|child|children|kids?)|hij[oa]s?|nin[oa]s?|niet[oa]s?|bebe|visit\w*|parenting|(?:joint|full|sole|shared) custody|custody (?:agreement|case|order|hearing|papers|battle)|custodia compartida)\b/;

/** A home or eviction, including losing one. */
const HOUSING =
  /\bevict\w*|\bdispossessory\b|\bforeclos\w*|\blandlord\b|\b(?:lose|losing) (?:my|our|the) (?:home|house|apartment|housing)\b|\bdesalo\w*|\bdesahucio\b|\bcasero\b|\barrendador\b|\bperd(?:er|iendo|emos) (?:mi|nuestra|nuestro|la|el) (?:casa|hogar|vivienda|apartamento|departamento)\b/;

// Most specific first. Nothing here decides anything about the person's case.
const LEGAL_TOPICS: readonly (readonly [ReferralTopic, RegExp])[] = [
  [
    'juvenile',
    /\bjuvenile\b|\bmy (?:son|daughter|child|teen|teenager) (?:was|got|is) (?:arrested|charged)\b|\b(?:tribunal|corte) de menores\b|\bjuvenil\b|\bmi (?:hijo|hija) (?:fue arrestad|esta arrestad|fue acusad)/,
  ],
  [
    'protective-orders',
    /\b(?:protective|protection|restraining|no[- ]contact) order\b|\borden de (?:proteccion|restriccion|alejamiento)\b/,
  ],
  ['child-support', /\bchild[- ]support\b|\bmanutencion\b|\bpension alimenticia\b/],
  [
    'custody',
    /\bcustody\b|\bvisitation\b|\bparenting (?:time|plan)\b|\bsee my (?:kids?|children|son|daughter)\b|\bcustodia\b|\bregimen de visitas\b|\bver a mis hijos\b/,
  ],
  ['guardianship', /\bguardian(?:ship)?\b|\bconservator(?:ship)?\b|\btutela\b|\btutor legal\b|\bcuratela\b/],
  [
    'divorce',
    /\bdivorc\w*|\blegal separation\b|\bseparate from my (?:husband|wife|spouse)\b|\bseparacion legal\b|\bsepararme\b/,
  ],
  [
    'debt',
    /\bgarnish\w*|\bdebt collect\w*|\bcollections? agency\b|\bdebts?\b|\bembarg\w*|\bcobrador\w*|\bdeudas?\b/,
  ],
  ['disability', /\bdisabilit\w*|\bdisabled\b|\breasonable accommodation\b|\bdiscapacidad\b|\bincapacidad\b/],
  ['housing', HOUSING],
  [
    'court-papers',
    /\bsummons\b|\bserved\b[^.?!]{0,20}\bpapers\b|\bbeing sued\b|\bgot sued\b|\bsu(?:ed|ing) me\b|\blawsuit against me\b|\bcitacion judicial\b|\bme (?:demandaron|estan demandando)\b|\bemplazamiento\b/,
  ],
  [
    'criminal',
    /\bwarrant\b|\bprobation\b|\bparole\b|\blicen[cs]e\b[^.?!]{0,20}\bsuspended\b|\bsuspended licen[cs]e\b|\bcourt fines\b|\bfines and fees\b|\borden de arresto\b|\blibertad (?:condicional|vigilada)\b|\blicencia suspendida\b|\bmultas\b/,
  ],
  [
    'immigration',
    /\bimmigra\w*|\bdeport\w*|\bgreen card\b|\basylum\b|\binmigra\w*|\bdeportacion\b|\basilo\b|\bresidencia permanente\b/,
  ],
  [
    'other',
    /\bpublic benefits\b|\bfood stamps\b|\bmedicaid\b|\bsocial security\b|\belder abuse\b|\btrafficking\b|\btribal court\b|\bveterans?\b|\bmilitary\b|\blegal (?:question|problem|issue)\b|\bmy rights\b|\bbeneficios publicos\b|\bcupones\b|\bseguro social\b|\btrata de personas\b|\bveteranos?\b|\bproblema legal\b|\bmis derechos\b/,
  ],
];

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

const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/’/g, "'").toLowerCase();

/**
 * Whether urgent words are also about a home. Urgent help is never held back for
 * this; it only decides whether housing links are shown beside it.
 */
export const mentionsHome = (text: string): boolean => HOUSING.test(plain(text));

export function detectResourceRequest(text: string): ResourceTopic | null {
  const said = plain(text);
  let about = said.replace(NOT_THESE, ' ');
  // With an authority and nothing about family, "custody" means being held.
  if (AN_AUTHORITY.test(said) && !FAMILY.test(said)) about = about.replace(/\bcustod(?:y|ia)\b/g, ' ');
  const wanted = !NOT_WANTED.test(said) || CANNOT_AFFORD.test(said);
  if (wanted && (ASKING.test(said) || ABOUT_ME.test(said))) {
    const topic = LEGAL_TOPICS.find(([, subject]) => subject.test(about))?.[0];
    if (topic !== undefined) return topic;
  }
  if (CANNOT_AFFORD.test(said)) return 'legal-help';
  if (NOT_WANTED.test(said) || !ASKING.test(said)) return null;
  return TOPICS.find(([, subject]) => subject.test(said))?.[0] ?? null;
}
