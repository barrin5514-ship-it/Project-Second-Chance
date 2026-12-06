/**
 * In-document navigation shared by the shell, voice commands and Myra's
 * confirmed actions. While the persistent shell is mounted it swaps only the
 * page slot, so the Myra companion (and any live session) survives. Without a
 * shell (isolated component tests) it falls back to a normal document load.
 */
export type AppNavigator = (path: string, options?: { replace?: boolean }) => boolean;

/** Fired on window after the shell commits an in-document page change. */
export const APP_NAVIGATION_EVENT = 'psc:navigate';

let navigator: AppNavigator | null = null;

export function setAppNavigator(next: AppNavigator | null): () => void {
  navigator = next;
  return () => {
    if (navigator === next) navigator = null;
  };
}

export function navigateApp(path: string, options?: { replace?: boolean }): void {
  if (navigator !== null && navigator(path, options)) return;
  if (typeof window === 'undefined') return;
  if (options?.replace) window.location.replace(path);
  else window.location.assign(path);
}
