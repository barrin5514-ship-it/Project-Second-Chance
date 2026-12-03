export interface ConversationTurn {
  readonly role: 'user' | 'assistant';
  readonly content: string;
}

export interface ConfirmedFact {
  readonly key: string;
  readonly value: string;
}

export interface SupportedLegalClaim {
  readonly citationId: string;
  readonly claim: string;
  readonly authority: string;
}

export interface ProviderRequest {
  readonly turns: readonly ConversationTurn[];
  readonly confirmedFacts: readonly ConfirmedFact[];
  readonly legalClaims: readonly SupportedLegalClaim[];
}

export interface ProviderDraft {
  readonly answer: string;
  readonly citedClaimIds: readonly string[];
}

export interface ConversationProvider {
  readonly id: string;
  respond(request: ProviderRequest): Promise<ProviderDraft>;
}

export interface ConversationInput {
  readonly question: string;
  readonly history: readonly ConversationTurn[];
  readonly consentGranted: boolean;
  readonly confirmedFacts: readonly ConfirmedFact[];
  readonly legalClaims: readonly SupportedLegalClaim[];
}

export interface ConversationResult {
  readonly text: string;
  readonly citations: readonly SupportedLegalClaim[];
  readonly uncertainty: readonly string[];
  readonly fallback: boolean;
  readonly providerId: string;
}

const MAX_HISTORY = 8;
const MAX_TURN_CHARS = 1000;
const MAX_QUESTION_CHARS = 500;
const MAX_ANSWER_CHARS = 4000;
const MAX_FACTS = 20;
const MAX_CLAIMS = 20;
export const MAX_CONFIRMED_FACTS = MAX_FACTS;

function clean(value: string, max: number): string {
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max);
}

function sanitizeHistory(history: readonly ConversationTurn[]): ConversationTurn[] {
  return history
    .filter((turn) => (turn.role === 'user' || turn.role === 'assistant') && typeof turn.content === 'string')
    .map((turn) => ({ role: turn.role, content: clean(turn.content, MAX_TURN_CHARS) }))
    .filter((turn) => turn.content.length > 0)
    .slice(-(MAX_HISTORY - 1));
}

function fallback(providerId: string): ConversationResult {
  return {
    text: 'I could not generate a safe conversational response right now. I will not guess at legal information. Your original document is unchanged; try again when the local service is available.',
    citations: [],
    uncertainty: ['No provider-generated answer was accepted; the safe fallback was used.'],
    fallback: true,
    providerId,
  };
}

export function createConversationOrchestrator(provider: ConversationProvider) {
  return {
    async respond(input: ConversationInput): Promise<ConversationResult> {
      const question = clean(input.question, MAX_QUESTION_CHARS);
      if (question.length < 2) return fallback(provider.id);
      const facts: readonly ConfirmedFact[] = input.consentGranted
        ? input.confirmedFacts.slice(0, MAX_FACTS).map((fact) => ({
            key: clean(fact.key, 100),
            value: clean(fact.value, 1000),
          }))
        : [];
      const acceptedClaims: SupportedLegalClaim[] = input.legalClaims.slice(0, MAX_CLAIMS).map((claim) => ({
        citationId: clean(claim.citationId, 200),
        claim: clean(claim.claim, 1000),
        authority: clean(claim.authority, 300),
      }));
      const request: ProviderRequest = {
        turns: [...sanitizeHistory(input.history), { role: 'user', content: question }],
        confirmedFacts: facts,
        legalClaims: acceptedClaims,
      };
      let draft: ProviderDraft;
      try {
        const candidate = await Promise.race([
          provider.respond(request),
          new Promise<never>((_resolve, reject) => setTimeout(() => reject(new Error('provider-timeout')), 15_000)),
        ]);
        if (typeof candidate !== 'object' || candidate === null || Array.isArray(candidate)) {
          return fallback(provider.id);
        }
        draft = candidate;
      } catch {
        return fallback(provider.id);
      }
      const answer = typeof draft.answer === 'string' ? clean(draft.answer, MAX_ANSWER_CHARS) : '';
      if (answer.length === 0) return fallback(provider.id);
      const allowed = new Map<string, SupportedLegalClaim>();
      for (const claim of acceptedClaims) allowed.set(claim.citationId, claim);
      const cited = Array.isArray(draft.citedClaimIds) ? draft.citedClaimIds : [];
      const citations: SupportedLegalClaim[] = [];
      let unsupported = false;
      for (const citationId of cited) {
        if (typeof citationId !== 'string') continue;
        const claim = allowed.get(citationId);
        if (claim === undefined) {
          unsupported = true;
          continue;
        }
        if (!citations.some((existing) => existing.citationId === claim.citationId)) citations.push(claim);
      }
      const uncertainty: string[] = [];
      if (unsupported) uncertainty.push('Unsupported citation(s) from the provider were discarded.');
      if (facts.length === 0) uncertainty.push('No confirmed document details were used.');
      return { text: answer, citations, uncertainty, fallback: false, providerId: provider.id };
    },
  };
}
