import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  HOST,
  createGoogleHarness,
  readAuthorization,
  type GoogleHarness,
} from './testSupport/googleTestHarness';

/**
 * Owner retest 2026-12-15: Google's metadata sets
 * authorization_response_iss_parameter_supported, so its callback carries
 * "iss" (RFC 9207) and openid-client requires it. Rebuilding the callback URL
 * without it refused every real Google sign-in. These tests use a fake issuer
 * that behaves like Google in this respect.
 */
const harnesses: GoogleHarness[] = [];

afterEach(async () => {
  for (const current of harnesses.splice(0)) await current.close();
});

async function begin(): Promise<{
  harness: GoogleHarness;
  agent: ReturnType<typeof request.agent>;
  state: string;
  nonce: string;
}> {
  const harness = await createGoogleHarness({ advertiseIssParameter: true });
  harnesses.push(harness);
  const agent = request.agent(harness.app);
  const response = await agent.get('/api/auth/google/start').set('Host', HOST);
  expect(response.status).toBe(302);
  const { state, nonce } = readAuthorization(response.headers.location);
  return { harness, agent, state, nonce };
}

function callback(code: string, state: string, iss: string | null): string {
  const query = new URLSearchParams({ code, state });
  if (iss !== null) query.set('iss', iss);
  return `/api/auth/google/callback?${query.toString()}`;
}

describe('Google sign-in — RFC 9207 issuer response parameter', () => {
  it('signs in when the callback carries the expected issuer', async () => {
    const { harness, agent, state, nonce } = await begin();
    const code = harness.issuer.issueCode({ nonce });
    const response = await agent.get(callback(code, state, harness.issuer.issuer)).set('Host', HOST);
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/dashboard');
    expect((await agent.get('/api/auth/me').set('Host', HOST)).status).toBe(200);
  });

  it('refuses a callback without the issuer the provider promised', async () => {
    const { harness, agent, state, nonce } = await begin();
    const code = harness.issuer.issueCode({ nonce });
    const response = await agent.get(callback(code, state, null)).set('Host', HOST);
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/account?google=failed');
    expect((await agent.get('/api/auth/me').set('Host', HOST)).status).toBe(401);
  });

  it('refuses a callback whose issuer is not the configured provider', async () => {
    const { harness, agent, state, nonce } = await begin();
    const code = harness.issuer.issueCode({ nonce });
    const response = await agent
      .get(callback(code, state, 'https://issuer.example.test'))
      .set('Host', HOST);
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/account?google=failed');
    expect((await agent.get('/api/auth/me').set('Host', HOST)).status).toBe(401);
    // Refused before the code exchange: the authorization code was never sent.
    expect(harness.issuer.requests.some((line) => line.startsWith('POST /token'))).toBe(false);
  });
});
