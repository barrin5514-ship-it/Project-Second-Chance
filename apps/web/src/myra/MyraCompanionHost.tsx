import { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useRef, useState } from 'react';
import AssistantPanel from '../dashboard/AssistantPanel';
import MyraPortrait from '../dashboard/MyraPortrait';
import AnamMyraPanel from './AnamMyraPanel';
import PageGuidance from './PageGuidance';
import VoiceControl from '../voice/VoiceControl';
import '../dashboard/dashboard.css';
import './myraSitewideDock.css';
import './myraCompanion.css';

export type CompanionSize = 'small' | 'medium' | 'large';
type CompanionLayout = 'pip' | 'sheet';

export interface MyraCompanionHandle {
  /** Expands the companion and moves focus into its content. Never starts a session. */
  open: () => void;
}

const SIZES: readonly { value: CompanionSize; label: string }[] = [
  { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' },
];

export const COMPANION_SIZE_KEY = 'psc.myraCompanion.size';
const SHEET_QUERY = '(max-width: 47.99rem)';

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

function sheetQuery(): MediaQueryList | null {
  return typeof window.matchMedia === 'function' ? window.matchMedia(SHEET_QUERY) : null;
}

function useCompanionLayout(): CompanionLayout {
  const [layout, setLayout] = useState<CompanionLayout>(() => (sheetQuery()?.matches ? 'sheet' : 'pip'));
  useEffect(() => {
    const query = sheetQuery();
    if (query === null) return undefined;
    const update = () => setLayout(query.matches ? 'sheet' : 'pip');
    if (typeof query.addEventListener === 'function') {
      query.addEventListener('change', update);
      return () => query.removeEventListener('change', update);
    }
    query.addListener?.(update);
    return () => query.removeListener?.(update);
  }, []);
  return layout;
}

/**
 * The single, persistent Myra video companion. The shell mounts it once per
 * document and never unmounts it, so the live Anam session, captions and
 * transcript survive page swaps. Minimise/expand, size and visibility are
 * presentation only: they never mount or unmount the live panel. Ending a live
 * session is always the panel's explicit "End live conversation" control.
 * Nothing starts automatically; the panel's consent gate and session cap apply.
 */
const MyraCompanionHost = forwardRef<
  MyraCompanionHandle,
  {
    hidden?: boolean;
    pageLabel?: string;
    onActiveChange?: (active: boolean) => void;
  }
>(function MyraCompanionHost({ hidden = false, pageLabel, onActiveChange }, ref): JSX.Element {
  const [expanded, setExpanded] = useState(false);
  // The companion's content mounts the first time the companion is shown and is
  // then never unmounted. An idle companion that has only ever been hidden (a
  // direct load of the landing page) therefore adds no controls to the page.
  const [contentMounted, setContentMounted] = useState(!hidden);
  const [focusBody, setFocusBody] = useState(false);
  const [size, setSize] = useState<CompanionSize>(readStoredSize);
  const [active, setActive] = useState(false);
  const layout = useCompanionLayout();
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

  useImperativeHandle(
    ref,
    () => ({
      open: () => {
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

  useEffect(() => {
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

  const chooseSize = (next: CompanionSize) => {
    setSize(next);
    storeSize(next);
  };

  const minimise = () => {
    setExpanded(false);
    toggleRef.current?.focus();
  };

  return (
    <aside
      data-myra-companion=""
      className="myra-companion"
      data-layout={layout}
      data-state={expanded ? 'expanded' : 'minimised'}
      data-size={size}
      aria-labelledby={titleId}
      hidden={hidden}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && expanded) {
          event.stopPropagation();
          minimise();
        }
      }}
    >
      <div className="myra-companion-bar">
        <MyraPortrait size={32} decorative />
        <h2 id={titleId} className="myra-companion-title">
          Myra video companion
        </h2>
        <span className={`myra-companion-status${active ? ' is-active' : ''}`}>
          {active ? 'Live session open' : 'Not connected'}
        </span>
        {layout === 'pip' && expanded ? (
          <div className="myra-companion-sizes" role="group" aria-label="Companion size">
            {SIZES.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={size === option.value}
                onClick={() => chooseSize(option.value)}
              >
                {option.label}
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
          onClick={() => (expanded ? minimise() : setExpanded(true))}
        >
          {expanded ? 'Minimise Myra' : 'Expand Myra'}
        </button>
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
            <div className="dash myra-site-dock-scope">
              <AnamMyraPanel compact onActiveChange={reportActive} />
            </div>
            <p className="myra-site-dock-note">
              The live avatar is optional. It uses your microphone only after you tick consent and press Start, and Anam
              receives that audio. Your camera stays off. It stays connected while you move between pages; minimising
              does not end it. Use End live conversation to stop it. Page guidance and the short text guide are local:
              they use pre-written steps or a simulation, cannot see your case or documents, and do not start the live
              avatar.
            </p>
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
