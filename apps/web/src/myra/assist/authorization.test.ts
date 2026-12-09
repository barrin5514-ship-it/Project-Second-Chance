import { describe, expect, it, vi } from 'vitest';
import { createAssistAuthorization, type RevokeReason } from './authorization';

describe('assistance authorization', () => {
  it('is off until the person turns it on', () => {
    const auth = createAssistAuthorization(() => true);
    expect(auth.isGranted()).toBe(false);
  });

  it('can only be granted while a live session allows it', () => {
    let live = false;
    const auth = createAssistAuthorization(() => live);
    expect(auth.grant()).toBe(false);
    expect(auth.isGranted()).toBe(false);
    live = true;
    expect(auth.grant()).toBe(true);
    expect(auth.isGranted()).toBe(true);
  });

  it.each<RevokeReason>(['user', 'stop', 'connection-closed', 'unmount', 'session-change', 'urgent'])(
    'is revoked on %s',
    (reason) => {
      const auth = createAssistAuthorization(() => true);
      auth.grant();
      auth.revoke(reason);
      expect(auth.isGranted()).toBe(false);
    },
  );

  it('tells watchers about a grant and about each revoke once, with the reason', () => {
    const auth = createAssistAuthorization(() => true);
    const seen = vi.fn();
    auth.subscribe(seen);
    auth.grant();
    auth.grant();
    auth.revoke('urgent');
    auth.revoke('urgent');
    expect(seen.mock.calls.map(([change]) => change)).toEqual([{ granted: true }, { granted: false, reason: 'urgent' }]);
  });

  it('stops telling a watcher that unsubscribed', () => {
    const auth = createAssistAuthorization(() => true);
    const seen = vi.fn();
    const stop = auth.subscribe(seen);
    stop();
    auth.grant();
    expect(seen).not.toHaveBeenCalled();
  });

  it('changes its epoch on every grant and revoke so an earlier grant cannot be reused', () => {
    const auth = createAssistAuthorization(() => true);
    const first = auth.epoch();
    auth.grant();
    const granted = auth.epoch();
    auth.revoke('user');
    auth.grant();
    expect(granted).not.toBe(first);
    expect(auth.epoch()).not.toBe(granted);
  });

  it('does not stay granted if the session stops allowing it when it is read', () => {
    let live = true;
    const auth = createAssistAuthorization(() => live);
    auth.grant();
    live = false;
    expect(auth.isGranted()).toBe(false);
  });
});
