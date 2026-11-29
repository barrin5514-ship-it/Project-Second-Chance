/**
 * MYRA-L1 A7: tells other same-origin tabs and windows that the sign-in
 * session may have changed, so they re-check at once instead of at their next
 * focus or timer. The message carries no identity, account or session data;
 * receivers must still ask the server who is signed in.
 */
const CHANNEL = 'psc-session-lifecycle';
const MESSAGE = 'session-changed';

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
    channel.postMessage(MESSAGE);
  } finally {
    channel.close();
  }
}

/** Returns an unsubscribe function. Without BroadcastChannel this is a no-op. */
export function subscribeSessionChange(listener: () => void): () => void {
  const channel = open();
  if (channel === null) return () => undefined;
  channel.onmessage = (event: MessageEvent) => {
    if (event.data === MESSAGE) listener();
  };
  return () => channel.close();
}
