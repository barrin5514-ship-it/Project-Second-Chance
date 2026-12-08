import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribeSessionChange } from '../session/sessionSignal';
import { subscribePlanRecorded } from './currentPlan';
import { AccountChanged, readPlanTicks, setPlanTick, SignedOut } from './saveResumeClient';

/** `screen` is a view that is never saved; the other states describe the account. */
export type TickStorage = 'screen' | 'checking' | 'account' | 'signed-out' | 'unavailable';

interface View {
  storage: TickStorage;
  done: ReadonlySet<string>;
  /** Steps the server verified from what the person did in the app. */
  activity: ReadonlySet<string>;
  /** Changes sent or waiting that the account has not answered. */
  pending: number;
  /** Steps whose latest change the account did not take. */
  unsaved: ReadonlySet<string>;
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
  const start = (): View => ({
    storage: subject === null ? 'screen' : 'checking',
    done: new Set(),
    activity: new Set(),
    pending: 0,
    unsaved: new Set(),
  });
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
  // The latest change per step: only its answer says whether the step is saved.
  const newest = useRef(new Map<string, number>());
  // Ticks made before the account answered, applied and saved once it has.
  const early = useRef(new Map<string, boolean>());
  const [signIn, setSignIn] = useState(0);

  useEffect(() => subscribeSessionChange(() => setSignIn((n) => n + 1)), []);

  const send = useCallback(
    (name: string, id: string, on: boolean) => {
      const current = generation.current;
      // Fixed now: a change still goes out after the page is left, and the
      // server refuses it if the sign-in has changed by then.
      const session = sessionRef.current;
      const ticket = (newest.current.get(id) ?? 0) + 1;
      newest.current.set(id, ticket);
      update({ pending: latest.current.pending + 1 });
      const answered = (saved: boolean): void => {
        if (current !== generation.current) return;
        const unsaved = new Set(latest.current.unsaved);
        if (newest.current.get(id) === ticket) {
          if (saved) unsaved.delete(id);
          else unsaved.add(id);
        }
        update({ pending: latest.current.pending - 1, unsaved });
      };
      queue.current = queue.current.then(async () => {
        try {
          await setPlanTick(name, id, on, session);
          answered(true);
        } catch (error) {
          if (current !== generation.current) return;
          if (error instanceof AccountChanged) setSignIn((n) => n + 1);
          else if (error instanceof SignedOut) update({ storage: 'signed-out', pending: 0, unsaved: new Set() });
          else answered(false);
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
    newest.current = new Map();
    sessionRef.current = '';
    latest.current = start();
    setView(latest.current);
    if (subject !== null) {
      readPlanTicks(subject).then(
        (found) => {
          if (current !== generation.current) return;
          sessionRef.current = found.sessionRef;
          const activity = new Set(found.activity);
          for (const [id, on] of early.current) if (!on) activity.delete(id);
          update({ storage: 'account', done: apply(new Set(found.done), early.current), activity });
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

  // A step marked in conversation is read back, after any change still on its way.
  useEffect(
    () =>
      subscribePlanRecorded(() => {
        if (subject === null || latest.current.storage !== 'account') return;
        const current = generation.current;
        // A change made from here on is sent after this read, so the read cannot show it.
        const asked = new Map(newest.current);
        queue.current = queue.current.then(async () => {
          try {
            const found = await readPlanTicks(subject);
            if (current !== generation.current || found.sessionRef !== sessionRef.current) return;
            // The screen also keeps a change the account did not take: its warning says it is shown here.
            const keep = [...newest.current.keys()].filter(
              (id) => newest.current.get(id) !== asked.get(id) || latest.current.unsaved.has(id),
            );
            const asShown = (read: readonly string[], shown: ReadonlySet<string>) =>
              apply(new Set(read), new Map(keep.map((id) => [id, shown.has(id)])));
            update({
              done: asShown(found.done, latest.current.done),
              activity: asShown(found.activity, latest.current.activity),
            });
          } catch {
            // The screen keeps what it had; the next visit reads the account again.
          }
        });
      }),
    [subject, update],
  );

  const toggle = useCallback(
    (id: string) => {
      const on = !(latest.current.done.has(id) || latest.current.activity.has(id));
      const activity = new Set(latest.current.activity);
      // The person's "not done" beats what the app saw.
      if (!on) activity.delete(id);
      update({ done: apply(latest.current.done, new Map([[id, on]])), activity });
      if (subject === null) return;
      if (latest.current.storage === 'checking') early.current.set(id, on);
      else if (latest.current.storage === 'account') send(subject, id, on);
    },
    [send, subject, update],
  );

  const done: ReadonlySet<string> = new Set([...view.done, ...view.activity]);
  const fromActivity: ReadonlySet<string> = new Set([...view.activity].filter((id) => !view.done.has(id)));
  return { storage: view.storage, pending: view.pending, unsaved: view.unsaved, done, fromActivity, toggle };
}
