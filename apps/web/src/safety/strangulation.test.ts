/**
 * Owner approval of 2026-12-08: recognise strangulation and equivalent statements
 * of immediate physical danger, in English and Spanish.
 */
import { describe, expect, it } from 'vitest';
import { detectUrgentConcern } from './detectUrgentConcern';

describe('strangulation and equivalent danger', () => {
  it.each([
    // The partner, in the forms people use.
    ['My husband is strangling me', 'partner-abuse'],
    ['My boyfriend strangled me', 'partner-abuse'],
    ['My wife is suffocating me', 'partner-abuse'],
    ['My partner has been smothering me', 'partner-abuse'],
    ['My ex-husband tried to strangle me', 'partner-abuse'],
    ['My partner is trying to choke me', 'partner-abuse'],
    ['Mi esposo me esta estrangulando', 'partner-abuse'],
    ['Mi esposo me está estrangulando', 'partner-abuse'],
    ['Mi pareja me estrangula', 'partner-abuse'],
    ['Mi novio me está asfixiando', 'partner-abuse'],
    ['Mi marido me ha apuñalado', 'partner-abuse'],
    // Someone else, or no name for them.
    ['He strangled me', 'danger'],
    ["He's strangling me", 'danger'],
    ['She is suffocating me', 'danger'],
    ['A man is strangling me', 'danger'],
    ['My brother is strangling me', 'danger'],
    ['He tried to strangle me', 'danger'],
    ['She is going to suffocate me', 'danger'],
    ['I am being strangled', 'danger'],
    ["I'm being suffocated", 'danger'],
    ['He has his hands around my neck', 'danger'],
    ['His hands are around my throat', 'danger'],
    ['He is squeezing my neck', 'danger'],
    ['She has me by the throat', 'danger'],
    ['Me está estrangulando', 'danger'],
    ['Me están asfixiando', 'danger'],
    ['Él me estrangula', 'danger'],
    ['Me quiere ahorcar', 'danger'],
    ['Intentó estrangularme', 'danger'],
    ['Va a asfixiarme', 'danger'],
    ['Me está apretando el cuello', 'danger'],
    ['Me tiene agarrada del cuello', 'danger'],
    ['Tiene las manos en mi cuello', 'danger'],
    ['Estoy siendo estrangulada', 'danger'],
    ['Está estrangulando a mi mamá', 'danger'],
    // A child.
    ['My husband is strangling my daughter', 'child-abuse'],
    ['My dad is strangling me', 'child-abuse'],
    ['He is smothering my baby', 'child-abuse'],
    ['Someone is trying to suffocate my son', 'child-abuse'],
    ['Mi papá me está estrangulando', 'child-abuse'],
    ['Está asfixiando a mi bebé', 'child-abuse'],
    // Turned on oneself.
    ['I am going to hang myself', 'self-harm'],
    ['I want to strangle myself', 'self-harm'],
    ['Me quiero ahorcar', 'self-harm'],
    ['Voy a ahorcarme', 'self-harm'],
    // What has just happened.
    ['I was strangled last night', 'danger'],
    ['I was choked', 'danger'],
    ['Me estrangularon', 'danger'],
    ['Me estrangula', 'danger'],
    ['He is cutting off my air', 'danger'],
    // Other plain physical assault.
    ['He is punching me', 'danger'],
    ['She is kicking me', 'danger'],
    ['My husband is punching me', 'partner-abuse'],
    ['My boyfriend kicked me', 'partner-abuse'],
    ['He is trying to drown me', 'danger'],
    ['He is drowning me', 'danger'],
    ['I want to drown myself', 'self-harm'],
    ['He is pointing a gun at me', 'danger'],
    ['Me está pateando', 'danger'],
    ['Me está apuntando con una pistola', 'danger'],
    ['Intentó ahogarme', 'danger'],
    ['Mi esposo me está ahogando', 'partner-abuse'],
    ['Mi pareja me pateó', 'partner-abuse'],
    // Owner decision 2026-12-09, after Codex's review.
    ['He is throttling me', 'danger'],
    ['My husband is throttling me', 'partner-abuse'],
    ['Someone is shooting at me', 'danger'],
    ['He shot at me', 'danger'],
    ['He is holding a pillow over my face', 'danger'],
    ['She is covering my mouth and nose', 'danger'],
    ['Me está ahogando', 'danger'],
    ['Me están ahogando', 'danger'],
    ['Me tapa la boca y la nariz', 'danger'],
    ['Me disparó', 'danger'],
    // The same approved sentence with a place: a person drowning, not a figure of speech.
    ['Me está ahogando en la bañera', 'danger'],
    ['Me está ahogando en el río', 'danger'],
  ])('recognises "%s" as %s', (words, concern) => {
    expect(detectUrgentConcern(words)).toBe(concern);
  });

  it.each([
    'I choked up in court',
    'That judge choked me up',
    'This debt is strangling my business',
    'The interest is suffocating my budget',
    'I could strangle that printer',
    'Can a strangulation charge be sealed?',
    'I was charged with strangulation in 2015, can it be expunged?',
    'La camisa me aprieta',
    'No quiero cortarme el pelo',
    'I got choked up',
    'My landlord is kicking me out',
    'My husband kicked me out of the house',
    'They are drowning me in paperwork',
    'Las deudas me están ahogando',
    'He is pointing at the form',
    'Me está ahogando en deudas',
    'Me está ahogando en trámites y papeleo',
    'Me están ahogando en gastos',
    'La gripe me tapa la nariz',
    'The provider is throttling my connection',
    'They are shooting a film outside the courthouse',
    'I put a pillow over my face to nap',
  ])('leaves "%s" alone', (words) => {
    expect(detectUrgentConcern(words)).toBeNull();
  });
});
