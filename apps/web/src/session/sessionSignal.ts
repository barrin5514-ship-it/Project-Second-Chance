/**
 * MYRA-L1 A7: tells other same-origin tabs and windows that the sign-in
 * session may have changed, so they re-check at once instead of at their next
 * focus or timer. The message carries no identity, account or session data;
 * receivers must still ask the server who is signed in.
 */
const CHANNEL = 'psc-session-lifecycle';
const MESSAGE = 'session-changed';
// Tells this document's own announcements apart. It is random and names no person.
const OWN_MESSAGE = `${MESSAGE}:${Math.random().toString(36).slice(2)}`;

function open(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  try {
    return new BroadcastChannel(CHANNEL);
  } catch {
    return null;
  }
}

export function announceSessionChange(): void {
  const channel = open();
  if (channel === null) return;
  try {
    channel.postMessage(OWN_MESSAGE);
  } finally {
    channel.close();
  }
}

function listen(accept: (data: string) => boolean, listener: () => void): () => void {
  const channel = open();
  if (channel === null) return () => undefined;
  channel.onmessage = (event: MessageEvent) => {
    const data: unknown = event.data;
    if (typeof data !== 'string') return;
    if ((data === MESSAGE || data.startsWith(`${MESSAGE}:`)) && accept(data)) listener();
  };
  return () => channel.close();
}

/** Returns an unsubscribe function. Without BroadcastChannel this is a no-op. */
export function subscribeSessionChange(listener: () => void): () => void {
  return listen(() => true, listener);
}

/** As above, but not for changes this document announced itself. */
export function subscribeSessionChangeFromElsewhere(listener: () => void): () => void {
  return listen((data) => data !== OWN_MESSAGE, listener);
}
