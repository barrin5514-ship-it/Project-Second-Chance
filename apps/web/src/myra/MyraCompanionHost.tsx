import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import AssistantPanel from '../dashboard/AssistantPanel';
import AnamMyraPanel from './AnamMyraPanel';
import PageGuidance from './PageGuidance';
import LocalGuideDriver from './tour/LocalGuideDriver';
import VoiceControl from '../voice/VoiceControl';
import LanguageSelector from '../i18n/LanguageSelector';
import { useI18n } from '../i18n/useI18n';
import { watchPageVisibility } from './myraPresence';
import {
  CALL_GAP,
  clampCallPosition,
  nearestCallCorner,
  nextCallCorner,
  readCallCorner,
  rememberCallCorner,
  type CallCorner,
} from './floatingWindowPosition';
import '../dashboard/dashboard.css';
import './myraSitewideDock.css';
import './myraCompanion.css';
import './myraIdle.css';

type CompanionLayout = 'pip' | 'sheet' | 'docked';

export interface MyraCompanionHandle {
  /** Opens the conversation and moves focus into it. Never starts a session. */
  open: () => void;
}

const SHEET_QUERY = '(max-width: 47.99rem)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
/** Dashboard face <-> corner tile: long enough to follow, short enough not to wait for. */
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
}

/** Where the companion and, inside it, her face were drawn. */
interface Boxes {
  readonly host: DOMRect;
  readonly face: DOMRect | null;
}

function measure(host: HTMLElement): Boxes {
  const face = host.querySelector('.anam-live-stage')?.getBoundingClientRect() ?? null;
  return { host: host.getBoundingClientRect(), face: face !== null && face.height > 0 ? face : null };
}

/**
 * The single, persistent Myra. The shell mounts her once per document and never
 * unmounts her, so the live Anam session, video, captions and transcript
 * survive page changes. She has two presentations of the same elements:
 *
 *  - her face: integrated in the dashboard when a page offers a dock slot, and a
 *    small video tile in the corner everywhere else;
 *  - the conversation: consent, Start, captions and guidance, opened on request.
 *
 * Presentation never mounts or unmounts the live panel and never starts or ends
 * a session. Ending is always the explicit "End live conversation" control, and
 * she cannot be closed while a session may hold the microphone.
 */
const TEXT_ONLY_KEY = 'psc.myra.textOnly';

function readTextOnly(): boolean {
  try {
    return window.localStorage.getItem(TEXT_ONLY_KEY) === '1';
  } catch {
    return false;
  }
}

const MyraCompanionHost = forwardRef<
  MyraCompanionHandle,
  {
    hidden?: boolean;
    pageLabel?: string;
    dockSlot?: HTMLElement | null;
    onActiveChange?: (active: boolean) => void;
    /** An ended call has left something to read, so she should stay on screen. */
    onLeftBehind?: (left: boolean) => void;
    /** A call could not be confirmed closed before the page was rebuilt. */
    microphoneMayBeOpen?: boolean;
  }
