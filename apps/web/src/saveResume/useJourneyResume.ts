import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribeSessionChange } from '../session/sessionSignal';
import { readProgress, setResumeStep, setStepState } from './saveResumeClient';

type Account = Awaited<ReturnType<typeof readProgress>>;

/**
 * The employment walkthrough's saved place. Reading never changes it; reaching a
 * step saves it and marks document review as in progress, never as done.
 */
export function useJourneyResume(): { savedStep: number | null; record(step: number): void } {
  const [savedStep, setSavedStep] = useState<number | null>(null);
  // Null means signed out or unavailable: nothing is offered or saved.
  const account = useRef<Promise<Account | null>>(Promise.resolve(null));
  const queue = useRef<Promise<void>>(Promise.resolve());
  const generation = useRef(0);

  const load = useCallback(() => {
    generation.current += 1;
    const current = generation.current;
    setSavedStep(null);
    account.current = readProgress().catch(() => null);
    void account.current.then((found) => {
      if (current === generation.current) setSavedStep(found?.progress.resumeStep ?? null);
    });
  }, []);

  useEffect(() => {
    load();
    const unsubscribe = subscribeSessionChange(load);
    return () => {
      unsubscribe();
      generation.current += 1;
    };
  }, [load]);

  const record = useCallback((step: number) => {
    const current = generation.current;
    const reading = account.current;
    queue.current = queue.current.then(async () => {
      const found = await reading;
      if (found === null) return;
      try {
        const next = await setResumeStep(step, found.sessionRef);
        if (next.states['review-documents'] === 'not-started') {
          await setStepState('review-documents', 'in-progress', found.sessionRef);
        }
      } catch {
        // The walkthrough keeps working; the place is simply not saved. A write
        // from a stale sign-in is refused by the server.
        if (current === generation.current) setSavedStep(null);
      }
    });
  }, []);

  return { savedStep, record };
}
