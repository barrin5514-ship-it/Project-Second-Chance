import express, { Router, type Request, type RequestHandler, type Response } from 'express';
import type { AuthDependencies } from '../auth/auth';
import { AccountRateLimiter } from '../legal/rateLimiter';
import type { MyraConsentStore } from './myraConsentStore';
import type { MyraContext } from './myraContext';
import { composeMyraGuidance } from './myraGuidance';
import type { MyraLegalRetriever } from './myraLegal';
import { createConversationOrchestrator, MAX_CONFIRMED_FACTS, type ConversationProvider, type ConversationTurn } from './conversationOrchestrator';

const CASE_ID = /^case_[A-Za-z0-9_-]{22}$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MAX_BODY_BYTES = 2 * 1024;
const MAX_QUERY = 200;
const MAX_CONVERSATION_BODY_BYTES = 8 * 1024;
const MAX_HISTORY = 8;

export interface MyraRouterOptions {
  readonly auth: AuthDependencies;
  readonly consent: MyraConsentStore;
  readonly readContext: (ownerId: string, caseId: string) => MyraContext | null;
  readonly legal: MyraLegalRetriever;
  readonly conversation?: ConversationProvider;
  readonly rateLimiter?: AccountRateLimiter;
  readonly now?: () => number;
}

function noStore(_req: Request, res: Response, next: () => void): void {
  res.setHeader('Cache-Control', 'no-store');
  next();
}

function generic(res: Response, status: number, error: string): void {
  res.status(status).json({ error });
}

function ownerOf(req: Request): string | null {
  return typeof req.user?.id === 'string' ? req.user.id : null;
}

function validDate(value: string): boolean {
  const match = DATE.exec(value);
  if (match === null) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return (
    date.getUTCFullYear() === Number(match[1]) &&
    date.getUTCMonth() === Number(match[2]) - 1 &&
    date.getUTCDate() === Number(match[3])
  );
}

