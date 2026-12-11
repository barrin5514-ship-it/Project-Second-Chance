/**
 * Reading the page for the assistance framework. Controls are found by walking
 * the elements that carry a data-myra-control attribute and comparing the
 * attribute's text with a registered id: no value from Myra is ever used to
 * build a selector, so nothing she sends can reach any other element.
 */

const CONTROL_ATTRIBUTE = 'data-myra-control';

/** Hidden to the person: not rendered, hidden from assistive tech, or inside a closed details. */
export function isVisible(element: Element): boolean {
  const view = element.ownerDocument.defaultView;
  for (let node: Element | null = element; node !== null; node = node.parentElement) {
    if (node.hasAttribute('hidden') || node.getAttribute('aria-hidden') === 'true') return false;
    if (view !== null) {
      const style = view.getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    if (node.tagName === 'DETAILS' && !(node as HTMLDetailsElement).open) {
      // Only the first summary stays on screen while a details element is closed.
      const summary = Array.from(node.children).find((child) => child.tagName === 'SUMMARY');
      if (summary === undefined || !summary.contains(element)) return false;
    }
  }
  return true;
}

export type Found =
  | { readonly kind: 'found'; readonly element: HTMLElement }
  | { readonly kind: 'missing' | 'hidden' | 'ambiguous' };

/**
 * The one visible element registered with this id. 'hidden' means every copy
 * is out of sight; 'ambiguous' means more than one is visible, so the app will
 * not guess which one Myra meant.
 */
export function findControl(doc: Document, id: string): Found {
  const copies = Array.from(doc.querySelectorAll<HTMLElement>(`[${CONTROL_ATTRIBUTE}]`)).filter(
    (element) => element.getAttribute(CONTROL_ATTRIBUTE) === id,
  );
  if (copies.length === 0) return { kind: 'missing' };
  const visible = copies.filter(isVisible);
  if (visible.length === 0) return { kind: 'hidden' };
  if (visible.length > 1) return { kind: 'ambiguous' };
  return { kind: 'found', element: visible[0]! };
}

/** Asks the page to show its section menu, which phones keep closed. */
export const REVEAL_NAV_EVENT = 'psc:reveal-nav';

export function revealNav(doc: Document): void {
  const view = doc.defaultView;
  if (view !== null) view.dispatchEvent(new view.Event(REVEAL_NAV_EVENT));
}

/** Registered ids of every visible control currently on the page. */
export function visibleControlIds(doc: Document): string[] {
  const ids = new Set<string>();
  for (const element of Array.from(doc.querySelectorAll<HTMLElement>(`[${CONTROL_ATTRIBUTE}]`))) {
    const id = element.getAttribute(CONTROL_ATTRIBUTE);
    if (id !== null && isVisible(element)) ids.add(id);
  }
  return [...ids];
}

/** The page's main heading, ignoring a loading placeholder. */
export function pageHeading(doc: Document): HTMLElement | null {
  for (const heading of Array.from(doc.querySelectorAll<HTMLElement>('h1'))) {
    if (heading.closest('[data-page-loading]') === null) return heading;
  }
  return null;
}

/** Resolves true as soon as the check holds, false when the time is up. */
export function waitUntil(check: () => boolean, timeoutMs: number, pollMs = 25): Promise<boolean> {
  return new Promise((resolve) => {
    if (check()) {
      resolve(true);
      return;
    }
    const started = Date.now();
    const timer = setInterval(() => {
      if (check()) {
        clearInterval(timer);
        resolve(true);
      } else if (Date.now() - started >= timeoutMs) {
        clearInterval(timer);
        resolve(false);
      }
    }, pollMs);
  });
}

/** Every visible element whose registered id starts with `prefix`, in page order. For ids the app itself makes up (an event, a concern). */
export function visibleControlsWithPrefix(doc: Document, prefix: string): HTMLElement[] {
  return Array.from(doc.querySelectorAll<HTMLElement>(`[${CONTROL_ATTRIBUTE}]`)).filter(
    (element) => (element.getAttribute(CONTROL_ATTRIBUTE) ?? '').startsWith(prefix) && isVisible(element),
  );
}
