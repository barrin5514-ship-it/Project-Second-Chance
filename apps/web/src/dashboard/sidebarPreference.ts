/**
 * Whether the desktop navigation is narrowed to icons. A layout choice only,
 * kept in this browser under the account that made it: each account has its
 * own, and a signed-out visitor has another. Nothing is stored while the
 * navigation is wide, and nothing when it cannot be told who is signed in.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchSessionIdentity } from '../legal/legalClient';
import { subscribeSessionChange } from '../session/sessionSignal';

const PREFIX = 'psc.sidebar.collapsed';
/** A slow server must not hold the page back. */
const LOOKUP_MS = 1500;

/** What this document last showed, so that changing pages does not flash wide. */
let shown = false;
let watching = false;

/** The storage key for whoever is signed in now, or null when that is unknown. */
async function ownerKey(): Promise<string | null> {
  const bounded = new AbortController();
  const timer = window.setTimeout(() => bounded.abort(), LOOKUP_MS);
  try {
    // Passive: looking this up is not activity and must not extend the sign-in.
    const who = await fetchSessionIdentity(bounded.signal, { passive: true });
    return who === null ? `${PREFIX}.visitor` : `${PREFIX}.account.${who.id}`;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

function read(key: string | null): boolean {
  try {
    return key !== null && window.localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function write(key: string | null, collapsed: boolean): void {
  if (key === null) return;
  try {
    if (collapsed) window.localStorage.setItem(key, '1');
    else window.localStorage.removeItem(key);
  } catch {
    // Storage can be unavailable; the choice then lasts for this page only.
  }
}

/** One account's width must not carry over to the next sign-in. */
function watchSignIn(): void {
  if (watching) return;
  watching = true;
  subscribeSessionChange(() => {
    shown = false;
  });
}

/** Run before the dashboard first draws. */
export async function loadSidebarChoice(): Promise<void> {
  watchSignIn();
  shown = read(await ownerKey());
}

export function forgetSidebarChoiceForTests(): void {
  shown = false;
}

export function useSidebarChoice(): { collapsed: boolean; pressed: boolean; toggle: () => void } {
  const [collapsed, setCollapsed] = useState(shown);
  const [pressed, setPressed] = useState(false);
  /** A newer lookup or press supersedes an older answer. */
  const turn = useRef(0);

  useEffect(() => {
    let alive = true;
    watchSignIn();
    const refresh = async () => {
      const mine = ++turn.current;
      const key = await ownerKey();
      if (!alive || mine !== turn.current) return;
      shown = read(key);
      setCollapsed(shown);
    };
    void refresh();
    const stop = subscribeSessionChange(() => void refresh());
    return () => {
      alive = false;
      stop();
    };
  }, []);

  const toggle = useCallback(() => {
    turn.current += 1;
    const next = !collapsed;
    shown = next;
    setCollapsed(next);
    setPressed(true);
    // Asked again at the moment of pressing, so it is never filed under a past sign-in.
    void ownerKey().then((key) => write(key, shown));
  }, [collapsed]);

  return { collapsed, pressed, toggle };
}
