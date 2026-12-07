import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RequestHandler } from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, LOCAL_ORIGINS } from '../app';
import { AttemptRegistry } from '../avatar/attemptRegistry';
import { createAuth, type AuthDependencies } from '../auth/auth';
import { createAccountLifecycleStore } from '../account/accountLifecycleStore';
import { createSavedResourceStore, type SavedResourceStore } from './savedResourceStore';
import { createSavedResourcesRouter } from './savedResourcesRoutes';

const HOST = '127.0.0.1:3001';
const ORIGIN = LOCAL_ORIGINS[0];
const PASSWORD = 'correct horse battery staple';
const SECRET = 'test-only-saved-resources-session-secret-32-bytes';

interface Harness {
  readonly root: string;
  readonly app: ReturnType<typeof createApp>;
  readonly auth: AuthDependencies;
  readonly store: SavedResourceStore;
  readonly lifecycle: ReturnType<typeof createAccountLifecycleStore>;
}

const open: Harness[] = [];

function harness(): Harness {
  const root = mkdtempSync(join(tmpdir(), 'psc-saved-resources-'));
  const auth = createAuth({
    databasePath: join(root, 'auth.sqlite'),
    sessionSecret: SECRET,
  });
  const lifecycle = createAccountLifecycleStore(auth.accountStore.db);
  const store = createSavedResourceStore(auth.accountStore.db);
  const activeGuard: RequestHandler = (req, res, next) => {
    const ownerId = typeof req.user?.id === 'string' ? req.user.id : null;
    if (ownerId === null) {
      next();
      return;
    }
    if (lifecycle.get(ownerId).state === 'active') {
      next();
      return;
    }
    auth.rejectUnauthorized(req, res);
  };
  const app = createApp({
    hasApiKey: false,
    readApiKey: () => null,
    fetchImpl: (async () => {
      throw new Error('provider must not be called');
    }) as never,
    registry: new AttemptRegistry({ clock: { now: () => Date.now() }, tokenTtlMs: 60_000 }),
    clock: { now: () => Date.now() },
    auth,
    accountLifecycle: { activeGuard },
    savedResources: { router: createSavedResourcesRouter({ auth, store }) },
  });
  const h = { root, app, auth, store, lifecycle };
  open.push(h);
  return h;
}

afterEach(() => {
  for (const h of open.splice(0)) {
    try {
      h.auth.close();
    } catch {
      // already closed
    }
    rmSync(h.root, { recursive: true, force: true });
  }
});

async function csrf(agent: ReturnType<typeof request.agent>): Promise<string> {
  const response = await agent.get('/api/auth/csrf').set('Host', HOST);
  expect(response.status).toBe(200);
  return (response.body as { csrfToken: string }).csrfToken;
}

async function registerAndLogin(
  h: Harness,
  email: string,
): Promise<{ agent: ReturnType<typeof request.agent>; token: string; id: string }> {
  const agent = request.agent(h.app);
  const token = await csrf(agent);
  const register = await agent
    .post('/api/auth/register')
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .send({ email, password: PASSWORD });
  expect(register.status).toBe(201);
  const login = await agent
    .post('/api/auth/login')
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .send({ email, password: PASSWORD });
  expect(login.status).toBe(200);
  const account = h.auth.accountStore.findByEmail(email);
  return {
    agent,
    token: (login.body as { csrfToken: string }).csrfToken,
    id: account!.id,
  };
}

function send(
  agent: ReturnType<typeof request.agent>,
  method: 'post' | 'delete',
  path: string,
  token: string,
  body?: unknown,
) {
  const base = agent[method](path).set('Host', HOST).set('Origin', ORIGIN).set('x-csrf-token', token);
  return body === undefined ? base : base.send(body as object);
}

function list(agent: ReturnType<typeof request.agent>) {
  return agent.get('/api/resources/saved').set('Host', HOST).set('Origin', ORIGIN);
}

