import { describe, expect, it } from 'vitest';
import { FIXTURE_CASE } from './fixtures/fictionalCase';
import { CASE_REVIEW_COPY, documentTypeLabel } from './caseReviewCopy';

/** Language that would turn a question into a finding, a promise or an eligibility claim. */
const FORBIDDEN_EN = [/\bviolat\w*/i, /\billegal\w*/i, /\bunlawful\w*/i, /\bguilt\w*/i, /\bentitled\b/i, /\byou will win\b/i, /\bguarantee\w*/i];
const FORBIDDEN_ES = [/\bviol(a|ó|o)\w*/i, /\bilegal\w*/i, /\bilícit\w*/i, /\bculpab\w*/i, /\btiene derecho\b/i, /\busted ganará\b/i, /\bgarantiz\w*|\bgarantía\w*/i];

/** Every string in a copy object, calling the functions with sample arguments. */
function collectStrings(value: unknown, into: string[] = []): string[] {
  if (typeof value === 'string') into.push(value);
  else if (typeof value === 'function') {
    into.push(String((value as (...args: unknown[]) => unknown)('Sample paper', 2)));
    into.push(String((value as (...args: unknown[]) => unknown)(40)));
  } else if (Array.isArray(value)) for (const item of value) collectStrings(item, into);
  else if (value !== null && typeof value === 'object') for (const item of Object.values(value)) collectStrings(item, into);
  return into;
}

const shape = (value: unknown): unknown =>
  typeof value === 'function' || typeof value === 'string'
    ? typeof value
    : Array.isArray(value)
      ? value.map(shape)
      : value !== null && typeof value === 'object'
        ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shape(item)]))
        : typeof value;

describe('Case Review wording', () => {
  it('has the same keys in English and Spanish, and a lot of copy to check', () => {
    expect(shape(CASE_REVIEW_COPY.es)).toEqual(shape(CASE_REVIEW_COPY.en));
    expect(collectStrings(CASE_REVIEW_COPY.en).length).toBeGreaterThan(120);
    expect(collectStrings(CASE_REVIEW_COPY.es).length).toBe(collectStrings(CASE_REVIEW_COPY.en).length);
  });

  it('never shows an English sentence in the Spanish copy', () => {
    const spanish = collectStrings(CASE_REVIEW_COPY.es);
    const english = new Set(collectStrings(CASE_REVIEW_COPY.en));
    // A string may match when it is a number-like or one-word label, never a full sentence.
    for (const text of spanish) if (english.has(text)) expect(text.split(/\s+/).length, text).toBeLessThanOrEqual(2);
  });

  it('contains no finding, promise or eligibility language in English or Spanish', () => {
    for (const text of collectStrings(CASE_REVIEW_COPY.en)) for (const rule of FORBIDDEN_EN) expect(text, String(rule)).not.toMatch(rule);
    for (const text of collectStrings(CASE_REVIEW_COPY.es)) for (const rule of FORBIDDEN_ES) expect(text, String(rule)).not.toMatch(rule);
  });

  it('also holds for the fictional fixture text shown on screen', () => {
    const shown = [
      ...FIXTURE_CASE.events.flatMap((e) => [e.labelEn, e.labelEs, e.plainEn, e.plainEs]),
      ...FIXTURE_CASE.issues.flatMap((i) => [i.titleEn, i.titleEs, i.explanationEn, i.explanationEs]),
      ...FIXTURE_CASE.missing.flatMap((m) => [m.titleEn, m.titleEs, m.explanationEn, m.explanationEs]),
      FIXTURE_CASE.limitsEn,
      FIXTURE_CASE.limitsEs,
    ];
    for (const text of shown) {
      for (const rule of [...FORBIDDEN_EN, ...FORBIDDEN_ES]) expect(text, String(rule)).not.toMatch(rule);
    }
  });

  it('can actually tell when a forbidden word is present (the scan is not vacuous)', () => {
    expect('This is a violation.').toMatch(FORBIDDEN_EN[0]!);
    expect('You will win.').toMatch(FORBIDDEN_EN[5]!);
    expect('Usted es culpable.').toMatch(FORBIDDEN_ES[3]!);
    expect(collectStrings({ a: 'x', b: ['y', (n: number) => `n${n}`] })).toContain('x');
  });

  it('calls every concern a question for an attorney, and keeps the fixed sentences exact', () => {
    expect(CASE_REVIEW_COPY.en.concernBadge).toBe('Question for an attorney');
    expect(CASE_REVIEW_COPY.en.noSource).toBe('No verified source is available in this app for this point.');
    expect(CASE_REVIEW_COPY.en.cannotAnswer).toBe("I can't answer that from your documents.");
    expect(CASE_REVIEW_COPY.es.concernBadge).toBe('Pregunta para un abogado');
  });

  it('says this is practice data and not legal advice, in both languages', () => {
    expect(CASE_REVIEW_COPY.en.banner).toMatch(/not legal advice/i);
    expect(CASE_REVIEW_COPY.es.banner).toMatch(/no es asesoría legal/i);
    expect(documentTypeLabel(CASE_REVIEW_COPY.en, 'court-order')).toBe('Court order');
    expect(documentTypeLabel(CASE_REVIEW_COPY.es, 'something-new')).toBe(CASE_REVIEW_COPY.es.otherType);
  });
});

// CR-14: an empty column must not read as though the app searched a file and failed.
describe('an empty case number or court', () => {
  it('is shown as not recorded, in both languages', () => {
    expect(CASE_REVIEW_COPY.en.notRead).toBe('Not recorded');
    expect(CASE_REVIEW_COPY.es.notRead).toBe('No registrado');
  });
});
