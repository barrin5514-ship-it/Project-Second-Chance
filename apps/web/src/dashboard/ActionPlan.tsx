import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent } from 'react';
import {
  createSyntheticScenarioClient,
  SYNTHETIC_CASE_ID,
  SYNTHETIC_DOCUMENT_ID,
  type ExtractionReviewClient,
} from './extractionClient';
import type { ExtractionLoad } from './extractionTypes';
import { buildActionPlan, type PlanLink } from './planSteps';
import type { Language } from '../i18n/languages';
import { useI18n } from '../i18n/useI18n';
import type { DemoDocumentKind } from './demoDocuments';
import { usePlanTicks, type TickStorage } from '../saveResume/usePlanTicks';
import { courtFollowUp, setCourtFollowUp, subscribeCourtFollowUp } from '../saveResume/courtFollowUp';

export interface ActionPlanProps {
  client: ExtractionReviewClient;
  hrefFor: (to: PlanLink) => string;
  onNavigate: (to: PlanLink, event: MouseEvent<HTMLAnchorElement>) => void;
  /** Live dashboard selection; synthetic preview defaults keep the sample ids. */
  caseId?: string;
  documentId?: string;
  /** Decides which outside steps apply. The sample is an employment notice. */
  kind?: DemoDocumentKind;
}

type PlanPreview = 'sample' | 'no-readable-text';

const PLAN_PREVIEWS: readonly PlanPreview[] = ['sample', 'no-readable-text'];

const en = {
  previews: { sample: 'Sample notice', 'no-readable-text': 'No readable text' } as Record<PlanPreview, string>,
  previewLegend: 'Your Action Plan',
  fromActivity: 'Done from what you did in this app.',
  previewGroup: 'Your Action Plan',
  boundary:
    'These are possible steps, not legal advice. Myra does not decide eligibility or work out deadlines, and nothing is sent or filed.',
  loading: 'Loading…',
  progress: (done: number, total: number): string => `${done} of ${total} steps marked done`,
  notes: {
    screen: 'Ticks stay on this screen only and are not saved.',
    checking: 'Checking your saved ticks…',
    account: 'Ticks are saved to your account.',
    'signed-out': 'Sign in to keep your ticks. For now they stay on this screen only.',
    unavailable: 'Your saved ticks are not available. Ticks stay on this screen only and are not saved.',
  } as Record<TickStorage, string>,
  saving: 'Saving your ticks…',
  notSaved: 'A change could not be saved. It is shown here but may not be there next time.',
  listLabel: 'Your action plan',
  fromReview: 'From your review',
  general: 'General step',
  pending: 'Pending owner decision',
  markDoneFor: (title: string): string => `Mark as done: ${title}`,
  markDone: 'Mark as done',
  courtHeading: 'From your court search',
  courtNote: (court: string, caseNumber: string): string =>
    `Sample record: ${court}, case number ${caseNumber}. It does not show that a real case exists or that it is yours. Before relying on anything about a case, confirm it with the court.`,
  courtRemove: 'Remove from plan',
};

const COPY: Record<Language, typeof en> = {
  en,
  es: {
    previews: { sample: 'Aviso de ejemplo', 'no-readable-text': 'Sin texto legible' },
    previewLegend: 'Su plan de acción',
    fromActivity: 'Hecho según lo que usted hizo en esta aplicación.',
    previewGroup: 'Su plan de acción',
    boundary:
      'Estos son pasos posibles, no asesoría legal. Myra no decide si usted califica ni calcula plazos, y no se envía ni se presenta nada.',
    loading: 'Cargando…',
    progress: (done, total) => `${done} de ${total} pasos marcados como hechos`,
    notes: {
      screen: 'Las marcas se quedan solo en esta pantalla y no se guardan.',
      checking: 'Buscando sus marcas guardadas…',
      account: 'Las marcas se guardan en su cuenta.',
      'signed-out': 'Inicie sesión para conservar sus marcas. Por ahora se quedan solo en esta pantalla.',
      unavailable: 'Sus marcas guardadas no están disponibles. Las marcas se quedan solo en esta pantalla y no se guardan.',
    },
    saving: 'Guardando sus marcas…',
    notSaved: 'No se pudo guardar un cambio. Se muestra aquí, pero puede que no esté la próxima vez.',
    listLabel: 'Su plan de acción',
    fromReview: 'De su revisión',
    general: 'Paso general',
    pending: 'Pendiente de decisión del propietario',
    markDoneFor: (title) => `Marcar como hecho: ${title}`,
    markDone: 'Marcar como hecho',
    courtHeading: 'De su búsqueda judicial',
    courtNote: (court, caseNumber) =>
      `Registro de ejemplo: ${court}, número de caso ${caseNumber}. No demuestra que exista un caso real ni que sea suyo. Antes de confiar en algo sobre un caso, confírmelo con el tribunal.`,
    courtRemove: 'Quitar del plan',
  },
};

/**
 * Personalized action plan for the fictional case. Steps come from the review.
 * A signed-in person's ticks are saved to their account (ids only); the other
 * preview state and signed-out use keep them on the screen. No step is a legal
 * finding, deadline or decision.
 */
