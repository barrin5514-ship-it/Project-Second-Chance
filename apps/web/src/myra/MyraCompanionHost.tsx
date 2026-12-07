import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import AssistantPanel from '../dashboard/AssistantPanel';
import MyraPortrait from '../dashboard/MyraPortrait';
import AnamMyraPanel from './AnamMyraPanel';
import PageGuidance from './PageGuidance';
import VoiceControl from '../voice/VoiceControl';
import LanguageSelector from '../i18n/LanguageSelector';
import { useI18n } from '../i18n/useI18n';
import '../dashboard/dashboard.css';
import './myraSitewideDock.css';
import './myraCompanion.css';

type CompanionLayout = 'pip' | 'sheet' | 'docked';

export interface MyraCompanionHandle {
  /** Expands the companion and moves focus into its content. Never starts a session. */
  open: () => void;
}

const SHEET_QUERY = '(max-width: 47.99rem)';
/** Wide enough for the dashboard's three zones: sidebar, main column and the companion column. */
const DOCK_QUERY = '(min-width: 75rem)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
/** Docked card <-> corner picture-in-picture: long enough to follow, short enough not to wait for. */
const MOVE_MS = 300;

function mediaQuery(query: string): MediaQueryList | null {
  return typeof window.matchMedia === 'function' ? window.matchMedia(query) : null;
}

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => mediaQuery(query)?.matches ?? false);
  useEffect(() => {
    const list = mediaQuery(query);
    if (list === null) return undefined;
    const update = () => setMatches(list.matches);
    if (typeof list.addEventListener === 'function') {
      list.addEventListener('change', update);
      return () => list.removeEventListener('change', update);
    }
    list.addListener?.(update);
    return () => list.removeListener?.(update);
  }, [query]);
  return matches;
}

interface DockBox {
  readonly top: number;
  readonly left: number;
  readonly width: number;
  readonly maxHeight: number;
}

/** Space kept under the docked card so its bottom edge stays inside the viewport. */
const DOCK_BOTTOM_GAP = 16;
/** Below this the card scrolls with the page rather than shrinking further. */
const DOCK_MIN_HEIGHT = 320;

/**
 * The single, persistent Myra video companion. The shell mounts it once per
 * document and never unmounts it, so the live Anam session, captions and
 * transcript survive page swaps. Minimise/expand and visibility are
 * presentation only: they never mount or unmount the live panel. Ending a live
 * session is always the panel's explicit "End live conversation" control.
 * Nothing starts automatically; the panel's consent gate and session cap apply.
 *
 * When a page offers a dock slot (the dashboard welcome column) on a wide
 * screen, the expanded companion is positioned over that slot as an in-layout
 * card and the slot reserves the card's height. It stays the same element in
 * the same place in the tree, so leaving the page turns it back into the
 * corner picture-in-picture without touching the session. That move is a short
 * transform animation of the same node (none under prefers-reduced-motion).
 */
const MyraCompanionHost = forwardRef<
  MyraCompanionHandle,
  {
    hidden?: boolean;
    pageLabel?: string;
    dockSlot?: HTMLElement | null;
    onActiveChange?: (active: boolean) => void;
  }
