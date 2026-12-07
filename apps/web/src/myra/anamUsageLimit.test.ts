/** The spending guard's refusal (429 usage-limit) is told apart from an outage. */
import { describe, expect, it, vi } from 'vitest';
import { requestAnamToken } from './anamClient';

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

describe('live minutes limit', () => {
  it('names the limit when the server refuses a token for it', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply(200, { csrfToken: 'c' }))
      .mockResolvedValueOnce(reply(429, { error: 'usage-limit' }));

    await expect(requestAnamToken(fetchImpl)).rejects.toMatchObject({ name: 'AnamUsageLimitError' });
  });

  it('treats any other refusal as unavailable', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply(200, { csrfToken: 'c' }))
      .mockResolvedValueOnce(reply(429, { error: 'too-many-requests' }));

    await expect(requestAnamToken(fetchImpl)).rejects.toMatchObject({ name: 'AnamUnavailableError' });
  });
});
