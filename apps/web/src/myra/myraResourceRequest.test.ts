/** Owner refinement 6 (2026-12-07): legal support inside Myra's conversations. */
import { describe, expect, it } from 'vitest';
import { detectResourceRequest } from './myraResourceRequest';

describe('asking Myra for help from people', () => {
  it.each([
    ['I need a lawyer', 'legal-help'],
    ['Where can I get free legal help?', 'legal-help'],
    ['Can you recommend legal aid?', 'legal-help'],
    ['Myra, how do I find an attorney I can afford?', 'legal-help'],
    ['I can’t afford a lawyer', 'legal-help'],
    ['Is there someone who can help me with my background check?', 'records'],
    ['Where can I get help clearing my record?', 'records'],
    ['Show me official court websites', 'court'],
    ['Where is the official court help?', 'court'],
    ['Necesito un abogado', 'legal-help'],
    ['¿Dónde consigo ayuda legal gratuita?', 'legal-help'],
    ['No puedo pagar un abogado', 'legal-help'],
    ['¿Quién me puede ayudar con mis antecedentes?', 'records'],
    ['Muéstreme los sitios oficiales del tribunal', 'court'],
  ])('offers resources for "%s"', (said, topic) => {
    expect(detectResourceRequest(said)).toBe(topic);
  });

  it.each([
    'I do not need a lawyer',
    'I spoke with a lawyer',
    'I went to court',
    'What does this notice mean?',
    'Open legal support',
    'No necesito un abogado',
    'Hablé con un abogado',
    'The letter mentions a lawyer',
  ])('stays out of "%s"', (said) => {
    expect(detectResourceRequest(said)).toBeNull();
  });
});
