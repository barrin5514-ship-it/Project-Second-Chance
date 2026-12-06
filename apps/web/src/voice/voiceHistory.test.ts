import { describe, expect, it } from 'vitest';
import { isAllowedVoicePath, normalizePath, rememberVoicePath, voiceBackTarget } from './voiceHistory';

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('voice navigation history', () => {
  it('normalizes paths and allows only the explicit voice destinations', () => {
    expect(normalizePath('/dashboard/review/')).toBe('/dashboard/review');
    expect(normalizePath('')).toBe('/');
    expect(isAllowedVoicePath('/dashboard/review')).toBe(true);
    expect(isAllowedVoicePath('/dashboard/private-admin')).toBe(false);
    expect(isAllowedVoicePath('/not-a-page')).toBe(false);
  });

  it('records only allowlisted paths and goes back within them', () => {
    const storage = memoryStorage();
    rememberVoicePath('/dashboard', storage);
    rememberVoicePath('https://external.test/account', storage);
    rememberVoicePath('/dashboard/review', storage);
    expect(voiceBackTarget('/dashboard/review', '', storage)).toBe('/dashboard');
  });

  it('refuses browser history when there is no allowlisted destination', () => {
    const storage = memoryStorage();
    expect(voiceBackTarget('/dashboard', 'https://external.test/account', storage)).toBeNull();
    expect(voiceBackTarget('/dashboard', 'http://127.0.0.1:5173/not-a-real-page', storage)).toBeNull();
  });

  it('accepts a same-origin allowlisted referrer as a fallback', () => {
    const storage = memoryStorage();
    expect(voiceBackTarget('/account', `${window.location.origin}/legal`, storage)).toBe('/legal');
  });

  it('ignores disallowed paths stored by a stale or tampered value', () => {
    const storage = memoryStorage();
    storage.setItem('psc.voice.navigation-history', JSON.stringify(['https://external.test/', '/dashboard/private-admin']));
    expect(voiceBackTarget('/dashboard', '', storage)).toBeNull();
  });
});
