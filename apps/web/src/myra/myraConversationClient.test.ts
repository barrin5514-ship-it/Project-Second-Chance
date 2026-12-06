import { describe, expect, it } from 'vitest';
import { createSimulatedConversationClient, toSingleLineQuestion, type MyraConversationTurn } from './myraConversationClient';

const client = () => createSimulatedConversationClient({ delayMs: 0 });

describe('simulated Myra conversation client', () => {
  it('discloses that it is a simulation with no provider', async () => {
    const reply = await client().converse({ question: 'Where can I find help?', history: [], jurisdiction: 'GA' });
    expect(client().simulated).toBe(true);
    expect(reply?.simulated).toBe(true);
    expect(reply?.synthetic).toBe(true);
    expect(reply?.providerId).toBe('local-simulated-mock');
    expect(reply?.disclaimer).toMatch(/simulated/i);
    expect(reply?.disclaimer).toMatch(/not legal advice/i);
  });

  it('is deterministic for the same question and history', async () => {
    const input = { question: 'What does this notice mean?', history: [], jurisdiction: 'GA' as const };
    const first = await client().converse(input);
    const second = await client().converse(input);
    expect(first).toEqual(second);
    expect(first?.text.length).toBeGreaterThan(0);
  });

  it('acknowledges earlier turns so follow-ups read naturally', async () => {
    const history: MyraConversationTurn[] = [
      { role: 'user', content: 'What does this notice mean?' },
      { role: 'assistant', content: 'A synthetic answer.' },
    ];
    const opening = await client().converse({ question: 'Can you say more?', history: [], jurisdiction: 'GA' });
    const followUp = await client().converse({ question: 'Can you say more?', history, jurisdiction: 'GA' });
    expect(followUp?.text).not.toBe(opening?.text);
    expect(followUp?.text).toMatch(/what does this notice mean\?/i);
  });

  it('never claims to have used confirmed document details, even with a case selected', async () => {
    const reply = await client().converse({
      question: 'What does my notice say?',
      history: [],
      jurisdiction: 'GA',
      caseId: 'case_AAAAAAAAAAAAAAAAAAAAAA',
    });
    expect(reply?.usedConfirmedEntries).toBe(0);
    expect(reply?.text).toMatch(/did not read/i);
  });

  it('uses the safe fallback instead of deciding eligibility, deadlines or outcomes', async () => {
    for (const question of ['Am I eligible for expungement?', 'When is my deadline?', 'Will I win my case?']) {
      const reply = await client().converse({ question, history: [], jurisdiction: 'GA' });
      expect(reply?.fallback).toBe(true);
      expect(reply?.citations).toEqual([]);
      expect(reply?.text).toMatch(/cannot decide/i);
    }
  });

  it('labels every citation as a synthetic demonstration source', async () => {
    const reply = await client().converse({ question: 'Where can I find help?', history: [], jurisdiction: 'GA' });
    expect(reply?.citations.length).toBeGreaterThan(0);
    for (const citation of reply?.citations ?? []) expect(citation.authority).toMatch(/synthetic/i);
  });

  it('rejects out-of-contract input the server route would refuse', async () => {
    const tooLong = 'x'.repeat(201);
    const turns: MyraConversationTurn[] = Array.from({ length: 9 }, () => ({ role: 'user', content: 'hi' }));
    expect(await client().converse({ question: ' ', history: [], jurisdiction: 'GA' })).toBeNull();
    expect(await client().converse({ question: tooLong, history: [], jurisdiction: 'GA' })).toBeNull();
    expect(await client().converse({ question: 'Hello there', history: turns, jurisdiction: 'GA' })).toBeNull();
  });

  it('still rejects line breaks like the route, and the single-line helper makes such text sendable', async () => {
    const multiLine = 'Where can I\r\nfind help?';
    expect(await client().converse({ question: multiLine, history: [], jurisdiction: 'GA' })).toBeNull();
    expect(toSingleLineQuestion(multiLine)).toBe('Where can I find help?');
    const reply = await client().converse({ question: toSingleLineQuestion(multiLine), history: [], jurisdiction: 'GA' });
    expect(reply?.fallback).toBe(false);
  });

  it('can simulate a service failure for demonstration of the error state', async () => {
    const failing = createSimulatedConversationClient({ delayMs: 0, fail: () => true });
    expect(await failing.converse({ question: 'Where can I find help?', history: [], jurisdiction: 'GA' })).toBeNull();
  });
});
