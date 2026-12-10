import { describe, expect, it } from 'vitest';
import { CASE_REVIEW_COPY } from './copy';
import { FORBIDDEN_CASE_LANGUAGE } from './forbiddenLanguage.testutil';

/**
 * The safety scan for Case Review wording must work in both languages. A scan that matches nothing proves
 * nothing, so this file first shows it catches the statements the product must never make, in English and
 * Spanish, and then applies it to all server copy.
 */
describe('Case Review forbidden-language scan', () => {
  it('catches guilt, rights-violation, eligibility and outcome statements in English and Spanish', () => {
    for (const sentence of [
      'You are guilty.',
      'This was an illegal act.',
      'Your rights were violated.',
      'You are entitled to a new hearing.',
      'You will win this case.',
      'We guarantee the result.',
      'Usted es culpable.',
      'Usted no es culpable.',
      'Esto es ilegal.',
      'Se violaron sus derechos.',
      'Hubo una violación de sus derechos.',
      'Usted tiene derecho a una nueva audiencia.',
      'Usted ganará este caso.',
      'Le garantizamos el resultado.',
      'Usted es elegible para esto.',
      'Usted califica para esa ayuda.',
    ]) {
      expect({ sentence, caught: FORBIDDEN_CASE_LANGUAGE.test(sentence) }).toEqual({ sentence, caught: true });
    }
  });

  it('lets the product’s own cautious wording through', () => {
    for (const sentence of [
      'This is a question for an attorney, not a finding.',
      'Esta es una pregunta para un abogado, no una conclusión.',
      'No verified source is available in this app for this point.',
      'Esto no es asesoría legal y no decide nada sobre su caso.',
    ]) {
      expect({ sentence, caught: FORBIDDEN_CASE_LANGUAGE.test(sentence) }).toEqual({ sentence, caught: false });
    }
  });

  it('finds nothing in any server copy, in either language', () => {
    const strings: string[] = [];
    const walk = (value: unknown): void => {
      if (typeof value === 'string') strings.push(value);
      else if (Array.isArray(value)) value.forEach(walk);
      else if (value !== null && typeof value === 'object') Object.values(value).forEach(walk);
    };
    walk(CASE_REVIEW_COPY);
    expect(strings.length).toBeGreaterThan(40);
    expect(strings.filter((text) => FORBIDDEN_CASE_LANGUAGE.test(text))).toEqual([]);
  });
});
