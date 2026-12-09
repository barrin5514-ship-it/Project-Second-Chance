import { useEffect, useRef, useState } from 'react';
import { dispatchLiveAction, describeLiveAction } from '../liveJourneyActions';
import { useI18n } from '../../i18n/useI18n';
import { createAssistAuthorization, type AssistAuthorization } from './authorization';
import { createAssistExecutor, type AssistExecutor } from './executor';
import { createHighlightController, type HighlightController, type Pointing } from './highlight';

export interface MyraAssist {
  readonly auth: AssistAuthorization;
  readonly highlight: HighlightController;
  readonly executor: AssistExecutor;
}

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * One assistance session's parts, created once per live panel: the person's
 * authorization (off, in memory only), the outline controller and the
 * executor. `canGrant` says whether a live session is connected right now.
 * Unmounting revokes and clears; revoking always clears the outline.
 */
export function useMyraAssist(canGrant: () => boolean): { assist: MyraAssist; granted: boolean; pointing: Pointing | null } {
  const { lang } = useI18n();
  const langRef = useRef(lang);
  langRef.current = lang;
  const canGrantRef = useRef(canGrant);
  canGrantRef.current = canGrant;

  const ref = useRef<MyraAssist | null>(null);
  if (ref.current === null) {
    const auth = createAssistAuthorization(() => canGrantRef.current());
    const highlight = createHighlightController({ reducedMotion: prefersReducedMotion });
    const executor = createAssistExecutor({
      doc: document,
      pathname: () => window.location.pathname,
      // The same route a confirmed navigation takes, so a dashboard changes its view in place.
      navigate: (section) =>
        dispatchLiveAction({
          action: { type: 'navigate', section },
          description: describeLiveAction({ type: 'navigate', section }),
        }),
      language: () => langRef.current,
      highlight,
    });
    ref.current = { auth, highlight, executor };
  }
  const assist = ref.current;

  const [granted, setGranted] = useState(false);
  const [pointing, setPointing] = useState<Pointing | null>(null);
  useEffect(() => {
    const stopAuth = assist.auth.subscribe((change) => {
      setGranted(change.granted);
      if (!change.granted) assist.highlight.clear();
    });
    const stopPointing = assist.highlight.subscribe(setPointing);
    return () => {
      stopAuth();
      stopPointing();
      assist.auth.revoke('unmount');
      assist.highlight.clear();
    };
  }, [assist]);

  return { assist, granted, pointing };
}
