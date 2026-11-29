/**
 * MYRA-L1-A5: authenticated, bounded legal retrieval API.
 *
 * Security order: no-store -> loopback Host -> authenticated session ->
 * exact Origin -> CSRF -> per-account rate limit -> content type/length ->
 * strict JSON parser -> schema validation -> retrieval.
 * No provider, no private case data and no client-supplied identity or mappings.
 */
import express, { Router, type Request, type RequestHandler, type Response } from 'express';
import { SESSION_REFERENCE_HEADER, type AuthDependencies } from '../auth/auth';
import type { ClaimAssessment, ClaimSupportEvaluator } from './claimSupport';
import { AccountRateLimiter } from './rateLimiter';
import {
  LegalRetrievalService,
  LegalRetrievalValidationError,
  type EvidenceGate,
  type LegalRetrievalResult,
  type RetrievedPassage,
} from './retrievalService';

const PATH = '/api/legal/retrieve';
const MAX_BODY_BYTES = 2 * 1024;
const PARSER_LIMIT = '1024b';
const MAX_RESPONSE_BYTES = 8 * 1024;
const DISCLAIMER = 'Synthetic demonstration only. Legal information, not legal advice.';

export interface LegalRouterOptions {
  readonly auth: AuthDependencies;
  readonly service: LegalRetrievalService;
  readonly rateLimiter?: AccountRateLimiter;
  readonly claimSupport?: ClaimSupportEvaluator;
}

interface LegalRequest {
  readonly jurisdiction: 'GA' | 'NE';
  readonly asOf: string;
  readonly query: string;
  readonly limit: number;
}

const ALLOWED_KEYS = new Set(['jurisdiction', 'asOf', 'query', 'limit']);

function noStore(_req: Request, res: Response, next: () => void): void {
  res.setHeader('Cache-Control', 'no-store');
  next();
}

function invalid(res: Response): void {
  res.status(400).json({ error: 'invalid-request' });
}

function unavailable(res: Response): void {
  res.status(503).json({ error: 'unavailable' });
}

function parseDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match === null) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return (
    date.getUTCFullYear() === Number(match[1]) &&
    date.getUTCMonth() === Number(match[2]) - 1 &&
    date.getUTCDate() === Number(match[3])
  );
}

function readRequest(body: unknown): LegalRequest | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const record = body as Record<string, unknown>;
  if (Object.keys(record).some((key) => !ALLOWED_KEYS.has(key))) return null;
  const jurisdiction = record['jurisdiction'];
  const asOf = record['asOf'];
  const query = record['query'];
  const limitValue = record['limit'];
  if (jurisdiction !== 'GA' && jurisdiction !== 'NE') return null;
  if (!parseDate(asOf)) return null;
  if (typeof query !== 'string') return null;
  const normalized = query.trim();
  if (normalized.length === 0 || normalized.length > 200 || /[\u0000-\u001f\u007f]/.test(normalized)) {
    return null;
  }
  if (limitValue !== undefined && (!Number.isInteger(limitValue) || (limitValue as number) < 1 || (limitValue as number) > 5)) {
    return null;
  }
  return { jurisdiction, asOf, query: normalized, limit: (limitValue as number | undefined) ?? 5 };
}

function isPassage(value: unknown, request: LegalRequest): value is RetrievedPassage {
  if (typeof value !== 'object' || value === null) return false;
  const passage = value as Partial<RetrievedPassage>;
  return (
    typeof passage.sourceId === 'string' &&
    passage.sourceId.length <= 200 &&
    typeof passage.sourceVersionId === 'string' &&
    passage.sourceVersionId.length <= 200 &&
    typeof passage.authority === 'string' &&
    passage.authority.length <= 200 &&
    typeof passage.title === 'string' &&
    passage.title.length <= 200 &&
    typeof passage.officialUrl === 'string' &&
    passage.officialUrl.length <= 2048 &&
    passage.jurisdiction === request.jurisdiction &&
    typeof passage.versionLabel === 'string' &&
    passage.versionLabel.length <= 80 &&
    typeof passage.effectiveFrom === 'string' &&
    passage.effectiveFrom <= request.asOf &&
    (passage.effectiveTo === null || (typeof passage.effectiveTo === 'string' && passage.effectiveTo >= request.asOf)) &&
    passage.synthetic === true &&
    typeof passage.content === 'string' &&
    passage.content.length > 0 &&
    passage.content.length <= 400 &&
    Number.isInteger(passage.passageStart) &&
    Number.isInteger(passage.passageEnd) &&
    passage.passageStart! >= 0 &&
    passage.passageEnd! > passage.passageStart! &&
    passage.passageEnd! - passage.passageStart! === passage.content.length
  );
}

function validateResult(result: LegalRetrievalResult, request: LegalRequest): boolean {
  if (result.syntheticOnly !== true || result.claimSupport !== 'not-evaluated') return false;
  if (result.jurisdiction !== request.jurisdiction || result.asOf !== request.asOf) return false;
  if (result.status === 'ok') {
    if (result.matches.length < 1 || result.matches.length > 5) return false;
    return result.matches.every((match) => isPassage(match, request));
  }
  if (result.status === 'abstained' || result.status === 'unavailable') return result.matches.length === 0;
  return false;
}

