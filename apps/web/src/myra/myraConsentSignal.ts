/**
 * Cross-tab Myra consent signal. Carries no account, case or document data;
 * receivers still ask the server for the current permission.
 */
const CHANNEL = 'psc-myra-consent-lifecycle';
export const MYRA_CONSENT_EVENT = 'psc-myra-consent-changed';

function tabId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

const SOURCE = tabId();

function open(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  try {
    return new BroadcastChannel(CHANNEL);
  } catch {
    return null;
  }
}

export function announceMyraConsentChange(): void {
  const channel = open();
  if (channel !== null) {
    try {
      channel.postMessage({ type: MYRA_CONSENT_EVENT, source: SOURCE });
    } finally {
      channel.close();
    }
  }
}

/** Returns an unsubscribe function. Listeners must revalidate on the server. */
export function subscribeMyraConsentChange(listener: () => void): () => void {
  const channel = open();
  if (channel !== null) {
    channel.onmessage = (event: MessageEvent) => {
      const data = event.data as { type?: unknown; source?: unknown } | null;
      if (data?.type === MYRA_CONSENT_EVENT && data.source !== SOURCE) listener();
    };
  }
  if (typeof window !== 'undefined') window.addEventListener(MYRA_CONSENT_EVENT, listener);
  return () => {
    channel?.close();
    if (typeof window !== 'undefined') window.removeEventListener(MYRA_CONSENT_EVENT, listener);
  };
}
