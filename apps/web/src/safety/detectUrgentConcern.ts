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

const THREATEN_TO_HARM = '(threaten|threatens|threatened|threatening) to (kill|hurt|shoot|stab|beat) (me|us)\\b';
/** Being threatened with these is a legal matter, not a danger. */
const NOT_LEGAL_THREAT = '(?! with (eviction|foreclosure|a lawsuit|legal action))';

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

const ATTACKING = '(strangling|stabbing|shooting|attacking|suffocating|choking|beating|hitting)';
const SOMEONE_IS = "(he|she|they|someone)('s| is| are|'re) ";

const CHILD_ABUSE = rules([
  `${SOMEONE_IS}${ATTACKING} (my|our) (little )?${CHILD}\\b`,
  `${SOMEONE_IS}(trying|going) to (kill|hurt|shoot|stab|strangle) (my|our) (little )?${CHILD}\\b`,
  `(esta|estan) (estrangulando|ahorcando|apunalando|disparando|atacando|asfixiando|golpeando) a (mi|mis|nuestro|nuestra) ${MENOR}\\b`,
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
  `${PARTNER} ${ONGOING}${THREATEN_TO_HARM}`,
  `${PARTNER} (will|would|wants to|is gonna) (kill|shoot|stab|hurt) (me|us)\\b`,
  `being threatened by (my )?${PARTNER}\\b`,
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
  `${SOMEONE_IS}${ATTACKING} my (mom|mother|dad|father|sister|brother)\\b`,
  THREATEN_TO_HARM,
  "(he|she|they|someone)( will| would|'ll|'d| wants to| is gonna|'s gonna) (kill|shoot|stab|hurt) (me|us)\\b",
  `(he|she|they|someone)( is|'s| are|'re| has| has been| have been| keeps)? (threatens|threatened|threatening) (me|us)\\b${NOT_LEGAL_THREAT}`,
  "(i am|im|i'm|we are|we're) being threatened\\b(?! (with|by))",
  'being threatened (by (him|her|them)|with (a |an )?(gun|knife|weapon))\\b',
  '(me|nos) (esta|estan|estaba|sigue|siguen|ha estado) amenazando\\b(?! con (desaloj|desahuci|una demanda|demandar))',
  '(me|nos) (ha |han )?(amenaza|amenazan|amenazo|amenazaron|amenazado) (de muerte|con (un |una )?(arma|cuchillo|pistola|matar))',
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
 * Your own past charge for abuse, asked about, is a legal question. It is set
 * aside only when you say it is yours ("I was convicted of", "my conviction
 * for"); any other wording is read as usual, so unclear wording opens urgent
 * help. Only the offence the charge names is set aside, never what else is said.
 */
const OWN_CHARGE = [
  String.raw`(?:i (?:was|am|have been|had been|got)|i'm|im|i've been|ive been) (?:(?:once|previously|also|wrongly|falsely) )?(?:charged|convicted|arrested) (?:with|for|of|on)`,
  String.raw`(?:i (?:have|had|got)|i've(?: got)?|ive(?: got)?) (?:(?:a|an) )?(?:(?:criminal|misdemeanor|felony|past|old|prior) )?(?:charge|conviction|record) (?:for|of|on)`,
  String.raw`my (?:(?:criminal|misdemeanor|felony|past|old|prior) )?(?:charge|conviction|arrest|record) (?:for|of|on)`,
  String.raw`(?:me acusaron|(?:fui|he sido) (?:acusado|acusada|condenado|condenada)|(?:tengo|mis) antecedentes) (?:de|por)`,
].join('|');
const PAST_CHARGE = new RegExp(
  String.raw`\b(?:${OWN_CHARGE}) (?:(?:a|an|the|un|una) )?(?:(?:misdemeanor|felony|past|old|prior) )?` +
    String.raw`(?:domestic violence|child abuse|violencia domestica|maltrato infantil|abuso infantil)\b` +
    // Followed by who did it, or to whom: more than a record, so read as usual.
    String.raw`(?!(?: \w+)? (?:(?:against|by|from) (?:me|us|him|her|them|my|his|their)\b|(?:(?:de|por) parte de|contra) ))`,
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
