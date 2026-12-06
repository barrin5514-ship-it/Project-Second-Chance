/**
 * Supported interface languages. English and Spanish are the initial MVP
 * languages; adding one means adding its code here and a matching catalog.
 */
export const SUPPORTED_LANGUAGES = ['en', 'es'] as const;

export type Language = (typeof SUPPORTED_LANGUAGES)[number];

export const DEFAULT_LANGUAGE: Language = 'en';

/** localStorage key for the visitor's explicit language choice. */
export const LANGUAGE_STORAGE_KEY = 'psc.language';

export interface NavigatorLanguages {
  readonly languages?: readonly string[];
  readonly language?: string;
}

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}

/** The supported language for a BCP 47 tag such as "es-MX", by its primary subtag. */
function languageForTag(tag: unknown): Language | null {
  if (typeof tag !== 'string') return null;
  const primary = tag.trim().toLowerCase().split(/[-_]/)[0];
  return isLanguage(primary) ? primary : null;
}

/**
 * The first supported language in the browser's preference order
 * (navigator.languages, then navigator.language), or English.
 */
export function detectLanguage(source?: NavigatorLanguages): Language {
  const preferences = [...(source?.languages ?? []), source?.language];
  for (const tag of preferences) {
    const language = languageForTag(tag);
    if (language !== null) return language;
  }
  return DEFAULT_LANGUAGE;
}
