/** Lets a conversation open the urgent help that sits at the top of every screen. */
import type { UrgentConcern } from './detectUrgentConcern';

const listeners = new Set<(concern: UrgentConcern | null) => void>();

export function showUrgentHelp(concern: UrgentConcern | null): void {
  for (const listener of listeners) listener(concern);
}

export function subscribeUrgentHelp(listener: (concern: UrgentConcern | null) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
