import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribeSessionChange } from '../session/sessionSignal';
import { AccountChanged, readPlanTicks, setPlanTick, SignedOut } from './saveResumeClient';

/** `screen` is a view that is never saved; the other states describe the account. */
export type TickStorage = 'screen' | 'checking' | 'account' | 'signed-out' | 'unavailable';

interface View {
  storage: TickStorage;
  done: ReadonlySet<string>;
  /** A change the account did not take. */
  failed: boolean;
}

const apply = (done: ReadonlySet<string>, changes: ReadonlyMap<string, boolean>): ReadonlySet<string> => {
  const next = new Set(done);
  for (const [id, on] of changes) {
    if (on) next.add(id);
    else next.delete(id);
  }
  return next;
};

/**
 * The ticks of one plan. `subject` names what the plan is about, or null for a
 * view whose ticks stay on the screen. One account's ticks are dropped the
 * moment the sign-in changes.
 */
export function usePlanTicks(subject: string | null) {
  const start = (): View => ({ storage: subject === null ? 'screen' : 'checking', done: new Set(), failed: false });
  const [view, setView] = useState<View>(start);
  const latest = useRef(view);
  const update = useCallback((change: Partial<View>) => {
    latest.current = { ...latest.current, ...change };
    setView(latest.current);
  }, []);
  const sessionRef = useRef('');
  // Answers for an earlier plan or sign-in are ignored.
  const generation = useRef(0);
  const queue = useRef<Promise<void>>(Promise.resolve());
  // Ticks made before the account answered, applied and saved once it has.
  const early = useRef(new Map<string, boolean>());
  const [signIn, setSignIn] = useState(0);

  useEffect(() => subscribeSessionChange(() => setSignIn((n) => n + 1)), []);

  const send = useCallback(
    (name: string, id: string, on: boolean) => {
      const current = generation.current;
      queue.current = queue.current.then(async () => {
        if (current !== generation.current) return;
        try {
          await setPlanTick(name, id, on, sessionRef.current);
          if (current === generation.current) update({ failed: false });
        } catch (error) {
          if (current !== generation.current) return;
          if (error instanceof AccountChanged) setSignIn((n) => n + 1);
          else if (error instanceof SignedOut) update({ storage: 'signed-out' });
          else update({ failed: true });
        }
      });
    },
    [update],
  );

  useEffect(() => {
    generation.current += 1;
    const current = generation.current;
    queue.current = Promise.resolve();
    early.current = new Map();
    sessionRef.current = '';
    latest.current = start();
    setView(latest.current);
    if (subject !== null) {
      readPlanTicks(subject).then(
        (found) => {
          if (current !== generation.current) return;
          sessionRef.current = found.sessionRef;
          update({ storage: 'account', done: apply(new Set(found.done), early.current) });
          for (const [id, on] of early.current) send(subject, id, on);
        },
        (error: unknown) => {
          if (current !== generation.current) return;
          update({ storage: error instanceof SignedOut ? 'signed-out' : 'unavailable' });
        },
      );
    }
    return () => {
      generation.current += 1;
    };
    // `start` only reads `subject`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject, signIn, send, update]);

  const toggle = useCallback(
    (id: string) => {
      const on = !latest.current.done.has(id);
      update({ done: apply(latest.current.done, new Map([[id, on]])) });
      if (subject === null) return;
      if (latest.current.storage === 'checking') early.current.set(id, on);
      else if (latest.current.storage === 'account') send(subject, id, on);
    },
    [send, subject, update],
  );

  return { ...view, toggle };
}
