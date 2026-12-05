import { VOICE_DESTINATIONS } from './voiceCommands';

const STORAGE_KEY = 'psc.voice.navigation-history';
const MAX_HISTORY = 12;

export function normalizePath(pathname: string): string {
  const clean = pathname.split('?')[0]?.split('#')[0]?.replace(/\/+$/, '') ?? '';
  return clean.length === 0 ? '/' : clean;
}

export function isAllowedVoicePath(pathname: string): boolean {
  const path = normalizePath(pathname);
  return VOICE_DESTINATIONS.some((destination) => destination.path === path);
}

function readHistory(storage: Storage | undefined): string[] {
  if (storage === undefined) return [];
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw === null) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string') : [];
  } catch {
    return [];
  }
}

function writeHistory(storage: Storage | undefined, history: readonly string[]): void {
  if (storage === undefined) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(history.slice(-MAX_HISTORY)));
  } catch {
    // Storage can be unavailable in hardened/private modes; voice help stays usable.
  }
}

/**
 * Remember an allowlisted page as a safe voice-back target. Non-allowlisted
 * paths are never recorded.
 */
export function rememberVoicePath(pathname: string, storage: Storage | undefined = typeof sessionStorage === 'undefined' ? undefined : sessionStorage): void {
  const path = normalizePath(pathname);
  if (!isAllowedVoicePath(path)) return;
  const history = readHistory(storage);
  if (history[history.length - 1] === path) return;
  history.push(path);
  writeHistory(storage, history);
}

/**
 * Return the previous allowlisted app route for voice back, or null. Browser
 * history is never used directly; external or non-allowlisted referrers and
 * stored entries are refused.
 */
export function voiceBackTarget(
  currentPath: string,
  referrer: string,
  storage: Storage | undefined = typeof sessionStorage === 'undefined' ? undefined : sessionStorage,
): string | null {
  const current = normalizePath(currentPath);
  const history = readHistory(storage).map(normalizePath).filter(isAllowedVoicePath);

  while (history.length > 0 && history[history.length - 1] === current) history.pop();
  const stored = history[history.length - 1];
  if (stored !== undefined && stored !== current) {
    writeHistory(storage, history.slice(0, -1));
    return stored;
  }

  if (referrer.length === 0) return null;
  try {
    const url = new URL(referrer);
    if (url.origin !== window.location.origin) return null;
    const referred = normalizePath(url.pathname);
    if (referred === current || !isAllowedVoicePath(referred)) return null;
    return referred;
  } catch {
    return null;
  }
}

export function clearVoiceHistory(storage: Storage | undefined = typeof sessionStorage === 'undefined' ? undefined : sessionStorage): void {
  if (storage === undefined) return;
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clear in a hardened context.
  }
}
