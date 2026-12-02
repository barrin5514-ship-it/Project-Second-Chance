import { describe, expect, it, vi } from 'vitest';
import { createMyraClient } from './myraClient';

const HEADERS = { 'Content-Type': 'application/json', 'X-PSC-Session-Ref': 'sessref-test' };

function reply(text: string) {
  return {
    text,
    citations: [],
    uncertainty: [],
    usedConfirmedEntries: 0,
    consentGranted: false,
    fallback: 'none',
    synthetic: true,
    mode: 'local-deterministic-synthetic',
  };
}

function serve(body: unknown, status = 200) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status, headers: HEADERS }));
}

describe('Myra client response contract', () => {
  it('accepts the bounded long guidance response the server can produce', async () => {
    const longText = 'x'.repeat(3759);
    const client = createMyraClient({ fetch: serve(reply(longText)) as unknown as typeof fetch, csrf: async () => 'csrf' });
    const result = await client.guidance({ query: 'What does this mean?', jurisdiction: 'GA' });
    expect(result?.text).toBe(longText);
  });

  it('rejects malformed or unbounded guidance without exposing raw text', async () => {
    const client = createMyraClient({
      fetch: serve({ ...reply('ok'), text: 'x'.repeat(6000) }) as unknown as typeof fetch,
      csrf: async () => 'csrf',
    });
    expect(await client.guidance({ query: 'What now?', jurisdiction: 'GA' })).toBeNull();
  });

  it('returns null on unavailable guidance and never throws to the page', async () => {
    const client = createMyraClient({
      fetch: vi.fn(async () => new Response('{"error":"unavailable"}', { status: 503 })) as unknown as typeof fetch,
      csrf: async () => 'csrf',
    });
    expect(await client.guidance({ query: 'What now?', jurisdiction: 'GA' })).toBeNull();
  });
});
