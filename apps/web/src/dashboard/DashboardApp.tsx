import { useCallback, useEffect, useId, useMemo, useRef, useState, type MouseEvent } from 'react';
import ActionPlan from './ActionPlan';
import AssistantPanel from './AssistantPanel';
import CourtResources from './CourtResources';
import DashIcon, { type DashIconName } from './DashIcon';
import AnamMyraPanel from '../myra/AnamMyraPanel';
import DocumentReview from './DocumentReview';
import EmploymentJourney from './EmploymentJourney';
import ManualEntry from './ManualEntry';
import MyraPortrait from './MyraPortrait';
import PrivacyControls from './PrivacyControls';
import UpgradeNotice from './UpgradeNotice';
import {
  createSyntheticExtractionClient,
  createSyntheticScenarioClient,
  SYNTHETIC_CASE_ID,
  SYNTHETIC_DOCUMENT_ID,
  type ExtractionReviewClient,
  type SyntheticScenario,
} from './extractionClient';
import type { ExtractionLoad, UpgradeInvalidationNotice } from './extractionTypes';
import DemoCases from './DemoCases';
import GuidanceAssistant from './GuidanceAssistant';
import LegalSupportCenter from './LegalSupportCenter';
import VoiceControl from '../voice/VoiceControl';
import { LIVE_SECTIONS, subscribeLiveAction } from '../myra/liveJourneyActions';
import { useCompanion } from '../shell/companionContext';
import LanguageSelector from '../i18n/LanguageSelector';
import { useI18n } from '../i18n/useI18n';
import './dashboard.css';

export type DashboardView =
  | 'home'
  | 'review'
  | 'employment'
  | 'action-plan'
  | 'court-records'
  | 'legal-support'
  | 'privacy'
  | 'assistant';

interface NavItem {
  view: DashboardView;
  path: string;
  label: string;
  icon: DashIconName;
}

const NAV: readonly NavItem[] = [
  { view: 'home', path: '/dashboard', label: 'Dashboard', icon: 'home' },
  { view: 'review', path: '/dashboard/review', label: 'Document review', icon: 'document' },
  { view: 'employment', path: '/dashboard/employment-notice', label: 'Employment notice', icon: 'briefcase' },
  { view: 'action-plan', path: '/dashboard/action-plan', label: 'Action plan', icon: 'plan' },
  { view: 'court-records', path: '/dashboard/court-records', label: 'Court records help', icon: 'court' },
  { view: 'legal-support', path: '/dashboard/legal-support', label: 'Legal support', icon: 'shield' },
  { view: 'privacy', path: '/dashboard/privacy', label: 'Privacy', icon: 'privacy' },
  { view: 'assistant', path: '/dashboard/assistant', label: 'Myra assistant', icon: 'sparkle' },
];

const TITLES: Record<DashboardView, string> = {
  home: 'Welcome back',
  review: 'Document review',
  employment: 'Employment notice walkthrough',
  'action-plan': 'Your action plan',
  'court-records': 'Finding court records',
  'legal-support': 'Legal Support Center',
  privacy: 'Privacy and your data',
  assistant: 'Myra, your guide',
};

export function viewFromPath(path: string): DashboardView {
  const clean = path.replace(/\/+$/, '');
  return NAV.find((item) => item.path === clean)?.view ?? 'home';
}

function pathFor(view: DashboardView): string {
  return NAV.find((item) => item.view === view)!.path;
}

/** Reads the one-time onboarding choice; the dashboard remains usable without it. */
function guidanceModeFromLocation(): 'guided' | 'independent' | undefined {
  if (typeof window === 'undefined') return undefined;
  const value = new URLSearchParams(window.location.search).get('guidance');
  return value === 'guided' || value === 'independent' ? value : undefined;
}

export interface DashboardAppProps {
  /** Injected by tests; defaults to the UI-only synthetic double. */
  client?: ExtractionReviewClient;
  initialView?: DashboardView;
  /** Live API mode: the selected owned case/document. Synthetic mode ignores these. */
  caseId?: string;
  documentId?: string;
}

const PREVIEW_STATES: readonly SyntheticScenario[] = ['sample', 'reader-updated', 'no-readable-text'];

