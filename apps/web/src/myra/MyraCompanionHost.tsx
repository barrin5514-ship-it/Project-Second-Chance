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

export type CompanionSize = 'small' | 'medium' | 'large';
type CompanionLayout = 'pip' | 'sheet' | 'docked';

export interface MyraCompanionHandle {
  /** Expands the companion and moves focus into its content. Never starts a session. */
  open: () => void;
}

const SIZES: readonly { value: CompanionSize }[] = [{ value: 'small' }, { value: 'medium' }, { value: 'large' }];

export const COMPANION_SIZE_KEY = 'psc.myraCompanion.size';
const SHEET_QUERY = '(max-width: 47.99rem)';
/** Wide enough for the dashboard's three zones: sidebar, main column and the companion column. */
const DOCK_QUERY = '(min-width: 75rem)';

function readStoredSize(): CompanionSize {
  try {
    const stored = window.localStorage?.getItem(COMPANION_SIZE_KEY);
    return SIZES.some((size) => size.value === stored) ? (stored as CompanionSize) : 'medium';
  } catch {
    return 'medium';
  }
}

function storeSize(size: CompanionSize): void {
  try {
    window.localStorage?.setItem(COMPANION_SIZE_KEY, size);
  } catch {
    // Storage may be unavailable (private mode); the choice still applies for this visit.
  }
}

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
 * transcript survive page swaps. Minimise/expand, size and visibility are
 * presentation only: they never mount or unmount the live panel. Ending a live
 * session is always the panel's explicit "End live conversation" control.
 * Nothing starts automatically; the panel's consent gate and session cap apply.
 *
 * When a page offers a dock slot (the dashboard welcome column) on a wide
 * screen, the expanded companion is positioned over that slot as an in-layout
 * card and the slot reserves the card's height. It stays the same element in
 * the same place in the tree, so leaving the page turns it back into the
 * corner picture-in-picture without touching the session.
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
  const [size, setSize] = useState<CompanionSize>(readStoredSize);
  const [active, setActive] = useState(false);
  const sheet = useMediaQuery(SHEET_QUERY);
  const wide = useMediaQuery(DOCK_QUERY);
  const canDock = dockSlot !== null && wide && !hidden;
  const layout: CompanionLayout = canDock && expanded ? 'docked' : sheet ? 'sheet' : 'pip';
  const [dockBox, setDockBox] = useState<DockBox | null>(null);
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
  // an explicit Expand/Minimise by the user always wins.
  const autoExpandedRef = useRef(false);
  const activeRef = useRef(false);
  activeRef.current = active;
  const expandedRef = useRef(expanded);
  expandedRef.current = expanded;
  useEffect(() => {
    if (canDock) {
      if (!expandedRef.current) autoExpandedRef.current = true;
      setContentMounted(true);
      setExpanded(true);
      return;
    }
    if (autoExpandedRef.current && !activeRef.current) setExpanded(false);
    autoExpandedRef.current = false;
  }, [canDock]);

  useImperativeHandle(
    ref,
    () => ({
      open: () => {
        autoExpandedRef.current = false;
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
      `myra-companion-size-${size}`,
      ...(expanded ? ['myra-companion-expanded'] : []),
    ];
    document.body.classList.add(...classes);
    return () => document.body.classList.remove(...classes);
  }, [expanded, hidden, layout, size]);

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

  const chooseSize = (next: CompanionSize) => {
    setSize(next);
    storeSize(next);
  };

  const minimise = () => {
    autoExpandedRef.current = false;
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
      data-size={size}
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
          <MyraPortrait size={layout === 'docked' ? 40 : 32} decorative />
          <h2 id={titleId} className="myra-companion-title">
            {t.companion.title}
          </h2>
          <span className={`myra-companion-status${active ? ' is-active' : ''}`}>
            {active ? t.companion.live : t.companion.notConnected}
          </span>
        </div>
        <div className="myra-companion-controls">
          {layout !== 'sheet' && expanded ? (
            <div className="myra-companion-sizes" role="group" aria-label={t.companion.sizeGroup}>
              {SIZES.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={size === option.value}
                  onClick={() => chooseSize(option.value)}
                >
                  {t.companion.sizes[option.value]}
                </button>
              ))}
            </div>
          ) : null}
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
              autoExpandedRef.current = false;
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
