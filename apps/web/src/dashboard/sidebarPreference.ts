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
/** Whose page that was: the storage key, or null when that is unknown. */
let shownFor: string | null = null;
/** Moves on each sign-in change; an answer asked for before it is out of date. */
let signIn = 0;
let watching = false;
const followers = new Set<() => void>();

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
    signIn += 1;
    shown = false;
    shownFor = null;
    // Told from here, so they always run after the count has moved.
    followers.forEach((follow) => follow());
  });
}

/** Whether the width on hand belongs to whoever is signed in. */
export function sidebarChoiceReady(): boolean {
  return shownFor !== null;
}

/** Run before a page with the sidebar first draws. */
export async function loadSidebarChoice(): Promise<void> {
  watchSignIn();
  let asked: number;
  let key: string | null;
  // Asked again if the sign-in changes while waiting.
  do {
    asked = signIn;
    key = await ownerKey();
  } while (asked !== signIn);
  shownFor = key;
  shown = read(key);
}

export function forgetSidebarChoiceForTests(): void {
  shown = false;
  shownFor = null;
}

export function useSidebarChoice(): { collapsed: boolean; pressed: boolean; toggle: () => void } {
  const [collapsed, setCollapsed] = useState(shown);
  const [pressed, setPressed] = useState(false);
  /** Moved by each lookup, each press and leaving the page: older answers are dropped. */
  const turn = useRef(0);

  useEffect(() => {
    watchSignIn();
    const refresh = async () => {
      const mine = ++turn.current;
      const asked = signIn;
      const key = await ownerKey();
      if (mine !== turn.current || asked !== signIn) return;
      shownFor = key;
      shown = read(key);
      setCollapsed(shown);
    };
    const follow = () => {
      // Wide until the new sign-in's own choice is known.
      setCollapsed(false);
      void refresh();
    };
    followers.add(follow);
    void refresh();
    return () => {
      turn.current += 1;
      followers.delete(follow);
    };
  }, []);

  const toggle = useCallback(() => {
    const mine = ++turn.current;
    const asked = signIn;
    const pressedOn = shownFor;
    const next = !collapsed;
    shown = next;
    setCollapsed(next);
    setPressed(true);
    // The server is asked again at the moment of pressing. The press is saved only
    // if nothing has moved on and it still names the account whose page it was
    // pressed on. When that was not known, the choice stays on this page only.
    void ownerKey().then((key) => {
      if (mine !== turn.current || asked !== signIn || key === null) return;
      if (pressedOn === key) write(key, next);
      shownFor = key;
    });
  }, [collapsed]);

  return { collapsed, pressed, toggle };
}
