import { useEffect, useRef, useState } from 'react';
import { dispatchLiveAction, describeLiveAction } from '../liveJourneyActions';
import { useI18n } from '../../i18n/useI18n';
import { createAssistAuthorization, type AssistAuthorization } from './authorization';
import { createAssistExecutor, type AssistExecutor } from './executor';
import { createHighlightController, type HighlightController, type Pointing } from './highlight';
import { createWorkflowEngine, type WorkflowEngine, type WorkflowState } from './workflows';

export interface MyraAssist {
  readonly auth: AssistAuthorization;
  readonly highlight: HighlightController;
  readonly executor: AssistExecutor;
  /** Stage 2 guided walkthroughs; in memory, cleared whenever assistance is revoked. */
  readonly workflows: WorkflowEngine;
}

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * One assistance session's parts, created once per live panel: the person's
 * authorization (off, in memory only), the outline controller and the
 * executor. `canGrant` says whether a live session is connected right now.
 * Unmounting revokes and clears; revoking always clears the outline.
 */
export function useMyraAssist(canGrant: () => boolean): {
  assist: MyraAssist;
  granted: boolean;
  pointing: Pointing | null;
  workflow: WorkflowState;
  /** Set for a few seconds after a walkthrough was stopped, so the live region can say so. */
  workflowEnded: 'stopped' | null;
} {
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
    const workflows = createWorkflowEngine({ executor, auth });
    ref.current = { auth, highlight, executor, workflows };
  }
  const assist = ref.current;

  const [granted, setGranted] = useState(false);
  const [pointing, setPointing] = useState<Pointing | null>(null);
  const [workflow, setWorkflow] = useState<WorkflowState>(() => assist.workflows.state());
  const [workflowEnded, setWorkflowEnded] = useState<'stopped' | null>(null);
  useEffect(() => {
    const stopAuth = assist.auth.subscribe((change) => {
      setGranted(change.granted);
      if (!change.granted) assist.highlight.clear();
    });
    const stopPointing = assist.highlight.subscribe(setPointing);
    let previous = assist.workflows.state().status;
    let endedTimer: ReturnType<typeof setTimeout> | undefined;
    const stopWorkflow = assist.workflows.subscribe((state) => {
      setWorkflow(state);
      if (state.status === 'idle' && previous !== 'idle') {
        setWorkflowEnded('stopped');
        if (endedTimer !== undefined) clearTimeout(endedTimer);
        endedTimer = setTimeout(() => setWorkflowEnded(null), 6_000);
      } else if (state.status !== 'idle') {
        setWorkflowEnded(null);
      }
      previous = state.status;
    });
    return () => {
      stopAuth();
      stopPointing();
      stopWorkflow();
      if (endedTimer !== undefined) clearTimeout(endedTimer);
      assist.workflows.stop('unmount');
      assist.auth.revoke('unmount');
      assist.highlight.clear();
    };
  }, [assist]);

  // Escape stops a running walkthrough, unless something else (an open editor) already used the key.
  const walking = workflow.status !== 'idle';
  useEffect(() => {
    if (!walking) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !event.defaultPrevented) assist.workflows.stop('person');
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [assist, walking]);

  return { assist, granted, pointing, workflow, workflowEnded };
}
