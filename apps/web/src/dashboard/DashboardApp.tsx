import { useCallback, useEffect, useId, useMemo, useRef, useState, type MouseEvent } from 'react';
import AssistantPanel from './AssistantPanel';
import DocumentReview from './DocumentReview';
import EmploymentJourney from './EmploymentJourney';
import MyraPortrait from './MyraPortrait';
import {
  createSyntheticExtractionClient,
  SYNTHETIC_CASE_ID,
  SYNTHETIC_DOCUMENT_ID,
  type ExtractionReviewClient,
} from './extractionClient';
import type { ExtractionLoad } from './extractionTypes';
import './dashboard.css';

export type DashboardView = 'home' | 'review' | 'employment' | 'assistant';

interface NavItem {
  view: DashboardView;
  path: string;
  label: string;
  icon: string;
}

const NAV: readonly NavItem[] = [
  { view: 'home', path: '/dashboard', label: 'Dashboard', icon: '⌂' },
  { view: 'review', path: '/dashboard/review', label: 'Document review', icon: '▤' },
  { view: 'employment', path: '/dashboard/employment-notice', label: 'Employment notice', icon: '✎' },
  { view: 'assistant', path: '/dashboard/assistant', label: 'Myra assistant', icon: '✦' },
];

const TITLES: Record<DashboardView, string> = {
  home: 'Welcome back',
  review: 'Document review',
  employment: 'Employment notice walkthrough',
  assistant: 'Myra, your guide',
};

export function viewFromPath(path: string): DashboardView {
  const clean = path.replace(/\/+$/, '');
  return NAV.find((item) => item.path === clean)?.view ?? 'home';
}

function pathFor(view: DashboardView): string {
  return NAV.find((item) => item.view === view)!.path;
}

export interface DashboardAppProps {
  /** Injected by tests; defaults to the UI-only synthetic double. */
  client?: ExtractionReviewClient;
  initialView?: DashboardView;
}

function ReviewView({ client }: { client: ExtractionReviewClient }): JSX.Element {
  const [load, setLoad] = useState<ExtractionLoad>({ kind: 'loading' });

  useEffect(() => {
    let active = true;
    client.loadLatest(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID).then(
      (result) => active && setLoad(result),
      () => active && setLoad({ kind: 'unavailable' }),
    );
    return () => {
      active = false;
    };
  }, [client]);

  const run = async () => {
    setLoad({ kind: 'loading' });
    try {
      setLoad(await client.requestExtraction(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID));
    } catch {
      setLoad({ kind: 'unavailable' });
    }
  };

  if (load.kind === 'loading') {
    return <p role="status">Loading…</p>;
  }
  if (load.kind === 'none') {
    return (
      <div className="dash-card">
        <p>The fictional sample notice has not been reviewed yet.</p>
        <button type="button" onClick={() => void run()}>
          Run the fictional review
        </button>
      </div>
    );
  }
  const key = load.kind === 'loaded' ? `${load.extraction.id}-${load.extraction.dataVersion}` : load.kind;
  return <DocumentReview key={key} client={client} caseId={SYNTHETIC_CASE_ID} initialLoad={load} />;
}

function HomeView({ go }: { go: (view: DashboardView) => (event: MouseEvent<HTMLAnchorElement>) => void }): JSX.Element {
  return (
    <>
      <section className="dash-hero" aria-labelledby="dash-hero-heading">
        <MyraPortrait size={112} className="dash-hero-portrait" />
        <div>
          <h2 id="dash-hero-heading">Hi, I'm Myra.</h2>
          <p>
            I&rsquo;m an AI guide. I can help you look through a notice, point to where each detail came from and keep
            track of what you have checked. I don&rsquo;t give legal advice or make decisions about your situation.
          </p>
          <a className="button-link" href={pathFor('employment')} onClick={go('employment')}>
            Start the employment notice walkthrough
          </a>
        </div>
      </section>

      <div className="dash-grid">
        <section className="dash-card" aria-labelledby="dash-card-review">
          <h2 id="dash-card-review">Document review</h2>
          <p>See what was found in the fictional sample notice, page by page, and confirm or correct it.</p>
          <a href={pathFor('review')} onClick={go('review')}>
            Open document review
          </a>
        </section>
        <section className="dash-card" aria-labelledby="dash-card-steps">
          <h2 id="dash-card-steps">How the walkthrough works</h2>
          <ol className="dash-steps">
            <li>Add the fictional notice</li>
            <li>Myra reads it on this device</li>
            <li>Look at the evidence, page by page</li>
            <li>Check and correct each detail</li>
            <li>See a summary and possible next steps</li>
          </ol>
        </section>
        <section className="dash-card" aria-labelledby="dash-card-limits">
          <h2 id="dash-card-limits">What this preview does not do</h2>
          <ul>
            <li>No real records or uploads</li>
            <li>No legal advice, eligibility decisions or deadlines</li>
            <li>Nothing is sent or filed</li>
          </ul>
        </section>
      </div>
    </>
  );
}

