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
    // Codex finding A-02 (2026-12-08) and the same forms in both languages.
    ['I am cutting myself', 'self-harm'],
    ['I want to cut myself', 'self-harm'],
    ['Me estoy cortando', 'self-harm'],
    ['Me quiero matar', 'self-harm'],
    ['Voy a lastimarme', 'self-harm'],
    ['Estamos en peligro', 'danger'],
    ['I’m being attacked', 'danger'],
    ['We are being attacked', 'danger'],
    ['He is hitting me', 'danger'],
    ['Someone is choking me', 'danger'],
    ['Me están pegando', 'danger'],
    ['Él me pega', 'danger'],
    ['Estoy en peligro de muerte', 'danger'],
    ['Mi esposo me está pegando', 'partner-abuse'],
    ['Mi esposo me esta pegando', 'partner-abuse'],
    ['Mi pareja me ha golpeado', 'partner-abuse'],
    ['Mi novio me está amenazando', 'partner-abuse'],
    ['My husband has been hitting me', 'partner-abuse'],
    ['My dad is hitting me', 'child-abuse'],
    ['Mi padrastro me está golpeando', 'child-abuse'],
    ['Está golpeando a mi hija', 'child-abuse'],
    // Codex finding A-04: the housing exception must not hide danger to a person.
    ['I am in danger of losing my life', 'danger'],
    ['I am in immediate danger of losing consciousness', 'danger'],
    ['I am in danger of losing my baby', 'danger'],
    ['We are in danger of losing our home and our lives', 'danger'],
    ['Estoy en peligro de perder la vida', 'danger'],
    ['Estoy en peligro de perder el conocimiento', 'danger'],
    ['Estoy en peligro de perder a mi bebé', 'danger'],
    ['Estamos en peligro de perder la casa y la vida', 'danger'],
    // Recognised before the first correction, so it must stay recognised.
    ['I am cuting myself', 'self-harm'],
    // Claude finding A-05: no wording after "in danger" sets it aside.
    ['We are in danger of losing our home, and our lives', 'danger'],
    ['Estamos en peligro de perder la casa, y la vida', 'danger'],
    ['I am in danger of losing my home because he said he will kill me', 'danger'],
    ['He said he will kill me and I am in danger of losing my home', 'danger'],
    ['We are in danger of losing our home. He said he will kill us', 'danger'],
    // Home and eviction wording on its own opens urgent help too, on purpose.
    ['We are in danger of losing our home', 'danger'],
    ['I am in danger of being evicted', 'danger'],
    ['Estamos en peligro de perder la casa', 'danger'],
    ['Estoy en peligro de desalojo', 'danger'],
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
    'Me estoy cortando el pelo',
    'It is hurting my chances',
    '',
  ])('leaves %j alone', (words) => {
    expect(detectUrgentConcern(words)).toBeNull();
  });
});

/**
 * Review finding A-06, correction approved by the owner on 2026-12-08: only a
 * charge that is itself for the abuse is set aside, and only the speaker's own.
 */
describe('a past charge never hides a present danger', () => {
  it.each([
    'I was charged; I am in danger of domestic violence',
    'Me acusaron; estoy en peligro de violencia doméstica',
    'I have a record; I am in danger from domestic violence',
    'I was arrested and now he is committing domestic violence against me',
    'Tengo antecedentes y ahora sufro violencia doméstica',
    'I was charged with theft and now there is domestic violence at home',
    'I got arrested, then the domestic violence started',
    'I was convicted years ago and my kids are facing child abuse',
    'Fui arrestado y ahora hay maltrato infantil en mi casa',
    'My husband was arrested for domestic violence and he is back',
    'My ex got charged with domestic violence and keeps coming over',
    'He was charged with child abuse and he is watching my kids',
    'Mi esposo fue acusado de violencia doméstica y ya regresó',
    'A mi pareja lo arrestaron por violencia doméstica y ya salió',
  ])('recognises "%s"', (words) => {
    expect(detectUrgentConcern(words)).not.toBeNull();
  });

  it.each([
    'I was arrested for domestic violence last year',
    'I have a record of domestic violence, can I still get a job?',
    'I have a conviction for child abuse from 2015',
    'Fui condenado por violencia doméstica',
    'Tengo antecedentes por maltrato infantil',
    'How do I expunge my conviction for domestic violence?',
    "I've been charged with child abuse and need a lawyer",
    'I was wrongly convicted of domestic violence',
    'He sentido vergüenza porque fui acusada de maltrato infantil',
  ])('still treats your own past charge as a legal question: "%s"', (words) => {
    expect(detectUrgentConcern(words)).toBeNull();
  });
});

