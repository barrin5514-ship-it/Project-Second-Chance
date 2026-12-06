import { Component, lazy, Suspense, useState, type ReactNode } from 'react';
import FoundationLanding from '../foundation/FoundationLanding';
import AccountPage from '../account/AccountPage';
import CasesPage from '../cases/CasesPage';
import LegalPage from '../legal/LegalPage';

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
    default: function DashboardRoutePage({ path }: { path: string }): JSX.Element {
      return <dashboard.default initialView={dashboard.viewFromPath(path)} />;
    },
  })),
);

interface FallbackCopy {
  readonly title: string;
  readonly message: string;
  readonly href: string;
  readonly link: string;
}

const FALLBACKS: Partial<Record<RouteKey, FallbackCopy>> = {
  myra: {
    title: 'Myra guidance unavailable',
    message: 'The local Myra page could not be loaded.',
    href: '/dashboard',
    link: 'Open the dashboard',
  },
  'dashboard-live': {
    title: 'Live dashboard unavailable',
    message: 'The live dashboard could not be loaded.',
    href: '/dashboard',
    link: 'Open the UI-only preview',
  },
  dashboard: {
    title: 'Dashboard preview unavailable',
    message: 'The dashboard preview could not be loaded.',
    href: '/',
    link: 'Back to the foundation page',
  },
};

const GENERIC_FALLBACK: FallbackCopy = {
  title: 'Page unavailable',
  message: 'This page could not be loaded.',
  href: '/',
  link: 'Back to the foundation page',
};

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

function PageLoading(): JSX.Element {
  return (
    <main className="foundation-page" data-page-loading="">
      <h1>Loading page</h1>
      <p role="status">Loading this page...</p>
    </main>
  );
}

function routeElement(route: ShellRoute): ReactNode {
  switch (route.key) {
    case 'account':
      return <AccountPage />;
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
      return <DashboardLiveRoute />;
    case 'dashboard':
      // UI-only dashboard preview: fictional data through a synthetic client double.
      return <DashboardRoute path={route.path} />;
    default:
      return <FoundationLanding />;
  }
}

/** The production page renderer used by the shell. */
export function renderAppPage(route: ShellRoute): ReactNode {
  return (
    <PageErrorBoundary copy={FALLBACKS[route.key] ?? GENERIC_FALLBACK}>
      <Suspense fallback={<PageLoading />}>{routeElement(route)}</Suspense>
    </PageErrorBoundary>
  );
}
