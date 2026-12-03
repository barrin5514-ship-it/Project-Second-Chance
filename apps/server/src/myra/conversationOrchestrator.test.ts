import { describe, expect, it, vi } from 'vitest';
import { createConversationOrchestrator, type ConversationProvider } from './conversationOrchestrator';
import { createMockConversationProvider } from './conversationProvider';

const claims = [
  { citationId: 'cit_a', claim: 'Supported synthetic legal claim A.', authority: 'Synthetic Authority' },
  { citationId: 'cit_b', claim: 'Supported synthetic legal claim B.', authority: 'Synthetic Authority' },
];
const facts = [{ key: 'document-type', value: 'Synthetic adverse action notice' }];

function provider(draft?: Partial<{ answer: string; citedClaimIds: readonly string[] }>): ConversationProvider {
  return {
    id: 'mock-fake',
    respond: vi.fn(async (request) => ({
      answer: draft?.answer ?? `Synthetic answer for ${request.turns.at(-1)?.content ?? 'question'}.`,
      citedClaimIds: draft?.citedClaimIds ?? ['cit_a'],
    })),
  };
}

describe('provider-independent conversational orchestrator', () => {
  it('passes confirmed facts only with explicit consent and keeps a bounded history', async () => {
    const fake = provider();
    const orchestrator = createConversationOrchestrator(fake);
    await orchestrator.respond({
      question: 'What does this synthetic notice mean?',
      history: Array.from({ length: 20 }, (_, index) => ({
        role: index % 2 === 0 ? 'user' as const : 'assistant' as const,
        content: `turn-${index}-${'x'.repeat(1500)}`,
      })),
      consentGranted: true,
      confirmedFacts: facts,
      legalClaims: claims,
    });
    const request = vi.mocked(fake.respond).mock.calls[0]![0];
    expect(request.confirmedFacts).toEqual(facts);
    expect(request.turns.length).toBeLessThanOrEqual(8);
    expect(request.turns.every((turn) => turn.content.length <= 1000)).toBe(true);
    expect(request.turns.at(-1)?.role).toBe('user');
  });

  it('does not pass confirmed facts without consent', async () => {
    const fake = provider();
    const orchestrator = createConversationOrchestrator(fake);
    await orchestrator.respond({
      question: 'General question',
      history: [],
      consentGranted: false,
      confirmedFacts: facts,
      legalClaims: claims,
    });
    const request = vi.mocked(fake.respond).mock.calls[0]![0];
    expect(request.confirmedFacts).toEqual([]);
  });

  it('drops unsupported provider citations and adds uncertainty', async () => {
    const fake = provider({ answer: 'Draft.', citedClaimIds: ['cit_a', 'cit_unsupported'] });
    const result = await createConversationOrchestrator(fake).respond({
      question: 'Question',
      history: [],
      consentGranted: false,
      confirmedFacts: [],
      legalClaims: claims,
    });
    expect(result.citations.map((citation) => citation.citationId)).toEqual(['cit_a']);
    expect(result.uncertainty.some((entry) => /unsupported citation/i.test(entry))).toBe(true);
  });

  it('returns a safe fallback when the provider fails or returns an empty draft', async () => {
    const failing: ConversationProvider = { id: 'failing', respond: async () => { throw new Error('provider down'); } };
    const failed = await createConversationOrchestrator(failing).respond({
      question: 'Question', history: [], consentGranted: false, confirmedFacts: [], legalClaims: claims,
    });
    expect(failed.fallback).toBe(true);
    expect(failed.text).toMatch(/could not generate/i);
    expect(failed.citations).toEqual([]);

    const empty = provider({ answer: '   ' });
    const emptyResult = await createConversationOrchestrator(empty).respond({
      question: 'Question', history: [], consentGranted: false, confirmedFacts: [], legalClaims: claims,
    });
    expect(emptyResult.fallback).toBe(true);
  });

  it('returns a safe fallback for malformed provider result shapes', async () => {
    for (const malformed of [null, undefined, 'not-an-object', []]) {
      const fake: ConversationProvider = {
        id: 'malformed',
        respond: async () => malformed as never,
      };
      const result = await createConversationOrchestrator(fake).respond({
        question: 'Question', history: [], consentGranted: false, confirmedFacts: [], legalClaims: claims,
      });
      expect(result.fallback).toBe(true);
      expect(result.citations).toEqual([]);
    }
  });

  it('rejects unsupported claims returned by the deterministic mock provider', async () => {
    const result = await createConversationOrchestrator(createMockConversationProvider()).respond({
      question: 'Question', history: [], consentGranted: false, confirmedFacts: [], legalClaims: claims,
    });
    for (const citation of result.citations) {
      expect(claims.some((claim) => claim.citationId === citation.citationId)).toBe(true);
    }
  });
});
