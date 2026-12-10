import express, {
  Router,
  type Request,
  type RequestHandler,
  type Response,
  type Router as ExpressRouter,
} from 'express';
import { SESSION_REFERENCE_HEADER, type AuthDependencies } from '../auth/auth';
import { requireSessionReference } from '../auth/sessionBinding';
import { sendTooLarge } from '../security/bodyLimit';
import { validateCorrectionInput } from './corrections';
import { CASE_REVIEW_PACK } from './pack';
import type { CaseReviewStore } from './store';

export const CASE_REVIEW_PATH = '/api/case-review';
const MAX_CORRECTION_BODY_BYTES = 2048;

export interface CaseReviewRouterOptions {
  readonly auth: AuthDependencies;
  /** Null while private storage is unavailable; every storage route fails closed. */
  readonly service: () => CaseReviewStore | null;
}

function ownerOf(req: Request): string | null {
  return typeof req.user?.id === 'string' ? req.user.id : null;
}

function generic(res: Response, status: number, code: string): void {
  res.status(status).json({ error: code });
}

export function createCaseReviewRouter(options: CaseReviewRouterOptions): ExpressRouter {
  const { auth } = options;
  const router = Router();

  const headers: RequestHandler = (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    const reference = auth.sessionReference(req);
    if (reference !== null) res.setHeader(SESSION_REFERENCE_HEADER, reference);
    next();
  };
  const readChecks: RequestHandler[] = [headers, auth.requireLoopbackHost, auth.requireAuth];
  const mutationChecks: RequestHandler[] = [
    headers,
    auth.requireLoopbackHost,
    auth.requireAuth,
    auth.requireExactOrigin,
    auth.csrfProtection,
    requireSessionReference(auth),
  ];
  const parser = express.json({ limit: '2kb', type: 'application/json', strict: true });
  const requireJson: RequestHandler = (req, res, next) => {
    const mediaType = String(req.headers['content-type'] ?? '')
      .split(';', 1)[0]
      ?.trim()
      .toLowerCase();
    if (mediaType !== 'application/json') {
      generic(res, 415, 'unsupported-media-type');
      return;
    }
    next();
  };
  const limitLength: RequestHandler = (req, res, next) => {
    const length = Number(req.headers['content-length']);
    if (Number.isFinite(length) && length > MAX_CORRECTION_BODY_BYTES) {
      sendTooLarge(req, res);
      return;
    }
    next();
  };
  const correctionChecks: RequestHandler[] = [
    ...mutationChecks,
    requireJson,
    limitLength,
    parser,
  ];

  const languageOf = (req: Request): 'en' | 'es' | null => {
    const value = req.query['lang'];
    return value === 'en' || value === 'es' ? value : null;
  };
  const digestOf = (req: Request): string | null => {
    const value = req.query['digest'];
    return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) ? value : null;
  };

  router.get(`${CASE_REVIEW_PATH}/pack`, ...readChecks, (_req: Request, res: Response) => {
    res.status(200).json({
      title: CASE_REVIEW_PACK.titleEn,
      titleEn: CASE_REVIEW_PACK.titleEn,
      titleEs: CASE_REVIEW_PACK.titleEs,
      caseNumber: CASE_REVIEW_PACK.caseNumber,
      documents: CASE_REVIEW_PACK.documents,
    });
  });

  router.post(`${CASE_REVIEW_PATH}/open`, ...mutationChecks, (req: Request, res: Response) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) return generic(res, 401, 'unauthenticated');
    const service = options.service();
    if (service === null) return generic(res, 503, 'unavailable');
    try {
      res.status(200).json(service.open(ownerId));
    } catch {
      generic(res, 503, 'unavailable');
    }
  });

  router.put(
    `${CASE_REVIEW_PATH}/:caseId/events/:eventId`,
    ...correctionChecks,
    (req: Request, res: Response) => {
      const ownerId = ownerOf(req);
      if (ownerId === null) return generic(res, 401, 'unauthenticated');
      const validation = validateCorrectionInput(req.body);
      if (!validation.ok) return generic(res, 400, 'invalid-request');
      const service = options.service();
      if (service === null) return generic(res, 503, 'unavailable');
      const caseId = req.params['caseId'] ?? '';
      const eventId = req.params['eventId'] ?? '';
      try {
        const result = service.correct(ownerId, caseId, eventId, validation.value);
        if (result.status === 'not-found') return generic(res, 404, 'not-found');
        if (result.status === 'invalid') return generic(res, 400, 'invalid-request');
        if (result.status === 'unavailable') return generic(res, 503, 'unavailable');
        if (result.status !== 'stored') return generic(res, 503, 'unavailable');
        const view = service.read(ownerId, caseId);
        const event = view?.events.find((item) => item.id === eventId);
        if (event === undefined) return generic(res, 404, 'not-found');
        res.status(200).json(event);
      } catch {
        generic(res, 503, 'unavailable');
      }
    },
  );

  router.delete(
    `${CASE_REVIEW_PATH}/:caseId/events/:eventId/correction`,
    ...mutationChecks,
    (req: Request, res: Response) => {
      const ownerId = ownerOf(req);
      if (ownerId === null) return generic(res, 401, 'unauthenticated');
      const service = options.service();
      if (service === null) return generic(res, 503, 'unavailable');
      try {
        const result = service.deleteCorrection(
          ownerId,
          req.params['caseId'] ?? '',
          req.params['eventId'] ?? '',
        );
        if (result.status === 'deleted') return res.status(204).end();
        if (result.status === 'not-found') return generic(res, 404, 'not-found');
        if (result.status === 'invalid') return generic(res, 400, 'invalid-request');
        generic(res, 503, 'unavailable');
      } catch {
        generic(res, 503, 'unavailable');
      }
    },
  );

  router.get(`${CASE_REVIEW_PATH}/:caseId`, ...readChecks, (req: Request, res: Response) => {
    const ownerId = ownerOf(req);
    if (ownerId === null) return generic(res, 401, 'unauthenticated');
    const service = options.service();
    if (service === null) return generic(res, 503, 'unavailable');
    try {
      const view = service.read(ownerId, req.params['caseId'] ?? '');
      if (view === null) return generic(res, 404, 'not-found');
      res.status(200).json(view);
    } catch {
      generic(res, 503, 'unavailable');
    }
  });

  router.post(
    `${CASE_REVIEW_PATH}/:caseId/report/preview`,
    ...mutationChecks,
    (req: Request, res: Response) => {
      const ownerId = ownerOf(req);
      if (ownerId === null) return generic(res, 401, 'unauthenticated');
      const lang = languageOf(req);
      if (lang === null) return generic(res, 400, 'invalid-request');
      const service = options.service();
      if (service === null) return generic(res, 503, 'unavailable');
      try {
        const preview = service.preview(ownerId, req.params['caseId'] ?? '', lang);
        if (preview === null) return generic(res, 404, 'not-found');
        res.status(200).json({ digest: preview.digest, sections: preview.sections });
      } catch {
        generic(res, 503, 'unavailable');
      }
    },
  );

  router.post(
    `${CASE_REVIEW_PATH}/:caseId/report/approve`,
    ...correctionChecks,
    (req: Request, res: Response) => {
      const ownerId = ownerOf(req);
      if (ownerId === null) return generic(res, 401, 'unauthenticated');
      if (typeof req.body !== 'object' || req.body === null || Array.isArray(req.body)) {
        return generic(res, 400, 'invalid-request');
      }
      const record = req.body as Record<string, unknown>;
      const keys = Object.keys(record);
      const digest = record['digest'];
      if (keys.length !== 1 || keys[0] !== 'digest' || typeof digest !== 'string') {
        return generic(res, 400, 'invalid-request');
      }
      if (!/^[a-f0-9]{64}$/.test(digest)) return generic(res, 400, 'invalid-request');
      const service = options.service();
      if (service === null) return generic(res, 503, 'unavailable');
      try {
        const result = service.approve(ownerId, req.params['caseId'] ?? '', digest);
        if (result === 'not-found') return generic(res, 404, 'not-found');
        if (result === 'digest-mismatch') return generic(res, 409, 'report-digest-mismatch');
        if (result === 'unavailable') return generic(res, 503, 'unavailable');
        res.status(200).json({ approved: true });
      } catch {
        generic(res, 503, 'unavailable');
      }
    },
  );

  router.get(
    `${CASE_REVIEW_PATH}/:caseId/report.pdf`,
    ...readChecks,
    (req: Request, res: Response) => {
      const ownerId = ownerOf(req);
      if (ownerId === null) return generic(res, 401, 'unauthenticated');
      const lang = languageOf(req);
      if (lang === null) return generic(res, 400, 'invalid-request');
      const digest = digestOf(req);
      if (digest === null) return generic(res, 409, 'report-not-approved');
      const service = options.service();
      if (service === null) return generic(res, 503, 'unavailable');
      void (async () => {
        try {
          const result = await service.reportPdf(
            ownerId,
            req.params['caseId'] ?? '',
            lang,
            digest,
          );
          if (result.status === 'not-found') return generic(res, 404, 'not-found');
          if (result.status === 'conflict') return generic(res, 409, 'report-not-approved');
          if (result.status !== 'ok') return generic(res, 503, 'unavailable');
          res.setHeader('Content-Type', 'application/pdf');
          res.setHeader('Content-Length', String(result.bytes.length));
          res.setHeader(
            'Content-Disposition',
            `attachment; filename="case-review-report-${lang}.pdf"`,
          );
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader('Cache-Control', 'no-store');
          res.status(200).send(result.bytes);
        } catch {
          generic(res, 503, 'unavailable');
        }
      })();
    },
  );

  const methodNotAllowed = (allow: string): RequestHandler => (_req, res) => {
    res.setHeader('Allow', allow);
    res.setHeader('Cache-Control', 'no-store');
    generic(res, 405, 'method-not-allowed');
  };
  router.all(`${CASE_REVIEW_PATH}/pack`, methodNotAllowed('GET'));
  router.all(`${CASE_REVIEW_PATH}/open`, methodNotAllowed('POST'));
  router.all(
    `${CASE_REVIEW_PATH}/:caseId/events/:eventId/correction`,
    methodNotAllowed('DELETE'),
  );
  router.all(`${CASE_REVIEW_PATH}/:caseId/events/:eventId`, methodNotAllowed('PUT'));
  router.all(
    `${CASE_REVIEW_PATH}/:caseId/report/preview`,
    methodNotAllowed('POST'),
  );
  router.all(
    `${CASE_REVIEW_PATH}/:caseId/report/approve`,
    methodNotAllowed('POST'),
  );
  router.all(`${CASE_REVIEW_PATH}/:caseId/report.pdf`, methodNotAllowed('GET'));
  router.all(`${CASE_REVIEW_PATH}/:caseId`, methodNotAllowed('GET'));

  router.use((error: unknown, _req: Request, res: Response, next: () => void) => {
    if (res.headersSent) {
      next();
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    const value = error as { type?: unknown; status?: unknown } | null;
    if (value?.type === 'entity.too.large') {
      generic(res, 413, 'request-too-large');
      return;
    }
    if (typeof value?.status === 'number' && value.status >= 400 && value.status < 500) {
      generic(
        res,
        value.status,
        value.status === 401
          ? 'unauthenticated'
          : value.status === 403
            ? 'forbidden'
            : 'invalid-request',
      );
      return;
    }
    generic(res, 503, 'unavailable');
  });

  return router;
}
