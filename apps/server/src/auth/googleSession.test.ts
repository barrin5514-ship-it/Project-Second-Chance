import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  HOST,
  callbackPath,
  createGoogleHarness,
  readAuthorization,
  type GoogleHarness,
} from './testSupport/googleTestHarness';

const harnesses: GoogleHarness[] = [];

async function harness(options: Parameters<typeof createGoogleHarness>[0] = {}): Promise<GoogleHarness> {
  const created = await createGoogleHarness(options);
  harnesses.push(created);
  return created;
}

afterEach(async () => {
  for (const current of harnesses.splice(0)) await current.close();
});

async function signIn(value: GoogleHarness): Promise<{
  agent: ReturnType<typeof request.agent>;
  userId: string;
}> {
  const agent = request.agent(value.app);
  const start = await agent.get('/api/auth/google/start').set('Host', HOST);
  const authorization = readAuthorization(start.headers.location);
  const callback = await agent
    .get(callbackPath(value.issuer, authorization))
    .set('Host', HOST);
  expect(callback.headers.location).toBe('/dashboard');
  const me = await agent.get('/api/auth/me').set('Host', HOST);
  expect(me.status).toBe(200);
  return { agent, userId: (me.body as { user: { id: string } }).user.id };
}

describe('Google sign-in — session properties', () => {
  it('enforces the absolute lifetime and global revocation for a Google session', async () => {
    const value = await harness({ absoluteTtlMs: 1_000 });
    const { agent, userId } = await signIn(value);

    value.clock.now += 1_001;
    expect((await agent.get('/api/auth/me').set('Host', HOST)).status).toBe(401);

    const second = await signIn(value);
    expect(value.auth.sessionStore.destroyAllForUser(userId)).toBeGreaterThan(0);
    expect((await second.agent.get('/api/auth/me').set('Host', HOST)).status).toBe(401);
  });

  it('uses the same server-side idle expiry as password sessions', async () => {
    const value = await harness();
    const { agent } = await signIn(value);
    value.auth.accountStore.db
      .prepare('UPDATE auth_sessions SET expires_at = ?')
      .run(value.clock.now - 1);
    expect((await agent.get('/api/auth/me').set('Host', HOST)).status).toBe(401);
  });

  it('stores no Google access, refresh or ID tokens and no email in the session row', async () => {
    const value = await harness();
    await signIn(value);
    const rows = value.auth.accountStore.db.prepare('SELECT sess FROM auth_sessions').all() as Array<{
      sess: string;
    }>;
    expect(rows.length).toBeGreaterThan(0);
    const serialized = rows.map((row) => row.sess).join('\n');
    expect(serialized).not.toContain('access_token');
    expect(serialized).not.toContain('id_token');
    expect(serialized).not.toContain('refresh_token');
    expect(serialized).not.toContain('google-user@example.test');
    expect(serialized).not.toContain('fake-access-token');
  });
});
