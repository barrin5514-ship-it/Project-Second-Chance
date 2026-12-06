import { useSyncExternalStore } from 'react';
import { DEFAULT_LANGUAGE, type Language } from './languages';
import { getLanguage, setLanguage, subscribeLanguage } from './languageStore';
import { en, type Messages } from './messages/en';
import { es } from './messages/es';

export const CATALOGS: Readonly<Record<Language, Messages>> = { en, es };

/** Each language's name in that language, so a visitor can find their own. */
export const LANGUAGE_NAMES: Readonly<Record<Language, string>> = { en: 'English', es: 'Español' };

/** BCP 47 tags used for speech synthesis and lang attributes. */
export const SPEECH_TAGS: Readonly<Record<Language, string>> = { en: 'en-US', es: 'es-US' };

/** Fills {name} placeholders. Unknown placeholders are left as written. */
export function format(template: string, values: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) =>
    Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : whole,
  );
}

export interface I18n {
  readonly lang: Language;
  readonly t: Messages;
  setLanguage(next: Language): void;
}

/** The selected interface language and its catalog; re-renders on change. */
export function useI18n(): I18n {
  const lang = useSyncExternalStore(subscribeLanguage, getLanguage, () => DEFAULT_LANGUAGE);
  return { lang, t: CATALOGS[lang], setLanguage };
}
