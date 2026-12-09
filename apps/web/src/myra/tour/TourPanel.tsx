import { useEffect, useId, useRef } from 'react';
import { format, useI18n } from '../../i18n/useI18n';
import { useBrowserSpeech } from '../../voice/browserSpeech';
import BrowserSpeechNote from '../../voice/BrowserSpeechNote';
import type { TourController, TourState } from './controller';
import { TOURS, narrationParts, titleFor } from './script';
import './tour.css';

export interface TourPanelProps {
  tour: TourController;
  state: TourState;
  /** Only her face is showing: keep the running controls and progress, drop the long text and the start buttons. */
  brief?: boolean;
  /** The written guide: offer the browser voice (never Myra's) to read the stop aloud. */
  readAloud?: boolean;
  /** False while the person has not allowed a tour yet: the start buttons explain instead of starting. */
  canStart?: boolean;
  onBlockedStart?: () => void;
  /** Replaces the "Start tour" button text (the written guide calls it "Show me around"). */
  startLabel?: string;
}

const ENDED_KEYS = {
  completed: 'completed',
  stopped: 'stopped',
  'guidance-off': 'guidanceOff',
  'session-ended': 'sessionEnded',
  urgent: 'urgent',
  failed: 'failed',
  replaced: 'replaced',
} as const;

/**
 * The visible tour controls: Start tour, Guided demo, Back, Pause, Next and Stop
 * (all real buttons, and Escape), a polite progress line and the verified
 * stop's narration. It never moves keyboard focus by itself; when the person
 * presses Stop (or Escape inside this panel) focus goes back to Start tour so
 * it is not lost with the button that disappeared. Motion is the pointing
 * outline's, which already stands still for reduced motion.
 */
export default function TourPanel({ tour, state, brief = false, readAloud = false, canStart = true, onBlockedStart, startLabel }: TourPanelProps): JSX.Element {
  const { lang, t } = useI18n();
  const copy = t.tour;
  const speech = useBrowserSpeech();
  const noteId = useId();
  const demoNoteId = useId();
  const sectionRef = useRef<HTMLElement | null>(null);
  const startRef = useRef<HTMLButtonElement | null>(null);
  const running = state.phase !== 'idle';
  const definition = state.tour === null ? null : TOURS[state.tour];
  const current = definition?.stops[state.index];

  const { stop: stopSpeech } = speech;
  useEffect(() => {
    stopSpeech();
  }, [state.stopId, state.phase, state.busy, stopSpeech]);

  const stopTour = (): void => {
    const inside = sectionRef.current?.contains(document.activeElement) === true;
    tour.stop('stopped');
    if (inside) startRef.current?.focus();
  };

  const begin = (id: 'site_tour' | 'guided_demo'): void => {
    if (!canStart) {
      onBlockedStart?.();
      return;
    }
    void tour.start(id);
  };

  let progress = '';
  if (running) {
    progress = state.busy
      ? copy.checking
      : format(state.phase === 'paused' ? copy.paused : copy.progress, {
          current: state.index + 1,
          total: state.total,
          title: current === undefined ? '' : titleFor(current, lang),
        });
  } else if (state.ended !== null) {
    progress = format(copy.ended[ENDED_KEYS[state.ended.reason]], { stop: state.ended.atStop ?? '' });
  }

  const parts = running && state.verified && current !== undefined ? narrationParts(current, lang) : [];
  const last = state.index >= state.total - 1;

  return (
    <section
      ref={sectionRef}
      className="tour-panel"
      aria-label={copy.heading}
      lang={lang}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && state.phase !== 'idle') {
          event.stopPropagation();
          stopTour();
        }
      }}
    >
      <div className="tour-controls" role="group" aria-label={copy.controlsLabel}>
        {running ? (
          <>
            <button
              type="button"
              className="button-secondary"
              aria-disabled={state.busy || state.index <= 0}
              onClick={() => {
                if (!state.busy && state.index > 0) void tour.back();
              }}
            >
              {copy.back}
            </button>
            <button
              type="button"
              className="button-secondary"
              onClick={() => {
                if (state.phase === 'paused') tour.resume();
                else tour.pause();
              }}
            >
              {state.phase === 'paused' ? copy.resume : copy.pause}
            </button>
            <button
              type="button"
              aria-disabled={state.busy}
              onClick={() => {
                if (!state.busy) void tour.next();
              }}
            >
              {last ? copy.finish : copy.next}
            </button>
            <button type="button" className="button-secondary" onClick={stopTour}>
              {copy.stop}
            </button>
          </>
        ) : null}
        {brief ? null : (
          <>
            <button
              ref={startRef}
              type="button"
              className="button-secondary"
              aria-disabled={!canStart}
              onClick={() => begin('site_tour')}
            >
              {running ? copy.restart : (startLabel ?? copy.start)}
            </button>
            <button
              type="button"
              className="button-secondary"
              aria-disabled={!canStart}
              aria-describedby={demoNoteId}
              onClick={() => begin('guided_demo')}
            >
              {copy.demo}
            </button>
          </>
        )}
      </div>
      {brief ? null : (
        <p id={demoNoteId} className="tour-note">
          {copy.demoNote}
        </p>
      )}
      {/* Always present, so a screen reader announces each stop and each ending when it appears. */}
      <p className="tour-progress" role="status" aria-live="polite">
        {progress}
      </p>
      {parts.length > 0 ? (
        <p className={brief ? 'tour-narration visually-hidden' : 'tour-narration'}>
          <span className="visually-hidden">{copy.narrationLabel}: </span>
          {parts.map((part, index) => (
            <span key={index}>{index === 0 ? '' : ' '}{part}</span>
          ))}
        </p>
      ) : null}
      {readAloud && parts.length > 0 ? (
        <>
          {speech.speaking ? (
            <button type="button" className="button-secondary" onClick={stopSpeech}>
              {t.guidance.stopReading}
            </button>
          ) : (
            <button
              type="button"
              className="button-secondary"
              disabled={!speech.supported || speech.myraSpeaking}
              aria-describedby={noteId}
              onClick={() => speech.speak(parts.join(' '))}
            >
              {t.guidance.readAloud}
            </button>
          )}
          <BrowserSpeechNote id={noteId} className="tour-note" myraSpeaking={speech.myraSpeaking} />
        </>
      ) : null}
      {brief || !running ? null : <p className="tour-note">{copy.keyHint}</p>}
    </section>
  );
}