>(function MyraCompanionHost(
  { hidden = false, pageLabel, dockSlot = null, onActiveChange, onLeftBehind, microphoneMayBeOpen = false },
  ref,
): JSX.Element {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const [dismissedChoice, setDismissed] = useState(false);
  // The companion's content mounts the first time the companion is shown and is
  // then never unmounted. An idle companion that has only ever been hidden (a
  // direct load of the landing page) therefore adds no controls to the page.
  const [contentMounted, setContentMounted] = useState(!hidden);
  const [focusTarget, setFocusTarget] = useState<'body' | 'toggle' | 'reopen' | null>(null);
  const [active, setActive] = useState(false);
  // FW-1: the live call's own chrome. None of this remounts the panel or the
  // video: it only changes the frame, its place and which popover is open.
  const [callCorner, setCallCorner] = useState<CallCorner>(() => readCallCorner());
  const [callMinimised, setCallMinimised] = useState(false);
  const [callTop, setCallTop] = useState(88);
  const [muted, setMuted] = useState(false);
  const [dragged, setDragged] = useState<{ left: number; top: number } | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startLeft: number;
    startTop: number;
    width: number;
    height: number;
  } | null>(null);
  // Low-data mode is a display preference only, so this browser may keep it.
  const [textOnly, setTextOnly] = useState(readTextOnly);
  const chooseTextOnly = (next: boolean) => {
    setTextOnly(next);
    try {
      window.localStorage.setItem(TEXT_ONLY_KEY, next ? '1' : '0');
    } catch {
      // Without storage the choice lasts until the page is closed.
    }
  };
  const modeName = useId();
  // Her idle portrait is CSS only; this just lets the stylesheet pause it while the page is hidden.
  useEffect(() => watchPageVisibility(), []);
  const sheet = useMediaQuery(SHEET_QUERY);
  const canDock = dockSlot !== null && !hidden;
  const layout: CompanionLayout = canDock ? 'docked' : sheet ? 'sheet' : 'pip';
  const inCall = active;
  const precallMode = canDock && !expanded && !inCall;
  const callState: 'compact' | 'expanded' | 'pill' | undefined = inCall
    ? expanded
      ? 'expanded'
      : callMinimised
        ? 'pill'
        : 'compact'
    : undefined;
  const dismissed = dismissedChoice && !canDock && !active && !expanded;
  const [dockBox, setDockBox] = useState<DockBox | null>(null);
  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY);
  const hostRef = useRef<HTMLElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  const reopenRef = useRef<HTMLButtonElement | null>(null);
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

  // A call always arrives in the compact window. Opening Myra or expanding her
  // earlier is presentation only; it must not decide the call's size.
  const wasActiveRef = useRef(false);
  useEffect(() => {
    if (active && !wasActiveRef.current) {
      setExpanded(false);
      setCallMinimised(false);
      setDragged(null);
    }
    if (!active) {
      setCallMinimised(false);
      // The face alone cannot explain what ended; show the aftermath, as before.
      if (wasActiveRef.current) setExpanded(true);
    }
    wasActiveRef.current = active;
  }, [active]);

  // A written-guide tour in progress stays open across page changes, like an unanswered change.
  const [localTour, setLocalTour] = useState(false);

  // A proposed change or a failure needs an answer, which the face alone cannot show.
  const [attention, setAttention] = useState(false);
  const reportAttention = useCallback((needed: boolean) => {
    setAttention(needed);
    if (!needed) return;
    setDismissed(false);
    setExpanded(true);
  }, []);

  // Shows how to carry on after a call; unlike the above, she can be minimised again.
  const showEnding = useCallback(() => {
    setDismissed(false);
    setExpanded(true);
  }, []);

  useEffect(() => {
    if (!hidden) setContentMounted(true);
  }, [hidden]);

  // Arriving on or leaving the dashboard always settles on her face, so she
  // shrinks to the tile on the way out and is integrated again on the way back.
  // Derived during render so the change happens in one commit, which is what the
  // move animation starts from. State, not a ref: StrictMode renders twice.
  const [dockedBefore, setDockedBefore] = useState(false);
  if (canDock !== dockedBefore) {
    setDockedBefore(canDock);
    // An unanswered change or an unresolved warning stays open across the move.
    if (!attention && !localTour) setExpanded(false);
    if (canDock) {
      setDismissed(false);
      setContentMounted(true);
    }
  }

  // Where she was last shown, and where she was on screen just before a change
  // of placement. Reading the old boxes here, before React commits the new
  // layout, only reads the DOM; they are recorded once per change, so
  // StrictMode's second render reads the same boxes.
  const placement = `${layout}:${expanded ? 'expanded' : 'minimised'}`;
  const shownPlacementRef = useRef(placement);
  const moveFromRef = useRef<Boxes | null>(null);
  const moveRef = useRef<Animation | null>(null);
  if (placement !== shownPlacementRef.current && moveFromRef.current === null && hostRef.current !== null) {
    moveFromRef.current = measure(hostRef.current);
  }

  useImperativeHandle(
    ref,
    () => ({
      open: () => {
        setDismissed(false);
        setContentMounted(true);
        setExpanded(true);
        setFocusTarget('body');
      },
    }),
    [],
  );

  useEffect(() => {
    if (focusTarget === null || hidden) return;
    const element =
      focusTarget === 'body' ? bodyRef.current : focusTarget === 'toggle' ? toggleRef.current : reopenRef.current;
    if (element === null || (focusTarget === 'body' && !expanded)) return;
    setFocusTarget(null);
    element.focus();
  }, [expanded, focusTarget, hidden, dismissed]);

  useLayoutEffect(() => {
    if (hidden) return undefined;
    const classes = [
      'has-myra-companion',
      `myra-companion-${layout}`,
      ...(expanded ? ['myra-companion-expanded'] : []),
      ...(dismissed ? ['myra-companion-dismissed'] : []),
    ];
    document.body.classList.add(...classes);
    return () => document.body.classList.remove(...classes);
  }, [dismissed, expanded, hidden, layout]);

  // Docked: follow the slot's position and width, and let the slot reserve her
  // height so the page flows around her rather than under her.
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (layout !== 'docked' || dockSlot === null || host === null) {
      setDockBox(null);
      return undefined;
    }
    const place = () => {
      const rect = dockSlot.getBoundingClientRect();
      const next = { top: rect.top + window.scrollY, left: rect.left + window.scrollX, width: rect.width };
      setDockBox((previous) =>
        previous !== null &&
        previous.top === next.top &&
        previous.left === next.left &&
        previous.width === next.width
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
    // The page widens when the navigation is narrowed, which can move her place sideways.
    const page = dockSlot.closest('main');
    if (page !== null) observer?.observe(page);
    observer?.observe(document.body);
    window.addEventListener('resize', place);
    // The end of the navigation's movement can slide her place without resizing anything.
    document.addEventListener('transitionend', place);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', place);
      document.removeEventListener('transitionend', place);
      dockSlot.style.minHeight = '';
    };
  }, [dockSlot, layout]);

  // FLIP: between the dashboard and the corner tile, the same node is drawn at
  // its old position and eased into its new one, scaled evenly on her face so it
  // is never stretched. Transform and opacity only, so nothing reflows and the
  // live panel is untouched. Reduced motion switches immediately.
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (host === null || placement === shownPlacementRef.current) return;
    // A docked companion is positioned over its slot one commit later; start from there.
    if (layout === 'docked' && dockBox === null) return;
    const previous = shownPlacementRef.current;
    const from = moveFromRef.current;
    shownPlacementRef.current = placement;
    moveFromRef.current = null;
    moveRef.current?.cancel();
    moveRef.current = null;
    const crossesDock = previous.startsWith('docked:') !== (layout === 'docked');
    // Read the live preference too: a change that has not re-rendered yet (or
    // arrived without a change event) must still suppress the animation.
    const prefersReduced = reducedMotion || (mediaQuery(REDUCED_MOTION_QUERY)?.matches ?? false);
    if (!crossesDock || hidden || prefersReduced || from === null) return;
    if (typeof host.animate !== 'function') return;
    const to = measure(host);
    if (to.host.width === 0 || to.host.height === 0 || from.host.width === 0 || from.host.height === 0) return;
    let dx: number;
    let dy: number;
    let startWidth: number;
    let scaled: string;
    if (from.face !== null && to.face !== null) {
      const scale = from.face.height / to.face.height;
      dx = from.face.left - to.host.left - scale * (to.face.left - to.host.left);
      dy = from.face.top - to.host.top - scale * (to.face.top - to.host.top);
      startWidth = scale * to.host.width;
      scaled = `scale(${scale})`;
    } else {
      dx = from.host.left - to.host.left;
      dy = from.host.top - to.host.top;
      startWidth = from.host.width;
      scaled = `scale(${from.host.width / to.host.width}, ${from.host.height / to.host.height})`;
    }
    // Starting past the right edge would let the page scroll sideways for a
    // moment, so the start is pulled back inside. If it cannot fit, switch at once.
    const screenWidth = document.documentElement.clientWidth || window.innerWidth;
    if (startWidth > screenWidth + 1) return;
    dx -= Math.max(0, to.host.left + dx + startWidth - screenWidth);
    const transform = `translate(${dx}px, ${dy}px) ${scaled}`;
    moveRef.current = host.animate(
      [
        { transformOrigin: 'top left', transform, opacity: 0.7 },
        { transformOrigin: 'top left', transform: 'none', opacity: 1 },
      ],
      { duration: MOVE_MS, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
    );
  }, [dockBox, hidden, layout, placement, reducedMotion]);

  useEffect(() => () => moveRef.current?.cancel(), []);

  // The dashboard panel's two ways in. Neither starts anything: talking still
  // needs consent and Start, and typing goes to a box the page already has.
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (!typing || !expanded) return;
    const box = bodyRef.current?.querySelector<HTMLInputElement>('.anam-live-text input, .assistant-chat input');
    if (box === null || box === undefined) return;
    box.focus();
    box.scrollIntoView?.({ block: 'center' });
    setTyping(false);
  }, [typing, expanded]);

  const minimise = () => {
    setExpanded(false);
    toggleRef.current?.focus();
  };

  // FW-1 W8: minimising the call is a pill, not closing the conversation; the
  // panel, its video and its microphone state stay mounted.
  const minimiseCall = () => {
    setCallMinimised(true);
    setExpanded(false);
  };

  const expandCall = () => {
    setCallMinimised(false);
    setExpanded(true);
  };

  const restoreCall = () => {
    setCallMinimised(false);
    setExpanded(false);
  };

  const cycleCorner = () => {
    const next = nextCallCorner(callCorner);
    setCallCorner(next);
    rememberCallCorner(next);
    setDragged(null);
  };

  const headerBottom = (): number => {
    if (typeof document === 'undefined') return 0;
    const candidates = ['.urgent-help-bar', '.dash-topbar', 'header'];
    let bottom = 0;
    for (const selector of candidates) {
      const element = document.querySelector<HTMLElement>(selector);
      if (element === null) continue;
      const rect = element.getBoundingClientRect();
      if (rect.height > 0) bottom = Math.max(bottom, rect.bottom);
    }
    return bottom;
  };

  const startDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!inCall || event.button !== 0) return;
    const host = hostRef.current;
    if (host === null) return;
    const rect = host.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startLeft: rect.left,
      startTop: rect.top,
      width: rect.width,
      height: rect.height,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const moveDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (drag === null || drag.pointerId !== event.pointerId) return;
    const clamped = clampCallPosition({
      left: drag.startLeft + event.clientX - drag.startX,
      top: drag.startTop + event.clientY - drag.startY,
      width: drag.width,
      height: drag.height,
      viewportWidth: document.documentElement.clientWidth || window.innerWidth,
      viewportHeight: document.documentElement.clientHeight || window.innerHeight,
      headerBottom: headerBottom(),
    });
    setDragged(clamped);
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (drag === null) return;
    dragRef.current = null;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    if (dragged === null) return;
    const corner = nearestCallCorner({
      left: dragged.left,
      top: dragged.top,
      width: drag.width,
      height: drag.height,
      viewportWidth: document.documentElement.clientWidth || window.innerWidth,
      viewportHeight: document.documentElement.clientHeight || window.innerHeight,
    });
    setCallCorner(corner);
    rememberCallCorner(corner);
    setDragged(null);
  };

  const callPositionStyle: CSSProperties | undefined =
    inCall && dragged !== null
      ? { left: dragged.left, top: dragged.top, right: 'auto', bottom: 'auto' }
      : layout === 'docked' && dockBox !== null && !inCall
        ? dockBox
        : undefined;
  const callStyle = inCall
    ? ({ ...(callPositionStyle ?? {}), '--myra-call-top': `${callTop}px` } as CSSProperties)
    : callPositionStyle;

  // W1: top corners sit below the real page header, not at a guessed offset.
  useLayoutEffect(() => {
    if (!inCall || (!callCorner.startsWith('top'))) return undefined;
    const place = () => setCallTop(Math.max(88, headerBottom() + CALL_GAP));
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [callCorner, inCall]);

  return (
    <aside
      ref={hostRef}
      data-myra-companion=""
      className={`myra-companion${inCall ? ' myra-companion-call' : ''}`}
      data-layout={layout}
      data-state={expanded ? 'expanded' : 'minimised'}
      data-live={inCall ? 'true' : undefined}
      data-call-state={callState}
      data-corner={callCorner}
      data-precall={precallMode ? 'true' : undefined}
      data-dismissed={dismissed ? 'true' : undefined}
      aria-labelledby={titleId}
      hidden={hidden}
      style={callStyle}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && expanded) {
          event.stopPropagation();
          minimise();
        }
      }}
    >
      {precallMode ? (
        // W11: the panel's pre-call card carries every visible control. Only
        // the accessible name of the whole companion stays here.
        <h2 id={titleId} className="visually-hidden">
          {t.companion.title}
        </h2>
      ) : inCall ? (
        <div
          className="myra-companion-bar myra-call-header"
          hidden={dismissed}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <span className="myra-call-dot" aria-hidden="true" />
          <span className="myra-call-title">{t.live.callHeader}</span>
          <span className="myra-call-mic" aria-live="polite">
            <span aria-hidden="true">{muted ? '🔇' : '🎙'}</span>{' '}
            {muted ? t.live.callMicrophoneOff : t.live.callMicrophoneOn}
          </span>
          <div className="myra-call-window-actions">
            {callState === 'pill' ? (
              <>
                <button
                  type="button"
                  className="myra-call-window-button"
                  aria-label={t.live.callRestore}
                  title={t.live.callRestore}
                  onClick={restoreCall}
                >
                  <span aria-hidden="true">⤢</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="myra-call-window-button"
                  aria-label={t.companion.minimise}
                  title={t.live.callMinimise}
                  onClick={minimiseCall}
                >
                  <span aria-hidden="true">–</span>
                </button>
                <button
                  type="button"
                  className="myra-call-window-button"
                  aria-label={expanded ? t.live.callCollapse : t.live.callExpand}
                  title={expanded ? t.live.callCollapse : t.live.callExpand}
                  aria-pressed={expanded}
                  onClick={expanded ? restoreCall : expandCall}
                >
                  <span aria-hidden="true">{expanded ? '⤡' : '⤢'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="myra-companion-bar" hidden={dismissed}>
          <div className="myra-companion-heading">
            <h2 id={titleId} className="myra-companion-title">
              {t.companion.title}
            </h2>
            <span className={`myra-companion-status${active ? ' is-active' : ''}`}>
              {active ? t.companion.live : textOnly ? t.companion.textOnly : t.companion.notConnected}
            </span>
          </div>
          <p className="myra-companion-greeting">{t.companion.greeting}</p>
          <p className="myra-companion-intro">{t.companion.intro}</p>
          <p className="myra-companion-disclosure">{t.companion.disclosure}</p>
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
                // "Talk" means the video call, even after choosing text earlier.
                if (canDock) chooseTextOnly(false);
                setExpanded(true);
              }}
            >
              {expanded ? t.companion.minimise : canDock ? t.companion.invite : t.companion.ask}
            </button>
            {canDock && !expanded ? (
              <button
                type="button"
                className="myra-companion-type"
                aria-controls={bodyId}
                onClick={() => {
                  setExpanded(true);
                  setTyping(true);
                }}
              >
                {t.companion.typeMessage}
              </button>
            ) : null}
            {!canDock && !expanded && !active ? (
              <button
                type="button"
                className="myra-companion-close"
                aria-label={t.companion.close}
                onClick={() => {
                  setDismissed(true);
                  setFocusTarget('reopen');
                }}
              >
                <span aria-hidden="true">×</span>
              </button>
            ) : null}
          </div>
        </div>
      )}

      <div id={bodyId} ref={bodyRef} className="myra-companion-body" hidden={dismissed} tabIndex={-1}>
        {contentMounted ? (
          <>
            {!precallMode ? (
            <div className={`myra-companion-extra${inCall ? ' myra-call-hidden' : ''}`} hidden={!expanded && !inCall}>
              <LanguageSelector className="myra-companion-language" />
              <fieldset className="myra-companion-mode">
                <legend>{t.companion.modeLegend}</legend>
                <label>
                  <input type="radio" name={modeName} checked={!textOnly} onChange={() => chooseTextOnly(false)} />
                  {t.companion.modeVideo}
                </label>
                <label>
                  <input type="radio" name={modeName} checked={textOnly} onChange={() => chooseTextOnly(true)} />
                  {t.companion.modeText}
                </label>
              </fieldset>
              {textOnly ? <p className="myra-companion-textonly">{t.companion.textOnlyNote}</p> : null}
            </div>
            ) : null}
            {/* Hidden, never unmounted: it ends any call itself. */}
            <div className="dash myra-site-dock-scope">
              <AnamMyraPanel
                compact
                faceOnly={callState === 'pill' || (!expanded && !inCall)}
                precallCard={precallMode}
                callState={callState}
                corner={callCorner}
                onCycleCorner={cycleCorner}
                lowData={textOnly}
                onActiveChange={reportActive}
                onNeedsAttention={reportAttention}
                onEndedFaceOnly={showEnding}
                onLeftBehind={onLeftBehind}
                onMutedChange={setMuted}
                microphoneMayBeOpen={microphoneMayBeOpen}
                onTypeInstead={() => {
                  setExpanded(true);
                  setTyping(true);
                }}
              />
            </div>
            {!precallMode ? (
            <div className={`myra-companion-extra${inCall ? ' myra-call-hidden' : ''}`} hidden={!expanded && !inCall}>
              <p className="myra-companion-replay">
                <a href="/dashboard?welcome=1">{t.myraIntro.replay}</a>
              </p>
              <PageGuidance />
              <LocalGuideDriver visible={expanded} onRunningChange={setLocalTour} />
              <VoiceControl pageLabel={pageLabel} />
              <div className="dash myra-site-dock-scope">
                <AssistantPanel compact />
              </div>
            </div>
            ) : null}
          </>
        ) : null}
      </div>

      {dismissed ? (
        <button
          ref={reopenRef}
          type="button"
          className="myra-companion-reopen"
          aria-label={t.companion.reopen}
          onClick={() => {
            setDismissed(false);
            setFocusTarget('toggle');
          }}
        >
          <img src="/myra-avatar.png" alt="" width="56" height="56" />
        </button>
      ) : null}
    </aside>
  );
});

export default MyraCompanionHost;
