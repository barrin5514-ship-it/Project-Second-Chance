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

const written = new Set<(concern: UrgentConcern) => void>();

/** Urgent words written in the guide, so a live call can stop sending the microphone. */
export function reportWrittenConcern(concern: UrgentConcern): void {
  for (const listener of written) listener(concern);
}

export function subscribeWrittenConcern(listener: (concern: UrgentConcern) => void): () => void {
  written.add(listener);
  return () => written.delete(listener);
}
