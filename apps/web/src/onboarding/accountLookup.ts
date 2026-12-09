/**
 * Who is signed in, asked of the server (never remembered). A passive read: it
 * is not activity and must not extend the sign-in. Bounded, so a slow server
 * cannot hold a page back; when it cannot be told the answer is `unknown`,
 * which callers must treat as "not verified" rather than as signed out.
 */
import { fetchSessionIdentity } from '../legal/legalClient';

export type AccountLookup =
  | { readonly kind: 'signed-in'; readonly id: string }
  | { readonly kind: 'signed-out' }
  | { readonly kind: 'unknown' };

const LOOKUP_MS = 1500;

export async function lookupAccount(): Promise<AccountLookup> {
  const bounded = new AbortController();
  const timer = window.setTimeout(() => bounded.abort(), LOOKUP_MS);
  try {
    const who = await fetchSessionIdentity(bounded.signal, { passive: true });
    return who === null ? { kind: 'signed-out' } : { kind: 'signed-in', id: who.id };
  } catch {
    return { kind: 'unknown' };
  } finally {
    window.clearTimeout(timer);
  }
}
