import { SUPPORTED_LANGUAGES } from './languages';
import { LANGUAGE_NAMES, useI18n } from './useI18n';
import './languageSelector.css';

/**
 * Manual language choice. Each option shows its name in its own language, is a
 * normal button (Tab, Enter and Space) and reports the current language with
 * aria-pressed. The choice applies to the whole document and is remembered.
 */
export default function LanguageSelector({ className }: { readonly className?: string }): JSX.Element {
  const { lang, t, setLanguage } = useI18n();
  return (
    <div
      role="group"
      aria-label={t.language.groupLabel}
      className={className === undefined ? 'psc-language' : `psc-language ${className}`}
    >
      {SUPPORTED_LANGUAGES.map((language) => (
        <button
          key={language}
          type="button"
          lang={language}
          className="psc-language-option"
          aria-pressed={lang === language}
          onClick={() => setLanguage(language)}
        >
          {LANGUAGE_NAMES[language]}
        </button>
      ))}
    </div>
  );
}
