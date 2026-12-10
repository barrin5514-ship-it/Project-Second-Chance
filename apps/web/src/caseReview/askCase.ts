/**
 * "Ask about this case": plain word matching over the case already loaded in
 * the page. There is no model, no network and no guessing. An answer is only a
 * selection of events, concerns and missing items that already exist, each of
 * which the screen shows with its own evidence. A question that asks for a
 * prediction, a conclusion or advice is declined: that is for an attorney.
 */
import type { CaseEvent, CaseIssue, CaseReviewData, MissingItem } from './types';

export type Answer =
  | {
      readonly kind: 'matches';
      readonly events: readonly CaseEvent[];
      readonly issues: readonly CaseIssue[];
      readonly missing: readonly MissingItem[];
    }
  | { readonly kind: 'none'; readonly reason: 'empty' | 'no-match' | 'advice' };

type Lang = 'en' | 'es';

export const MAX_ANSWER_ITEMS = 8;

const STOP: Readonly<Record<Lang, ReadonlySet<string>>> = {
  en: new Set(
    `the a an of to in on at is are was were be been do does did what when where which who how why my me i you your it this that these those and or
    for with about any there their from by has have had can will shall should would could not no yes show tell give list happened happen
    document documents paper papers case file files`.split(/\s+/),
  ),
  es: new Set(
    `el la los las un una unos unas de del al en es son fue ser que cuando donde cual cuales quien como por para con sobre mi mis su sus y o
    hay me muestra dime dame lista algun alguna algunos algunas paso pasa documento documentos papel papeles caso archivo archivos esta este
    estos estas tiene tienen`.split(/\s+/),
  ),
};

/** Words that ask for a forecast, a verdict or advice. Matched on whole words after accents are removed. */
const ADVICE: Readonly<Record<Lang, RegExp>> = {
  en: /\b(win|won|lose|lost|guilty|innocent|plead|plea|sentence|sentenced|chance|chances|outcome|eligible|eligibility|sue|appeal|expunge|expunged|seal|sealed|prison|jail|verdict|jury|should i|what will happen|am i going)\b/,
  es: /\b(ganar|ganare|gano|perder|perdere|culpable|culpabilidad|inocente|declararme|declararse|sentencia|condena|probabilidad|probabilidades|resultado|elegible|elegibilidad|demandar|apelar|apelacion|borrar|carcel|prision|veredicto|jurado|debo|que pasara|voy a ganar)\b/,
};

/** Extra words each kind of concern answers to, so "copy" finds the duplicate concern. */
const RULE_WORDS: Readonly<Record<string, Readonly<Record<Lang, string>>>> = {
  'date-conflict': { en: 'date dates conflict different differ disagree when', es: 'fecha fechas conflicto distinta diferente distintas cuando' },
  'case-number-mismatch': { en: 'number numbers mismatch different typo digit digits wrong same everywhere', es: 'numero numeros distinto diferente digito digitos error igual' },
  'duplicate-document': { en: 'duplicate duplicates copy copies twice same repeated two', es: 'duplicado duplicados copia copias dos igual repetido' },
  'missing-record': { en: 'missing absent lacking lack found proof', es: 'falta faltan ausente faltante prueba' },
  'sequence-anomaly': { en: 'order sequence before after earlier later dated timeline', es: 'orden secuencia antes despues anterior posterior fecha cronologia' },
};

const KIND_WORDS: Readonly<Record<CaseEvent['kind'], Readonly<Record<Lang, string>>>> = {
  allegation: { en: 'allegation claim claimed alleged', es: 'alegacion afirmacion afirma' },
  'court-finding': { en: 'court finding order ordered', es: 'determinacion tribunal orden' },
  confirmed: { en: 'confirmed', es: 'confirmado' },
  uncertain: { en: 'uncertain unclear', es: 'incierto' },
};

const MONTHS: Readonly<Record<Lang, readonly string[]>> = {
  en: ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'],
  es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
};

