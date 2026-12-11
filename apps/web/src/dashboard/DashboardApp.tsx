import { useCallback, useEffect, useId, useMemo, useRef, useState, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { REVEAL_NAV_EVENT } from '../myra/assist/dom';
import ActionPlan from './ActionPlan';
import { setCurrentPlan } from '../saveResume/currentPlan';
import AssistantPanel from './AssistantPanel';
import GuidedPlanBar from './GuidedPlanBar';
import CourtResources from './CourtResources';
import DashIcon, { type DashIconName } from './DashIcon';
import AnamMyraPanel from '../myra/AnamMyraPanel';
import CaseReview from '../caseReview/CaseReview';
import type { CaseReviewApi } from '../caseReview/types';
import DocumentReview from './DocumentReview';
import { loadDemoDocumentSource, type DemoDocumentSource, type OpenedDemoDocument } from './demoDocuments';
import { CASE_REVIEW_COPY } from '../caseReview/caseReviewCopy';
import { DOCUMENT_COPY } from './documentCopy';
import { useDemoDocuments } from './useDemoDocuments';
import EmploymentJourney from './EmploymentJourney';
import PathProgress from './PathProgress';
import ManualEntry from './ManualEntry';
import MyraPortrait from './MyraPortrait';
import PrivacyControls from './PrivacyControls';
import { useSidebarChoice } from './sidebarPreference';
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
import Settings from './Settings';
import VoiceControl from '../voice/VoiceControl';
import { LIVE_SECTIONS, subscribeLiveAction } from '../myra/liveJourneyActions';
import { useCompanion } from '../shell/companionContext';
import LanguageSelector from '../i18n/LanguageSelector';
import { useI18n } from '../i18n/useI18n';
import type { Language } from '../i18n/languages';
import './dashboard.css';

export type DashboardView =
  | 'home'
  | 'review'
  | 'employment'
  | 'action-plan'
  | 'court-records'
  | 'legal-support'
  | 'privacy'
  | 'settings'
  | 'assistant'
  | 'case-review';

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
  { view: 'case-review', path: '/dashboard/case-review', label: 'Case Review', icon: 'document' },
  { view: 'settings', path: '/dashboard/settings', label: 'Settings', icon: 'settings' },
];

/** The approved mockup's menu. Both document screens sit under one entry; Myra is the page companion. */
const SIDEBAR: readonly { label: SidebarLabel; view: DashboardView; icon: DashIconName }[] = [
  { label: 'home', view: 'home', icon: 'home' },
  { label: 'documents', view: 'employment', icon: 'document' },
  { label: 'action-plan', view: 'action-plan', icon: 'plan' },
  { label: 'court-records', view: 'court-records', icon: 'court' },
  { label: 'legal-support', view: 'legal-support', icon: 'shield' },
  { label: 'privacy', view: 'privacy', icon: 'privacy' },
  { label: 'settings', view: 'settings', icon: 'settings' },
];

type SidebarLabel = Exclude<DashboardView, 'review' | 'employment' | 'assistant' | 'case-review'> | 'documents';

const isDocumentView = (view: DashboardView) => view === 'review' || view === 'employment' || view === 'case-review';

const TITLES: Record<DashboardView, string> = {
  home: 'Welcome back',
  review: 'Document review',
  employment: 'Employment notice walkthrough',
  'action-plan': 'Your action plan',
  'court-records': 'Finding court records',
  'legal-support': 'Legal Support Center',
  privacy: 'Privacy and your data',
  settings: 'Settings',
  assistant: 'Myra, your guide',
  'case-review': 'Case Review',
};

const openedSelection = ({ client, caseId, documentId }: OpenedDemoDocument) => ({ client, caseId, documentId });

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
  /** Injected by tests; defaults to the signed-in account's real Case Review API. */
  caseReviewApi?: CaseReviewApi;
  /** Injected by tests; defaults to the UI-only synthetic double. */
  client?: ExtractionReviewClient;
  initialView?: DashboardView;
  /** Live API mode: the selected owned case/document. Synthetic mode ignores these. */
  caseId?: string;
  documentId?: string;
  /** Injected by tests; defaults to the signed-in account's fictional documents. */
  loadDemoDocuments?: () => Promise<DemoDocumentSource | null>;
}

const PREVIEW_STATES: readonly SyntheticScenario[] = ['sample', 'reader-updated', 'no-readable-text'];

