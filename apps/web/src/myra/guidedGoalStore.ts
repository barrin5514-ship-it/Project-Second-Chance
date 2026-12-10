/**
 * The one guide in progress, shared by every copy of the written assistant so
 * it follows the person from page to page. Memory only; it holds which goal and
 * answer were chosen, never what the person typed. Cleared on sign-in changes.
 */
import { subscribeSessionChange } from '../session/sessionSignal';
import type { GoalId } from './guidedGoals';

export interface GuidedGoalState {
  readonly goal: GoalId;
  readonly choice: string | null;
  readonly opened: readonly number[];
}

let state: GuidedGoalState | null = null;
const listeners = new Set<() => void>();

function set(next: GuidedGoalState | null): void {
  state = next;
  for (const listener of listeners) listener();
}

export const guidedGoal = (): GuidedGoalState | null => state;

export function subscribeGuidedGoal(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const startGuidedGoal = (goal: GoalId): void => set({ goal, choice: null, opened: [] });
export const chooseGuidedAnswer = (choice: string | null): void => {
  if (state !== null) set({ goal: state.goal, choice, opened: [] });
};
export const markGuidedStepOpened = (index: number): void => {
  if (state !== null && !state.opened.includes(index)) set({ ...state, opened: [...state.opened, index] });
};
export const clearGuidedGoal = (): void => set(null);

subscribeSessionChange(clearGuidedGoal);
