import type { ConversationProvider } from './conversationOrchestrator';

/**
 * Provider-independent deterministic stand-in used by tests/local development.
 * It never performs network I/O and never invents legal citations.
 */
export function createMockConversationProvider(): ConversationProvider {
  return {
    id: 'mock-provider-independent',
    async respond(request) {
      const lastUser = [...request.turns].reverse().find((turn) => turn.role === 'user');
      return {
        answer: `Synthetic mock conversational response to: ${lastUser?.content ?? 'the question'}`,
        citedClaimIds: request.legalClaims.length > 0 ? [request.legalClaims[0]!.citationId] : [],
      };
    },
  };
}