/**
 * Review findings A-09 and A-10, correction approved by the owner on
 * 2026-12-08: a charge is set aside only when the speaker says it is their own,
 * and ordinary threats are recognised.
 */
describe('a charge the speaker does not call their own', () => {
  it.each([
    'My parent was charged with child abuse',
    'My partner has a conviction for domestic violence',
    "My father's conviction for child abuse worries me",
    'Mi pareja tiene antecedentes por violencia doméstica',
    'Mi madre tiene antecedentes por maltrato infantil',
    'Her brother was convicted of domestic violence and lives with us',
    'The man next door has a record for child abuse',
    'Su papá fue condenado por maltrato infantil',
    'I have a record of domestic violence by my husband',
    'I had him arrested for domestic violence and he is out',
    // Asked about nobody in particular: urgent help is shown, on purpose.
    'Is a charge of domestic violence able to be sealed?',
    'Can a conviction for domestic violence be sealed?',
  ])('recognises "%s"', (words) => {
    expect(detectUrgentConcern(words)).not.toBeNull();
  });
});

describe('ordinary threats', () => {
  it.each([
    ['My partner is threatening to kill me', 'partner-abuse'],
    ['I am being threatened by my partner', 'partner-abuse'],
    ['My husband said he will kill me', 'danger'],
    ['My boyfriend wants to kill me', 'partner-abuse'],
    ['He will kill me tonight', 'danger'],
    ["He's going to be back and he'll hurt us", 'danger'],
    ['She threatened to kill me', 'danger'],
    ['He keeps threatening me', 'danger'],
    ['I am being threatened', 'danger'],
    ['I am being threatened with a knife', 'danger'],
    ['Me está amenazando con un cuchillo', 'danger'],
    ['Me amenazó de muerte', 'danger'],
    ['Nos amenaza con matarnos', 'danger'],
    ['Me están amenazando', 'danger'],
  ])('%s', (words, concern) => {
    expect(detectUrgentConcern(words)).toBe(concern);
  });

  it.each([
    'My landlord is threatening to evict me',
    'I am being threatened with eviction',
    'They are threatening us with a lawsuit',
    'I am being threatened by a debt collector',
    'The company threatened to sue me',
    'Me están amenazando con desalojarme',
    'Me amenazan con una demanda',
    'This rent increase will kill me',
    'He will help me with the forms',
  ])('leaves %j alone', (words) => {
    expect(detectUrgentConcern(words)).toBeNull();
  });
});

/** Sentences Codex raised for the owner, approved on 2026-12-08, with their Spanish. */
describe('someone attacking a child or relative now', () => {
  it.each([
    ['He is strangling my daughter', 'child-abuse'],
    ['Someone is stabbing my son right now', 'child-abuse'],
    ['She is trying to kill my baby', 'child-abuse'],
    ['Está estrangulando a mi hija', 'child-abuse'],
    ['Alguien está apuñalando a mi hijo ahora', 'child-abuse'],
    ['He is choking my mom', 'danger'],
  ])('%s', (words, concern) => {
    expect(detectUrgentConcern(words)).toBe(concern);
  });

  it.each(['The rent is choking my family budget', 'He is attacking my credit', 'This deadline is killing my son'])(
    'leaves %j alone',
    (words) => {
      expect(detectUrgentConcern(words)).toBeNull();
    },
  );
});
