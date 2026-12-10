import { describe, expect, it } from 'vitest';
import { answerQuestion } from './askCase';
import { FIXTURE_CASE } from './fixtures/fictionalCase';

const ask = (question: string, lang: 'en' | 'es' = 'en') => answerQuestion(question, FIXTURE_CASE, lang);
const ids = (answer: ReturnType<typeof ask>) =>
  answer.kind === 'matches'
    ? { events: answer.events.map((e) => e.id), issues: answer.issues.map((i) => i.id), missing: answer.missing.map((m) => m.id) }
    : null;

describe('"Ask about this case": deterministic matching over the loaded case only', () => {
  it('answers a hearing question with the hearing events and the date concern, never anything else', () => {
    const found = ids(ask('When is the hearing?'))!;
    expect(found.events).toEqual(expect.arrayContaining(['ev-hearing-notice', 'ev-hearing-order']));
    expect(found.issues).toContain('issue-date');
    expect(found.events).not.toContain('ev-employer');
  });

  it('finds a specific date by its words', () => {
    const found = ids(ask('What happened on April 21?'))!;
    expect(found.events).toContain('ev-hearing-order');
    expect(found.events).not.toContain('ev-hearing-notice');
  });

  it('answers a missing-document question from the missing list and its concern', () => {
    const found = ids(ask('Is any document missing?'))!;
    expect(found.missing).toEqual(expect.arrayContaining(['missing-service', 'missing-disposition']));
    expect(found.issues).toContain('issue-missing');
  });

  it('answers a copy question with the duplicate concern', () => {
    expect(ids(ask('Why are there two notices that look the same?'))!.issues).toContain('issue-duplicate');
  });

  it('answers a case-number question with the mismatch concern and the order that differs', () => {
    const found = ids(ask('Is the case number the same everywhere?'))!;
    expect(found.issues).toContain('issue-number');
    expect(found.events).toContain('ev-continuance');
  });

  it('answers in Spanish from the Spanish words of the case', () => {
    expect(ids(ask('¿Cuándo es la audiencia?', 'es'))!.events).toEqual(expect.arrayContaining(['ev-hearing-notice', 'ev-hearing-order']));
    expect(ids(ask('¿Falta algún documento?', 'es'))!.issues).toContain('issue-missing');
  });

  it('returns only items that exist in the loaded case (nothing generated)', () => {
    const answer = ask('hearing date')
    expect(answer.kind).toBe('matches');
    if (answer.kind !== 'matches') return;
    for (const event of answer.events) expect(FIXTURE_CASE.events).toContain(event);
    for (const issue of answer.issues) expect(FIXTURE_CASE.issues).toContain(issue);
  });

  it('declines a question the documents do not cover', () => {
    expect(ask('What is the capital of France?')).toEqual({ kind: 'none', reason: 'no-match' });
    expect(ask('zzz qqq')).toEqual({ kind: 'none', reason: 'no-match' });
  });

  it('declines questions that ask for a prediction, a conclusion or advice, even when they mention the case', () => {
    for (const question of [
      'Will I win my hearing?',
      'Should I plead guilty at the hearing?',
      'What are my chances at the April 14 hearing?',
      'Am I eligible to have this record sealed?',
      'What sentence will I get?',
    ]) {
      expect(ask(question), question).toEqual({ kind: 'none', reason: 'advice' });
    }
    expect(ask('¿Voy a ganar la audiencia?', 'es')).toEqual({ kind: 'none', reason: 'advice' });
    expect(ask('¿Debo declararme culpable?', 'es')).toEqual({ kind: 'none', reason: 'advice' });
  });

  it('says nothing for an empty question', () => {
    expect(ask('   ')).toEqual({ kind: 'none', reason: 'empty' });
  });

  it('is repeatable: the same question always gives the same answer', () => {
    expect(ask('hearing')).toEqual(ask('hearing'));
  });

  it('caps what it returns so the answer stays readable', () => {
    const answer = ask('hearing order notice date number copy missing');
    if (answer.kind === 'matches') expect(answer.events.length + answer.issues.length + answer.missing.length).toBeLessThanOrEqual(8);
  });
});
