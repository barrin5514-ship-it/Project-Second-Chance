import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LANGUAGE_STORAGE_KEY } from './languages';
import { getLanguage, resetLanguageForTests, setLanguage, subscribeLanguage } from './languageStore';
import { installMemoryStorage } from './memoryStorage.testutil';

function stubBrowserLanguages(languages: string[]): void {
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(languages);
  vi.spyOn(window.navigator, 'language', 'get').mockReturnValue(languages[0] ?? '');
}

beforeEach(() => {
  installMemoryStorage();
  resetLanguageForTests();
  document.documentElement.lang = 'en';
});

afterEach(() => {
  resetLanguageForTests();
});

describe('language store', () => {
  it('defaults to English for an English browser', () => {
    stubBrowserLanguages(['en-US']);
    expect(getLanguage()).toBe('en');
  });

  it('detects Spanish from the browser when nothing was chosen', () => {
    stubBrowserLanguages(['es-US', 'en-US']);
    expect(getLanguage()).toBe('es');
  });

  it('lets Spanish be selected on an English browser and persists it under a dedicated key', () => {
    stubBrowserLanguages(['en-US']);
    setLanguage('es');
    expect(getLanguage()).toBe('es');
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('es');
  });

  it('an explicit choice beats detection, including after a reload', () => {
    stubBrowserLanguages(['es-ES']);
    setLanguage('en');
    // A reload discards module state; only the stored choice survives.
    resetLanguageForTests();
    expect(getLanguage()).toBe('en');
  });

  it('restores a stored Spanish choice after a reload on an English browser', () => {
    stubBrowserLanguages(['en-US']);
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'es');
    expect(getLanguage()).toBe('es');
  });

  it('ignores an invalid stored value and falls back to detection', () => {
    stubBrowserLanguages(['en-GB']);
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'klingon');
    expect(getLanguage()).toBe('en');
  });

  it('keeps document.documentElement.lang in sync', () => {
    stubBrowserLanguages(['es-MX']);
    getLanguage();
    expect(document.documentElement.lang).toBe('es');
    setLanguage('en');
    expect(document.documentElement.lang).toBe('en');
    setLanguage('es');
    expect(document.documentElement.lang).toBe('es');
  });

  it('notifies subscribers on change and follows a choice made in another tab', () => {
    stubBrowserLanguages(['en-US']);
    const listener = vi.fn();
    const unsubscribe = subscribeLanguage(listener);
    setLanguage('es');
    expect(listener).toHaveBeenCalledTimes(1);
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en');
    window.dispatchEvent(new StorageEvent('storage', { key: LANGUAGE_STORAGE_KEY, newValue: 'en' }));
    expect(getLanguage()).toBe('en');
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    setLanguage('es');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('still switches for this visit when storage is unavailable', () => {
    stubBrowserLanguages(['en-US']);
    installMemoryStorage({ failWrites: true });
    setLanguage('es');
    expect(getLanguage()).toBe('es');
  });
});
