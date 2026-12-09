/**
 * Whether the person has let Myra guide them around the site for THIS live
 * session. In memory only: nothing is stored, and nothing Myra says or any
 * tool call can turn it on. Only the person's own click grants it (the panel
 * calls grant() from the switch's change handler); anything that ends or
 * interrupts the session revokes it.
 */
export type RevokeReason = 'user' | 'stop' | 'connection-closed' | 'unmount' | 'session-change' | 'urgent';

export interface AssistChange {
  readonly granted: boolean;
  readonly reason?: RevokeReason;
}

export interface AssistAuthorization {
  /** True only while granted AND the session still allows it. */
  isGranted(): boolean;
  /** Turns it on if the session allows; false when it does not. Call only from a person's own action. */
  grant(): boolean;
  revoke(reason: RevokeReason): void;
  /** Changes on every grant and revoke, so a handler can tell it is still in the same grant. */
  epoch(): number;
  subscribe(listener: (change: AssistChange) => void): () => void;
}

/** `canGrant` is true only while a live session is connected. */
export function createAssistAuthorization(canGrant: () => boolean): AssistAuthorization {
  let granted = false;
  let epoch = 0;
  const listeners = new Set<(change: AssistChange) => void>();
  const tell = (change: AssistChange): void => {
    for (const listener of [...listeners]) listener(change);
  };
  return {
    isGranted: () => granted && canGrant(),
    grant() {
      if (!canGrant()) return false;
      if (granted) return true;
      granted = true;
      epoch += 1;
      tell({ granted: true });
      return true;
    },
    revoke(reason) {
      if (!granted) return;
      granted = false;
      epoch += 1;
      tell({ granted: false, reason });
    },
    epoch: () => epoch,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