/** A supported claim is sent only when it is well formed and stated by its own excerpt. */
function wellFormedSupport(
  assessment: ClaimAssessment | null,
  excerpt: string,
): assessment is ClaimAssessment & { approvedClaimText: string } {
  return (
    assessment !== null &&
    assessment.status === 'supported' &&
    typeof assessment.claimId === 'string' &&
    assessment.claimId.length > 0 &&
    assessment.claimId.length <= 200 &&
    typeof assessment.approvedClaimText === 'string' &&
    assessment.approvedClaimText.length > 0 &&
    assessment.approvedClaimText.length <= 1000 &&
    excerpt.includes(assessment.approvedClaimText)
  );
}

function claimStatusFor(assessment: ClaimAssessment | null, supported: boolean): string {
  if (assessment === null) return 'not-evaluated';
  if (supported) return 'supported';
  // A malformed "supported" answer is withheld, never passed on.
  return assessment.status === 'supported' ? 'insufficient' : assessment.status;
}

function assessPassage(
  claimSupport: ClaimSupportEvaluator | undefined,
  match: RetrievedPassage,
  request: LegalRequest,
  service: LegalRetrievalService,
): ClaimAssessment | null {
  return claimSupport?.evaluateApprovedPassage({
    sourceVersionId: match.sourceVersionId,
    passageStart: match.passageStart,
    passageEnd: match.passageEnd,
    content: match.content,
    asOf: request.asOf,
    jurisdiction: request.jurisdiction,
    servedVersion: (sourceVersionId) => service.sourceVersion(sourceVersionId),
  }) ?? null;
}

/**
 * Evidence-quality fallback: only passages with no approved claim mapping at
 * all are insufficient. Any assessment (supported, conflicting or withheld)
 * ends retrieval, so another method can never be used to evade conflicting
 * or inconsistent evidence. An evaluator error stops retrieval.
 */
function evidenceGate(
  claimSupport: ClaimSupportEvaluator,
  request: LegalRequest,
  service: LegalRetrievalService,
): EvidenceGate {
  return (matches) =>
    matches.some((match) => assessPassage(claimSupport, match, request, service) !== null)
      ? 'accept'
      : 'insufficient';
}

function publicResponse(
  result: LegalRetrievalResult,
  request: LegalRequest,
  claimSupport: ClaimSupportEvaluator | undefined,
  service: LegalRetrievalService,
): Record<string, unknown> {
  return {
    status: result.status,
    reason: result.reason,
    syntheticOnly: true,
    syntheticOrigin: 'synthetic-fixture',
    claimSupport: claimSupport === undefined ? 'not-evaluated' : 'evaluated',
    disclaimer: DISCLAIMER,
    query: result.query,
    jurisdiction: result.jurisdiction,
    asOf: result.asOf,
    uncertainty: result.uncertainty,
    matches: result.matches.map((match) => {
      const assessment = assessPassage(claimSupport, match, request, service);
      const supported = wellFormedSupport(assessment, match.content);
      return {
        citationId: `cit_${match.sourceVersionId}_${match.passageStart}_${match.passageEnd}`,
        sourceId: match.sourceId,
        sourceVersionId: match.sourceVersionId,
        authority: match.authority,
        title: match.title,
        officialUrl: match.officialUrl,
        officialUrlTrusted: false,
        jurisdiction: match.jurisdiction,
        versionLabel: match.versionLabel,
        effectiveFrom: match.effectiveFrom,
        effectiveTo: match.effectiveTo,
        excerpt: match.content,
        passageStart: match.passageStart,
        passageEnd: match.passageEnd,
        synthetic: true,
        claimStatus: claimStatusFor(assessment, supported),
        claim: supported
          ? {
            claimId: assessment.claimId,
            text: assessment.approvedClaimText,
            status: 'supported',
          }
          : null,
      };
    }),
  };
}

export function createLegalRouter(options: LegalRouterOptions): Router {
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
    res.setHeader('Cache-Control', 'no-store');
    if (!auth.isAuthorized(req)) {
      auth.rejectUnauthorized(req, res);
      return;
    }
    const request = readRequest(req.body);
    if (request === null) {
      invalid(res);
      return;
    }
    let result: LegalRetrievalResult;
    try {
      result = service.search(
        request,
        options.claimSupport === undefined ? {} : { evidence: evidenceGate(options.claimSupport, request, service) },
      );
    } catch (error) {
      if (error instanceof LegalRetrievalValidationError) {
        invalid(res);
      } else {
        unavailable(res);
      }
      return;
    }
    if (!validateResult(result, request)) {
      unavailable(res);
      return;
    }
    if (result.status === 'unavailable') {
      unavailable(res);
      return;
    }
    let payload: Record<string, unknown>;
    try {
      payload = publicResponse(result, request, options.claimSupport, service);
    } catch {
      unavailable(res);
      return;
    }
    if (Buffer.byteLength(JSON.stringify(payload), 'utf8') > MAX_RESPONSE_BYTES) {
      unavailable(res);
      return;
    }
    // Attest which session ran this retrieval; never send a result without it.
    const sessionReference = auth.sessionReference(req);
    if (sessionReference === null) {
      unavailable(res);
      return;
    }
    res.setHeader(SESSION_REFERENCE_HEADER, sessionReference);
    res.status(200).json(payload);
  });

  router.all(PATH, (_req: Request, res: Response) => {
    res.setHeader('Allow', 'POST');
    res.setHeader('Cache-Control', 'no-store');
    res.status(405).json({ error: 'method-not-allowed' });
  });

  return router;
}

export const LEGAL_RETRIEVE_PATH = PATH;