function ReviewView({
  client,
  caseId = SYNTHETIC_CASE_ID,
  documentId = SYNTHETIC_DOCUMENT_ID,
}: {
  client: ExtractionReviewClient;
  caseId?: string;
  documentId?: string;
}): JSX.Element {
  const [scenario, setScenario] = useState<SyntheticScenario>('sample');
  const synthetic = client.mode === 'ui-only-synthetic';
  // The sample keeps the shared client so the journey and review agree; the
  // other fictional states each get their own in-memory double.
  const active = useMemo(
    () => (!synthetic || scenario === 'sample' ? client : createSyntheticScenarioClient(scenario)),
    [client, synthetic, scenario],
  );
  const [load, setLoad] = useState<ExtractionLoad>({ kind: 'loading' });
  const [busy, setBusy] = useState(false);
  // Results that appear because the user acted get focus; a passive load does not.
  const [userActed, setUserActed] = useState(false);
  const [ackFailed, setAckFailed] = useState(false);
  const stateName = useId();
  const { t } = useI18n();
  // Any action result that belongs to a previous document/client selection is
  // discarded; only the current selection may change what is rendered.
  const actionGeneration = useRef(0);

  useEffect(() => {
    actionGeneration.current += 1;
    return () => {
      actionGeneration.current += 1;
    };
  }, [active, caseId, documentId]);

  useEffect(() => {
    let current = true;
    setLoad({ kind: 'loading' });
    setUserActed(false);
    setAckFailed(false);
    // A superseded action may still be pending; the new selection must be
    // actionable without waiting for that old request to settle.
    setBusy(false);
    active.loadLatest(caseId, documentId).then(
      (result) => current && setLoad(result),
      () => current && setLoad({ kind: 'unavailable' }),
    );
    return () => {
      current = false;
    };
  }, [active, caseId, documentId]);

  const act = async (action: () => Promise<ExtractionLoad>) => {
    const generation = actionGeneration.current;
    setBusy(true);
    setUserActed(true);
    try {
      const result = await action();
      if (generation !== actionGeneration.current) return;
      setLoad(result);
    } catch {
      if (generation === actionGeneration.current) setLoad({ kind: 'unavailable' });
    } finally {
      if (generation === actionGeneration.current) setBusy(false);
    }
  };
  const run = () => act(() => active.requestExtraction(caseId, documentId));
  // Deletes the earlier review only; re-running is the user's next, separate
  // choice. A recoverable failure keeps the validated warning and its
  // deadline in place (never a generic unavailable state) so the user can retry.
  const acknowledge = async (notice: UpgradeInvalidationNotice) => {
    const generation = actionGeneration.current;
    setBusy(true);
    setUserActed(true);
    setAckFailed(false);
    let result: ExtractionLoad;
    try {
      result = await active.acknowledgeUpgradeNotice(caseId, documentId);
    } catch {
      result = { kind: 'unavailable' };
    }
    if (generation !== actionGeneration.current) return;
    if (result.kind === 'unavailable') {
      setLoad({ kind: 'upgrade-invalidated', notice });
      setAckFailed(true);
    } else {
      setLoad(result);
    }
    setBusy(false);
  };

  let body: JSX.Element;
  if (load.kind === 'loading') {
    body = <p role="status">Loading…</p>;
  } else if (load.kind === 'none') {
    body = (
      <div className="dash-card">
        <p>
          {client.mode === 'api'
            ? 'This document has not been reviewed yet.'
            : 'The fictional sample notice has not been reviewed yet.'}
        </p>
        <button type="button" disabled={busy} onClick={() => void run()}>
          {client.mode === 'api' ? 'Run the review' : 'Run the fictional review'}
        </button>
      </div>
    );
  } else if (load.kind === 'upgrade-invalidated') {
    const notice = load.notice;
    body = (
      <>
        {ackFailed ? (
          <p role="alert" className="review-alert">
            Myra could not delete the earlier review just now. Nothing was changed. The warning and its deletion date
            still apply; you can try again.
          </p>
        ) : null}
        <UpgradeNotice notice={notice} busy={busy} onAcknowledge={() => void acknowledge(notice)} />
      </>
    );
  } else {
    const key = load.kind === 'loaded' ? `${load.extraction.id}-${load.extraction.dataVersion}` : load.kind;
    body = (
      <DocumentReview
        key={key}
        client={active}
        caseId={caseId}
        initialLoad={load}
        focusHeadingOnMount={userActed}
      />
    );
  }

  // Manual entry is offered for a readable document whatever the extraction
  // shows (none, ready, unsupported or error), but never over the upgrade
  // warning or a state where the document may be gone.
  const manualEligible = load.kind === 'none' || load.kind === 'loaded';

  return (
    <>
      {synthetic ? (
        <fieldset className="preview-states">
          <legend>{t.dashboardHome.previewLegend}</legend>
          <div role="radiogroup" aria-label={t.dashboardHome.previewGroup} className="preview-state-options">
            {PREVIEW_STATES.map((option) => (
              <label key={option}>
                <input
                  type="radio"
                  name={stateName}
                  value={option}
                  checked={scenario === option}
                  onChange={() => setScenario(option)}
                />
                {t.dashboardHome.previewStates[option]}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      {body}
      {manualEligible && active.manual !== undefined ? (
        <ManualEntry client={active.manual} caseId={caseId} documentId={documentId} />
      ) : null}
    </>
  );
}

function HomeView({ go }: { go: (view: DashboardView) => (event: MouseEvent<HTMLAnchorElement>) => void }): JSX.Element {
  const copy = useI18n().t.dashboardHome;
  return (
    <>
      <section className="dash-hero" aria-labelledby="dash-hero-heading">
        <div className="dash-hero-copy">
          <p className="dash-eyebrow">
            <span className="dash-eyebrow-dot" aria-hidden="true" />
            {copy.eyebrow}
          </p>
          <h2 id="dash-hero-heading">{copy.heroHeading}</h2>
          <p>{copy.heroBody}</p>
          <div className="dash-hero-actions">
            <a className="button-link dash-hero-cta" href={pathFor('employment')} onClick={go('employment')}>
              {copy.heroCta}
              <DashIcon name="arrow" size={18} />
            </a>
            <a className="dash-hero-secondary" href={pathFor('assistant')} onClick={go('assistant')}>
              {copy.heroSecondary}
            </a>
          </div>
          <p className="dash-hero-note">{copy.heroNote}</p>
        </div>
        <div className="dash-hero-art">
          <MyraPortrait size={132} className="dash-hero-portrait" />
          <span className="dash-hero-badge">{copy.badge}</span>
        </div>
      </section>

      <div className="dash-grid">
        <section className="dash-card dash-card--blue" aria-labelledby="dash-card-review">
          <h2 id="dash-card-review">
            <span className="dash-card-icon" aria-hidden="true">
              <DashIcon name="document" size={22} />
            </span>
            {copy.reviewHeading}
          </h2>
          <p>{copy.reviewBody}</p>
          <a className="dash-card-link" href={pathFor('review')} onClick={go('review')}>
            {copy.reviewLink} <DashIcon name="arrow" size={16} />
          </a>
        </section>
        <section className="dash-card dash-card--lavender" aria-labelledby="dash-card-steps">
          <h2 id="dash-card-steps">
            <span className="dash-card-icon" aria-hidden="true">
              <DashIcon name="plan" size={22} />
            </span>
            {copy.stepsHeading}
          </h2>
          <ol className="dash-steps">
            {copy.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </section>
        <section className="dash-card dash-card--green" aria-labelledby="dash-card-assistant">
          <h2 id="dash-card-assistant">
            <span className="dash-card-icon" aria-hidden="true">
              <DashIcon name="sparkle" size={22} />
            </span>
            {copy.askHeading}
          </h2>
          <p>{copy.askBody}</p>
          <a className="dash-card-link" href={pathFor('assistant')} onClick={go('assistant')}>
            {copy.askLink} <DashIcon name="arrow" size={16} />
          </a>
        </section>
        <section className="dash-card dash-card--peach" aria-labelledby="dash-card-limits">
          <h2 id="dash-card-limits">
            <span className="dash-card-icon" aria-hidden="true">
              <DashIcon name="shield" size={22} />
            </span>
            {copy.limitsHeading}
          </h2>
          <ul>
            {copy.limits.map((limit) => (
              <li key={limit}>{limit}</li>
            ))}
          </ul>
        </section>
      </div>
      <DemoCases />
    </>
  );
}

/**
 * The "Ask Myra" button and its panel sit in the page layout, above the main
 * content, rather than fixed over it: closed or open, they never cover reading
 * text or a focused control at any width or scroll position.
 */
function AssistantDock({ hidden = false, pageLabel }: { hidden?: boolean; pageLabel?: string }): JSX.Element {
  const [open, setOpen] = useState(false);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();
  const panelId = useId();
  const copy = useI18n().t.dashboardHome;

  useEffect(() => {
    if (open) closeRef.current?.focus();
  }, [open]);

  const close = () => {
    setOpen(false);
    openerRef.current?.focus();
  };

  return (
    <div className="assistant-dock" hidden={hidden}>
      <button
        ref={openerRef}
        type="button"
        className="assistant-dock-button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <MyraPortrait size={32} decorative />
        <span>{copy.dockButton}</span>
      </button>
      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          className="assistant-dock-panel"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.stopPropagation();
              close();
            }
          }}
        >
          <div className="assistant-dock-header">
            <MyraPortrait size={44} decorative />
            <h2 id={titleId}>{copy.dockButton}</h2>
            <span className="dash-status-pill">{copy.dockStatus}</span>
            <button ref={closeRef} type="button" className="button-quiet" onClick={close}>
              {copy.dockClose}
            </button>
          </div>
          <AnamMyraPanel compact />
          <AssistantPanel compact />
          <VoiceControl pageLabel={pageLabel} />
        </div>
      ) : null}
    </div>
  );
}

/**
 * The welcome-area column for the shell's single Myra companion. It holds no
 * Myra content: on wide screens the shell positions the persistent companion
 * over it and this column reserves the card's space. Because the companion
 * follows the page in reading order, the first control here (visible on focus)
 * takes keyboard users straight into the card.
 */
function CompanionSlot(): JSX.Element {
  const { registerDockSlot, openCompanion } = useCompanion();
  const copy = useI18n().t.companion;
  return (
    <div ref={registerDockSlot} className="dash-companion-slot" data-myra-dock-slot="">
      <button type="button" className="dash-companion-jump" onClick={openCompanion}>
        {copy.jumpTo}
      </button>
    </div>
  );
}

/**
 * Dashboard Option 3: sidebar navigation, a welcoming Myra presence, the
 * document review screen, the employment-notice journey, a dedicated
 * assistant page and a docked "Ask Myra" assistant. UI-only with fictional data.
 */
export default function DashboardApp({
  client,
  initialView = 'home',
  caseId,
  documentId,
}: DashboardAppProps): JSX.Element {
  // Each "clear the preview" bumps the generation and swaps in a fresh
  // fictional double. Only an in-page double can be cleared; a connected
  // client is never replaced from here.
  const [generation, setGeneration] = useState(0);
  const reviewClient = useMemo(
    () => (client !== undefined && generation === 0 ? client : createSyntheticExtractionClient()),
    [client, generation],
  );
  const canClear = reviewClient.mode === 'ui-only-synthetic';
  const [view, setView] = useState<DashboardView>(initialView);
  const [menuOpen, setMenuOpen] = useState(false);
  const { inShell } = useCompanion();
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const focusedView = useRef<DashboardView>(initialView);
  const navId = useId();
  const { t } = useI18n();

  useEffect(() => {
    const onPop = () => setView(viewFromPath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Focus the new heading only when the view actually changes. Comparing with
  // the last view (not a first-render flag) keeps StrictMode's repeated
  // mount effects from stealing focus on page load.
  useEffect(() => {
    if (focusedView.current === view) return;
    focusedView.current = view;
    headingRef.current?.focus();
  }, [view]);

  const navigate = useCallback((next: DashboardView) => {
    if (window.location.pathname !== pathFor(next)) window.history.pushState(null, '', pathFor(next));
    setView(next);
    setMenuOpen(false);
  }, []);

  useEffect(
    () =>
      subscribeLiveAction((request) => {
        if (request.action.type !== 'navigate') return false;
        const section = LIVE_SECTIONS[request.action.section];
        if (!section) return false;
        navigate(section.view);
        return true;
      }),
    [navigate],
  );

  const go = useCallback(
    (next: DashboardView) => (event: MouseEvent<HTMLAnchorElement>) => {
      // Let modified clicks open a new tab as usual.
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
      event.preventDefault();
      navigate(next);
    },
    [navigate],
  );

  return (
    <div className={`dash${menuOpen ? ' menu-open' : ''}`}>
      <a className="skip-link" href="#dash-main">
        {t.dashboard.skipToContent}
      </a>
      <header className="dash-topbar">
        <button
          type="button"
          className="dash-menu-toggle"
          aria-expanded={menuOpen}
          aria-controls={navId}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span aria-hidden="true">☰</span> {t.dashboard.menu}
        </button>
        <span className="dash-brand">
          <span className="dash-brand-mark" aria-hidden="true">
            <DashIcon name="court" size={30} />
          </span>
          <span className="dash-brand-copy">
            <span className="dash-brand-name">Project Second Chance</span>
            <span className="dash-brand-tagline">{t.dashboard.tagline}</span>
          </span>
        </span>
        <span className="dash-boundary">
          {reviewClient.mode === 'api' ? t.dashboard.boundaryApi : t.dashboard.boundaryPreview}
        </span>
        <LanguageSelector className="dash-language" />
      </header>

      <nav id={navId} className="dash-sidebar" aria-label={t.dashboard.mainNav}>
        <ul>
          {NAV.map((item) => (
            <li key={item.view}>
              <a
                href={item.path}
                aria-current={item.view === view ? 'page' : undefined}
                onClick={go(item.view)}
              >
                <span className="dash-nav-icon" aria-hidden="true">
                  <DashIcon name={item.icon} size={20} />
                </span>
                {t.dashboard.nav[item.view]}
              </a>
            </li>
          ))}
        </ul>
        <p className="dash-sidebar-note">{t.dashboard.sidebarNote}</p>
      </nav>

      {/* Inside the persistent shell the shell-level Myra companion owns the
          live session, so the dashboard does not add a second Myra control.
          Outside it, the dock is kept mounted while hidden so an active live
          session survives internal dashboard view changes. */}
      {inShell ? null : <AssistantDock hidden={view === 'assistant'} pageLabel={TITLES[view]} />}

      <main id="dash-main" className="dash-main">
        <h1 ref={headingRef} tabIndex={-1}>
          {t.dashboard.titles[view]}
        </h1>
        {/* The wrapper is always rendered so switching views never remounts the
            guidance or view content; only the welcome view adds the column. */}
        <div className="dash-main-layout">
          {inShell && view === 'home' ? <CompanionSlot /> : null}
          <div className="dash-main-primary">
            <GuidanceAssistant currentView={view} navigate={navigate} initialMode={guidanceModeFromLocation()} />
            {view === 'home' ? <HomeView go={go} /> : null}
            {view === 'review' ? (
              <ReviewView
                client={reviewClient}
                {...(caseId === undefined ? {} : { caseId })}
                {...(documentId === undefined ? {} : { documentId })}
              />
            ) : null}
            {view === 'employment' ? (
              <EmploymentJourney
                client={reviewClient}
                {...(caseId === undefined ? {} : { caseId })}
                {...(documentId === undefined ? {} : { documentId })}
              />
            ) : null}
            {view === 'action-plan' ? (
              <ActionPlan
                client={reviewClient}
                hrefFor={pathFor}
                onNavigate={(to, event) => go(to)(event)}
                {...(caseId === undefined ? {} : { caseId })}
                {...(documentId === undefined ? {} : { documentId })}
              />
            ) : null}
            {view === 'court-records' ? <CourtResources /> : null}
            {view === 'legal-support' ? <LegalSupportCenter /> : null}
            {view === 'privacy' ? (
              <PrivacyControls
                onClearPreview={canClear ? () => setGeneration((n) => n + 1) : undefined}
                live={reviewClient.mode === 'api'}
              />
            ) : null}
            {view === 'assistant' ? (
              <section className="assistant-page" aria-label={t.dashboardHome.assistantRegion}>
                <MyraPortrait size={120} />
                <AssistantPanel />
              </section>
            ) : null}
          </div>
        </div>
      </main>
    </div>
  );
}