>(function MyraCompanionHost({ hidden = false, pageLabel, dockSlot = null, onActiveChange }, ref): JSX.Element {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  // The companion's content mounts the first time the companion is shown and is
  // then never unmounted. An idle companion that has only ever been hidden (a
  // direct load of the landing page) therefore adds no controls to the page.
  const [contentMounted, setContentMounted] = useState(!hidden);
  const [focusBody, setFocusBody] = useState(false);
  const [active, setActive] = useState(false);
  const sheet = useMediaQuery(SHEET_QUERY);
  const wide = useMediaQuery(DOCK_QUERY);
  const canDock = dockSlot !== null && wide && !hidden;
  const layout: CompanionLayout = canDock && expanded ? 'docked' : sheet ? 'sheet' : 'pip';
  const [dockBox, setDockBox] = useState<DockBox | null>(null);
  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY);
  const hostRef = useRef<HTMLElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const bodyId = useId();
  const titleId = useId();

  const reportActive = useCallback(
    (next: boolean) => {
      setActive(next);
      onActiveChange?.(next);
    },
    [onActiveChange],
  );

  useEffect(() => {
    if (!hidden) setContentMounted(true);
  }, [hidden]);

  // Arriving on a page that offers a dock slot shows the integrated card. This
  // changes presentation only; the consent gate still guards any live session.
  // A card opened only because of the dock folds back to the compact corner
  // control when the page is left, unless a live session is showing video;
  // an explicit Expand/Minimise by the user always wins. This is derived during
  // render so the card goes from docked to its corner state in one commit,
  // which is what the move animation starts from.
  // State, not a ref: StrictMode renders twice, and a ref changed during the
  // first render would make the second one skip the fold.
  const [autoExpanded, setAutoExpanded] = useState(false);
  const [dockedBefore, setDockedBefore] = useState(false);
  if (canDock !== dockedBefore) {
    setDockedBefore(canDock);
    if (canDock) {
      if (!expanded) setAutoExpanded(true);
      setContentMounted(true);
      setExpanded(true);
    } else {
      if (autoExpanded && !active) setExpanded(false);
      setAutoExpanded(false);
    }
  }

  // Where the card was last shown, and where it was on screen just before a
  // change of placement. Reading the old box here, before React commits the new
  // layout, only reads the DOM; the box is kept in a ref and recorded once per
  // change, so StrictMode's second render reads the same box.
  const placement = `${layout}:${expanded ? 'expanded' : 'minimised'}`;
  const shownPlacementRef = useRef(placement);
  const moveFromRef = useRef<DOMRect | null>(null);
  const moveRef = useRef<Animation | null>(null);
  if (placement !== shownPlacementRef.current && moveFromRef.current === null && hostRef.current !== null) {
    moveFromRef.current = hostRef.current.getBoundingClientRect();
  }

  useImperativeHandle(
    ref,
    () => ({
      open: () => {
        setAutoExpanded(false);
        setContentMounted(true);
        setExpanded(true);
        setFocusBody(true);
      },
    }),
    [],
  );

  useEffect(() => {
    if (!focusBody || !expanded || hidden) return;
    setFocusBody(false);
    bodyRef.current?.focus();
  }, [expanded, focusBody, hidden]);

  useLayoutEffect(() => {
    if (hidden) return undefined;
    const classes = [
      'has-myra-companion',
      `myra-companion-${layout}`,
      ...(expanded ? ['myra-companion-expanded'] : []),
    ];
    document.body.classList.add(...classes);
    return () => document.body.classList.remove(...classes);
  }, [expanded, hidden, layout]);

  // Docked: follow the slot's position and width, and let the slot reserve the
  // card's height so the page flows beside the card rather than under it.
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (layout !== 'docked' || dockSlot === null || host === null) {
      setDockBox(null);
      return undefined;
    }
    const place = () => {
      const rect = dockSlot.getBoundingClientRect();
      const top = rect.top + window.scrollY;
      // Fit the card between the slot's top (below the header) and the bottom
      // of the first screen, so every control, consent and Start included, is
      // reachable inside the card without the card running off the viewport.
      const maxHeight = Math.max(DOCK_MIN_HEIGHT, Math.floor(window.innerHeight - top - DOCK_BOTTOM_GAP));
      const next = { top, left: rect.left + window.scrollX, width: rect.width, maxHeight };
      setDockBox((previous) =>
        previous !== null &&
        previous.top === next.top &&
        previous.left === next.left &&
        previous.width === next.width &&
        previous.maxHeight === next.maxHeight
          ? previous
          : next,
      );
    };
    const reserve = () => {
      dockSlot.style.minHeight = `${host.offsetHeight}px`;
    };
    reserve();
    place();
    const observer =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(() => {
            reserve();
            place();
          })
        : null;
    observer?.observe(dockSlot);
    observer?.observe(host);
    observer?.observe(document.body);
    window.addEventListener('resize', place);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', place);
      dockSlot.style.minHeight = '';
    };
  }, [dockSlot, layout]);

  // FLIP: between the docked card and the corner picture-in-picture, the same
  // node is drawn at its old box and eased into its new one. Transform and
  // opacity only, so nothing reflows and the live panel is untouched. Reduced
  // motion, the mobile sheet and a hidden companion switch immediately.
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (host === null || placement === shownPlacementRef.current) return;
    // A docked card is positioned over its slot one commit later; start from there.
    if (layout === 'docked' && dockBox === null) return;
    const previous = shownPlacementRef.current;
    const from = moveFromRef.current;
    shownPlacementRef.current = placement;
    moveFromRef.current = null;
    moveRef.current?.cancel();
    moveRef.current = null;
    const wasDocked = previous.startsWith('docked:');
    const crossesDock = wasDocked !== (layout === 'docked');
    const involvesSheet = previous.startsWith('sheet:') || layout === 'sheet';
    // Read the live preference too: a change that has not re-rendered yet (or
    // arrived without a change event) must still suppress the animation.
    const prefersReduced = reducedMotion || (mediaQuery(REDUCED_MOTION_QUERY)?.matches ?? false);
    if (!crossesDock || involvesSheet || hidden || prefersReduced || from === null) return;
    if (typeof host.animate !== 'function') return;
    const to = host.getBoundingClientRect();
    if (to.width === 0 || to.height === 0 || from.width === 0 || from.height === 0) return;
    const dx = from.left - to.left;
    const dy = from.top - to.top;
    const sx = from.width / to.width;
    const sy = from.height / to.height;
    if (dx === 0 && dy === 0 && sx === 1 && sy === 1) return;
    moveRef.current = host.animate(
      [
        { transformOrigin: 'top left', transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 0.7 },
        { transformOrigin: 'top left', transform: 'none', opacity: 1 },
      ],
      { duration: MOVE_MS, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
    );
  }, [dockBox, hidden, layout, placement, reducedMotion]);

  useEffect(() => () => moveRef.current?.cancel(), []);

  const minimise = () => {
    setAutoExpanded(false);
    setExpanded(false);
    toggleRef.current?.focus();
  };

  return (
    <aside
      ref={hostRef}
      data-myra-companion=""
      className="myra-companion"
      data-layout={layout}
      data-state={expanded ? 'expanded' : 'minimised'}
      aria-labelledby={titleId}
      hidden={hidden}
      style={layout === 'docked' && dockBox !== null ? dockBox : undefined}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && expanded) {
          event.stopPropagation();
          minimise();
        }
      }}
    >
      <div className="myra-companion-bar">
        <div className="myra-companion-heading">
          <MyraPortrait size={layout === 'docked' ? 40 : 32} label={t.companion.portraitLabel} />
          <h2 id={titleId} className="myra-companion-title">
            {t.companion.title}
          </h2>
          <span className={`myra-companion-status${active ? ' is-active' : ''}`}>
            {active ? t.companion.live : t.companion.notConnected}
          </span>
        </div>
        <div className="myra-companion-controls">
          <button
            ref={toggleRef}
            type="button"
            className="myra-companion-toggle"
            aria-expanded={expanded}
            aria-controls={bodyId}
            onClick={() => {
              if (expanded) {
                minimise();
                return;
              }
              setAutoExpanded(false);
              setExpanded(true);
            }}
          >
            {expanded ? t.companion.minimise : t.companion.expand}
          </button>
        </div>
      </div>

      <div
        id={bodyId}
        ref={bodyRef}
        className="myra-companion-body"
        hidden={!expanded}
        tabIndex={-1}
      >
        {contentMounted ? (
          <>
            <p className="myra-companion-intro">{t.companion.intro}</p>
            <LanguageSelector className="myra-companion-language" />
            <div className="dash myra-site-dock-scope">
              <AnamMyraPanel compact onActiveChange={reportActive} />
            </div>
            <p className="myra-site-dock-note">{t.companion.note}</p>
            <PageGuidance />
            <VoiceControl pageLabel={pageLabel} />
            <div className="dash myra-site-dock-scope">
              <AssistantPanel compact />
            </div>
          </>
        ) : null}
      </div>
    </aside>
  );
});

export default MyraCompanionHost;
