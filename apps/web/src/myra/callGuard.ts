/**
 * Whether a live call's microphone may still be on because closing the call
 * failed or never answered. Only a page reload clears it, as for the panel
 * itself. It outlives the panel, which the shell rebuilds when the browser
 * restores a page from its back/forward cache.
 */
let unconfirmed = false;
const listeners = new Set<() => void>();

export function markCallUnconfirmed(): void {
  if (unconfirmed) return;
  unconfirmed = true;
  for (const listener of listeners) listener();
}

export function subscribeCallGuard(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function callMayBeOpen(): boolean {
  return unconfirmed;
}

/** Tests only: a real page can only reload. */
export function resetCallGuardForTests(): void {
  unconfirmed = false;
}
