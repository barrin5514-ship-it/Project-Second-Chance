/**
 * Whether a live call's microphone may still be on. It outlives the Myra panel,
 * which the shell rebuilds when the browser restores a page from its
 * back/forward cache, so the new panel can still say so.
 *
 * Two kinds of hold:
 *  - permanent: closing the call failed, never answered, or timed out. Only a
 *    page reload clears it, as for the panel itself (the return value is ignored).
 *  - provisional: the panel is going away while a call is open or starting, and
 *    its teardown has not been confirmed yet. The panel releases it once the
 *    teardown is positively confirmed.
 */
let holds = 0;
const listeners = new Set<(open: boolean) => void>();

function announce(): void {
  const open = holds > 0;
  for (const listener of listeners) listener(open);
}

export function markCallUnconfirmed(): () => void {
  holds += 1;
  if (holds === 1) announce();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds -= 1;
    if (holds === 0) announce();
  };
}

export function subscribeCallGuard(listener: (open: boolean) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function callMayBeOpen(): boolean {
  return holds > 0;
}

/** Tests only: a real page can only reload. */
export function resetCallGuardForTests(): void {
  holds = 0;
}
