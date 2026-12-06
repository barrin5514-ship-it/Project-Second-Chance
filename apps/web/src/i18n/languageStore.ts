import { detectLanguage, isLanguage, LANGUAGE_STORAGE_KEY, type Language } from './languages';

/**
 * The one interface language for this document.
 *
 * An explicit choice (stored in localStorage under LANGUAGE_STORAGE_KEY) beats
 * browser detection; without one, the browser's preferred languages decide,
 * falling back to English. Because the state lives in this module rather than
 * a page component, it survives the shell's in-document page swaps, and the
 * stored choice survives reloads. document.documentElement.lang follows it.
 */

type Listener = () => void;

let current: Language | null = null;
const listeners = new Set<Listener>();
let storageListening = false;

function storage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    return typeof window === 'undefined' ? null : (window.localStorage ?? null);
  } catch {
    return null;
  }
}

function readStoredLanguage(): Language | null {
  try {
    const stored = storage()?.getItem(LANGUAGE_STORAGE_KEY);
    return isLanguage(stored) ? stored : null;
  } catch {
    return null;
  }
}

function applyDocumentLanguage(language: Language): void {
  if (typeof document !== 'undefined' && document.documentElement.lang !== language) {
    document.documentElement.lang = language;
  }
}

function notify(): void {
  for (const listener of Array.from(listeners)) listener();
}

/** A choice made in another tab of this site applies here too. */
function onStorage(event: StorageEvent): void {
  if (event.key !== LANGUAGE_STORAGE_KEY || !isLanguage(event.newValue) || event.newValue === current) return;
  current = event.newValue;
  applyDocumentLanguage(current);
  notify();
}

function listenForOtherTabs(): void {
  if (storageListening || typeof window === 'undefined') return;
  storageListening = true;
  window.addEventListener('storage', onStorage);
}

export function getLanguage(): Language {
  if (current === null) {
    current = readStoredLanguage() ?? detectLanguage(typeof navigator === 'undefined' ? undefined : navigator);
    applyDocumentLanguage(current);
    listenForOtherTabs();
  }
  return current;
}

/** An explicit visitor choice: applied at once and remembered for later visits. */
export function setLanguage(next: Language): void {
  if (!isLanguage(next)) return;
  getLanguage();
  try {
    storage()?.setItem(LANGUAGE_STORAGE_KEY, next);
  } catch {
    // Storage may be unavailable (private mode); the choice still applies for this visit.
  }
  if (next === current) return;
  current = next;
  applyDocumentLanguage(next);
  notify();
}

export function subscribeLanguage(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Test-only: forget the in-memory language, as a reload would. The stored
 * choice is untouched. Outside a Vitest run it throws.
 */
export function resetLanguageForTests(): void {
  if (typeof process === 'undefined' || process.env['VITEST'] !== 'true') {
    throw new Error('resetLanguageForTests is only available in tests.');
  }
  current = null;
  listeners.clear();
}
