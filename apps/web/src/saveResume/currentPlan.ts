/**
 * Which action plan is on screen, so that something confirmed elsewhere (in
 * conversation with Myra) is marked on that plan and shown there at once.
 */
import type { DemoDocumentKind } from '../dashboard/demoDocuments';

export interface CurrentPlan {
  /** The plan the ticks are saved under: `sample` or an opened document id. */
  readonly subject: string;
  readonly kind: DemoDocumentKind;
}

const SAMPLE: CurrentPlan = { subject: 'sample', kind: 'employment-notice' };
let current = SAMPLE;

/** Returns a way back to the sample plan once the document is no longer open. */
export function setCurrentPlan(plan: CurrentPlan): () => void {
  current = plan;
  return () => {
    if (current === plan) current = SAMPLE;
  };
}

export function currentPlan(): CurrentPlan {
  return current;
}

const listeners = new Set<() => void>();

/** Called after a step was saved from outside the screens that show progress. */
export function notePlanRecorded(): void {
  for (const listener of listeners) listener();
}

export function subscribePlanRecorded(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
