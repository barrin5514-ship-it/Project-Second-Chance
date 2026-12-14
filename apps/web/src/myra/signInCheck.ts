/**
 * Sign-in detection for the live Myra panel (owner directive 2026-12-13).
 *
 * A passive check is a background re-check and must not extend the session; the
 * server skips its rolling touch for these. A check made immediately before
 * Start, and the in-call keep-alive every five minutes, is ordinary activity
 * and keeps the sign-in alive while a conversation is connecting or live.
 */
const SESSION_ACTIVITY_HEADER = 'X-PSC-Session-Activity';

export interface SignInCheckOptions {
  readonly passive?: boolean;
  readonly fetchImpl?: typeof fetch;
}

/** True when `/api/auth/me` answers with an account; false on 401/403. */
export async function checkSignIn(options: SignInCheckOptions = {}): Promise<boolean> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const response = await fetchImpl('/api/auth/me', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      ...(options.passive === true ? { [SESSION_ACTIVITY_HEADER]: 'passive' } : {}),
    },
  });
  // A reply nobody reads stays open and holds one of the browser's few connections.
  if (!response.ok) await response.text().catch(() => '');
  if (response.status === 401 || response.status === 403) return false;
  if (!response.ok) throw new Error('sign-in-check-unavailable');
  return true;
}
