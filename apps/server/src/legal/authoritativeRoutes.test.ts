import express, { type NextFunction, type Request, type Response } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { AuthDependencies } from '../auth/auth';
import { AccountRateLimiter } from './rateLimiter';
import { AuthoritativeLegalService } from './authoritativeRetrieval';
import { createAuthoritativeLegalRouter } from './authoritativeRoutes';

const HOST = '127.0.0.1:3001';
const ORIGIN = 'http://127.0.0.1:5173';
const CSRF = 'csrf-test';

function fakeAuth(): AuthDependencies {
  return {
    requireLoopbackHost: (req: Request, res: Response, next: NextFunction) => {
      if (req.headers.host !== HOST) return res.status(403).json({ error: 'forbidden' });
      next();
    },
    requireAuth: (req: Request, res: Response, next: NextFunction) => {
      if (req.headers['x-test-user'] !== 'yes') return res.status(401).json({ error: 'unauthenticated' });
      req.user = { id: 'usr_synthetic', email: 'synthetic@example.test' };
      next();
    },
    requireExactOrigin: (req: Request, res: Response, next: NextFunction) => {
      if (req.headers.origin !== ORIGIN) return res.status(403).json({ error: 'forbidden' });
      next();
    },
    csrfProtection: (req: Request, res: Response, next: NextFunction) => {
      if (req.headers['x-csrf-token'] !== CSRF) return res.status(403).json({ error: 'forbidden' });
      next();
    },
    sessionReference: () => 'sessref-test',
  } as unknown as AuthDependencies;
}

function makeApp(limit = 10) {
  const app = express();
  app.use(createAuthoritativeLegalRouter({
    auth: fakeAuth(),
    service: new AuthoritativeLegalService(),
    rateLimiter: new AccountRateLimiter({ limit, windowMs: 60_000 }),
  }));
  return app;
}

function auth(req: request.Test) {
  return req.set('Host', HOST).set('Origin', ORIGIN).set('x-csrf-token', CSRF).set('x-test-user', 'yes');
}

function post(body: unknown) {
  return auth(request(makeApp()).post('/api/legal/official')).send(body as object);
}

describe('authoritative legal route', () => {
  it('requires authentication before returning any source', async () => {
    const app = makeApp();
    const response = await request(app).post('/api/legal/official').set('Host', HOST).set('Origin', ORIGIN).send({ query: 'housing', lang: 'en' });
    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: 'unauthenticated' });
  });

  it('rejects a foreign Origin and a missing CSRF header once authenticated', async () => {
    const app = makeApp();
    const foreign = await request(app)
      .post('/api/legal/official')
      .set('Host', HOST)
      .set('Origin', 'https://evil.example')
      .set('x-test-user', 'yes')
      .send({ query: 'housing', lang: 'en' });
    expect(foreign.status).toBe(403);
    const noCsrf = await request(app)
      .post('/api/legal/official')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-test-user', 'yes')
      .send({ query: 'housing', lang: 'en' });
    expect(noCsrf.status).toBe(403);
  });

  it('rejects invalid language, limit, extra keys and malformed bodies', async () => {
    expect((await post({ query: 'housing', lang: 'fr' })).status).toBe(400);
    expect((await post({ query: 'housing', lang: 'en', limit: 9 })).status).toBe(400);
    expect((await post({ query: 'housing', lang: 'en', extra: true })).status).toBe(400);
    expect((await post({ query: '', lang: 'en' })).status).toBe(400);
    expect((await post({ query: 'housing', lang: 'en', jurisdiction: 'XX' })).status).toBe(400);
  });

  it('returns labelled authoritative citations with real https URLs', async () => {
    const response = await post({ query: 'I need help with unemployment after losing my job', lang: 'en' });
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.syntheticOnly).toBe(false);
    expect(response.body.status).toBe('ok');
    const match = response.body.matches[0];
    expect(match).toMatchObject({ origin: 'authoritative', synthetic: false });
    expect(match.officialUrl).toMatch(/^https:\/\//);
    expect(match.officialUrl).not.toMatch(/example\./);
    expect(match.summary).toMatch(/employment|unemployment|labor/i);
    expect(JSON.stringify(response.body)).not.toMatch(/synthetic demonstration/i);
  });

  it('returns Spanish summaries when lang=es', async () => {
    const response = await post({ query: 'necesito ayuda con el desalojo', lang: 'es' });
    expect(response.status).toBe(200);
    expect(response.body.language).toBe('es');
    expect(response.body.matches[0].summary).toMatch(/vivienda|alquiler|asistencia/i);
    expect(response.body.disclaimer).toMatch(/no es asesoría legal/i);
  });

  it('abstains without inventing a source', async () => {
    const response = await post({ query: 'quantum flux capacitor zoning', lang: 'en' });
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('insufficient');
    expect(response.body.matches).toEqual([]);
    expect(response.body.reason).toBe('no-authoritative-match');
  });

  it('enforces content type and size before the handler, and the per-account rate limit', async () => {
    const app = makeApp(10);
    const nonJson = await auth(request(app).post('/api/legal/official')).set('Content-Type', 'text/plain').send('query=housing');
    expect(nonJson.status).toBe(415);
    const oversized = await auth(request(app).post('/api/legal/official')).set('Content-Type', 'application/json').send(JSON.stringify({ query: 'x'.repeat(3000), lang: 'en' }));
    expect(oversized.status).toBe(413);

    const limitedApp = makeApp(1);
    const first = await auth(request(limitedApp).post('/api/legal/official')).send({ query: 'housing', lang: 'en' });
    expect(first.status).toBe(200);
    const limited = await auth(request(limitedApp).post('/api/legal/official')).send({ query: 'housing', lang: 'en' });
    expect(limited.status).toBe(429);
    expect(limited.headers['retry-after']).toBeDefined();
    expect(limited.headers['cache-control']).toBe('no-store');
  });
});