function FloatingAssistant(): JSX.Element {
  const [open, setOpen] = useState(false);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();
  const panelId = useId();

  useEffect(() => {
    if (open) closeRef.current?.focus();
  }, [open]);

  const close = () => {
    setOpen(false);
    openerRef.current?.focus();
  };

  return (
    <div className="floating-assistant">
      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          className="floating-panel"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.stopPropagation();
              close();
            }
          }}
        >
          <div className="floating-header">
            <MyraPortrait size={40} decorative />
            <h2 id={titleId}>Ask Myra</h2>
            <button ref={closeRef} type="button" className="button-quiet" onClick={close}>
              Close
            </button>
          </div>
          <AssistantPanel compact />
        </div>
      ) : null}
      <button
        ref={openerRef}
        type="button"
        className="floating-button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <MyraPortrait size={32} decorative />
        <span>Ask Myra</span>
      </button>
    </div>
  );
}

/**
 * Dashboard Option 3: sidebar navigation, a welcoming Myra presence, the
 * document review screen, the employment-notice journey, a dedicated
 * assistant page and a floating assistant. UI-only with fictional data.
 */
export default function DashboardApp({ client, initialView = 'home' }: DashboardAppProps): JSX.Element {
  const reviewClient = useMemo(() => client ?? createSyntheticExtractionClient(), [client]);
  const [view, setView] = useState<DashboardView>(initialView);
  const [menuOpen, setMenuOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const firstRender = useRef(true);
  const navId = useId();

  useEffect(() => {
    const onPop = () => setView(viewFromPath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [view]);

  const go = useCallback(
    (next: DashboardView) => (event: MouseEvent<HTMLAnchorElement>) => {
      // Let modified clicks open a new tab as usual.
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
      event.preventDefault();
      if (window.location.pathname !== pathFor(next)) window.history.pushState(null, '', pathFor(next));
      setView(next);
      setMenuOpen(false);
    },
    [],
  );

  return (
    <div className={`dash${menuOpen ? ' menu-open' : ''}`}>
      <a className="skip-link" href="#dash-main">
        Skip to content
      </a>
      <header className="dash-topbar">
        <button
          type="button"
          className="dash-menu-toggle"
          aria-expanded={menuOpen}
          aria-controls={navId}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span aria-hidden="true">☰</span> Menu
        </button>
        <span className="dash-brand">
          <MyraPortrait size={28} decorative /> Project Second Chance
        </span>
        <span className="dash-boundary">Fictional data only · UI-only preview</span>
      </header>

      <nav id={navId} className="dash-sidebar" aria-label="Main">
        <ul>
          {NAV.map((item) => (
            <li key={item.view}>
              <a
                href={item.path}
                aria-current={item.view === view ? 'page' : undefined}
                onClick={go(item.view)}
              >
                <span className="dash-nav-icon" aria-hidden="true">
                  {item.icon}
                </span>
                {item.label}
              </a>
            </li>
          ))}
        </ul>
        <p className="dash-sidebar-note">No legal advice. Nothing is sent or filed.</p>
      </nav>

      <main id="dash-main" className="dash-main">
        <h1 ref={headingRef} tabIndex={-1}>
          {TITLES[view]}
        </h1>
        {view === 'home' ? <HomeView go={go} /> : null}
        {view === 'review' ? <ReviewView client={reviewClient} /> : null}
        {view === 'employment' ? <EmploymentJourney client={reviewClient} /> : null}
        {view === 'assistant' ? (
          <section className="assistant-page" aria-label="Talk with Myra">
            <MyraPortrait size={120} />
            <AssistantPanel />
          </section>
        ) : null}
      </main>

      {view !== 'assistant' ? <FloatingAssistant /> : null}
    </div>
  );
}
