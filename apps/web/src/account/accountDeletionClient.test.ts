import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountRequestError } from './accountClient';
import { accountDeletionClient } from './accountDeletionClient';

const PASSWORD = 'correct horse battery staple';
const REQUEST_ID = '0b5f4c1e-7d2a-4c3b-9e8f-1a2b3c4d5e6f';
const LIFECYCLE = {
  deletionRequestId: REQUEST_ID,
  mode: 'immediate',
  state: 'deleting',
  requestedAt: '2026-12-05T15:00:00.000Z',
  recoverBy: null,
  permanentDeletionAt: '2026-12-12T15:00:00.000Z',
  backupExpiresBy: null,
  backupCleanup: 'unknown',
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('accountDeletionClient', () => {
  it('posts the immediate, acknowledged deletion request with the CSRF header and returns the lifecycle', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, LIFECYCLE));
    vi.stubGlobal('fetch', fetchMock);

    const result = await accountDeletionClient.requestDeletion(PASSWORD, REQUEST_ID, 'csrf-1');

    expect(result).toEqual(LIFECYCLE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/account/deletion');
    expect(url).not.toContain('password');
    expect(init).toMatchObject({
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: expect.objectContaining({
        'Content-Type': 'application/json',
        'x-csrf-token': 'csrf-1',
      }),
    });
    expect(JSON.parse(String(init.body))).toEqual({
      password: PASSWORD,
      confirmText: 'DELETE',
      mode: 'immediate',
      acknowledgeConsequences: true,
      deletionRequestId: REQUEST_ID,
    });
  });

  it('opens the reauthentication window with only the password', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);

    await accountDeletionClient.reauthenticate(PASSWORD, 'csrf-1');

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/auth/reauthenticate');
    expect(init).toMatchObject({
      method: 'POST',
      headers: expect.objectContaining({ 'x-csrf-token': 'csrf-1' }),
    });
    expect(JSON.parse(String(init.body))).toEqual({ password: PASSWORD });
  });

  it.each([
    [403, 'forbidden'],
    [409, 'conflict'],
    [429, 'rate-limited'],
    [503, 'unavailable'],
  ])('rejects a %i answer with its code and never the password', async (status, code) => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(status, { error: code })));

    const error = await accountDeletionClient
      .requestDeletion(PASSWORD, REQUEST_ID, 'csrf-1')
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AccountRequestError);
    expect(error).toMatchObject({ status, code });
    expect(String((error as Error).message)).not.toContain(PASSWORD);
  });

  it('rejects a 200 answer that is not a lifecycle body', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, { state: 'deleting' })));

    await expect(accountDeletionClient.requestDeletion(PASSWORD, REQUEST_ID, 'csrf-1')).rejects.toMatchObject({
      code: 'invalid-deletion-response',
    });
  });
});
