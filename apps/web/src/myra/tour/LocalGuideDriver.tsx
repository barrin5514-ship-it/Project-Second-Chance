import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { subscribeSessionChange } from '../../session/sessionSignal';
import { detectUrgentConcern } from '../../safety/detectUrgentConcern';
import { reportWrittenConcern, showUrgentHelp, subscribeUrgentHelp, subscribeWrittenConcern } from '../../safety/urgentSignal';
import { format, useI18n } from '../../i18n/useI18n';
import { PointingNotice } from '../assist/AssistToggle';
import { useMyraAssist } from '../assist/useMyraAssist';
import { LIVE_SECTIONS, type LiveSection } from '../liveJourneyActions';
import { detectNavigationRequest } from '../myraNavigationRequest';
import { detectTourIntent } from './tourIntent';
import TourPanel from './TourPanel';
import { useTour } from './useTour';
import '../assist/assist.css';
import './tour.css';

const MAX_ASK = 200;

/**
 * Myra's written guide as a driver for the same assisted actions and tour as
 * the live call, with no Anam client, no microphone, no provider and no
 * network: it only uses the assist executor (the same verified, read-back
 * route) and the tour controller. It is never presented as Myra's voice; the
 * optional read-aloud is the browser's own and is labelled that way.
 *
 * Same policy as the live call: opening a page and pointing at a control need
 * no repeated confirmation once the person has turned on "Let the guide show
 * me around"; without it every page asks first. It never saves, edits, sends
 * or deletes anything. Urgent words typed here are never acted on: they open
 * urgent help, turn guidance off and end the tour.
 */
