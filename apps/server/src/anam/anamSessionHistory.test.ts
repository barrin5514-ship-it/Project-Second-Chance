/** Read-only session history from Anam. Synthetic key and fake responses only. */
import { describe, expect, it } from 'vitest';
import { listAnamSessions } from './anamSessionHistory';

const page = (data: unknown[], currentPage: number, lastPage: number) =>
  new Response(JSON.stringify({ data, meta: { currentPage, lastPage } }), { status: 200 });

const SINCE = Date.UTC(2026, 11, 10);

describe('listAnamSessions', () => {
  it('reads every page since the given time, rounding durations up', async () => {
    const requests: { url: string; auth: string; method: string }[] = [];
    const sessions = await listAnamSessions({
      apiKey: 'synthetic-key',
      since: SINCE,
      fetchImpl: async (url, init) => {
        requests.push({ url: String(url), auth: String(new Headers(init?.headers).get('authorization')), method: init?.method ?? 'GET' });
        return requests.length === 1
          ? page([{ createdAt: '2026-12-10T10:00:00.000Z', endTime: '2026-12-10T10:00:45.000Z', sessionLengthMs: 44_200 }], 1, 2)
          : page([{ createdAt: '2026-12-10T11:00:00.000Z', endTime: null, sessionLengthMs: null }], 2, 2);
      },
    });

    expect(sessions).toEqual([
      { createdAt: Date.UTC(2026, 11, 10, 10), seconds: 45 },
      { createdAt: Date.UTC(2026, 11, 10, 11), seconds: null },
    ]);
    expect(requests).toHaveLength(2);
    expect(requests[0]).toEqual({
      url: 'https://api.anam.ai/v1/sessions?from=2026-12-10T00%3A00%3A00.000Z&perPage=100&page=1',
      auth: 'Bearer synthetic-key',
      method: 'GET',
    });
  });

  // TA-03 (Codex): a session counts as finished only with a believable end.
  it.each([
    ['an empty end time', { endTime: '', sessionLengthMs: 0 }],
    ['an unreadable end time', { endTime: 'soon', sessionLengthMs: 1000 }],
    ['an end before the start', { endTime: '2026-12-10T09:00:00.000Z', sessionLengthMs: 1000 }],
    ['a negative length', { endTime: '2026-12-10T10:01:00.000Z', sessionLengthMs: -1 }],
    ['no length', { endTime: '2026-12-10T10:01:00.000Z' }],
  ])('treats %s as unfinished', async (_name, ending) => {
    const sessions = await listAnamSessions({
      apiKey: 'synthetic-key',
      since: SINCE,
      fetchImpl: async () => page([{ createdAt: '2026-12-10T10:00:00.000Z', ...ending }], 1, 1),
    });
    expect(sessions).toEqual([{ createdAt: Date.UTC(2026, 11, 10, 10), seconds: null }]);
  });

  it.each([
    ['a refusal', async () => new Response('no', { status: 401 })],
    ['an unreadable body', async () => new Response('not json', { status: 200 })],
    ['a missing list', async () => new Response('{}', { status: 200 })],
    ['a session without a creation time', async () => page([{ endTime: null }], 1, 1)],
    ['a network failure', async () => Promise.reject(new Error('offline'))],
    ['more pages than it will read', async () => page([], 1, 500)],
  ])('answers null, never a partial total, after %s', async (_name, fetchImpl) => {
    expect(await listAnamSessions({ apiKey: 'synthetic-key', since: SINCE, fetchImpl })).toBeNull();
  });
});