describe('saved legal resources', () => {
  it('rejects an unauthenticated list request', async () => {
    const h = harness();
    const response = await list(request.agent(h.app));

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: 'unauthenticated' });
  });

  it('saves a catalog resource for the signed-in account and lists its authoritative metadata', async () => {
    const h = harness();
    const { agent, token } = await registerAndLogin(h, 'saver@example.test');

    const saved = await send(agent, 'post', '/api/resources/saved', token, { sourceId: 'off-ga-dol' });
    expect(saved.status).toBe(201);
    expect(saved.body.created).toBe(true);
    expect(saved.body.resource).toMatchObject({
      sourceId: 'off-ga-dol',
      authority: 'Georgia Department of Labor',
      title: 'Georgia Department of Labor',
      officialUrl: 'https://dol.georgia.gov/',
      jurisdiction: 'GA',
      scenarios: ['employment'],
      origin: 'authoritative',
      synthetic: false,
    });

    const listed = await list(agent);
    expect(listed.status).toBe(200);
    expect(listed.headers['cache-control']).toBe('no-store');
    expect(listed.body.count).toBe(1);
    expect(listed.body.resources).toHaveLength(1);
    expect(listed.body.resources[0]).toMatchObject({
      sourceId: 'off-ga-dol',
      officialUrl: 'https://dol.georgia.gov/',
      origin: 'authoritative',
      synthetic: false,
    });
    expect(typeof listed.body.resources[0].savedAt).toBe('string');
  });

  it('removes only the signed-in account reference and treats another account as not saved', async () => {
    const h = harness();
    const first = await registerAndLogin(h, 'first@example.test');
    const second = await registerAndLogin(h, 'second@example.test');

    expect((await send(first.agent, 'post', '/api/resources/saved', first.token, { sourceId: 'off-ga-dol' })).status).toBe(201);
    expect((await send(second.agent, 'post', '/api/resources/saved', second.token, { sourceId: 'off-hud-rental' })).status).toBe(201);

    const removed = await send(first.agent, 'delete', '/api/resources/saved/off-ga-dol', first.token);
    expect(removed.status).toBe(204);
    expect((await list(first.agent)).body).toMatchObject({ resources: [], count: 0 });

    const otherAccount = await send(first.agent, 'delete', '/api/resources/saved/off-hud-rental', first.token);
    expect(otherAccount.status).toBe(404);
    expect(otherAccount.body).toEqual({ error: 'not-found' });
    expect((await list(second.agent)).body.count).toBe(1);
    expect((await list(second.agent)).body.resources[0].sourceId).toBe('off-hud-rental');

    const again = await send(first.agent, 'delete', '/api/resources/saved/off-ga-dol', first.token);
    expect(again.status).toBe(404);
  });

  it('rejects unsupported methods with 405 and an Allow header', async () => {
    const h = harness();
    const { agent, token } = await registerAndLogin(h, 'methods@example.test');

    const put = await agent
      .put('/api/resources/saved')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token);
    expect(put.status).toBe(405);
    expect(put.headers.allow).toBe('GET, POST');
    expect(put.body).toEqual({ error: 'method-not-allowed' });

    const patch = await agent
      .patch('/api/resources/saved/off-ga-dol')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token);
    expect(patch.status).toBe(405);
    expect(patch.headers.allow).toBe('DELETE');
  });

  it('keeps each account list isolated', async () => {
    const h = harness();
    const first = await registerAndLogin(h, 'isolated-a@example.test');
    const second = await registerAndLogin(h, 'isolated-b@example.test');

    await send(first.agent, 'post', '/api/resources/saved', first.token, { sourceId: 'off-ga-dol' });
    await send(second.agent, 'post', '/api/resources/saved', second.token, { sourceId: 'off-hud-rental' });
    await send(second.agent, 'post', '/api/resources/saved', second.token, { sourceId: 'off-ne-courts' });

    const firstList = await list(first.agent);
    expect(firstList.status).toBe(200);
    expect(firstList.body.count).toBe(1);
    expect(firstList.body.resources[0].sourceId).toBe('off-ga-dol');

    const secondList = await list(second.agent);
    expect(secondList.body.count).toBe(2);
    expect(
      (secondList.body.resources as Array<{ sourceId: string }>)
        .map((item) => item.sourceId)
        .sort(),
    ).toEqual(['off-hud-rental', 'off-ne-courts']);
  });

  it('rejects duplicate, unknown, URL, free-text and extra-field saves without storing them', async () => {
    const h = harness();
    const { agent, token } = await registerAndLogin(h, 'validation@example.test');

    const created = await send(agent, 'post', '/api/resources/saved', token, { sourceId: 'off-ga-dol' });
    expect(created.status).toBe(201);
    const duplicate = await send(agent, 'post', '/api/resources/saved', token, { sourceId: 'off-ga-dol' });
    expect(duplicate.status).toBe(200);
    expect(duplicate.body.created).toBe(false);
    expect(duplicate.body.resource.savedAt).toBe(created.body.resource.savedAt);

    for (const body of [
      { sourceId: 'off-evil' },
      { sourceId: 'https://example.test/not-in-catalog' },
      { sourceId: 'Jane Doe, 123 Main Street' },
      { sourceId: 'off-ga-dol', note: 'call me at 555-0100' },
      { sourceId: 42 },
    ]) {
      const response = await send(agent, 'post', '/api/resources/saved', token, body);
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'invalid-request' });
    }

    const unknownDelete = await send(agent, 'delete', '/api/resources/saved/off-evil', token);
    expect(unknownDelete.status).toBe(400);
    expect((await list(agent)).body.count).toBe(1);
  });

  it('requires exact Origin and CSRF for every mutation', async () => {
    const h = harness();
    const { agent, token } = await registerAndLogin(h, 'csrf@example.test');

    const missingCsrf = await agent
      .post('/api/resources/saved')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .send({ sourceId: 'off-ga-dol' });
    expect(missingCsrf.status).toBe(403);

    const foreignOrigin = await agent
      .post('/api/resources/saved')
      .set('Host', HOST)
      .set('Origin', 'http://evil.example')
      .set('x-csrf-token', token)
      .send({ sourceId: 'off-ga-dol' });
    expect(foreignOrigin.status).toBe(403);

    const missingDeleteCsrf = await agent
      .delete('/api/resources/saved/off-ga-dol')
      .set('Host', HOST)
      .set('Origin', ORIGIN);
    expect(missingDeleteCsrf.status).toBe(403);

    const foreignHost = await agent
      .get('/api/resources/saved')
      .set('Host', '192.0.2.10:3001')
      .set('Origin', ORIGIN);
    expect(foreignHost.status).toBe(403);

    expect((await list(agent)).body.count).toBe(0);
  });

  it('rejects disabled, deleting and already-deleted accounts', async () => {
    const h = harness();
    const { agent, token, id } = await registerAndLogin(h, 'lifecycle@example.test');
    expect((await send(agent, 'post', '/api/resources/saved', token, { sourceId: 'off-ga-dol' })).status).toBe(201);

    expect(h.auth.accountStore.disable(id)).toBe(true);
    expect((await list(agent)).status).toBe(401);

    const deleting = await registerAndLogin(h, 'deleting@example.test');
    expect((await send(deleting.agent, 'post', '/api/resources/saved', deleting.token, { sourceId: 'off-hud-rental' })).status).toBe(201);
    const lifecycle = h.lifecycle.beginDeletion({
      ownerId: deleting.id,
      deletionRequestId: 'deletion-test-saved-resources',
      mode: 'immediate',
    });
    expect(lifecycle?.state).toBe('deleting');
    expect((await list(deleting.agent)).status).toBe(401);
    expect(
      (await send(deleting.agent, 'post', '/api/resources/saved', deleting.token, { sourceId: 'off-ne-courts' })).status,
    ).toBe(401);

    h.auth.accountStore.deleteById(deleting.id);
    expect((await list(deleting.agent)).status).toBe(401);
  });
});
