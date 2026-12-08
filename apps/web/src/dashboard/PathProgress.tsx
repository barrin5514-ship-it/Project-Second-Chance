import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { useI18n } from '../i18n/useI18n';
import {
  AccountChanged,
  readProgress,
  setStepState,
  SignedOut,
  STEP_IDS,
  type Progress,
  type StepId,
  type StepState,
} from '../saveResume/saveResumeClient';
import { subscribePlanRecorded } from '../saveResume/currentPlan';
import { subscribeSessionChange } from '../session/sessionSignal';
import type { DashboardView } from './DashboardApp';

export interface PathProgressProps {
  hrefFor(view: DashboardView): string;
  go(view: DashboardView): (event: MouseEvent<HTMLAnchorElement>) => void;
}

const VIEWS: readonly DashboardView[] = ['home', 'review', 'action-plan', 'court-records', 'legal-support'];

const COPY = {
  en: {
    states: { 'not-started': 'Not started', 'in-progress': 'In progress', completed: 'Done' },
    fromActivity: 'Done from your activity',
    markDone: 'Mark done',
    markNotDone: 'Undo',
    markDoneNamed: (step: string) => `Mark done: ${step}`,
    markNotDoneNamed: (step: string) => `Undo: ${step}`,
    signedOut: 'Your steps are not being tracked.',
    signIn: 'Sign in to track them',
    unavailable: 'Progress is unavailable right now.',
    failed: 'That change could not be saved. Try again.',
  },
  es: {
    states: { 'not-started': 'Sin empezar', 'in-progress': 'En curso', completed: 'Terminado' },
    fromActivity: 'Terminado según su actividad',
    markDone: 'Marcar terminado',
    markNotDone: 'Deshacer',
    markDoneNamed: (step: string) => `Marcar terminado: ${step}`,
    markNotDoneNamed: (step: string) => `Deshacer: ${step}`,
    signedOut: 'No se está dando seguimiento a sus pasos.',
    signIn: 'Inicie sesión para hacerlo',
    unavailable: 'El progreso no está disponible en este momento.',
    failed: 'No se pudo guardar ese cambio. Inténtelo de nuevo.',
  },
} as const;

type Status = 'checking' | 'ready' | 'signed-out' | 'unavailable';

/** The five-step path. A step is "done" because the user said so or the app saw it done; their answer wins. */
export default function PathProgress({ hrefFor, go }: PathProgressProps): JSX.Element {
  const { lang, t } = useI18n();
  const copy = COPY[lang];
  const [status, setStatus] = useState<Status>('checking');
  const [progress, setProgress] = useState<Progress | null>(null);
  const [failed, setFailed] = useState(false);
  const sessionRef = useRef('');
  const generation = useRef(0);
  const writing = useRef(false);
  // Counts the start and end of each change: a read that spans either is out of date.
  const changes = useRef(0);

  const load = useCallback(async () => {
    const current = generation.current;
    const before = changes.current;
    try {
      const found = await readProgress();
      if (current !== generation.current || before !== changes.current) return;
      sessionRef.current = found.sessionRef;
      setProgress(found.progress);
      setStatus('ready');
    } catch (error) {
      if (current !== generation.current) return;
      setProgress(null);
      setStatus(error instanceof SignedOut ? 'signed-out' : 'unavailable');
    }
  }, []);

  useEffect(() => subscribePlanRecorded(() => void load()), [load]);

  const reload = useCallback(() => {
    generation.current += 1;
    writing.current = false;
    setProgress(null);
    setFailed(false);
    setStatus('checking');
    void load();
  }, [load]);

  useEffect(() => {
    void load();
    const unsubscribe = subscribeSessionChange(reload);
    const recheck = () => void load();
    window.addEventListener('focus', recheck);
    window.addEventListener('pageshow', recheck);
    return () => {
      unsubscribe();
      window.removeEventListener('focus', recheck);
      window.removeEventListener('pageshow', recheck);
      generation.current += 1;
    };
  }, [load, reload]);

  const change = async (id: StepId, state: StepState) => {
    if (writing.current) return;
    writing.current = true;
    changes.current += 1;
    const current = generation.current;
    setFailed(false);
    try {
      const next = await setStepState(id, state, sessionRef.current);
      if (current === generation.current) setProgress(next);
    } catch (error) {
      if (current !== generation.current) return;
      if (error instanceof AccountChanged) return reload();
      if (error instanceof SignedOut) {
        setProgress(null);
        setStatus('signed-out');
      } else {
        setFailed(true);
      }
    }
    changes.current += 1;
    writing.current = false;
  };

  const next = progress === null ? 0 : STEP_IDS.findIndex((id) => progress.states[id] !== 'completed');

  return (
    <nav className="dash-path" aria-label={t.dashboardHome.pathLabel}>
      <ol>
        {t.dashboardHome.path.map((label, index) => {
          const id = STEP_IDS[index]!;
          const view = VIEWS[index]!;
          const state = progress?.states[id];
          return (
            <li key={label} aria-current={index === next ? 'step' : undefined} data-state={state}>
              <a href={hrefFor(view)} onClick={go(view)}>
                <span className="dash-path-number" aria-hidden="true">
                  {state === 'completed' ? '✓' : index + 1}
                </span>
                {label}
              </a>
              {state === undefined ? null : (
                <>
                  <span className="dash-path-state">
                    {progress?.fromActivity.has(id) ? copy.fromActivity : copy.states[state]}
                  </span>
                  <button
                    type="button"
                    className="dash-path-toggle"
                    aria-label={state === 'completed' ? copy.markNotDoneNamed(label) : copy.markDoneNamed(label)}
                    onClick={() => void change(id, state === 'completed' ? 'not-started' : 'completed')}
                  >
                    {state === 'completed' ? copy.markNotDone : copy.markDone}
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ol>
      {status === 'signed-out' ? (
        <p className="dash-path-note">
          {copy.signedOut} <a href="/account">{copy.signIn}</a>
        </p>
      ) : null}
      {status === 'unavailable' ? <p className="dash-path-note">{copy.unavailable}</p> : null}
      {failed ? (
        <p className="dash-path-note" role="alert">
          {copy.failed}
        </p>
      ) : null}
    </nav>
  );
}
