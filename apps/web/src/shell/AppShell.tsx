import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import MyraCompanionHost, { type MyraCompanionHandle } from '../myra/MyraCompanionHost';
import { APP_NAVIGATION_EVENT, setAppNavigator } from './appNavigation';
import { companionHiddenWhenIdle, renderAppPage, routeKeyForPath, type RouteKey, type ShellRoute } from './appRoutes';
import { CompanionContext } from './companionContext';

export type { ShellRoute } from './appRoutes';

interface RouteState extends ShellRoute {
  /** Bumped on every shell navigation so the page remounts and re-runs its own data loading and auth checks. */
  readonly seq: number;
  /** Whether focus and an announcement should follow this route (not on the initial load). */
  readonly announce: boolean;
  readonly hash: string;
}

const HEADING_WAIT_MS = 5_000;

function initialRoute(): RouteState {
  let path = window.location.pathname;
  let key: RouteKey = routeKeyForPath(path) ?? 'landing';
  if (key === 'mira') {
    // Old Nuance/Mira bookmarks resolve to the current Myra page.
    window.history.replaceState(window.history.state, '', '/myra');
    path = '/myra';
    key = 'myra';
  }
  return { key, path, seq: 0, announce: false, hash: '' };
}

/** A plain same-origin left click on a page link the shell can render in-document. */
function internalLinkTarget(event: MouseEvent): URL | null {
  if (event.defaultPrevented || event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const target = event.target;
  if (!(target instanceof Element)) return null;
  const anchor = target.closest('a[href]');
  if (!(anchor instanceof HTMLAnchorElement)) return null;
  const frame = anchor.getAttribute('target');
  if (frame !== null && frame !== '' && frame !== '_self') return null;
  if (anchor.hasAttribute('download')) return null;
  let url: URL;
  try {
    url = new URL(anchor.href, window.location.href);
  } catch {
    return null;
  }
  if (url.origin !== window.location.origin) return null;
  // Same-page hash links keep the browser's own scrolling behaviour.
  if (url.pathname === window.location.pathname && url.search === window.location.search && url.hash !== '') return null;
  if (routeKeyForPath(url.pathname) === null) return null;
  return url;
}

function pageHeading(slot: HTMLElement): HTMLElement | null {
  for (const heading of Array.from(slot.querySelectorAll<HTMLElement>('h1'))) {
    if (heading.closest('[data-page-loading]') === null) return heading;
  }
  return null;
}

/**
 * Persistent application shell. It owns the page slot and one Myra companion
 * host that is never unmounted. Same-origin page links, browser history and
 * Myra's confirmed navigation swap only the page slot, so a live companion
 * session, its captions and transcript survive navigation without another
 * token mint. Direct loads and deep links render the same shell.
 */
export default function AppShell({
  renderPage = renderAppPage,
}: {
  renderPage?: (route: ShellRoute) => ReactNode;
}): JSX.Element {
  const [route, setRoute] = useState<RouteState>(initialRoute);
  const [companionActive, setCompanionActive] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [pageLabel, setPageLabel] = useState<string | undefined>(undefined);
  const [dockSlot, setDockSlot] = useState<HTMLElement | null>(null);
  const slotRef = useRef<HTMLDivElement | null>(null);
  const companionRef = useRef<MyraCompanionHandle | null>(null);
  const openCompanion = useCallback(() => companionRef.current?.open(), []);

  const navigate = useCallback((path: string, options?: { replace?: boolean }): boolean => {
    let url: URL;
    try {
      url = new URL(path, window.location.href);
    } catch {
      return false;
    }
    if (url.origin !== window.location.origin) return false;
    let key = routeKeyForPath(url.pathname);
    if (key === null) return false;
    let pathname = url.pathname;
    let replace = options?.replace ?? false;
    if (key === 'mira') {
      key = 'myra';
      pathname = '/myra';
      replace = true;
    }
    const href = `${pathname}${url.search}${url.hash}`;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (replace) window.history.replaceState(null, '', href);
    else if (href !== current) window.history.pushState(null, '', href);
    const nextKey = key;
    setRoute((previous) => ({ key: nextKey, path: pathname, seq: previous.seq + 1, announce: true, hash: url.hash }));
    return true;
  }, []);

  useEffect(() => setAppNavigator(navigate), [navigate]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const url = internalLinkTarget(event);
      if (url === null) return;
      if (navigate(`${url.pathname}${url.search}${url.hash}`)) event.preventDefault();
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [navigate]);

  useEffect(() => {
    const onPop = () => {
      const pathname = window.location.pathname;
      const key = routeKeyForPath(pathname) ?? 'landing';
      setRoute((previous) => {
        if (previous.path === pathname && previous.key === key) return previous;
        // Dashboard views share one page and follow history themselves.
        if (previous.key === 'dashboard' && key === 'dashboard') return { ...previous, path: pathname };
        return { key, path: pathname, seq: previous.seq + 1, announce: true, hash: window.location.hash };
      });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // After an in-document page change: tell listeners, then move focus to the
  // new page's main heading and announce it once that heading has rendered.
  useEffect(() => {
    if (!route.announce) return undefined;
    window.dispatchEvent(new Event(APP_NAVIGATION_EVENT));
    const slot = slotRef.current;
    if (slot === null) return undefined;
    let done = false;
    const settle = (): boolean => {
      const heading = pageHeading(slot);
      if (heading === null) return false;
      done = true;
      if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
      heading.focus();
      const target = route.hash.length > 1 ? document.getElementById(decodeURIComponent(route.hash.slice(1))) : null;
      target?.scrollIntoView?.();
      const label = heading.textContent?.trim() || document.title;
      setPageLabel(label);
      setAnnouncement(`Page changed: ${label}`);
      return true;
    };
    if (settle()) return undefined;
    const observer = new MutationObserver(() => {
      if (!done && settle()) observer.disconnect();
    });
    observer.observe(slot, { childList: true, subtree: true });
    const timer = window.setTimeout(() => observer.disconnect(), HEADING_WAIT_MS);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [route]);

  const context = useMemo(
    () => ({
      inShell: true,
      companionActive,
      arrivedByNavigation: route.announce,
      openCompanion,
      registerDockSlot: setDockSlot,
    }),
    [companionActive, route.announce, openCompanion],
  );
  // Never hide a companion whose session may still hold the microphone.
  const hideCompanion = companionHiddenWhenIdle(route.key) && !companionActive;

  return (
    <CompanionContext.Provider value={context}>
      <div ref={slotRef} className="app-shell-page" key={`${route.key}:${route.seq}`}>
        {renderPage({ key: route.key, path: route.path })}
      </div>
      <p className="visually-hidden" role="status" aria-live="polite" data-testid="shell-route-announcer">
        {announcement}
      </p>
      <MyraCompanionHost
        ref={companionRef}
        hidden={hideCompanion}
        pageLabel={pageLabel}
        dockSlot={dockSlot}
        onActiveChange={setCompanionActive}
      />
    </CompanionContext.Provider>
  );
}
