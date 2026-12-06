import { describe, expect, it } from 'vitest';
import { detectLanguage } from './languages';

describe('detectLanguage', () => {
  it('detects Spanish from the browser language list', () => {
    expect(detectLanguage({ languages: ['es-MX', 'en-US'], language: 'es-MX' })).toBe('es');
  });

  it('uses the first supported entry in preference order', () => {
    expect(detectLanguage({ languages: ['fr-FR', 'es-ES', 'en-GB'] })).toBe('es');
    expect(detectLanguage({ languages: ['de-DE', 'en-GB', 'es-ES'] })).toBe('en');
  });

  it('falls back to navigator.language when the list is empty', () => {
    expect(detectLanguage({ languages: [], language: 'ES' })).toBe('es');
  });

  it('falls back to English for unsupported or missing languages', () => {
    expect(detectLanguage({ languages: ['fr-FR', 'zh-CN'], language: 'fr-FR' })).toBe('en');
    expect(detectLanguage({})).toBe('en');
    expect(detectLanguage(undefined)).toBe('en');
  });
});
