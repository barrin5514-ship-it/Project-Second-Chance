/**
 * Recognises words that suggest someone may be unsafe right now, in English and
 * Spanish. It is a backstop: it will miss things, so urgent help is also on
 * every screen. It runs in the browser; nothing is sent anywhere.
 */
export type UrgentConcern = 'danger' | 'self-harm' | 'partner-abuse' | 'child-abuse';

const PARTNER = '(husband|wife|partner|boyfriend|girlfriend|ex|spouse)';
const CHILD = '(child|children|kid|kids|son|daughter|baby)';
const CAREGIVER = '(dad|father|mom|mother|stepdad|stepmom|stepfather|stepmother|parent|uncle|aunt|grandpa|grandma)';
const HARM = '(hit|hits|hitting|beat|beats|beating|chokes?|choked|choking|hurt|hurts|hurting|abuse|abuses|abused|abusing)';
const AGAINST_ADULT =
  '(hit|hits|hitting|beat|beats|beating|chokes?|choked|choking|hurt|hurts|hurting|threaten|threatens|threatened|threatening|abuses?|abused|abusing|stalks?|stalked|stalking)';

const PAREJA = '(esposo|esposa|marido|pareja|novio|novia|ex)';
const MENOR = '(hijo|hija|hijos|hijas|nino|nina|ninos|bebe)';
const CUIDADOR = '(papa|mama|padre|madre|padrastro|madrastra|tio|tia|abuelo|abuela)';

const rules = (sources: readonly string[]): readonly RegExp[] => sources.map((source) => new RegExp(`\\b${source}`));

const SELF_HARM = rules([
  '(kill|hurt|harm|cut)(ing)? myself\\b',
  'suicid',
  '(want|wanted|going|plan|planning) to (die|end (my life|it all))\\b',
  'end(ing)? my (own )?life\\b',
  "(do not|dont|don't) want to (live|be alive|be here anymore)\\b",
  'better off dead\\b',
  'self[- ]harm',
  '(me quiero|quiero) morir',
  'quitarme la vida',
  'matarme\\b',
  'hacerme dano',
  'no quiero vivir',
]);

const CHILD_ABUSE = rules([
  'child abuse\\b',
  `${HARM} (my|the|our|his|her|their|a) (little )?${CHILD}\\b`,
  `my ${CHILD} (is|was|has been) (being )?(abused|molested|beaten)`,
  `(molest|molests|molested|molesting) (me|(my|the|our|a) ${CHILD})\\b`,
  `my ${CAREGIVER} ${HARM} me\\b`,
  'maltrato infantil',
  'abuso infantil',
  `(pega|golpea|maltrata|abusa) (a|de) (mi|mis|el|la|un|una|nuestro|nuestra) ${MENOR}\\b`,
  `mi ${CUIDADOR} me (pega|golpea|maltrata|toca|lastima)`,
]);

const PARTNER_ABUSE = rules([
  `${PARTNER} (has |had |is |was |keeps |just )?${AGAINST_ADULT} (me|us)\\b`,
  `(scared|afraid|terrified) of my ${PARTNER}\\b`,
  `my ${PARTNER} is abusive`,
  "(i am|im|i'm) being abused",
  'domestic violence\\b',
  `mi ${PAREJA} me (pega|golpea|maltrata|amenaza|lastima|ahorca|persigue)`,
  `tengo miedo de mi ${PAREJA}\\b`,
  'violencia domestica',
]);

const DANGER = rules([
  "(i am|im|i'm|we are|we're) in (immediate )?danger",
  "(is|are|'s|'re) (trying|going) to (kill|hurt|shoot|stab) (me|us)\\b",
  '(has|pulled|holding) a (gun|knife)\\b',
  '(am|are) being attacked',
  '(breaking|broke) into (my|our) (house|home|apartment)',
  'estoy en peligro',
  '(me|nos) (va|van|quiere|quieren) (a )?matar',
  'tiene (un|una) (arma|cuchillo|pistola)',
]);

/** A past charge being asked about is a legal question, not a present danger. */
const PAST_CHARGE =
  /\b(charged|charge|convicted|conviction|arrested|record|acusaron|acusado|acusada|condenado|condenada|antecedentes)\b[^.?!]{0,40}\b(domestic violence|child abuse|violencia domestica|maltrato infantil|abuso infantil)/g;

const ORDER: readonly (readonly [UrgentConcern, readonly RegExp[]])[] = [
  ['self-harm', SELF_HARM],
  ['child-abuse', CHILD_ABUSE],
  ['partner-abuse', PARTNER_ABUSE],
  ['danger', DANGER],
];

export function detectUrgentConcern(words: string): UrgentConcern | null {
  // Accents are removed so "doméstica" and "domestica" match alike.
  const plain = words
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[‘’]/g, "'")
    .replace(PAST_CHARGE, ' ');
  for (const [concern, patterns] of ORDER) {
    if (patterns.some((pattern) => pattern.test(plain))) return concern;
  }
  return null;
}
