import { useEffect, useId, useMemo, useRef, useState, type MouseEvent } from 'react';
import {
  createSyntheticScenarioClient,
  SYNTHETIC_CASE_ID,
  SYNTHETIC_DOCUMENT_ID,
  type ExtractionReviewClient,
} from './extractionClient';
import type { ExtractionLoad } from './extractionTypes';
import { buildActionPlan, type PlanLink } from './planSteps';

export interface ActionPlanProps {
  client: ExtractionReviewClient;
  hrefFor: (to: PlanLink) => string;
  onNavigate: (to: PlanLink, event: MouseEvent<HTMLAnchorElement>) => void;
  /** Live dashboard selection; synthetic preview defaults keep the sample ids. */
  caseId?: string;
  documentId?: string;
}

type PlanPreview = 'sample' | 'no-readable-text';

const PLAN_PREVIEWS: readonly { preview: PlanPreview; label: string }[] = [
  { preview: 'sample', label: 'Sample notice' },
  { preview: 'no-readable-text', label: 'No readable text' },
];

/**
 * Personalized action plan for the fictional case. UI-only: steps come from
 * the in-page review, ticks live in this component's state and are never
 * saved, and no step is a legal finding, deadline or decision.
 */
export default function ActionPlan({
  client,
  hrefFor,
  onNavigate,
  caseId = SYNTHETIC_CASE_ID,
  documentId = SYNTHETIC_DOCUMENT_ID,
}: ActionPlanProps): JSX.Element {
  const synthetic = client.mode === 'ui-only-synthetic';
  const [preview, setPreview] = useState<PlanPreview>('sample');
  const active = useMemo(
    () => (!synthetic || preview === 'sample' ? client : createSyntheticScenarioClient(preview)),
    [client, synthetic, preview],
  );
  const [load, setLoad] = useState<ExtractionLoad>({ kind: 'loading' });
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const [speechSupported, setSpeechSupported] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const previewName = useId();

  useEffect(() => {
    setSpeechSupported(
      typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        typeof SpeechSynthesisUtterance === 'function',
    );
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, []);

  useEffect(() => {
    let current = true;
    setLoad({ kind: 'loading' });
    setDone(new Set());
    active.loadLatest(caseId, documentId).then(
      (result) => current && setLoad(result),
      () => current && setLoad({ kind: 'unavailable' }),
    );
    return () => {
      current = false;
    };
  }, [active, caseId, documentId]);

  const steps = useMemo(() => buildActionPlan(load), [load]);
  const tickable = steps.filter((s) => s.status === 'to-do');
  const doneCount = tickable.filter((s) => done.has(s.id)).length;

  const toggle = (id: string) =>
    setDone((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const stopReading = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    utteranceRef.current = null;
    setSpeaking(false);
  };

  const readPlan = () => {
    if (!speechSupported || steps.length === 0) return;
    window.speechSynthesis.cancel();
    const text = `Your action plan. ${steps
      .map((step) => `${step.title}. ${step.detail}`)
      .join(' ')} These are possible steps, not legal advice. Myra does not decide eligibility or work out deadlines, and nothing is sent or filed.`;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.94;
    utterance.onend = () => {
      utteranceRef.current = null;
      setSpeaking(false);
    };
    utteranceRef.current = utterance;
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  return (
    <>
      {synthetic ? (
        <fieldset className="preview-states">
          <legend>Fictional preview state (UI-only)</legend>
          <div role="radiogroup" aria-label="Fictional preview state" className="preview-state-options">
            {PLAN_PREVIEWS.map((option) => (
              <label key={option.preview}>
                <input
                  type="radio"
                  name={previewName}
                  value={option.preview}
                  checked={preview === option.preview}
                  onChange={() => setPreview(option.preview)}
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      <p className="plan-boundary">
        These are possible steps, not legal advice. Myra does not decide eligibility or work out deadlines, and nothing
        is sent or filed.
      </p>

      <div className="review-read-controls plan-read-controls">
        <button type="button" onClick={readPlan} disabled={!speechSupported || load.kind === 'loading'}>
          Read this action plan aloud
        </button>
        {speaking ? (
          <button type="button" className="button-quiet" onClick={stopReading}>
            Stop reading
          </button>
        ) : null}
      </div>

      {load.kind === 'loading' ? (
        <p role="status">Loading…</p>
      ) : (
        <>
          <p className="plan-progress">
            <span role="status">{`${doneCount} of ${tickable.length} steps marked done`}</span>
            <span className="plan-progress-note">Ticks stay on this screen only and are not saved.</span>
          </p>
          <ol className="plan-steps" aria-label="Your action plan">
            {steps.map((step) => (
              <li
                key={step.id}
                className={`plan-step${step.status === 'pending-owner-decision' ? ' is-pending' : ''}${done.has(step.id) ? ' is-done' : ''}`}
              >
                <div className="plan-step-head">
                  <h2 className="plan-step-title">{step.title}</h2>
                  <span className={`plan-origin plan-origin-${step.origin}`}>
                    {step.origin === 'your-review' ? 'From your review' : 'General step'}
                  </span>
                </div>
                {step.status === 'pending-owner-decision' ? (
                  <p>
                    <span className="pending-badge">Pending owner decision</span>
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
                {step.status === 'to-do' ? (
                  <label className="plan-done">
                    <input
                      type="checkbox"
                      checked={done.has(step.id)}
                      onChange={() => toggle(step.id)}
                      aria-label={`Mark done: ${step.title}`}
                    />
                    Mark as done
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
