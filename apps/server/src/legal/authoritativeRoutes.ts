/**
 * Authoritative legal retrieval API — separate from the synthetic demonstration
 * route. Same security order as the synthetic route: no-store -> loopback Host
 * -> authenticated session -> exact Origin -> CSRF -> per-account rate limit ->
 * content type/length -> strict JSON parser -> schema validation -> retrieval.
 *
 * Every match is labelled `origin: 'authoritative'` and `synthetic: false` and
 * carries a real https official URL. Nothing here can serve synthetic fixtures.
 */
import express, { Router, type Request, type RequestHandler, type Response } from 'express';
import type { AuthDependencies } from '../auth/auth';
import { AccountRateLimiter } from './rateLimiter';
import {
  AuthoritativeLegalService,
  AuthoritativeValidationError,
  type AuthoritativeResult,
} from './authoritativeRetrieval';

const PATH = '/api/legal/official';
const MAX_BODY_BYTES = 2 * 1024;
const PARSER_LIMIT = '1024b';
const MAX_QUERY = 200;

export interface AuthoritativeLegalRouterOptions {
  readonly auth: AuthDependencies;
  readonly service: AuthoritativeLegalService;
  readonly rateLimiter?: AccountRateLimiter;
}

interface OfficialRequest {
  readonly query: string;
  readonly lang: 'en' | 'es';
  readonly jurisdiction?: 'GA' | 'NE' | 'US';
  readonly limit?: number;
}

const ALLOWED_KEYS = new Set(['query', 'lang', 'jurisdiction', 'limit']);

function noStore(_req: Request, res: Response, next: () => void): void {
  res.setHeader('Cache-Control', 'no-store');
  next();
}

function invalid(res: Response): void {
  res.status(400).json({ error: 'invalid-request' });
}

function readRequest(body: unknown): OfficialRequest | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const record = body as Record<string, unknown>;
  if (Object.keys(record).some((key) => !ALLOWED_KEYS.has(key))) return null;
  const query = record['query'];
  const lang = record['lang'];
  const jurisdiction = record['jurisdiction'];
  const limit = record['limit'];
  if (typeof query !== 'string') return null;
  const normalized = query.trim();
  if (normalized.length === 0 || normalized.length > MAX_QUERY) return null;
  if (/[\u0000-\u001f\u007f]/.test(normalized)) return null;
  if (lang !== 'en' && lang !== 'es') return null;
  if (jurisdiction !== undefined && jurisdiction !== 'GA' && jurisdiction !== 'NE' && jurisdiction !== 'US') return null;
  if (limit !== undefined && (!Number.isInteger(limit) || (limit as number) < 1 || (limit as number) > 5)) return null;
  return {
    query: normalized,
    lang,
    ...(jurisdiction === undefined ? {} : { jurisdiction }),
    ...(limit === undefined ? {} : { limit: limit as number }),
  };
}

function payload(result: AuthoritativeResult): Record<string, unknown> {
  return {
    status: result.status,
    reason: result.reason,
    language: result.language,
    syntheticOnly: false,
    origin: 'authoritative',
    disclaimer: result.disclaimer,
    matches: result.matches.map((match) => ({
      citationId: match.citationId,
      sourceId: match.sourceId,
      authority: match.authority,
      title: match.title,
      officialUrl: match.officialUrl,
      jurisdiction: match.jurisdiction,
      scenarios: match.scenarios,
      summary: match.summary,
      limitations: match.limitations,
      reviewedAt: match.reviewedAt,
      origin: match.origin,
      synthetic: match.synthetic,
    })),
  };
}

export function createAuthoritativeLegalRouter(options: AuthoritativeLegalRouterOptions): Router {
  const { auth, service } = options;
  const limiter = options.rateLimiter ?? new AccountRateLimiter();
  const router = Router();
  const parser = express.json({ limit: PARSER_LIMIT, type: 'application/json', strict: true });

  const checks: RequestHandler[] = [
    noStore,
    auth.requireLoopbackHost,
    auth.requireAuth,
    auth.requireExactOrigin,
    auth.csrfProtection,
    limiter.middleware,
    (req, res, next) => {
      const length = Number(req.headers['content-length']);
      if (Number.isFinite(length) && length > MAX_BODY_BYTES) {
        res.status(413).json({ error: 'request-too-large' });
        return;
      }
      const contentType = String(req.headers['content-type'] ?? '').toLowerCase();
      if (!contentType.startsWith('application/json')) {
        res.status(415).json({ error: 'unsupported-media-type' });
        return;
      }
      next();
    },
    parser,
  ];

  router.post(PATH, ...checks, (req: Request, res: Response) => {
    const body = readRequest(req.body);
    if (body === null) {
      invalid(res);
      return;
    }
    let result: AuthoritativeResult;
    try {
      result = service.search(body);
    } catch (error) {
      if (error instanceof AuthoritativeValidationError) {
        invalid(res);
        return;
      }
      res.status(503).json({ error: 'unavailable' });
      return;
    }
    res.status(200).json(payload(result));
  });

  router.use((error: unknown, _req: Request, res: Response, next: () => void) => {
    if (res.headersSent) {
      next();
      return;
    }
    const value = error as { type?: unknown; status?: unknown } | null;
    if (value?.type === 'entity.too.large') {
      res.status(413).json({ error: 'request-too-large' });
      return;
    }
    if (typeof value?.status === 'number' && value.status >= 400 && value.status < 500) {
      const status = value.status;
      const code = status === 401 ? 'unauthenticated' : status === 403 ? 'forbidden' : status === 429 ? 'rate-limited' : 'invalid-request';
      res.status(status).json({ error: code });
      return;
    }
    res.status(503).json({ error: 'unavailable' });
  });

  return router;
}
