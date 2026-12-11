import { useEffect, useRef, useSyncExternalStore } from 'react';
import { subscribeSessionChange } from '../../session/sessionSignal';
import { subscribeUrgentHelp, subscribeWrittenConcern } from '../../safety/urgentSignal';
import { useI18n } from '../../i18n/useI18n';
import type { MyraAssist } from '../assist/useMyraAssist';
import { createTourController, type TourController, type TourEvent, type TourState } from './controller';

/**
 * One tour controller per assistance session (the live panel, or the written
 * guide), created once. It watches everything that must end a tour: the Escape
 * key, urgent help opening anywhere or urgent words written in any guide, a
 * sign-in change in this browser, and unmounting. Urgent help and a sign-in
 * change also turn assistance off. The controller itself ends the tour whenever
 * assistance is turned off for any other reason.
 */
export function useTour(
  assist: MyraAssist,
  options: { onEvent?: (event: TourEvent) => void; mayMove?: () => boolean } = {},
): { tour: TourController; state: TourState } {
  const { lang } = useI18n();
  const langRef = useRef(lang);
  langRef.current = lang;
  const onEventRef = useRef(options.onEvent);
  onEventRef.current = options.onEvent;
  const mayMoveRef = useRef(options.mayMove);
  mayMoveRef.current = options.mayMove;

  const ref = useRef<TourController | null>(null);
  if (ref.current === null) {
    ref.current = createTourController({
      executor: assist.executor,
      auth: assist.auth,
      highlight: assist.highlight,
      language: () => langRef.current,
      mayMove: () => mayMoveRef.current?.() ?? true,
    });
  }
  const tour = ref.current;
  const state = useSyncExternalStore(tour.subscribe, tour.state);

  useEffect(() => {
    const stopEvents = tour.onEvent((event) => onEventRef.current?.(event));
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && tour.state().phase !== 'idle') tour.stop('stopped');
    };
    document.addEventListener('keydown', onKey);
    const urgent = (): void => assist.auth.revoke('urgent');
    const stopHelp = subscribeUrgentHelp(urgent);
    const stopWritten = subscribeWrittenConcern(urgent);
    const stopSession = subscribeSessionChange(() => assist.auth.revoke('session-change'));
    return () => {
      stopEvents();
      document.removeEventListener('keydown', onKey);
      stopHelp();
      stopWritten();
      stopSession();
      if (tour.state().phase !== 'idle') tour.stop('session-ended');
    };
  }, [assist, tour]);

  return { tour, state };
}
