import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import MyraIntroduction from './MyraIntroduction';
import { lookupAccount } from './accountLookup';
import { readMyraIntro, recordMyraIntro, type MyraIntroChoice } from './myraIntroPreference';
import { useCompanion } from '../shell/companionContext';
import { subscribeSessionChange } from '../session/sessionSignal';

/** The address asks for the introduction again with this query value. */
const REPLAY_PARAM = 'welcome';
const FOCUS_WAIT_MS = 5_000;

type GateState =
  | { readonly kind: 'checking' }
  /** accountId is null when nobody is signed in (a replay): nothing is recorded. */
  | { readonly kind: 'intro'; readonly accountId: string | null }
  | { readonly kind: 'pass' };

function replayRequested(): boolean {
  return new URLSearchParams(window.location.search).get(REPLAY_PARAM) === '1';
}

function dropReplayRequest(): void {
  const params = new URLSearchParams(window.location.search);
  if (!params.has(REPLAY_PARAM)) return;
  params.delete(REPLAY_PARAM);
  const search = params.toString();
  window.history.replaceState(
    window.history.state,
    '',
    `${window.location.pathname}${search.length > 0 ? `?${search}` : ''}${window.location.hash}`,
  );
}

/**
 * After the introduction is dismissed with "skip", keyboard and screen-reader
 * users must not be left on a control that has gone: move focus to the first
 * page heading as soon as the page has drawn one.
 */
function focusPageHeadingWhenDrawn(): () => void {
  const find = (): HTMLElement | null => {
    for (const heading of Array.from(document.querySelectorAll<HTMLElement>('main h1'))) {
      if (heading.closest('[data-page-loading]') === null) return heading;
    }
    return null;
  };
  const settle = (): boolean => {
    const heading = find();
    if (heading === null) return false;
    if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
    heading.focus();
    return true;
  };
  if (settle()) return () => undefined;
  const observer = new MutationObserver(() => {
    if (settle()) observer.disconnect();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  const timer = window.setTimeout(() => observer.disconnect(), FOCUS_WAIT_MS);
  return () => {
    observer.disconnect();
    window.clearTimeout(timer);
  };
}

/**
 * Wraps the signed-in pages. A person who has not yet met Myra sees the
 * introduction first; everyone else (already seen it, signed out, or not
 * verifiable) goes straight to the page, so this never traps or blocks anyone.
 *
 * The acknowledgement is per account and is not a consent. The real live-avatar
 * consent box and Start press remain in the live panel at every session; this
 * gate never starts a session, a token request or a microphone.
 */
export default function MyraIntroGate({ children, fallback }: { children: ReactNode; fallback: ReactNode }): JSX.Element {
  const { openCompanion, openCompanionOnArrival } = useCompanion();
  const [state, setState] = useState<GateState>({ kind: 'checking' });
  const stateRef = useRef(state);
  stateRef.current = state;
  /** Moved on each lookup and on leaving: an older answer is dropped. */
  const turn = useRef(0);
  const choosing = useRef(false);
  const stopFocusing = useRef<() => void>(() => undefined);
  const focusPending = useRef(false);

  const evaluate = useCallback(async (): Promise<void> => {
    const mine = ++turn.current;
    const replay = replayRequested();
    const who = await lookupAccount();
    if (mine !== turn.current) return;
    if (who.kind === 'signed-in') {
      const seen = readMyraIntro(who.id) !== null;
      setState(seen && !replay ? { kind: 'pass' } : { kind: 'intro', accountId: who.id });
      return;
    }
    // Signed out or not verifiable: never block the page. A requested replay is
    // still honoured, and records nothing.
    setState(replay ? { kind: 'intro', accountId: null } : { kind: 'pass' });
  }, []);

  useEffect(() => {
    void evaluate();
    // A sign-in change must not leave the previous person's introduction state on screen.
    const unsubscribe = subscribeSessionChange(() => {
      if (stateRef.current.kind === 'pass') return;
      setState({ kind: 'checking' });
      void evaluate();
    });
    return () => {
      turn.current += 1;
      unsubscribe();
      stopFocusing.current();
    };
  }, [evaluate]);

  // Runs after the page has replaced the introduction, so the old heading is gone.
  useEffect(() => {
    if (state.kind !== 'pass' || !focusPending.current) return;
    focusPending.current = false;
    stopFocusing.current();
    stopFocusing.current = focusPageHeadingWhenDrawn();
  }, [state.kind]);

  const choose = useCallback(
    async (choice: MyraIntroChoice): Promise<void> => {
      const shown = stateRef.current;
      if (shown.kind !== 'intro' || choosing.current) return;
      choosing.current = true;
      const mine = ++turn.current;
      try {
        // Ask again at the moment of choosing: the choice is saved only for the
        // account whose introduction this was.
        const who = await lookupAccount();
        if (mine !== turn.current) return;
        if (shown.accountId !== null) {
          if (who.kind === 'signed-in' && who.id === shown.accountId) {
            recordMyraIntro(who.id, choice);
          } else if (who.kind !== 'unknown') {
            // Another account (or nobody) is signed in now: save nothing, ask afresh.
            setState({ kind: 'checking' });
            void evaluate();
            return;
          }
        }
        dropReplayRequest();
        setState({ kind: 'pass' });
        if (choice === 'meet') {
          // Opens her panel only. Consent and Start remain the person's own steps.
          (openCompanionOnArrival ?? openCompanion)();
        } else {
          focusPending.current = true;
        }
      } finally {
        choosing.current = false;
      }
    },
    [evaluate, openCompanion, openCompanionOnArrival],
  );

  if (state.kind === 'intro') {
    return <MyraIntroduction onMeet={() => void choose('meet')} onSkip={() => void choose('skip')} />;
  }
  return <>{state.kind === 'checking' ? fallback : children}</>;
}