function isoToday(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function createMyraRouter(options: MyraRouterOptions): Router {
  const { auth } = options;
  const router = Router();
  const limiter = options.rateLimiter ?? new AccountRateLimiter({ limit: 20, windowMs: 60_000 });
  const parser = express.json({ limit: '2kb', type: 'application/json', strict: true });
  const conversationParser = express.json({ limit: '8kb', type: 'application/json', strict: true });
  const readAuth: RequestHandler[] = [auth.requireLoopbackHost, auth.requireAuth];
  const mutateAuth: RequestHandler[] = [
    auth.requireLoopbackHost,
    auth.requireAuth,
    auth.requireExactOrigin,
    auth.csrfProtection,
  ];
  const headers: RequestHandler = (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const reference = auth.sessionReference(req);
    if (reference !== null) res.setHeader('X-PSC-Session-Ref', reference);
    next();
  };

  router.get('/api/myra/consent', headers, ...readAuth, (req, res) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) return generic(res, 401, 'unauthenticated');
    res.status(200).json({ documentGuidance: options.consent.isGranted(ownerId), synthetic: true });
  });

  router.post('/api/myra/consent', headers, ...mutateAuth, (req, res) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) return generic(res, 401, 'unauthenticated');
    try {
      options.consent.grant(ownerId);
    } catch {
      return generic(res, 503, 'unavailable');
    }
    res.status(200).json({ documentGuidance: true, synthetic: true });
  });

  router.delete('/api/myra/consent', headers, ...mutateAuth, (req, res) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) return generic(res, 401, 'unauthenticated');
    try {
      options.consent.revoke(ownerId);
    } catch {
      return generic(res, 503, 'unavailable');
    }
    res.status(200).json({ documentGuidance: false, synthetic: true });
  });

  const guidanceChecks: RequestHandler[] = [
    headers,
    auth.requireLoopbackHost,
    auth.requireAuth,
    auth.requireExactOrigin,
    auth.csrfProtection,
    limiter.middleware,
    (req, res, next) => {
      const length = Number(req.headers['content-length']);
      if (Number.isFinite(length) && length > MAX_BODY_BYTES) return generic(res, 413, 'request-too-large');
      if (!String(req.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
        return generic(res, 415, 'unsupported-media-type');
      }
      next();
    },
    parser,
  ];

  router.post('/api/myra/guidance', ...guidanceChecks, (req, res) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) return generic(res, 401, 'unauthenticated');
    const body = req.body;
    if (typeof body !== 'object' || body === null || Array.isArray(body)) return generic(res, 400, 'invalid-request');
    const record = body as Record<string, unknown>;
    const allowed = new Set(['caseId', 'query', 'jurisdiction', 'asOf']);
    if (Object.keys(record).some((key) => !allowed.has(key))) return generic(res, 400, 'invalid-request');
    const query = typeof record['query'] === 'string' ? record['query'].trim() : '';
    if (query.length < 2 || query.length > MAX_QUERY || /[\u0000-\u001f\u007f]/.test(query)) {
      return generic(res, 400, 'invalid-request');
    }
    const jurisdictionValue = record['jurisdiction'] ?? 'GA';
    if (jurisdictionValue !== 'GA' && jurisdictionValue !== 'NE') return generic(res, 400, 'invalid-request');
    const caseIdValue = record['caseId'];
    if (caseIdValue !== undefined && (typeof caseIdValue !== 'string' || !CASE_ID.test(caseIdValue))) {
      return generic(res, 400, 'invalid-request');
    }
    const asOf = record['asOf'] === undefined ? isoToday(options.now?.() ?? Date.now()) : record['asOf'];
    if (typeof asOf !== 'string' || !validDate(asOf)) return generic(res, 400, 'invalid-request');

    const consentGranted = options.consent.isGranted(ownerId);
    let context: MyraContext | null = null;
    if (consentGranted && typeof caseIdValue === 'string') {
      try {
        context = options.readContext(ownerId, caseIdValue);
      } catch {
        return generic(res, 503, 'unavailable');
      }
      if (context === null) return generic(res, 404, 'not-found');
    }
    let legal;
    try {
      legal = options.legal.retrieve({ query, jurisdiction: jurisdictionValue, asOf });
    } catch {
      return generic(res, 503, 'unavailable');
    }
    const result = composeMyraGuidance({
      query,
      jurisdiction: jurisdictionValue,
      consentGranted,
      context,
      legal,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      ...result,
      disclaimer: 'Local synthetic demonstration. Legal information, not legal advice.',
      contentIsData: true,
    });
  });

  const conversationChecks: RequestHandler[] = [
    headers,
    auth.requireLoopbackHost,
    auth.requireAuth,
    auth.requireExactOrigin,
    auth.csrfProtection,
    limiter.middleware,
    (req, res, next) => {
      const length = Number(req.headers['content-length']);
      if (Number.isFinite(length) && length > MAX_CONVERSATION_BODY_BYTES) return generic(res, 413, 'request-too-large');
      if (!String(req.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
        return generic(res, 415, 'unsupported-media-type');
      }
      next();
    },
    conversationParser,
  ];

  router.post('/api/myra/conversation', ...conversationChecks, async (req, res) => {
    const provider = options.conversation;
    if (provider === undefined) return generic(res, 404, 'not-found');
    const ownerId = ownerOf(req);
    if (ownerId === null) return generic(res, 401, 'unauthenticated');
    const body = req.body;
    if (typeof body !== 'object' || body === null || Array.isArray(body)) return generic(res, 400, 'invalid-request');
    const record = body as Record<string, unknown>;
    const allowed = new Set(['caseId', 'question', 'history', 'jurisdiction', 'asOf']);
    if (Object.keys(record).some((key) => !allowed.has(key))) return generic(res, 400, 'invalid-request');
    const question = typeof record['question'] === 'string' ? record['question'].trim() : '';
    if (question.length < 2 || question.length > MAX_QUERY || /[\u0000-\u001f\u007f]/.test(question)) {
      return generic(res, 400, 'invalid-request');
    }
    const jurisdictionValue = record['jurisdiction'] ?? 'GA';
    if (jurisdictionValue !== 'GA' && jurisdictionValue !== 'NE') return generic(res, 400, 'invalid-request');
    const caseIdValue = record['caseId'];
    if (caseIdValue !== undefined && (typeof caseIdValue !== 'string' || !CASE_ID.test(caseIdValue))) {
      return generic(res, 400, 'invalid-request');
    }
    const rawHistory = record['history'];
    if (
      rawHistory !== undefined &&
      (!Array.isArray(rawHistory) || rawHistory.length > MAX_HISTORY)
    ) {
      return generic(res, 400, 'invalid-request');
    }
    const history: ConversationTurn[] = [];
    if (Array.isArray(rawHistory)) {
      for (const turn of rawHistory) {
        if (typeof turn !== 'object' || turn === null || Array.isArray(turn)) return generic(res, 400, 'invalid-request');
        const item = turn as Record<string, unknown>;
        const role = item['role'];
        const content = item['content'];
        if (role !== 'user' && role !== 'assistant') return generic(res, 400, 'invalid-request');
        if (typeof content !== 'string' || content.length < 1 || content.length > 1000) {
          return generic(res, 400, 'invalid-request');
        }
        history.push({ role, content });
      }
    }
    const asOf = record['asOf'] === undefined ? isoToday(options.now?.() ?? Date.now()) : record['asOf'];
    if (typeof asOf !== 'string' || !validDate(asOf)) return generic(res, 400, 'invalid-request');

    const consentGranted = options.consent.isGranted(ownerId);
    let context: MyraContext | null = null;
    if (consentGranted && typeof caseIdValue === 'string') {
      try {
        context = options.readContext(ownerId, caseIdValue);
      } catch {
        return generic(res, 503, 'unavailable');
      }
      if (context === null) return generic(res, 404, 'not-found');
    }
    let legal;
    try {
      legal = options.legal.retrieve({ query: question, jurisdiction: jurisdictionValue, asOf });
    } catch {
      return generic(res, 503, 'unavailable');
    }
    const facts = consentGranted && context !== null
      ? context.entries.map((entry) => ({ key: entry.key, value: entry.value }))
      : [];
    const claims = legal.citations.map((citation) => ({
      citationId: citation.citationId,
      claim: citation.claim,
      authority: citation.authority,
    }));
    const result = await createConversationOrchestrator(provider).respond({
      question,
      history,
      consentGranted,
      confirmedFacts: facts,
      legalClaims: claims,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      ...result,
      usedConfirmedEntries: result.fallback ? 0 : Math.min(facts.length, MAX_CONFIRMED_FACTS),
      consentGranted,
      sourceUncertainty: legal.uncertainty,
      disclaimer: 'Local synthetic demonstration. Legal information, not legal advice.',
      contentIsData: true,
      synthetic: true,
    });
  });

  return router;
}
