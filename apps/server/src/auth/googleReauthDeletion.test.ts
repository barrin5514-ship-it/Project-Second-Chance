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
const REQUEST_ID = '123e4567-e89b-42d3-a456-426614174000';
const harnesses: GoogleHarness[] = [];

async function harness(options: Parameters<typeof createGoogleHarness>[0] = {}): Promise<GoogleHarness> {
  const created = await createGoogleHarness(options);
  harnesses.push(created);
  return created;
}

afterEach(async () => {
  for (const current of harnesses.splice(0)) await current.close();
});

type Agent = ReturnType<typeof request.agent>;

async function csrf(agent: Agent): Promise<string> {
  const response = await agent.get('/api/auth/csrf').set('Host', HOST);
  expect(response.status).toBe(200);
  return (response.body as { csrfToken: string }).csrfToken;
}

async function signInWithGoogle(
  value: GoogleHarness,
  agent: Agent,
  options: { sub?: string; email?: string } = {},
): Promise<void> {
  const start = await agent.get('/api/auth/google/start').set('Host', HOST);
  const authorization = readAuthorization(start.headers.location);
  const callback = await agent
    .get(
      callbackPath(value.issuer, authorization, {
        sub: options.sub ?? 'google-subject-1',
        email: options.email ?? 'person@example.test',
      }),
    )
    .set('Host', HOST);
  expect(callback.headers.location).toBe('/dashboard');
}

function deletionBody(password?: string) {
  return {
    ...(password === undefined ? {} : { password }),
    confirmText: 'DELETE',
    mode: 'immediate',
    acknowledgeConsequences: true,
    deletionRequestId: REQUEST_ID,
  };
}

async function deleteAccount(agent: Agent, body: Record<string, unknown>): Promise<request.Response> {
  const token = await csrf(agent);
  return agent
    .post('/api/account/deletion')
    .set('Host', HOST)
    .set('Origin', ORIGIN)
    .set('x-csrf-token', token)
    .send(body);
}

async function reauthenticateWithGoogle(
  value: GoogleHarness,
  agent: Agent,
  options: { sub?: string; authTime?: number } = {},
): Promise<request.Response> {
  const start = await agent.get('/api/auth/google/start?purpose=reauth').set('Host', HOST);
  expect(start.status).toBe(302);
  const authorization = readAuthorization(start.headers.location);
  return agent
    .get(
      callbackPath(value.issuer, authorization, {
        sub: options.sub ?? 'google-subject-1',
        ...(options.authTime === undefined ? {} : { authTime: options.authTime }),
      }),
    )
    .set('Host', HOST);
}

