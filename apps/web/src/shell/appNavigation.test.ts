import { afterEach, describe, expect, it, vi } from 'vitest';
import { navigateApp, setAppNavigator } from './appNavigation';
import { routeKeyForPath } from './appRoutes';

let release: (() => void) | null = null;

afterEach(() => {
  release?.();
  release = null;
});

describe('in-document navigation', () => {
  it('hands navigation to the registered shell navigator', () => {
    const navigator = vi.fn(() => true);
    release = setAppNavigator(navigator);
    navigateApp('/legal');
    expect(navigator).toHaveBeenCalledWith('/legal', undefined);
  });

  it('a stale unregister does not remove a newer navigator', () => {
    const first = vi.fn(() => true);
    const second = vi.fn(() => true);
    const releaseFirst = setAppNavigator(first);
    release = setAppNavigator(second);
    releaseFirst();
    navigateApp('/cases');
    expect(second).toHaveBeenCalledWith('/cases', undefined);
    expect(first).not.toHaveBeenCalled();
  });

  it('only treats known application pages as in-document routes', () => {
    expect(routeKeyForPath('/')).toBe('landing');
    expect(routeKeyForPath('/account/')).toBe('account');
    expect(routeKeyForPath('/dashboard/legal-support')).toBe('dashboard');
    expect(routeKeyForPath('/dashboard/live')).toBe('dashboard-live');
    expect(routeKeyForPath('/api/anam/session-token')).toBeNull();
    expect(routeKeyForPath('/myra-avatar.png')).toBeNull();
    expect(routeKeyForPath('/dashboardx')).toBeNull();
  });
});
