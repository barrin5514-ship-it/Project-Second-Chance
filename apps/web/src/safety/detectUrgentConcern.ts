/**
 * Recognises words that suggest someone may be unsafe right now, in English and
 * Spanish. It is a backstop: it will miss things, so urgent help is also on
 * every screen. It runs in the browser; nothing is sent anywhere.
 */
export type UrgentConcern = 'danger' | 'self-harm' | 'partner-abuse' | 'child-abuse';

const PARTNER = '(husband|wife|partner|boyfriend|girlfriend|ex|spouse)';
const CHILD = '(child|children|kid|kids|son|daughter|baby)';
const CAREGIVER = '(dad|father|mom|mother|stepdad|stepmom|stepfather|stepmother|parent|uncle|aunt|grandpa|grandma)';
/** Cutting off someone's air, in any tense. */
const STRANGLE =
  '(strangle|strangles|strangled|strangling|choke|chokes|choked|choking|suffocate|suffocates|suffocated|suffocating|smother|smothers|smothered|smothering|throttle|throttles|throttled|throttling)';
/** What comes after "tried to", "going to" and the like. */
const ATTEMPT = '(strangle|choke|suffocate|smother|drown)';
/** Being kicked out of a home is a legal matter, not an assault. */
const BLOW = '(punch|punches|punched|punching|kick|kicks|kicked|kicking)';
const TRYING = '(tried|tries|trying|wants|going) to ';
const HARM = `(hit|hits|hitting|beat|beats|beating|${STRANGLE.slice(1, -1)}|hurt|hurts|hurting|abuse|abuses|abused|abusing)`;
const AGAINST_ADULT = `(hit|hits|hitting|beat|beats|beating|punch|punches|punched|punching|drowning|${STRANGLE.slice(1, -1)}|hurt|hurts|hurting|threaten|threatens|threatened|threatening|abuses?|abused|abusing|stalks?|stalked|stalking)`;

const THREATEN_TO_HARM = '(threaten|threatens|threatened|threatening) to (kill|hurt|shoot|stab|beat) (me|us)\\b';
/** Being threatened with these is a legal matter, not a danger. */
const NOT_LEGAL_THREAT = '(?! with (eviction|foreclosure|a lawsuit|legal action))';

/** "has been hitting", "keeps hurting" and the like. */
const ONGOING = '((has|have|had) been |has |had |is |was |keeps |just )?';
/** Someone who can do harm. A debt or a deadline is not one. */
const PERSON = `((he|she|they|someone|somebody)|(a|the|this|that) (man|woman|guy|person)|my (${CAREGIVER.slice(1, -1)}|brother|sister|son|daughter|roommate|neighbor|neighbour|landlord|boss))`;
const DOING = "('s| is| are|'re| was| has| has been| have been| keeps| just| will not stop| won't stop)?";

const PAREJA = '(esposo|esposa|marido|pareja|novio|novia|ex)';
/** "está pegando", "ha golpeado", "sigue amenazando": any form of the verb. */
const SIGUE = '(esta |estaba |ha |sigue )?';
/** Cutting one's hair or nails is not self-harm. */
const NO_PELO = '(?! (el|la|las|los) (pelo|cabello|unas))';
const MENOR = '(hijo|hija|hijos|hijas|nino|nina|ninos|bebe)';
const CUIDADOR = '(papa|mama|padre|madre|padrastro|madrastra|tio|tia|abuelo|abuela)';
/** Cutting off someone's air, or a weapon in use: the start of the Spanish verb. */
const AHOGA = '(ahorc|estrangul|asfixi|sofoc)';
const AHOGANDO = '(ahorcando|estrangulando|asfixiando|sofocando|apunalando|acuchillando|disparando)';

const rules = (sources: readonly string[]): readonly RegExp[] => sources.map((source) => new RegExp(`\\b${source}`));

