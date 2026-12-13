import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  HOST,
  callbackPath,
  createGoogleHarness,
  readAuthorization,
  type GoogleHarness,
} from './testSupport/googleTestHarness';

const ORIGIN = 'http://127.0.0.1:5173';
const PASSWORD = 'correct horse battery staple';
const harnesses: GoogleHarness[] = [];

async function harness(options: Parameters<typeof createGoogleHarness>[0] = {}): Promise<GoogleHarness> {
  const created = await createGoogleHarness(options);
  harnesses.push(created);
  return created;
}

afterEach(async () => {
  for (const current of harnesses.splice(0)) await current.close();
});

async function googleSignIn(
  harnessValue: GoogleHarness,
  options: { sub?: string; email?: string; agent?: ReturnType<typeof request.agent> } = {},
): Promise<{ agent: ReturnType<typeof request.agent>; response: request.Response }> {
  const agent = options.agent ?? request.agent(harnessValue.app);
  const start = await agent.get('/api/auth/google/start').set('Host', HOST);
  const authorization = readAuthorization(start.headers.location);
  const response = await agent
    .get(
      callbackPath(harnessValue.issuer, authorization, {
        sub: options.sub ?? 'google-subject-1',
        email: options.email ?? 'person@example.test',
      }),
    )
    .set('Host', HOST);
  return { agent, response };
}

describe('Google sign-in — account resolution', () => {
  it('signs an existing identity back into the same account without creating another', async () => {
    const value = await harness();
    const first = await googleSignIn(value);
    expect(first.response.headers.location).toBe('/dashboard');
    const firstMe = await first.agent.get('/api/auth/me').set('Host', HOST);
    const userId = (firstMe.body as { user: { id: string } }).user.id;

    const second = await googleSignIn(value, {
      agent: request.agent(value.app),
      email: 'renamed@example.test',
    });
    expect(second.response.headers.location).toBe('/dashboard');
    const secondMe = await second.agent.get('/api/auth/me').set('Host', HOST);
    expect((secondMe.body as { user: { id: string } }).user.id).toBe(userId);
    const identities = value.auth.accountStore.db
      .prepare('SELECT COUNT(*) AS n FROM account_identities')
      .get() as { n: number };
    expect(identities.n).toBe(1);
    const users = value.auth.accountStore.db.prepare('SELECT COUNT(*) AS n FROM users').get() as {
      n: number;
    };
    expect(users.n).toBe(1);
  });

  it('refuses an existing password account with the exact G-2 message outcome and never links it', async () => {
    const value = await harness();
    const agent = request.agent(value.app);
    const csrf = await agent.get('/api/auth/csrf').set('Host', HOST);
    const token = (csrf.body as { csrfToken: string }).csrfToken;
    const register = await agent
      .post('/api/auth/register')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token)
      .send({ email: 'existing@example.test', password: PASSWORD });
    expect(register.status).toBe(201);

    const { response } = await googleSignIn(value, {
      agent,
      email: 'Existing@Example.TEST',
      sub: 'google-subject-existing',
    });
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/account?google=password-account');
    expect((await agent.get('/api/auth/me').set('Host', HOST)).status).toBe(401);
    expect(value.auth.accountStore.findIdentity('google', 'google-subject-existing')).toBeNull();
    const account = value.auth.accountStore.findByEmail('existing@example.test');
    expect(account?.passwordSet).toBe(true);

    // The existing password sign-in is unchanged.
    const fresh = await agent.get('/api/auth/csrf').set('Host', HOST);
    const login = await agent
      .post('/api/auth/login')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', (fresh.body as { csrfToken: string }).csrfToken)
      .send({ email: 'existing@example.test', password: PASSWORD });
    expect(login.status).toBe(200);
  });

  it('refuses a disabled account with the generic outcome and no session', async () => {
    const value = await harness();
    const first = await googleSignIn(value);
    expect(first.response.headers.location).toBe('/dashboard');
    const account = value.auth.accountStore.findByEmail('person@example.test');
    expect(account).not.toBeNull();
    value.auth.accountStore.disable(account!.id);

    const second = await googleSignIn(value, { agent: request.agent(value.app) });
    expect(second.response.headers.location).toBe('/account?google=failed');
    expect((await second.agent.get('/api/auth/me').set('Host', HOST)).status).toBe(401);
  });

  it('keeps two Google accounts separate and password sign-in still fails for both', async () => {
    const value = await harness();
    const first = await googleSignIn(value, { sub: 'sub-one', email: 'one@example.test' });
    const second = await googleSignIn(value, { sub: 'sub-two', email: 'two@example.test' });
    const firstMe = await first.agent.get('/api/auth/me').set('Host', HOST);
    const secondMe = await second.agent.get('/api/auth/me').set('Host', HOST);
    const firstUser = (firstMe.body as { user: { id: string; email: string; passwordSet: boolean } }).user;
    const secondUser = (secondMe.body as { user: { id: string; email: string; passwordSet: boolean } }).user;
    expect(firstUser.id).not.toBe(secondUser.id);
    expect(firstUser.email).toBe('one@example.test');
    expect(secondUser.email).toBe('two@example.test');
    expect(firstUser.passwordSet).toBe(false);
    expect(secondUser.passwordSet).toBe(false);

    for (const [agent, email] of [
      [first.agent, 'one@example.test'],
      [second.agent, 'two@example.test'],
    ] as const) {
      const fresh = await agent.get('/api/auth/csrf').set('Host', HOST);
      const login = await agent
        .post('/api/auth/login')
        .set('Host', HOST)
        .set('Origin', ORIGIN)
        .set('x-csrf-token', (fresh.body as { csrfToken: string }).csrfToken)
        .send({ email, password: PASSWORD });
      expect(login.status).toBe(401);
      expect(login.body).toEqual({ error: 'invalid-credentials' });
    }
    // G-3 is moot: the parallel task removes the app-side Anam allowance, so no
    // allowance test is added here (recorded in the evidence).
  });
});
