import { describe, expect, it, vi } from 'vitest';
import { reportAnamAttempt } from './anamClient';

describe('session lifecycle report', () => {
  it('is allowed to finish after the page has been closed or reloaded', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }));

    await reportAnamAttempt({ attemptId: 'att_1', action: 'stop', csrf: 'csrf_1' }, fetchImpl);

    expect(fetchImpl.mock.calls[0]![1]).toMatchObject({ method: 'POST', keepalive: true });
  });
});
