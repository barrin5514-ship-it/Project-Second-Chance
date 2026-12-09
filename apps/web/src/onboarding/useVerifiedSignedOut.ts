import { useEffect, useState } from 'react';
import { lookupAccount } from './accountLookup';
import { subscribeSessionChange } from '../session/sessionSignal';

/**
 * True only while `active` and the server has said nobody is signed in. A
 * failed or slow check is not "signed out": it never hides anything. Re-asked
 * whenever `revision` moves (a page change) and whenever a sign-in or sign-out
 * is announced, so the answer follows the person rather than the first load.
 */
export function useVerifiedSignedOut(active: boolean, revision: number): boolean {
  const [signedOut, setSignedOut] = useState(false);
  useEffect(() => {
    if (!active) {
      setSignedOut(false);
      return undefined;
    }
    let turn = 0;
    const check = async (): Promise<void> => {
      const mine = ++turn;
      const who = await lookupAccount();
      if (mine === turn) setSignedOut(who.kind === 'signed-out');
    };
    void check();
    const unsubscribe = subscribeSessionChange(() => void check());
    return () => {
      turn += 1;
      unsubscribe();
    };
  }, [active, revision]);
  return active && signedOut;
}
