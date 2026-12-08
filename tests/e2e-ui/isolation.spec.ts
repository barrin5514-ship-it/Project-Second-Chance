import { expect, test } from '@playwright/test';

/**
 * This suite is interface-only. Its `/api` requests must reach no server at all:
 * a developer or owner may have one listening on the usual port.
 */
test('the interface-only preview reaches no API server', async ({ request }) => {
  const answer = await request.get('/api/auth/me');
  // A server that is there would answer (401 when signed out). Nothing there is a gateway error.
  expect(answer.status()).toBeGreaterThanOrEqual(500);
});
