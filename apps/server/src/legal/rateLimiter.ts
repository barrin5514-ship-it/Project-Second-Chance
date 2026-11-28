/**
 * Bounded, process-local account rate limiter for the legal API.
 *
 * Unauthenticated requests never reach this limiter. Active counters are never
 * evicted to make room: at capacity a new account is refused closed. Memory is
 * bounded by maxAccounts; expired entries are removed on each request.
 */
import type { NextFunction, Request, RequestHandler, Response } from 'express';

export interface AccountRateLimiterOptions {
  readonly windowMs?: number;
  readonly limit?: number;
  readonly maxAccounts?: number;
  readonly now?: () => number;
}

interface Counter {
  count: number;
  resetAt: number;
}

export class AccountRateLimiter {
  readonly #windowMs: number;
  readonly #limit: number;
  readonly #maxAccounts: number;
  readonly #now: () => number;
  readonly #counters = new Map<string, Counter>();

  constructor(options: AccountRateLimiterOptions = {}) {
    this.#windowMs = options.windowMs ?? 60_000;
    this.#limit = options.limit ?? 20;
    this.#maxAccounts = options.maxAccounts ?? 1000;
    this.#now = options.now ?? Date.now;
  }

  readonly middleware: RequestHandler = (req: Request, res: Response, next: NextFunction) => {
    const userId = typeof req.user?.id === 'string' ? req.user.id : null;
    if (userId === null) {
      res.status(401).json({ error: 'unauthenticated' });
      return;
    }
    const now = this.#now();
    for (const [key, counter] of this.#counters) {
      if (counter.resetAt <= now) this.#counters.delete(key);
    }
    const existing = this.#counters.get(userId);
    if (existing === undefined && this.#counters.size >= this.#maxAccounts) {
      res.setHeader('Retry-After', String(Math.ceil(this.#windowMs / 1000)));
      res.setHeader('Cache-Control', 'no-store');
      res.status(429).json({ error: 'rate-limited' });
      return;
    }
    const counter = existing ?? { count: 0, resetAt: now + this.#windowMs };
    if (counter.count >= this.#limit) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((counter.resetAt - now) / 1000))));
      res.setHeader('Cache-Control', 'no-store');
      res.status(429).json({ error: 'rate-limited' });
      return;
    }
    counter.count += 1;
    this.#counters.set(userId, counter);
    res.setHeader('RateLimit-Limit', String(this.#limit));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, this.#limit - counter.count)));
    res.setHeader('RateLimit-Reset', String(Math.ceil(counter.resetAt / 1000)));
    next();
  };

  get size(): number {
    return this.#counters.size;
  }
}