export default function ActionPlan({
  client,
  hrefFor,
  onNavigate,
  caseId = SYNTHETIC_CASE_ID,
  documentId = SYNTHETIC_DOCUMENT_ID,
  kind = 'employment-notice',
}: ActionPlanProps): JSX.Element {
  const synthetic = client.mode === 'ui-only-synthetic';
  const [preview, setPreview] = useState<PlanPreview>('sample');
  const active = useMemo(
    () => (!synthetic || preview === 'sample' ? client : createSyntheticScenarioClient(preview)),
    [client, synthetic, preview],
  );
  const [load, setLoad] = useState<ExtractionLoad>({ kind: 'loading' });
  const subject = documentId === SYNTHETIC_DOCUMENT_ID ? 'sample' : documentId;
  const ticks = usePlanTicks(synthetic && preview !== 'sample' ? null : subject);
  const done = ticks.done;
  // "Saved" is only said when nothing is waiting and nothing was refused.
  const tickNote = (): string => {
    if (ticks.unsaved.size > 0) return copy.notSaved;
    return ticks.pending > 0 ? copy.saving : copy.notes[ticks.storage];
  };
  const previewName = useId();
  const { lang } = useI18n();
  const copy = COPY[lang];
  const fromCourt = useSyncExternalStore(subscribeCourtFollowUp, courtFollowUp);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    let current = true;
    setLoad({ kind: 'loading' });
    active.loadLatest(caseId, documentId).then(
      (result) => current && setLoad(result),
      () => current && setLoad({ kind: 'unavailable' }),
    );
    return () => {
      current = false;
    };
  }, [active, caseId, documentId]);

  const steps = useMemo(() => buildActionPlan(load, lang, kind), [load, lang, kind]);
  const tickable = steps.filter((s) => s.status === 'to-do');
  const doneCount = tickable.filter((s) => done.has(s.id)).length;

  return (
    <>
      {synthetic ? (
        <fieldset className="preview-states">
          <legend>{copy.previewLegend}</legend>
          <div role="radiogroup" aria-label={copy.previewGroup} className="preview-state-options">
            {PLAN_PREVIEWS.map((option) => (
              <label key={option}>
                <input
                  type="radio"
                  name={previewName}
                  value={option}
                  checked={preview === option}
                  onChange={() => setPreview(option)}
                />
                {copy.previews[option]}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      <p className="plan-boundary">{copy.boundary}</p>

      {load.kind === 'loading' ? (
        <p role="status">{copy.loading}</p>
      ) : (
        <>
          <p className="plan-progress">
            <span role="status">{copy.progress(doneCount, tickable.length)}</span>
            <span className="plan-progress-note">{tickNote()}</span>
          </p>
          {fromCourt !== null ? (
            <section className="plan-step plan-court" aria-labelledby={`${previewName}-court`}>
              <h2 id={`${previewName}-court`} className="plan-step-title">
                {copy.courtHeading}
              </h2>
              <p className="plan-step-detail">{copy.courtNote(fromCourt.court, fromCourt.caseNumber)}</p>
              <button
                type="button"
                className="button-quiet"
                onClick={() => {
                  setCourtFollowUp(null);
                  // The button goes away with the note, so focus moves to the plan.
                  list.current?.focus();
                }}
              >
                {copy.courtRemove}
              </button>
            </section>
          ) : null}
          <ol ref={list} tabIndex={-1} className="plan-steps" aria-label={copy.listLabel} data-myra-control="plan.step-list">
            {steps.map((step) => (
              <li
                key={step.id}
                className={`plan-step${step.status === 'pending-owner-decision' ? ' is-pending' : ''}${done.has(step.id) ? ' is-done' : ''}`}
              >
                <div className="plan-step-head">
                  <h2 className="plan-step-title">{step.title}</h2>
                  <span className={`plan-origin plan-origin-${step.origin}`}>
                    {step.origin === 'your-review' ? copy.fromReview : copy.general}
                  </span>
                </div>
                {step.status === 'pending-owner-decision' ? (
                  <p>
                    <span className="pending-badge">{copy.pending}</span>
                  </p>
                ) : null}
                <p className="plan-step-detail">{step.detail}</p>
                {step.link !== undefined ? (
                  <p>
                    <a href={hrefFor(step.link)} onClick={(event) => onNavigate(step.link!, event)}>
                      {step.linkLabel}
                    </a>
                  </p>
                ) : null}
                {ticks.fromActivity.has(step.id) ? <p className="plan-from-activity">{copy.fromActivity}</p> : null}
                {step.status === 'to-do' ? (
                  <label className="plan-done">
                    <input
                      type="checkbox"
                      checked={done.has(step.id)}
                      onChange={() => ticks.toggle(step.id)}
                      aria-label={copy.markDoneFor(step.title)}
                    />
                    {copy.markDone}
                  </label>
                ) : null}
              </li>
            ))}
          </ol>
        </>
      )}
    </>
  );
}
