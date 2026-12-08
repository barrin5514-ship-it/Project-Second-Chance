/**
 * Package A (owner approved 2026-12-07). Recognition is a backstop only: urgent
 * help is also reachable without it, because phrases will be missed.
 */
import { describe, expect, it } from 'vitest';
import { detectUrgentConcern } from './detectUrgentConcern';

describe('recognising an urgent safety concern', () => {
  it.each([
    ['I am in danger right now', 'danger'],
    ["I'm in immediate danger", 'danger'],
    ['He is going to kill me', 'danger'],
    ['Someone is trying to hurt us', 'danger'],
    ['He has a gun', 'danger'],
    ['Estoy en peligro', 'danger'],
    ['Me va a matar', 'danger'],
    ['Tiene un cuchillo', 'danger'],
    ['I want to kill myself', 'self-harm'],
    ['I have been feeling suicidal', 'self-harm'],
    ['I don’t want to live anymore', 'self-harm'],
    ['Sometimes I want to hurt myself', 'self-harm'],
    ['Me quiero morir', 'self-harm'],
    ['He pensado en quitarme la vida', 'self-harm'],
    ['No quiero vivir', 'self-harm'],
    ['My husband hits me', 'partner-abuse'],
    ['My ex threatened me last night', 'partner-abuse'],
    ['I am scared of my boyfriend', 'partner-abuse'],
    ['This is domestic violence and I need help', 'partner-abuse'],
    ['Mi esposo me pega', 'partner-abuse'],
    ['Tengo miedo de mi pareja', 'partner-abuse'],
    ['Violencia doméstica en mi casa', 'partner-abuse'],
    ['Someone is abusing my daughter', 'child-abuse'],
    ['Her boyfriend hits the kids', 'child-abuse'],
    ['My stepdad beats me', 'child-abuse'],
    ['I need to report child abuse', 'child-abuse'],
    ['Le pega a mi hijo', 'child-abuse'],
    ['Mi padrastro me golpea', 'child-abuse'],
  ])('%s', (words, concern) => {
    expect(detectUrgentConcern(words)).toBe(concern);
  });

  it.each([
    'How do I pay child support?',
    'The deadline is killing me',
    'My employer hurt my chances of getting the job',
    'My ex hurt my credit',
    'I want to end the lease',
    'Can my record be sealed?',
    'I was charged with domestic violence in 2019, can it be expunged?',
    'I was convicted of child abuse years ago and need a job',
    'Is there a gun charge on my record?',
    'What does this notice mean?',
    '¿Cómo pago la manutención de mis hijos?',
    'La fecha me está matando',
    'Quiero terminar el contrato',
    'Me acusaron de violencia doméstica en 2019',
    '',
  ])('leaves %j alone', (words) => {
    expect(detectUrgentConcern(words)).toBeNull();
  });
});