const SELF_HARM = rules([
  '(kill|killing|hurt|hurting|harm|harming|cut|cutting|cuting|hang|hanging|strangle|strangling|choke|suffocate|suffocating|drown|drowning) myself\\b',
  'me (quiero|voy a) (ahorcar|estrangular|asfixiar)\\b',
  '(quiero|voy a) (ahorcarme|estrangularme|asfixiarme)\\b',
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

const ATTACKING = '(strangling|stabbing|shooting|attacking|suffocating|smothering|choking|beating|hitting)';
const SOMEONE_IS = "(he|she|they|someone)('s| is| are|'re) ";

const CHILD_ABUSE = rules([
  `${SOMEONE_IS}${ATTACKING} (my|our) (little )?${CHILD}\\b`,
  `${SOMEONE_IS}(trying|going) to (kill|hurt|shoot|stab|strangle|choke|suffocate|smother) (my|our) (little )?${CHILD}\\b`,
  `(esta|estan) (estrangulando|ahorcando|apunalando|disparando|atacando|asfixiando|sofocando|golpeando) a (mi|mis|nuestro|nuestra) ${MENOR}\\b`,
  'child abuse\\b',
  `${HARM} (my|the|our|his|her|their|a) (little )?${CHILD}\\b`,
  `my ${CHILD} (is|was|has been) (being )?(abused|molested|beaten)`,
  `(molest|molests|molested|molesting) (me|(my|the|our|a) ${CHILD})\\b`,
  `my ${CAREGIVER} ${ONGOING}${HARM} me\\b`,
  'maltrato infantil',
  'abuso infantil',
  `(pega|pegando|golpea|golpeando|maltrata|maltratando|abusa|abusando|lastima|lastimando) (a|de) (mi|mis|el|la|un|una|nuestro|nuestra) ${MENOR}\\b`,
  `mi ${CUIDADOR} me ${SIGUE}(peg|golpe|maltrat|toc|lastim|${AHOGA.slice(1, -1)}|apunal)`,
  `(estrangula|estrangulo|ahorca|ahorco|asfixia) a (mi|mis|nuestro|nuestra) ${MENOR}\\b`,
]);

const PARTNER_ABUSE = rules([
  `${PARTNER} ${ONGOING}${AGAINST_ADULT} (me|us)\\b`,
  `${PARTNER} ${ONGOING}${THREATEN_TO_HARM}`,
  `${PARTNER} (will|would|wants to|is gonna) (kill|shoot|stab|hurt) (me|us)\\b`,
  `${PARTNER} ${ONGOING}${TRYING}${ATTEMPT} (me|us)\\b`,
  `${PARTNER} ${ONGOING}${BLOW} (me|us)\\b(?! (out|off)\\b)`,
  `being threatened by (my )?${PARTNER}\\b`,
  `(scared|afraid|terrified) of my ${PARTNER}\\b`,
  `my ${PARTNER} is abusive`,
  "(i am|im|i'm) being abused",
  'domestic violence\\b',
  `mi ${PAREJA} me ${SIGUE}(peg|golpe|maltrat|amenaz|lastim|${AHOGA.slice(1, -1)}|apunal|acuchill|ahog|pate|persig|persegui)`,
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
  // Strangling and the like, said of oneself or of a close adult.
  `${PERSON}${DOING} ${STRANGLE} (me|us)\\b(?! up\\b)`,
  `(tried|tries|trying) to (kill|stab|shoot|${ATTEMPT.slice(1, -1)}) (me|us)\\b`,
  `(going|gonna|wants|about) to ${ATTEMPT} (me|us)\\b`,
  "(i am|im|i'm|we are|we're) being (strangled|choked|suffocated|smothered|stabbed|beaten)\\b",
  "(i was|i got|i have been|i've been|ive been) (just )?(strangled|choked|suffocated|smothered)\\b(?! up\\b)",
  'cutting off my (air|breathing)\\b',
  `${PERSON}${DOING} ${BLOW} (me|us)\\b(?! (out|off)\\b)`,
  "(he|she|someone)('s| is) drowning (me|us)\\b(?! in\\b)",
  'pointing (a|the|his|her) (gun|knife|weapon)\\b',
  '(me|nos) (estrangula|estrangulo|estrangularon|ahorcaron|asfixiaron|apunalaron)\\b',
  `${PERSON}${DOING} (shooting|firing|aiming) (a (gun|weapon) )?at (me|us)\\b`,
  `${PERSON}${DOING} (shot|fired) at (me|us)\\b`,
  `${PERSON}${DOING} (holding|pressing|putting|put|pushing|placing|placed) (a |the |his |her |their )?(pillow|bag|cloth|towel|hand|hands) (over|on|against) my (face|mouth|nose)\\b`,
  `${PERSON}${DOING} (covering|blocking|plugging) my (mouth|nose|face)\\b`,
  '(me|nos) (esta |estan |estaba )?(tapa|tapando|tapan|tapo|cubre|cubriendo) (la |el )?(boca|cara)\\b',
  // Debts and bills "drowning" someone is a figure of speech; a person doing it is not.
  '(?<!(deuda|deudas|cuentas|facturas|gastos|impuestos|multas|renta|alquiler|estres) )(me|nos) (esta|estan|estaba|sigue) ahogando\\b(?! en (deuda|deudas|cuentas|facturas|gastos|impuestos|multas|renta|alquiler|trabajo|tareas|papeleo|papeles|problemas|tramites|estres)\\b)',
  '(me|nos) (disparo|dispararon|dispara|disparan)\\b',
  '(me|nos) (esta|estan) (pateando|apuntando con (un|una|el|la) (arma|pistola|cuchillo))',
  '(el|ella) me (patea|pateo|ahoga|esta ahogando)\\b',
  '(intento|intenta|trato de|trata de|quiere|quieren|va a|van a) ahogarme\\b',
  '(his|her|their) hands? (are |is )?(around|on|wrapped around) my (neck|throat)\\b',
  `${PERSON}${DOING} (grabbed|grabbing|grabs|squeezing|squeezed|squeezes|holding|crushing) (my (neck|throat)|me by the (neck|throat))\\b`,
  '(has|have|got) me by the (neck|throat)\\b',
  `${PERSON}${DOING} ${ATTACKING} my (mom|mother|dad|father|sister|brother)\\b`,
  `(me|nos) (esta|estan|estaba|sigue) ${AHOGANDO}\\b`,
  '(el|ella) me (estrangula|estrangulo|ahorca|ahorco|asfixia|asfixio|apunala|apunalo)\\b',
  '(me|nos) (quiere|quieren|va a|van a) (estrangular|ahorcar|asfixiar|apunalar)\\b',
  '(intento|intenta|trato de|trata de|quiere|quieren|va a|van a) (estrangularme|ahorcarme|asfixiarme|apunalarme)\\b',
  `(estoy|estamos) siendo (${AHOGA.slice(1, -1)}|apunalad|golpead)`,
  '(me|nos) (esta|estan) (apretando|aplastando) (el cuello|la garganta)\\b',
  'me (aprieta|apreto|agarra|agarro|sujeta|tiene (agarrado|agarrada|cogido|cogida)) (del |por el |el )(cuello|pescuezo)\\b',
  'manos (en|alrededor de) (mi cuello|mi garganta)\\b',
  `(esta|estan) (${AHOGANDO.slice(1, -1)}|golpeando|atacando) a (mi|nuestro|nuestra) (mama|madre|papa|padre|hermana|hermano)\\b`,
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
