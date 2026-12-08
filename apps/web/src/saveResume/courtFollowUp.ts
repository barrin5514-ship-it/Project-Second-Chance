/**
 * A sample court record the person chose to carry to their action plan. It is
 * kept in memory for this visit only: nothing is saved to the account, and it
 * is dropped as soon as the sign-in changes.
 */
import { subscribeSessionChange } from '../session/sessionSignal';

export interface CourtFollowUp {
  readonly court: string;
  readonly caseNumber: string;
}

let current: CourtFollowUp | null = null;
let stopWatching: (() => void) | null = null;
const listeners = new Set<() => void>();

export function setCourtFollowUp(next: CourtFollowUp | null): void {
  current = next;
  if (next === null) {
    stopWatching?.();
    stopWatching = null;
  } else if (stopWatching === null) {
    stopWatching = subscribeSessionChange(() => setCourtFollowUp(null));
  }
  for (const listener of listeners) listener();
}

export function courtFollowUp(): CourtFollowUp | null {
  return current;
}

export function subscribeCourtFollowUp(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function resetCourtFollowUpForTests(): void {
  setCourtFollowUp(null);
}