const normal = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

const tokens = (text: string): string[] => normal(text).split(' ').filter((word) => word.length > 0);

function dateWords(iso: string | null, lang: Lang): string {
  const match = iso === null ? null : /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (match === null) return '';
  const month = MONTHS[lang][Number(match[2]) - 1] ?? '';
  return `${match[1]} ${month} ${Number(match[3])}`;
}

/** A word matches an item when the item has a word that starts the same way (numbers must match exactly). */
function matches(word: string, bag: readonly string[]): boolean {
  if (/^\d+$/.test(word)) return bag.includes(word);
  const stem = word.length > 5 ? word.slice(0, 5) : word;
  return bag.some((candidate) => candidate === word || (stem.length >= 4 && candidate.startsWith(stem)));
}

function score(words: readonly string[], text: string): number {
  const bag = tokens(text);
  return words.filter((word) => matches(word, bag)).length;
}

export function answerQuestion(question: string, data: CaseReviewData, lang: Lang): Answer {
  const asked = normal(question);
  if (asked === '') return { kind: 'none', reason: 'empty' };
  if (ADVICE[lang].test(asked)) return { kind: 'none', reason: 'advice' };

  const words = [...new Set(asked.split(' ').filter((word) => !STOP[lang].has(word) && (word.length >= 3 || /^\d+$/.test(word))))];
  if (words.length === 0) return { kind: 'none', reason: 'no-match' };
  const numbers = words.filter((word) => /^\d+$/.test(word));
  // Any number in the question (a day, a year, a case number) has to be found; the other words need about a third.
  const needed = Math.max(1, Math.ceil(words.length / 3));

  const titleOf = (documentId: string): string => {
    const item = data.inventory.find((entry) => entry.id === documentId);
    return item === undefined ? '' : lang === 'es' ? item.titleEs : item.titleEn;
  };

  const rank = <T,>(items: readonly T[], textOf: (item: T) => string): T[] =>
    items
      .map((item, index) => ({ item, index, points: score(words, textOf(item)) }))
      .filter((entry) => entry.points >= needed && numbers.every((number) => matches(number, tokens(textOf(entry.item)))))
      .sort((a, b) => b.points - a.points || a.index - b.index)
      .map((entry) => entry.item);

  const events = rank(data.events, (event) =>
    [
      event.corrected?.label ?? (lang === 'es' ? event.labelEs : event.labelEn),
      lang === 'es' ? event.plainEs : event.plainEn,
      KIND_WORDS[event.kind][lang],
      titleOf(event.documentId),
      dateWords(event.corrected?.date ?? event.date, lang),
      event.excerpt,
    ].join(' '),
  );
  const issues = rank(data.issues, (issue) =>
    [
      lang === 'es' ? issue.titleEs : issue.titleEn,
      lang === 'es' ? issue.explanationEs : issue.explanationEn,
      RULE_WORDS[issue.ruleId]?.[lang] ?? '',
      ...issue.evidence.map((item) => `${titleOf(item.documentId)} ${item.excerpt}`),
    ].join(' '),
  );
  const missing = rank(data.missing, (item) =>
    [lang === 'es' ? item.titleEs : item.titleEn, lang === 'es' ? item.explanationEs : item.explanationEn, RULE_WORDS['missing-record']![lang]].join(' '),
  );

  // Keep the answer short: concerns first, then events, then missing items.
  const keptIssues = issues.slice(0, Math.ceil(MAX_ANSWER_ITEMS / 2));
  const keptEvents = events.slice(0, MAX_ANSWER_ITEMS - keptIssues.length);
  const keptMissing = missing.slice(0, Math.max(0, MAX_ANSWER_ITEMS - keptIssues.length - keptEvents.length));
  if (keptIssues.length + keptEvents.length + keptMissing.length === 0) return { kind: 'none', reason: 'no-match' };
  return { kind: 'matches', events: keptEvents, issues: keptIssues, missing: keptMissing };
}
