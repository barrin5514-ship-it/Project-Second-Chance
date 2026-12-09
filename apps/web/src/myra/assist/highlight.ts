import { APP_NAVIGATION_EVENT } from '../../shell/appNavigation';

/** How long the outline stays when nothing else clears it. */
export const POINTING_MS = 6_000;
/** How often the address is compared, to notice a page change the shell does not announce. */
const ADDRESS_POLL_MS = 250;

export interface Pointing {
  /** The registered control id; the notice turns it into a label in the person's language. */
  readonly id: string;
}

export interface HighlightController {
  /** Outlines the element (one at a time) and scrolls it into view. Never moves focus. */
  point(element: HTMLElement, id: string): void;
  clear(): void;
  current(): Pointing | null;
  subscribe(listener: (pointing: Pointing | null) => void): () => void;
  /** Clears, detaches and ignores any later call. */
  dispose(): void;
}

/**
 * The visible "Myra is pointing here" outline. It sets a data attribute that
 * the stylesheet turns into an outline; it adds no element, tabindex or
 * focus, so keyboard users and screen-reader reading order are untouched. It
 * clears after a few seconds, on Escape, on any page change, and when told.
 * The outline pulses only when the person has not asked for reduced motion.
 */
export function createHighlightController(options: {
  reducedMotion: () => boolean;
  durationMs?: number;
}): HighlightController {
  const duration = options.durationMs ?? POINTING_MS;
  const listeners = new Set<(pointing: Pointing | null) => void>();
  let target: HTMLElement | null = null;
  let pointing: Pointing | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let poll: ReturnType<typeof setInterval> | undefined;
  let startedAt = '';
  let disposed = false;

  const tell = (): void => {
    for (const listener of [...listeners]) listener(pointing);
  };
  const address = (): string => `${window.location.pathname}${window.location.search}`;

  const onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') clear();
  };
  const onNavigated = (): void => clear();

  function clear(): void {
    if (timer !== undefined) clearTimeout(timer);
    if (poll !== undefined) clearInterval(poll);
    timer = undefined;
    poll = undefined;
    document.removeEventListener('keydown', onKey);
    window.removeEventListener(APP_NAVIGATION_EVENT, onNavigated);
    window.removeEventListener('popstate', onNavigated);
    target?.removeAttribute('data-myra-pointing');
    const had = pointing !== null;
    target = null;
    pointing = null;
    if (had) tell();
  }

  return {
    point(element, id) {
      if (disposed) return;
      clear();
      target = element;
      pointing = { id };
      startedAt = address();
      const reduced = options.reducedMotion();
      element.setAttribute('data-myra-pointing', reduced ? 'still' : 'pulse');
      element.scrollIntoView?.({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
      document.addEventListener('keydown', onKey);
      window.addEventListener(APP_NAVIGATION_EVENT, onNavigated);
      window.addEventListener('popstate', onNavigated);
      timer = setTimeout(clear, duration);
      poll = setInterval(() => {
        if (address() !== startedAt) clear();
      }, ADDRESS_POLL_MS);
      tell();
    },
    clear,
    current: () => pointing,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      clear();
      disposed = true;
      listeners.clear();
    },
  };
}
