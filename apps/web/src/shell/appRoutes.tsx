import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import FoundationLanding from '../foundation/FoundationLanding';
import AccountPage from '../account/AccountPage';
import CasesPage from '../cases/CasesPage';
import LegalPage from '../legal/LegalPage';
import MyraIntroGate from '../onboarding/MyraIntroGate';
import { navigateApp } from './appNavigation';
import { loadSidebarChoice, sidebarChoiceReady } from '../dashboard/sidebarPreference';
import { useI18n } from '../i18n/useI18n';
import type { Messages } from '../i18n/messages/en';

export type RouteKey = 'landing' | 'account' | 'legal' | 'cases' | 'myra' | 'mira' | 'dashboard-live' | 'dashboard';

export interface ShellRoute {
  readonly key: RouteKey;
  /** The pathname the page was mounted for (dashboard views change it in place). */
  readonly path: string;
}

/**
 * Pages the shell can render in-document. Anything else (API paths, files,
 * unknown routes) is left to the browser so the server stays authoritative.
 */
export function routeKeyForPath(pathname: string): RouteKey | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/') return 'landing';
  if (path === '/account') return 'account';
  if (path === '/legal') return 'legal';
  if (path === '/cases') return 'cases';
  if (path === '/myra') return 'myra';
  if (path === '/mira') return 'mira';
  if (path === '/dashboard/live') return 'dashboard-live';
  if (path === '/dashboard' || path.startsWith('/dashboard/')) return 'dashboard';
  return null;
}

/**
 * Routes where the idle companion stays out of the way. The landing page has its
 * own local Myra introduction and no live panel. The /myra page shows the
 * companion: it is the only live Myra panel everywhere, so a session started
 * from /myra keeps running when the visitor moves on.
 */
export function companionHiddenWhenIdle(key: RouteKey): boolean {
  return key === 'landing';
}

const MyraRoute = lazy(() =>
  Promise.all([import('../myra/MyraPage'), import('../myra/myraConversationClient')]).then(([myra, conversation]) => ({
    default: function MyraRoutePage(): JSX.Element {
      // One simulated conversation client per page mount, not per render.
      const [client] = useState(() => conversation.createSimulatedConversationClient());
      return <myra.default conversation={client} />;
    },
  })),
);

const DashboardLiveRoute = lazy(() => import('../dashboard/DashboardLivePage'));

const DashboardRoute = lazy(() =>
  import('../dashboard/DashboardApp').then((dashboard) => ({
    default: function DashboardRoutePage(): JSX.Element {
      // The address bar is current; the route that mounted the page may not be,
      // because the dashboard changes its own views in place. Read on mount only.
      return <dashboard.default initialView={dashboard.viewFromPath(window.location.pathname)} />;
    },
  })),
);

interface FallbackTarget {
  /** Key into the shell.fallbacks catalog for the title, message and link text. */
  readonly copy: keyof Messages['shell']['fallbacks'];
  readonly href: string;
}

interface FallbackCopy {
  readonly title: string;
  readonly message: string;
  readonly href: string;
  readonly link: string;
}

const FALLBACKS: Partial<Record<RouteKey, FallbackTarget>> = {
  myra: { copy: 'myra', href: '/dashboard' },
  'dashboard-live': { copy: 'dashboardLive', href: '/dashboard' },
  dashboard: { copy: 'dashboard', href: '/' },
};

const GENERIC_FALLBACK: FallbackTarget = { copy: 'generic', href: '/' };

class PageErrorBoundary extends Component<{ copy: FallbackCopy; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    const { copy } = this.props;
    return (
      <main className="foundation-page">
        <h1>{copy.title}</h1>
        <p role="alert">{copy.message}</p>
        <p>
          <a href={copy.href}>{copy.link}</a>
        </p>
      </main>
    );
  }
}

/** Gives the class boundary its fallback copy in the selected language. */
function TranslatedPageErrorBoundary({ target, children }: { target: FallbackTarget; children: ReactNode }): JSX.Element {
  const { t } = useI18n();
  return <PageErrorBoundary copy={{ ...t.shell.fallbacks[target.copy], href: target.href }}>{children}</PageErrorBoundary>;
}

function PageLoading(): JSX.Element {
  const { t } = useI18n();
  return (
    <main className="foundation-page" data-page-loading="">
      <h1>{t.shell.loadingTitle}</h1>
      <p role="status">{t.shell.loadingMessage}</p>
    </main>
  );
}

/**
 * The sidebar's chosen width is known before a page with it is drawn, so nothing
 * jumps. Checked each time, because signing in can happen without a page load.
 */
function SidebarWidthFirst({ children }: { children: ReactNode }): JSX.Element {
  const [ready, setReady] = useState(sidebarChoiceReady);
  useEffect(() => {
    if (ready) return undefined;
    let alive = true;
    void loadSidebarChoice().then(() => {
      if (alive) setReady(true);
    });
    return () => {
      alive = false;
    };
  }, [ready]);
  return ready ? <>{children}</> : <PageLoading />;
}

function routeElement(route: ShellRoute): ReactNode {
  switch (route.key) {
    case 'account':
      return <AccountPage continueIntoApp={(options) => navigateApp('/dashboard', options)} />;
    case 'legal':
      return <LegalPage />;
    case 'cases':
      return <CasesPage />;
    case 'myra':
    case 'mira':
      // The old Nuance/Mira prototype is retired; /mira is replaced with /myra by the shell.
      return <MyraRoute />;
    case 'dashboard-live':
      // CP-P10 live local dashboard: real loopback API for the signed-in owner's
      // synthetic case/document. Never sends records to a provider.
      return (
        <MyraIntroGate fallback={<PageLoading />}>
          <SidebarWidthFirst>
            <DashboardLiveRoute />
          </SidebarWidthFirst>
        </MyraIntroGate>
      );
    case 'dashboard':
      // UI-only dashboard preview: fictional data through a synthetic client double.
      // A signed-in account that has not yet met Myra sees her introduction first.
      return (
        <MyraIntroGate fallback={<PageLoading />}>
          <SidebarWidthFirst>
            <DashboardRoute />
          </SidebarWidthFirst>
        </MyraIntroGate>
      );
    default:
      return <FoundationLanding />;
  }
}

/** The production page renderer used by the shell. */
export function renderAppPage(route: ShellRoute): ReactNode {
  return (
    <TranslatedPageErrorBoundary target={FALLBACKS[route.key] ?? GENERIC_FALLBACK}>
      <Suspense fallback={<PageLoading />}>{routeElement(route)}</Suspense>
    </TranslatedPageErrorBoundary>
  );
}
