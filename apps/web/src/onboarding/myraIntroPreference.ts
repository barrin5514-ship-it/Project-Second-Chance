/**
 * Whether this account has seen the Myra introduction, and what it chose. A
 * display preference only, kept in this browser under the account that made it,
 * in the same way as the navigation width (dashboard/sidebarPreference.ts). The
 * server has no per-account preference store, and none is needed: the value is
 * not a consent. The explicit live-avatar consent box and the Start press are
 * still required at every live session. Nothing but the choice is stored: no
 * email, no timestamp and no consent.
 *
 * Keyed by the signed-in account id, so one account having seen the
 * introduction never hides it from the next account on the same browser, and
 * signing out removes nothing that could be read by anyone else.
 */
export type MyraIntroChoice = 'meet' | 'skip';

const PREFIX = 'psc.myra.intro.account.';

function keyFor(accountId: string): string | null {
  return typeof accountId === 'string' && accountId.length > 0 ? `${PREFIX}${accountId}` : null;
}

export function readMyraIntro(accountId: string): MyraIntroChoice | null {
  const key = keyFor(accountId);
  if (key === null) return null;
  try {
    const value = window.localStorage.getItem(key);
    return value === 'meet' || value === 'skip' ? value : null;
  } catch {
    return null;
  }
}

export function recordMyraIntro(accountId: string, choice: MyraIntroChoice): void {
  const key = keyFor(accountId);
  if (key === null) return;
  try {
    window.localStorage.setItem(key, choice);
  } catch {
    // Without storage the introduction is simply shown again next time.
  }
}

/** Used when an account is deleted, so nothing about it is left behind. */
export function forgetMyraIntro(accountId: string): void {
  const key = keyFor(accountId);
  if (key === null) return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Nothing further to remove.
  }
}
