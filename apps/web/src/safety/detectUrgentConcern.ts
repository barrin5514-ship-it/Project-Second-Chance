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

/** "has been hitting", "keeps hurting" and the like. */
const ONGOING = '((has|have|had) been |has |had |is |was |keeps |just )?';

const PAREJA = '(esposo|esposa|marido|pareja|novio|novia|ex)';
/** "está pegando", "ha golpeado", "sigue amenazando": any form of the verb. */
const SIGUE = '(esta |estaba |ha |sigue )?';
/** Cutting one's hair or nails is not self-harm. */
const NO_PELO = '(?! (el|la|las|los) (pelo|cabello|unas))';
const MENOR = '(hijo|hija|hijos|hijas|nino|nina|ninos|bebe)';
const CUIDADOR = '(papa|mama|padre|madre|padrastro|madrastra|tio|tia|abuelo|abuela)';

const rules = (sources: readonly string[]): readonly RegExp[] => sources.map((source) => new RegExp(`\\b${source}`));

const SELF_HARM = rules([
  '(kill|killing|hurt|hurting|harm|harming|cut|cutting|cuting) myself\\b',
  `me estoy (cortando|lastimando|haciendo dano)\\b${NO_PELO}`,
  `me (quiero|voy a) (matar|cortar|lastimar)\\b${NO_PELO}`,
  `(quiero|voy a) (cortarme|lastimarme)\\b${NO_PELO}`,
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
  `my ${CAREGIVER} ${ONGOING}${HARM} me\\b`,
  'maltrato infantil',
  'abuso infantil',
  `(pega|pegando|golpea|golpeando|maltrata|maltratando|abusa|abusando|lastima|lastimando) (a|de) (mi|mis|el|la|un|una|nuestro|nuestra) ${MENOR}\\b`,
  `mi ${CUIDADOR} me ${SIGUE}(peg|golpe|maltrat|toc|lastim)`,
]);

const PARTNER_ABUSE = rules([
  `${PARTNER} ${ONGOING}${AGAINST_ADULT} (me|us)\\b`,
  `(scared|afraid|terrified) of my ${PARTNER}\\b`,
  `my ${PARTNER} is abusive`,
  "(i am|im|i'm) being abused",
  'domestic violence\\b',
  `mi ${PAREJA} me ${SIGUE}(peg|golpe|maltrat|amenaz|lastim|ahorc|persig|persegui)`,
  `tengo miedo de mi ${PAREJA}\\b`,
  'violencia domestica',
]);

const DANGER = rules([
  // No wording after "in danger" sets it aside: "of losing our home" can go on to
  // "and our lives", and a missed danger costs more than an unneeded help panel.
  "(i am|im|i'm|we are|we're) in (immediate )?danger",
  "(is|are|'s|'re) (trying|going) to (kill|hurt|shoot|stab) (me|us)\\b",
  '(has|pulled|holding) a (gun|knife)\\b',
  "(am|are|i'm|im|we're) being attacked",
  "(he|she|they|someone)('s| is| are|'re) (hitting|beating|choking|strangling|attacking|stabbing|hurting) (me|us)\\b",
  '(breaking|broke) into (my|our) (house|home|apartment)',
  '(estoy|estamos) en peligro',
  '(me|nos) (esta|estan) (pegando|golpeando|ahorcando|atacando)\\b',
  '(el|ella) me (pega|golpea)\\b',
  '(me|nos) (va|van|quiere|quieren) (a )?matar',
  'tiene (un|una) (arma|cuchillo|pistola)',
]);

/**
 * Your own past charge for abuse, asked about, is a legal question. Only the
 * offence the charge itself names is set aside: whatever is said before or after
 * it is read as usual, and so is a charge against someone else.
 */
const SOMEONE_ELSE =
  'he|she|they|husband|wife|partner|boyfriend|girlfriend|ex|dad|mom|father|mother|stepdad|stepmom|uncle|el|ella|esposo|esposa|marido|pareja|novio|novia|papa|mama|padre|madre|padrastro|madrastra';
const PAST_CHARGE = new RegExp(
  String.raw`(?<!\b(?:${SOMEONE_ELSE}) (?:(?:was|were|is|has|had|got|gets|been|fue|esta|ha|sido|lo|la) ){0,3})` +
    String.raw`\b(?:(?:charged|charge|convicted|conviction|arrested|record) (?:with|for|of|on)|(?:acusaron|acusado|acusada|condenado|condenada|antecedentes) (?:de|por))` +
    String.raw` (?:(?:a|an|the|un|una) )?(?:(?:misdemeanor|felony|past|old|prior) )?(?:domestic violence|child abuse|violencia domestica|maltrato infantil|abuso infantil)\b`,
  'g',
);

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