describe('Google reauthentication and Google-only account deletion', () => {
  it('requires an existing Google session for a reauthentication start', async () => {
    const value = await harness();
    const response = await request(value.app)
      .get('/api/auth/google/start?purpose=reauth')
      .set('Host', HOST);
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/account?google=reauth-required');
  });

  it('sends prompt=login and max_age=0 for a Google-only account', async () => {
    const value = await harness();
    const agent = request.agent(value.app);
    await signInWithGoogle(value, agent);
    const start = await agent.get('/api/auth/google/start?purpose=reauth').set('Host', HOST);
    const authorization = readAuthorization(start.headers.location);
    expect(authorization.location.searchParams.get('prompt')).toBe('login');
    expect(authorization.location.searchParams.get('max_age')).toBe('0');
  });

  it('refuses a different Google subject or a stale auth_time and does not mark the session reauthenticated', async () => {
    const value = await harness();
    const agent = request.agent(value.app);
    await signInWithGoogle(value, agent);

    expect((await deleteAccount(agent, deletionBody())).status).toBe(403);

    const wrongSubject = await reauthenticateWithGoogle(value, agent, { sub: 'someone-else' });
    expect(wrongSubject.headers.location).toBe('/account?google=failed');
    expect((await deleteAccount(agent, deletionBody())).status).toBe(403);

    // Epoch second 1 is unambiguously outside the five-minute window and
    // cannot become "fresh" through floor/clock rounding.
    const stale = await reauthenticateWithGoogle(value, agent, { authTime: 1 });
    expect(stale.headers.location).toBe('/account?google=failed');
    expect((await deleteAccount(agent, deletionBody())).status).toBe(403);
    expect(value.auth.accountStore.findByEmail('person@example.test')).not.toBeNull();
  });

  it('allows a Google-only account to delete itself after a fresh Google reauthentication', async () => {
    const value = await harness();
    const agent = request.agent(value.app);
    await signInWithGoogle(value, agent);
    const account = value.auth.accountStore.findByEmail('person@example.test');
    expect(account?.passwordSet).toBe(false);

    const reauth = await reauthenticateWithGoogle(value, agent);
    expect(reauth.status).toBe(302);
    expect(reauth.headers.location).toBe('/account?google=reauth');

    const deletion = await deleteAccount(agent, deletionBody());
    expect(deletion.status).toBe(200);
    expect(deletion.headers['cache-control']).toBe('no-store');
    expect(value.auth.accountStore.findById(account!.id)).toBeNull();
    expect(value.auth.accountStore.findIdentity('google', 'google-subject-1')).toBeNull();
    expect((await agent.get('/api/auth/me').set('Host', HOST)).status).toBe(401);
  });

  it('expires the fresh reauthentication marker after five minutes', async () => {
    const value = await harness();
    const agent = request.agent(value.app);
    await signInWithGoogle(value, agent);
    expect((await reauthenticateWithGoogle(value, agent)).headers.location).toBe(
      '/account?google=reauth',
    );
    value.clock.now += 5 * 60 * 1000 + 1;
    const deletion = await deleteAccount(agent, deletionBody());
    expect(deletion.status).toBe(403);
    expect(value.auth.accountStore.findByEmail('person@example.test')).not.toBeNull();
  });

  it('keeps the password deletion path unchanged: password is still required and verified', async () => {
    const value = await harness();
    const agent = request.agent(value.app);
    const bootstrap = await agent.get('/api/auth/csrf').set('Host', HOST);
    const registration = await agent
      .post('/api/auth/register')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', (bootstrap.body as { csrfToken: string }).csrfToken)
      .send({ email: 'password@example.test', password: PASSWORD });
    expect(registration.status).toBe(201);
    const loginToken = await csrf(agent);
    const login = await agent
      .post('/api/auth/login')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', loginToken)
      .send({ email: 'password@example.test', password: PASSWORD });
    expect(login.status).toBe(200);

    const reauthToken = await csrf(agent);
    const reauth = await agent
      .post('/api/auth/reauthenticate')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', reauthToken)
      .send({ password: PASSWORD });
    expect(reauth.status).toBe(204);

    expect((await deleteAccount(agent, deletionBody())).status).toBe(400);
    const wrong = await deleteAccount(agent, deletionBody('wrong password'));
    expect(wrong.status).toBe(403);

    const deletion = await deleteAccount(agent, deletionBody(PASSWORD));
    expect(deletion.status).toBe(200);
  });

  it('does not offer Google reauthentication to a password-only session', async () => {
    const value = await harness();
    const agent = request.agent(value.app);
    const bootstrap = await agent.get('/api/auth/csrf').set('Host', HOST);
    await agent
      .post('/api/auth/register')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', (bootstrap.body as { csrfToken: string }).csrfToken)
      .send({ email: 'password@example.test', password: PASSWORD });
    const token = await csrf(agent);
    await agent
      .post('/api/auth/login')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .set('x-csrf-token', token)
      .send({ email: 'password@example.test', password: PASSWORD });

    const start = await agent.get('/api/auth/google/start?purpose=reauth').set('Host', HOST);
    expect(start.status).toBe(302);
    expect(start.headers.location).toBe('/account?google=reauth-required');
  });
});
