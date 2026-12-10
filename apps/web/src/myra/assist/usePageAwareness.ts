/**
 * Keeps Myra oriented across page changes. While the person has guidance on,
 * and after every verified page or step change, the app tells her (through the
 * existing silent addContext path) which section is open and the ids of the
 * approved controls available there. It carries no page text and no personal
 * data: only the section's name, registry ids and the registry's own tags.
 */
import { useEffect, useRef } from 'react';
import { APP_NAVIGATION_EVENT } from '../../shell/appNavigation';
import { LIVE_SECTIONS } from '../liveJourneyActions';
import { findControl, visibleControlIds } from './dom';
import { currentSection, lookupControl } from './registry';

const SETTLE_MS = 400;
const MAX_CONTROLS = 40;

/** The one compact message for the page that is open now. Pure: reads the document and address only. */
export function describePageForMyra(doc: Document, pathname: string): string {
  const section = currentSection(pathname);
  const label = section === null ? 'a page Myra cannot name' : LIVE_SECTIONS[section]!.label;
  const listed = visibleControlIds(doc).flatMap((id) => {
    const spec = lookupControl(id);
    if (spec === undefined || spec.actions.length === 0) return [];
    if (spec.pages !== 'any' && (section === null || !spec.pages.includes(section))) return [];
    const how = spec.actions.includes('press')
      ? spec.tier === 1
        ? 'point, press after the person confirms'
        : 'point, press'
      : 'point';
    return [`${id} (${how})`];
  });
  const step = findControl(doc, 'journey.step');
  const stepText = step.kind === 'found' ? ` Document step: ${step.element.getAttribute('data-myra-state') ?? 'unknown'}.` : '';
  const controls =
    listed.length === 0 ? 'none you can use here' : listed.slice(0, MAX_CONTROLS).join('; ') + (listed.length > MAX_CONTROLS ? '; more not shown' : '');
  return `App update: the person is now on ${label}.${stepText} Controls you may use here: ${controls}. This comes from the app, not from reading the page.`;
}

/** Tells Myra about the page while `enabled`; sends nothing twice in a row, and nothing at all when disabled. */
export function usePageAwareness(enabled: boolean, tell: (message: string) => void): void {
  const tellRef = useRef(tell);
  tellRef.current = tell;
  useEffect(() => {
    if (!enabled) return undefined;
    let last = '';
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = (): void => {
      timer = undefined;
      const message = describePageForMyra(document, window.location.pathname);
      if (message === last) return;
      last = message;
      tellRef.current(message);
    };
    const soon = (): void => {
      if (timer !== undefined) clearTimeout(timer);
      timer = setTimeout(check, SETTLE_MS);
    };
    const observer =
      typeof MutationObserver === 'function'
        ? new MutationObserver(soon)
        : null;
    observer?.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-myra-state', 'data-myra-control', 'hidden', 'open', 'aria-hidden'],
    });
    window.addEventListener(APP_NAVIGATION_EVENT, soon);
    window.addEventListener('popstate', soon);
    soon();
    return () => {
      if (timer !== undefined) clearTimeout(timer);
      observer?.disconnect();
      window.removeEventListener(APP_NAVIGATION_EVENT, soon);
      window.removeEventListener('popstate', soon);
    };
  }, [enabled]);
}
