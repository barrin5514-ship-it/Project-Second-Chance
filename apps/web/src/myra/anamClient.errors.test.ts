/**
 * Owner directive 2026-12-13, R9: the token route's sign-in and busy refusals
 * are told apart from an outage, so the panel can show the right action.
 */
import { describe, expect, it, vi } from 'vitest';
import { requestAnamToken } from './anamClient';

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

function withTokenStatus(status: number, body: unknown = {}) {
  return vi
    .fn()
    .mockResolvedValueOnce(reply(200, { csrfToken: 'c' }))
    .mockResolvedValueOnce(reply(status, body));
}

describe('live token refusals', () => {
  it('maps a sign-in failure on the token route to the sign-in error', async () => {
    await expect(requestAnamToken(withTokenStatus(401))).rejects.toMatchObject({ name: 'AnamAuthError' });
    await expect(requestAnamToken(withTokenStatus(403))).rejects.toMatchObject({ name: 'AnamAuthError' });
  });

  it('maps a failed bootstrap to the sign-in error', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(reply(401, {}));
    await expect(requestAnamToken(fetchImpl)).rejects.toMatchObject({ name: 'AnamAuthError' });
  });

  it('maps a previous call still closing (409) to the busy error', async () => {
    await expect(requestAnamToken(withTokenStatus(409))).rejects.toMatchObject({ name: 'AnamBusyError' });
  });

  it('keeps other refusals unavailable', async () => {
    await expect(requestAnamToken(withTokenStatus(500))).rejects.toMatchObject({ name: 'AnamUnavailableError' });
  });

  it('names the provider refusal (502 provider-refused) so the panel can offer both ways on', async () => {
    await expect(
      requestAnamToken(withTokenStatus(502, { error: 'provider-refused', status: 429 })),
    ).rejects.toMatchObject({ name: 'AnamProviderRefusedError' });
  });
});
