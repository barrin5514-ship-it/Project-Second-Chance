/**
 * Browsers share cookies across ports on the same host. Local servers on
 * different ports therefore scope their cookie names to the API listening port;
 * hosted mode has one server per site and keeps the original names.
 */
export type CookieMode = 'local' | 'hosted';

export const AUTH_COOKIE_BASE = 'psc_auth_sid';
export const SESSION_COOKIE_BASE = 'psc_sid';
/** Matches resolveListenTarget's default local port when no port is supplied. */
export const DEFAULT_LOCAL_LISTEN_PORT = 3001;

function scopedCookieName(
  base: string,
  mode: CookieMode,
  listenPort: number | undefined,
): string {
  if (mode === 'hosted') return base;
  return `${base}_${listenPort ?? DEFAULT_LOCAL_LISTEN_PORT}`;
}

export function authCookieName(mode: CookieMode, listenPort?: number): string {
  return scopedCookieName(AUTH_COOKIE_BASE, mode, listenPort);
}

export function sessionCookieName(mode: CookieMode, listenPort?: number): string {
  return scopedCookieName(SESSION_COOKIE_BASE, mode, listenPort);
}