const REVIEW_COPY: Record<Language, Record<'loading' | 'none' | 'noneSample' | 'run' | 'runSample' | 'ackFailed', string>> = {
  en: {
    loading: 'Loading…',
    none: 'This document has not been reviewed yet.',
    noneSample: 'The sample notice has not been reviewed yet.',
    run: 'Run the review',
    runSample: 'Run the sample review',
    ackFailed:
      'Myra could not delete the earlier review just now. Nothing was changed. The warning and its deletion date still apply; you can try again.',
  },
  es: {
    loading: 'Cargando…',
    none: 'Este documento aún no se ha revisado.',
    noneSample: 'El aviso de ejemplo aún no se ha revisado.',
    run: 'Hacer la revisión',
    runSample: 'Hacer la revisión de ejemplo',
    ackFailed:
      'Myra no pudo eliminar la revisión anterior en este momento. No se cambió nada. La advertencia y su fecha de eliminación siguen vigentes; puede intentarlo de nuevo.',
  },
};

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
  const { t, lang } = useI18n();
  const copy = REVIEW_COPY[lang];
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
    body = <p role="status">{copy.loading}</p>;
  } else if (load.kind === 'none') {
    body = (
      <div className="dash-card">
        <p>{client.mode === 'api' ? copy.none : copy.noneSample}</p>
        <button type="button" disabled={busy} onClick={() => void run()}>
          {client.mode === 'api' ? copy.run : copy.runSample}
        </button>
      </div>
    );
  } else if (load.kind === 'upgrade-invalidated') {
    const notice = load.notice;
    body = (
      <>
        {ackFailed ? (
          <p role="alert" className="review-alert">
            {copy.ackFailed}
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
  const cards = [
    { key: 'documents', tone: 'blue', icon: 'document', view: 'review', heading: copy.reviewHeading, body: copy.reviewBody, link: copy.reviewLink },
    { key: 'plan', tone: 'lavender', icon: 'plan', view: 'action-plan', heading: copy.planHeading, body: copy.planBody, link: copy.planLink },
    { key: 'court', tone: 'green', icon: 'court', view: 'court-records', heading: copy.courtHeading, body: copy.courtBody, link: copy.courtLink },
    { key: 'support', tone: 'peach', icon: 'shield', view: 'legal-support', heading: copy.supportHeading, body: copy.supportBody, link: copy.supportLink },
  ] as const;
  const next = [
    { view: 'review', icon: 'document', heading: copy.nextDocument, note: copy.nextDocumentNote },
    { view: 'action-plan', icon: 'plan', heading: copy.nextPlan, note: copy.nextPlanNote },
    { view: 'legal-support', icon: 'court', heading: copy.nextResources, note: copy.nextResourcesNote },
  ] as const;
  return (
    <>
      <section className="dash-next" aria-labelledby="dash-next-heading">
        <h2 id="dash-next-heading">{copy.nextHeading}</h2>
        <div className="dash-next-cards">
          {next.map((step) => (
            <a key={step.view} className="dash-next-card" href={pathFor(step.view)} onClick={go(step.view)}>
              <DashIcon name={step.icon} size={28} />
              <strong>{step.heading}</strong>
              <span>{step.note}</span>
              <span className="dash-next-arrow" aria-hidden="true">
                <DashIcon name="arrow" size={20} />
              </span>
            </a>
          ))}
        </div>
      </section>
      <PathProgress hrefFor={pathFor} go={go} />
      <div className="dash-grid dash-grid--tasks" data-myra-control="home.task-cards">
        {cards.map((card) => (
          <section key={card.key} className={`dash-card dash-card--${card.tone}`} aria-labelledby={`dash-card-${card.key}`}>
            <h2 id={`dash-card-${card.key}`}>
              <span className="dash-card-icon" aria-hidden="true">
                <DashIcon name={card.icon} size={22} />
              </span>
              {card.heading}
            </h2>
            <p>{card.body}</p>
            <a className="dash-card-link" href={pathFor(card.view)} onClick={go(card.view)}>
              {card.link} <DashIcon name="arrow" size={16} />
            </a>
            {card.key === 'documents' ? (
              <a className="button-link dash-walkthrough-cta" href={pathFor('employment')} onClick={go('employment')}>
                {copy.walkthroughCta}
                <DashIcon name="arrow" size={18} />
              </a>
            ) : null}
          </section>
        ))}
      </div>
      <section className="dash-limits" aria-labelledby="dash-limits-heading">
        <h2 id="dash-limits-heading">{copy.limitsHeading}</h2>
        <ul>
          {copy.limits.map((limit) => (
            <li key={limit}>{limit}</li>
          ))}
        </ul>
      </section>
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
  loadDemoDocuments = loadDemoDocumentSource,
  caseReviewApi,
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
  // Asked for only on the walkthrough, and only by the sample dashboard: a
  // connected one already has a chosen case and document.
  const demo = useDemoDocuments(canClear && view === 'employment', loadDemoDocuments);
  // So that a step confirmed with Myra lands on the plan that is open.
  useEffect(
    () => (demo.opened === null ? undefined : setCurrentPlan({ subject: demo.opened.documentId, kind: demo.opened.kind })),
    [demo.opened],
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const { inShell } = useCompanion();
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const focusedView = useRef<DashboardView>(initialView);
  const navId = useId();
  const entriesId = useId();
  const sidebar = useSidebarChoice();
  // A tooltip can be put away without moving: Escape, until the next entry.
  const [tipsOff, setTipsOff] = useState(false);
  const showTips = useCallback(() => setTipsOff(false), []);
  useEffect(() => {
    if (!sidebar.collapsed) return undefined;
    const putAway = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setTipsOff(true);
    };
    document.addEventListener('keydown', putAway);
    return () => document.removeEventListener('keydown', putAway);
  }, [sidebar.collapsed]);
  const { t, lang } = useI18n();
  const documentCopy = DOCUMENT_COPY[lang];
  const caseReviewCopy = CASE_REVIEW_COPY[lang];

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

  // Pointing at a section link needs the menu on screen, which a phone keeps closed.
  useEffect(() => {
    // Drawn at once, so the link can be outlined in the same step.
    const reveal = () => flushSync(() => setMenuOpen(true));
    window.addEventListener(REVEAL_NAV_EVENT, reveal);
    return () => window.removeEventListener(REVEAL_NAV_EVENT, reveal);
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

  const selection = {
    client: reviewClient,
    ...(caseId === undefined ? {} : { caseId }),
    ...(documentId === undefined ? {} : { documentId }),
  };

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
    <div
      className={`dash${menuOpen ? ' menu-open' : ''}${sidebar.collapsed ? ' sidebar-collapsed' : ''}${
        sidebar.pressed ? ' sidebar-animate' : ''
      }${tipsOff ? ' tips-off' : ''}`}
    >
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
        <a className="dash-brand" href="/">
          <span className="dash-brand-mark" aria-hidden="true">
            <DashIcon name="court" size={30} />
          </span>
          <span className="dash-brand-copy">
            <span className="dash-brand-name">Project Second Chance</span>{' '}
            <span className="dash-brand-tagline">{t.dashboard.tagline}</span>
          </span>
          <span className="visually-hidden">, {t.dashboardHome.homeSuffix}</span>
        </a>
        {reviewClient.mode === 'api' ? <span className="dash-boundary">{t.dashboard.boundaryApi}</span> : null}
        <LanguageSelector className="dash-language" />
      </header>

      <nav id={navId} className="dash-sidebar" aria-label={t.dashboard.mainNav}>
        <div className="dash-sidebar-inner" onFocus={showTips} onMouseOver={showTips}>
          <button
            type="button"
            className="dash-sidebar-collapse"
            aria-expanded={!sidebar.collapsed}
            aria-controls={entriesId}
            onClick={sidebar.toggle}
          >
            <span className="dash-nav-icon" aria-hidden="true">
              <DashIcon name="arrow" size={20} />
            </span>
            <span className="dash-nav-label">
              {sidebar.collapsed ? t.dashboard.expandSidebar : t.dashboard.collapseSidebar}
            </span>
          </button>
          <ul id={entriesId}>
            {SIDEBAR.map((item) => (
              <li key={item.view}>
                <a
                  href={pathFor(item.view)}
                  data-myra-control={`nav.${item.label}`}
                  aria-current={
                    item.view === view || (item.label === 'documents' && isDocumentView(view)) ? 'page' : undefined
                  }
                  onClick={go(item.view)}
                >
                  <span className="dash-nav-icon" aria-hidden="true">
                    <DashIcon name={item.icon} size={20} />
                  </span>
                  <span className="dash-nav-label">{t.dashboard.nav[item.label]}</span>
                </a>
              </li>
            ))}
            <li>
              <a href="/account">
                <span className="dash-nav-icon" aria-hidden="true">
                  <DashIcon name="arrow" size={20} />
                </span>
                <span className="dash-nav-label">{t.dashboard.accountLink}</span>
              </a>
            </li>
          </ul>
          <p className="dash-sidebar-note">{t.dashboard.sidebarNote}</p>
        </div>
      </nav>

      {/* Inside the persistent shell the shell-level Myra companion owns the
          live session, so the dashboard does not add a second Myra control.
          Outside it, the dock is kept mounted while hidden so an active live
          session survives internal dashboard view changes. */}
      {inShell ? null : <AssistantDock hidden={view === 'assistant'} pageLabel={TITLES[view]} />}

      <main id="dash-main" className="dash-main">
        <h1 ref={headingRef} tabIndex={-1}>
          {view === 'employment' && demo.opened !== null && demo.opened.kind !== 'employment-notice'
            ? documentCopy.title
            : view === 'home'
              ? t.dashboardHome.heading
              : t.dashboard.titles[view]}
        </h1>
        {view === 'home' ? <p className="dash-welcome-note">{t.dashboardHome.welcomeNote}</p> : null}
        {/* The wrapper is always rendered so switching views never remounts the
            guidance or view content; only the welcome view adds the column. */}
        <div className="dash-main-layout">
          {inShell && view === 'home' ? <CompanionSlot /> : null}
          <div className="dash-main-primary">
            {isDocumentView(view) ? (
              <nav className="dash-subnav" aria-label={t.dashboard.nav.documents}>
                {(['employment', 'review', 'case-review'] as const).map((section) => (
                  <a
                    key={section}
                    href={pathFor(section)}
                    data-myra-control={`docs.tab.${section}`}
                    aria-current={section === view ? 'page' : undefined}
                    onClick={go(section)}
                  >
                    {t.dashboard.nav[section]}
                  </a>
                ))}
              </nav>
            ) : null}
            {view !== 'case-review' && isDocumentView(view) ? (
              // A read-back anchor for Myra's assistance: which kind of sample document is open.
              <span
                className="visually-hidden"
                data-myra-control="docs.opened-type"
                data-myra-state={demo.opened?.kind ?? (demo.source === null ? 'sample' : 'none')}
                data-myra-doc={demo.opened !== null
                    ? `${demo.opened.caseId}:${demo.opened.documentId}`
                    : caseId !== undefined && documentId !== undefined
                      ? `${caseId}:${documentId}`
                      : 'sample'}
              />
            ) : null}
            <GuidanceAssistant currentView={view} navigate={navigate} initialMode={guidanceModeFromLocation()} />
            {view === 'settings' ? <Settings /> : null}
            {view === 'home' ? <HomeView go={go} /> : null}
            {view !== 'home' && view !== 'assistant' ? <GuidedPlanBar lang={lang} /> : null}
            {demo.opened !== null && (view === 'review' || view === 'action-plan') ? (
              <p className="journey-boundary">
                {documentCopy.showing(lang === 'es' ? demo.opened.titleEs : demo.opened.titleEn)}
              </p>
            ) : null}
            {view === 'review' ? <ReviewView {...(demo.opened === null ? selection : openedSelection(demo.opened))} /> : null}
            {view === 'employment' ? (
              <EmploymentJourney
                {...selection}
                demoDocuments={demo.source}
                opened={demo.opened}
                onOpened={demo.setOpened}
                caseReviewLink={
                  <div className="journey-case-review">
                    <p>{caseReviewCopy.reviewWholeCaseHelp}</p>
                    <p>
                      <a className="button-link" href={pathFor('case-review')} onClick={go('case-review')}>
                        {caseReviewCopy.reviewWholeCase}
                        <DashIcon name="arrow" size={18} />
                      </a>
                    </p>
                  </div>
                }
                actionPlanLink={
                  <p>
                    <a href={pathFor('action-plan')} onClick={go('action-plan')}>
                      {documentCopy.seePlan}
                    </a>
                  </p>
                }
              />
            ) : null}
            {view === 'action-plan' ? (
              <ActionPlan
                {...(demo.opened === null ? selection : openedSelection(demo.opened))}
                {...(demo.opened === null ? {} : { kind: demo.opened.kind })}
                hrefFor={pathFor}
                onNavigate={(to, event) => go(to)(event)}
              />
            ) : null}
            {view === 'case-review' ? <CaseReview {...(caseReviewApi === undefined ? {} : { api: caseReviewApi })} /> : null}
            {view === 'court-records' ? <CourtResources /> : null}
            {view === 'legal-support' ? <LegalSupportCenter /> : null}
            {view === 'privacy' ? (
              <PrivacyControls
                onClearPreview={canClear ? () => setGeneration((n) => n + 1) : undefined}
                live={reviewClient.mode === 'api'}
              />
            ) : null}
            {view === 'assistant' ? (
              <section className="assistant-page" aria-label={t.dashboardHome.assistantRegion} data-myra-control="myra.written-guide">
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
