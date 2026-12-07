import { describe, expect, it, vi } from 'vitest';
import { createMyraClient } from './myraClient';

describe('session reference check', () => {
  it('reads the whole response so the request does not stay open', async () => {
    const response = new Response('{"user":{}}', { status: 200, headers: { 'x-psc-session-ref': 'ref_1' } });
    const client = createMyraClient({ fetch: vi.fn(async () => response), csrf: async () => 'csrf' });

    await expect(client.sessionReference()).resolves.toBe('ref_1');
    expect(response.bodyUsed).toBe(true);
  });
});
