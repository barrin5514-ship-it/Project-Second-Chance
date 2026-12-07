import type { Request, RequestHandler, Response } from 'express';
import { SESSION_REFERENCE_HEADER, type AuthDependencies } from './auth';

/**
 * A page may only mutate the account it read from. The reference is a one-way
 * label of the sign-in that produced the page (see `sessionReference`); after
 * authentication, Origin and CSRF have already passed, a missing or different
 * label means another sign-in replaced the page's session in this browser, so
 * the request is refused before any body is parsed and before any store read.
 */
export function requireSessionReference(
  auth: Pick<AuthDependencies, 'sessionReference'>,
): RequestHandler {
  return (req: Request, res: Response, next: () => void): void => {
    const current = auth.sessionReference(req);
    const supplied = req.get(SESSION_REFERENCE_HEADER);
    if (current === null || typeof supplied !== 'string' || supplied !== current) {
      res.status(409).json({ error: 'account-changed' });
      return;
    }
    next();
  };
}
