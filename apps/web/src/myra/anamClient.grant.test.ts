/**
 * Owner directive 2026-12-13: the provider's session length is used for spoken
 * warnings only. The app never ends a call because of it, and no app-chosen
 * maximum exists any more.
 */
import { describe, expect, it, vi } from 'vitest';
import { requestAnamToken } from './anamClient';

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const TOKEN = 'st_' + 'a'.repeat(40);

async function grantWith(extra: Record<string, unknown>) {
  const fetchImpl = vi
    .fn()
    .mockResolvedValueOnce(reply(200, { csrfToken: 'c' }))
    .mockResolvedValueOnce(reply(200, { token: TOKEN, attemptId: 'att_1', ...extra }));
  return requestAnamToken(fetchImpl);
}

describe('the provider session length in the token grant', () => {
  it('uses the value the server sent', async () => {
    expect((await grantWith({ providerSessionSeconds: 600 })).providerSessionSeconds).toBe(600);
    expect((await grantWith({ providerSessionSeconds: 180 })).providerSessionSeconds).toBe(180);
  });

  it('falls back to 300 when the server sent nothing usable or a value out of range', async () => {
    expect((await grantWith({})).providerSessionSeconds).toBe(300);
    expect((await grantWith({ providerSessionSeconds: 'soon' })).providerSessionSeconds).toBe(300);
    expect((await grantWith({ providerSessionSeconds: 59 })).providerSessionSeconds).toBe(300);
    expect((await grantWith({ providerSessionSeconds: 7201 })).providerSessionSeconds).toBe(300);
    expect((await grantWith({ providerSessionSeconds: 300.5 })).providerSessionSeconds).toBe(300);
  });

  it('has no app-chosen maximum in the grant', async () => {
    const grant = await grantWith({ providerSessionSeconds: 600 });
    expect(grant).not.toHaveProperty('maxSessionSeconds');
  });
});