export default function LocalGuideDriver({ onRunningChange, visible = true }: { onRunningChange?: (running: boolean) => void; visible?: boolean }): JSX.Element {
  const { t } = useI18n();
  const copy = t.tour.local;
  const noteId = useId();
  const askId = useId();
  // No live session is needed, so guidance can always be turned on by the person's own click.
  const { assist, granted, pointing } = useMyraAssist(() => true);
  const { tour, state } = useTour(assist);
  const [text, setText] = useState('');
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState<LiveSection | null>(null);
  const mountedRef = useRef(true);
  const generationRef = useRef(0);
  const onRunningRef = useRef(onRunningChange);
  onRunningRef.current = onRunningChange;

  const running = state.phase !== 'idle';
  useEffect(() => {
    onRunningRef.current?.(running);
  }, [running]);
  useEffect(
    () => () => {
      onRunningRef.current?.(false);
    },
    [],
  );

  // Minimised out of sight: a tour must not carry on where no one can see or stop it.
  useEffect(() => {
    if (!visible && tour.state().phase !== 'idle') tour.stop('stopped');
  }, [visible, tour]);

  useEffect(() => {
    mountedRef.current = true;
    const forget = (): void => {
      generationRef.current += 1;
      setPending(null);
    };
    const stops = [subscribeUrgentHelp(forget), subscribeWrittenConcern(forget), subscribeSessionChange(forget)];
    return () => {
      mountedRef.current = false;
      generationRef.current += 1;
      for (const stop of stops) stop();
    };
  }, []);

  const labelOf = (section: LiveSection): string => {
    const view = LIVE_SECTIONS[section]!.view;
    return (t.dashboard.titles as Record<string, string>)[view] ?? LIVE_SECTIONS[section]!.label;
  };

  const open = async (section: LiveSection, confirmed: boolean): Promise<void> => {
    // A page the person asks for replaces a running tour; nothing is shown twice at once.
    if (tour.state().phase !== 'idle') tour.stop('stopped');
    const generation = generationRef.current;
    const result = await assist.executor.run({ kind: 'navigate', section }, { granted: assist.auth.isGranted(), confirmed });
    if (generation !== generationRef.current || !mountedRef.current) return;
    if (result.status === 'needs_confirmation') {
      setPending(section);
      setMessage('');
      return;
    }
    setPending(null);
    setMessage(result.status === 'done' ? format(copy.opened, { label: labelOf(section) }) : copy.failed);
  };

  const beginTour = (id: 'site_tour' | 'guided_demo'): void => {
    if (!assist.auth.isGranted()) {
      setMessage(copy.allowFirst);
      return;
    }
    setMessage('');
    void tour.start(id);
  };

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const question = text.trim();
    if (question.length === 0) return;
    // Checked before anything else: urgent words are never acted on.
    const concern = detectUrgentConcern(question);
    if (concern !== null) {
      setText('');
      setPending(null);
      setMessage(t.myraPage.urgent);
      reportWrittenConcern(concern);
      showUrgentHelp(concern);
      return;
    }
    if (question.length > MAX_ASK) return;
    setText('');
    const intent = detectTourIntent(question);
    if (intent === 'start-tour') return beginTour('site_tour');
    if (intent === 'start-demo') return beginTour('guided_demo');
    if (intent !== null && running) {
      setMessage('');
      if (intent === 'stop') tour.stop('stopped');
      else if (intent === 'next') void tour.next();
      else if (intent === 'back') void tour.back();
      else if (intent === 'pause') tour.pause();
      else tour.resume();
      return;
    }
    const section = detectNavigationRequest(question);
    if (section === null) {
      setMessage(copy.notUnderstood);
      return;
    }
    setMessage('');
    void open(section, false);
  };

  return (
    <section className="local-guide" aria-labelledby={`${noteId}-h`}>
      <h3 id={`${noteId}-h`} className="local-guide-heading">
        {copy.heading}
      </h3>
      <p className="local-guide-note">{copy.note}</p>
      <div className="anam-assist" data-assist={granted ? 'on' : 'off'}>
        <div className="anam-assist-row">
          <label className="anam-assist-switch">
            <input
              type="checkbox"
              role="switch"
              checked={granted}
              aria-describedby={noteId}
              onChange={(event) => {
                if (event.target.checked) assist.auth.grant();
                else assist.auth.revoke('user');
              }}
            />
            <span>{copy.allowLabel}</span>
          </label>
          {granted ? <span className="anam-assist-badge">{t.live.assistOnBadge}</span> : null}
        </div>
        <p id={noteId} className="anam-assist-note">
          {granted ? copy.allowOnNote : copy.allowOffNote}
        </p>
      </div>
      <PointingNotice pointing={pointing} />
      <TourPanel
        tour={tour}
        state={state}
        readAloud
        canStart={granted}
        startLabel={copy.showAround}
        onBlockedStart={() => setMessage(copy.allowFirst)}
      />
      <div className="local-guide-actions">
        <button type="button" className="button-secondary" onClick={() => void open('legal_support', false)}>
          {copy.legalHelp}
        </button>
      </div>
      <form className="local-guide-form" onSubmit={submit}>
        <label htmlFor={askId}>{copy.askLabel}</label>
        <div className="local-guide-ask">
          <input
            id={askId}
            type="text"
            value={text}
            maxLength={MAX_ASK}
            placeholder={copy.askPlaceholder}
            autoComplete="off"
            onChange={(event) => setText(event.target.value)}
          />
          <button type="submit">{copy.ask}</button>
        </div>
      </form>
      {pending === null ? null : (
        <div className="local-guide-confirm" role="group" aria-label={copy.confirmHeading}>
          <p>{format(copy.confirmOpen, { label: labelOf(pending) })}</p>
          <button type="button" onClick={() => void open(pending, true)}>
            {copy.confirm}
          </button>
          <button
            type="button"
            className="button-secondary"
            onClick={() => {
              setPending(null);
              setMessage(copy.declined);
            }}
          >
            {copy.cancel}
          </button>
        </div>
      )}
      <p className="local-guide-status" role="status" aria-live="polite" aria-label={copy.status}>
        {message}
      </p>
    </section>
  );
}
