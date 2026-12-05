import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { FIELD_LABELS } from './DocumentReview';
import VoiceAnswerButton from '../voice/VoiceAnswerButton';
import type { ManualEntryClient } from './extractionClient';
import {
  MAX_MANUAL_PAGE,
  MAX_MANUAL_VALUE_CHARS,
  type FieldKey,
  type ManualAssertionView,
  type ManualMutationResult,
} from './extractionTypes';

export interface ManualEntryProps {
  client: ManualEntryClient;
  caseId: string;
  documentId: string;
}

export const MANUAL_PROVENANCE_LABEL = 'Provided by you — not independently verified';

const FAILURE_COPY: Record<Extract<ManualMutationResult, { ok: false }>['reason'], string> = {
  conflict: 'This detail was changed somewhere else, so your change was not saved. Please reload the page and try again.',
  deleted: 'This detail or document is no longer available. Nothing was changed.',
  invalid: 'That could not be saved. Check the page number and the text, then try again.',
  limit: 'You have reached the most details that can be saved for this document.',
  unavailable: 'That could not be saved right now. Nothing was changed.',
};

const FIELD_KEYS = Object.keys(FIELD_LABELS) as FieldKey[];

/**
 * Details the user types in themselves (F-09, CP-P9). They are stored as the
 * user's own statements, never as something read from the document. New
 * details stay unconfirmed, and are not used anywhere, until the user
 * confirms them; only confirmed details are listed as in use.
 */
export default function ManualEntry({ client, caseId, documentId }: ManualEntryProps): JSX.Element {
  const headingId = useId();
  const fieldId = useId();
  const pageId = useId();
  const valueId = useId();
  const [field, setField] = useState<FieldKey>(FIELD_KEYS[0]!);
  const [page, setPage] = useState('');
  const [value, setValue] = useState('');
  const [pending, setPending] = useState<ManualAssertionView[]>([]);
  const [confirmed, setConfirmed] = useState<ManualAssertionView[]>([]);
  const [listFailed, setListFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPage, setEditPage] = useState('');
  const [editValue, setEditValue] = useState('');
  const [guided, setGuided] = useState(false);
  const [guidedStep, setGuidedStep] = useState(0);
  const [speechSupported, setSpeechSupported] = useState(false);
  const guidedHeadingId = useId();
  const guidedHeadingRef = useRef<HTMLHeadingElement | null>(null);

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
    if (guided) guidedHeadingRef.current?.focus();
  }, [guided, guidedStep]);

  useEffect(() => {
    let current = true;
    client.list(caseId, documentId).then(
      (result) => {
        if (!current) return;
        if (result.ok) setConfirmed(result.assertions.filter((a) => a.confirmationState === 'confirmed'));
        else setListFailed(true);
      },
      () => current && setListFailed(true),
    );
    return () => {
      current = false;
    };
  }, [client, caseId, documentId]);

  const startGuided = () => {
    setError(null);
    setGuidedStep(0);
    setGuided(true);
  };

  const cancelGuided = () => {
    setGuided(false);
    setGuidedStep(0);
    setError(null);
  };

  const readGuidedQuestion = () => {
    if (!speechSupported) return;
    const text =
      guidedStep === 0
        ? 'Which detail do you want to add? Choose one.'
        : guidedStep === 1
          ? `Which page is it on? Enter a page number from 1 to ${MAX_MANUAL_PAGE}.`
          : guidedStep === 2
            ? 'What exactly does the document say? Type only what you see.'
            : `Review before saving. Detail: ${FIELD_LABELS[field]}. Page: ${page}. What the document says: ${value}.`;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.94;
    window.speechSynthesis.speak(utterance);
  };

  const checkGuidedValues = (): { pageNumber: number; text: string } | null => {
    const pageNumber = Number(page);
    if (!/^\d{1,2}$/.test(page.trim()) || pageNumber < 1 || pageNumber > MAX_MANUAL_PAGE) {
      setError(`Enter a page number from 1 to ${MAX_MANUAL_PAGE}.`);
      return null;
    }
    const text = value.trim();
    if (text.length === 0) {
      setError('Type what the document says.');
      return null;
    }
    return { pageNumber, text };
  };

  const nextGuided = () => {
    setError(null);
    if (guidedStep === 1) {
      const pageNumber = Number(page);
      if (!/^\d{1,2}$/.test(page.trim()) || pageNumber < 1 || pageNumber > MAX_MANUAL_PAGE) {
        setError(`Enter a page number from 1 to ${MAX_MANUAL_PAGE}.`);
        return;
      }
    }
    if (guidedStep === 2 && value.trim().length === 0) {
      setError('Type what the document says.');
      return;
    }
    setGuidedStep((step) => Math.min(3, step + 1));
  };

  const saveGuided = () => {
    const checked = checkGuidedValues();
    if (checked === null) return;
    void run(
      () => client.create(caseId, documentId, { fieldId: field, page: checked.pageNumber, value: checked.text }),
      (result) => {
        if (result.assertion !== null) setPending((list) => [...list, result.assertion!]);
        setGuided(false);
        setGuidedStep(0);
        setPage('');
        setValue('');
      },
    );
  };

  const run = async (action: () => Promise<ManualMutationResult>, onDone: (result: ManualMutationResult & { ok: true }) => void) => {
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      if (result.ok) onDone(result);
      else setError(FAILURE_COPY[result.reason]);
    } catch {
      setError(FAILURE_COPY.unavailable);
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const pageNumber = Number(page);
    if (!/^\d{1,2}$/.test(page.trim()) || pageNumber < 1 || pageNumber > MAX_MANUAL_PAGE) {
      setError(`Enter a page number from 1 to ${MAX_MANUAL_PAGE}.`);
      return;
    }
    const text = value.trim();
    if (text.length === 0) {
      setError('Type what the document says.');
      return;
    }
    void run(
      () => client.create(caseId, documentId, { fieldId: field, page: pageNumber, value: text }),
      (result) => {
        if (result.assertion !== null) setPending((list) => [...list, result.assertion!]);
        setValue('');
      },
    );
  };

  const confirm = (assertion: ManualAssertionView) =>
    run(
      () => client.update(caseId, documentId, assertion.id, { action: 'confirm', expectedDataVersion: assertion.dataVersion }),
      (result) => {
        setPending((list) => list.filter((a) => a.id !== assertion.id));
        if (result.assertion?.confirmationState === 'confirmed') setConfirmed((list) => [...list, result.assertion!]);
      },
    );

  const discard = (assertion: ManualAssertionView) =>
    run(
      () => client.update(caseId, documentId, assertion.id, { action: 'delete', expectedDataVersion: assertion.dataVersion }),
      () => setPending((list) => list.filter((a) => a.id !== assertion.id)),
    );

  const revoke = (assertion: ManualAssertionView) =>
    run(
      () => client.update(caseId, documentId, assertion.id, { action: 'revoke', expectedDataVersion: assertion.dataVersion }),
      () => setConfirmed((list) => list.filter((a) => a.id !== assertion.id)),
    );

  const startEdit = (assertion: ManualAssertionView) => {
    setEditingId(assertion.id);
    setEditPage(String(assertion.page));
    setEditValue(assertion.value);
    setError(null);
  };

  const submitEdit = (event: FormEvent) => {
    event.preventDefault();
    const assertion = pending.find((item) => item.id === editingId);
    if (assertion === undefined) return;
    const pageNumber = Number(editPage);
    if (!/^\d{1,2}$/.test(editPage.trim()) || pageNumber < 1 || pageNumber > MAX_MANUAL_PAGE) {
      setError(`Enter a page number from 1 to ${MAX_MANUAL_PAGE}.`);
      return;
    }
    const text = editValue.trim();
    if (text.length === 0) {
      setError('Type what the document says.');
      return;
    }
    void run(
      () =>
        client.update(caseId, documentId, assertion.id, {
          action: 'edit',
          expectedDataVersion: assertion.dataVersion,
          page: pageNumber,
          value: text,
        }),
      (result) => {
        if (result.assertion !== null) {
          setPending((list) => list.map((item) => (item.id === assertion.id ? result.assertion! : item)));
        }
        setEditingId(null);
        setEditPage('');
        setEditValue('');
      },
    );
  };

  const describe = (assertion: ManualAssertionView) =>
    `${FIELD_LABELS[assertion.fieldId]}: ${assertion.value} (page ${assertion.page})`;

  return (
    <section className="review-notice manual-entry" aria-labelledby={headingId}>
      <h3 id={headingId}>Type the details yourself</h3>
      <p>
        What you type is saved as your own statement. It is not checked against the document, and it is not used
        anywhere until you confirm it.
      </p>

      {!guided ? (
        <div className="manual-entry-start">
          <button type="button" className="button-quiet" onClick={startGuided}>
            Guide me through one detail
          </button>
        </div>
      ) : (
        <section className="manual-entry-guided" aria-labelledby={guidedHeadingId}>
          <h3 id={guidedHeadingId} ref={guidedHeadingRef} tabIndex={-1}>
            {guidedStep === 3 ? 'Guided entry: review before saving' : `Guided entry: step ${guidedStep + 1} of 4`}
          </h3>
          <div className="manual-entry-guided-read">
            <button type="button" className="button-quiet" onClick={readGuidedQuestion} disabled={!speechSupported}>
              Read this question aloud
            </button>
          </div>
          {guidedStep === 0 ? (
            <>
              <p>Which detail do you want to add? Choose one.</p>
              <label htmlFor={fieldId}>Detail</label>
              <select id={fieldId} value={field} onChange={(event) => setField(event.target.value as FieldKey)}>
                {FIELD_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {FIELD_LABELS[key]}
                  </option>
                ))}
              </select>
            </>
          ) : null}
          {guidedStep === 1 ? (
            <>
              <p>Which page is it on? Enter a page number from 1 to {MAX_MANUAL_PAGE}.</p>
              <label htmlFor={pageId}>Page it is on (1–{MAX_MANUAL_PAGE})</label>
              <input
                id={pageId}
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_MANUAL_PAGE}
                step={1}
                value={page}
                onChange={(event) => setPage(event.target.value)}
              />
            </>
          ) : null}
          {guidedStep === 2 ? (
            <>
              <p>What exactly does the document say? Type only what you see.</p>
              <label htmlFor={valueId}>What the document says</label>
              <textarea
                id={valueId}
                maxLength={MAX_MANUAL_VALUE_CHARS}
                rows={2}
                value={value}
                onChange={(event) => setValue(event.target.value)}
              />
              <VoiceAnswerButton
                label={FIELD_LABELS[field]}
                onText={(text) => setValue(text.slice(0, MAX_MANUAL_VALUE_CHARS))}
                disabled={busy}
              />
            </>
          ) : null}
          {guidedStep === 3 ? (
            <>
              <p>Read this back. If it is right, save it as unconfirmed; you will confirm it separately below.</p>
              <dl className="manual-entry-review">
                <dt>Detail</dt>
                <dd>{FIELD_LABELS[field]}</dd>
                <dt>Page</dt>
                <dd>{page}</dd>
                <dt>What the document says</dt>
                <dd>{value}</dd>
              </dl>
            </>
          ) : null}
          <div className="field-actions">
            {guidedStep > 0 ? (
              <button
                type="button"
                className="button-quiet"
                disabled={busy}
                onClick={() => {
                  setError(null);
                  setGuidedStep((step) => Math.max(0, step - 1));
                }}
              >
                Previous question
              </button>
            ) : null}
            {guidedStep < 3 ? (
              <button type="button" disabled={busy} onClick={nextGuided}>
                Next question
              </button>
            ) : (
              <button type="button" disabled={busy} onClick={saveGuided}>
                Save as unconfirmed
              </button>
            )}
            <button type="button" className="button-quiet" disabled={busy} onClick={cancelGuided}>
              Cancel guided entry
            </button>
          </div>
        </section>
      )}

      {!guided ? (
      <form className="manual-entry-form" aria-label="Add a detail yourself" onSubmit={submit} noValidate>
        <label htmlFor={fieldId}>Detail</label>
        <select id={fieldId} value={field} onChange={(event) => setField(event.target.value as FieldKey)}>
          {FIELD_KEYS.map((key) => (
            <option key={key} value={key}>
              {FIELD_LABELS[key]}
            </option>
          ))}
        </select>
        <label htmlFor={pageId}>Page it is on (1–{MAX_MANUAL_PAGE})</label>
        <input
          id={pageId}
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_MANUAL_PAGE}
          step={1}
          value={page}
          onChange={(event) => setPage(event.target.value)}
        />
        <label htmlFor={valueId}>What the document says</label>
        <textarea
          id={valueId}
          maxLength={MAX_MANUAL_VALUE_CHARS}
          rows={2}
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <div className="field-actions">
          <button type="submit" disabled={busy}>
            Save as unconfirmed
          </button>
        </div>
      </form>
      ) : null}

      {error !== null ? (
        <p role="alert" className="review-alert">
          {error}
        </p>
      ) : null}

      {pending.length > 0 ? (
        <ul className="manual-entry-list" aria-label="Waiting for you to confirm">
          {pending.map((assertion) => (
            <li key={assertion.id}>
              {editingId === assertion.id ? (
                <form aria-label={`Edit ${FIELD_LABELS[assertion.fieldId]}`} onSubmit={submitEdit} noValidate>
                  <p>{FIELD_LABELS[assertion.fieldId]}</p>
                  <label>
                    Page it is on (1–{MAX_MANUAL_PAGE})
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={MAX_MANUAL_PAGE}
                      step={1}
                      value={editPage}
                      onChange={(event) => setEditPage(event.target.value)}
                    />
                  </label>
                  <label>
                    What the document says
                    <textarea
                      maxLength={MAX_MANUAL_VALUE_CHARS}
                      rows={2}
                      value={editValue}
                      onChange={(event) => setEditValue(event.target.value)}
                    />
                  </label>
                  <div className="field-actions">
                    <button type="submit" disabled={busy}>
                      Save changes
                    </button>
                    <button
                      type="button"
                      className="button-quiet"
                      disabled={busy}
                      onClick={() => {
                        setEditingId(null);
                        setEditPage('');
                        setEditValue('');
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <span>{describe(assertion)}</span>{' '}
                  <span className="manual-badge">Not confirmed — not used anywhere yet</span>
                  <div className="field-actions">
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Confirm ${FIELD_LABELS[assertion.fieldId]}`}
                      onClick={() => void confirm(assertion)}
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      className="button-secondary"
                      disabled={busy}
                      aria-label={`Edit ${FIELD_LABELS[assertion.fieldId]}`}
                      onClick={() => startEdit(assertion)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="button-quiet"
                      disabled={busy}
                      aria-label={`Discard ${FIELD_LABELS[assertion.fieldId]}`}
                      onClick={() => void discard(assertion)}
                    >
                      Discard
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : null}

      {listFailed ? (
        <p role="status" className="review-status">
          The details you typed cannot be shown right now. Nothing was changed.
        </p>
      ) : confirmed.length > 0 ? (
        <ul className="manual-entry-list" aria-label="Details you provided">
          {confirmed.map((assertion) => (
            <li key={assertion.id}>
              <span>{describe(assertion)}</span> <span className="manual-badge">{MANUAL_PROVENANCE_LABEL}</span>
              <div className="field-actions">
                <button
                  type="button"
                  className="button-secondary"
                  disabled={busy}
                  aria-label={`Stop using ${FIELD_LABELS[assertion.fieldId]}`}
                  onClick={() => void revoke(assertion)}
                >
                  Stop using this
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="review-status">No details you typed are in use.</p>
      )}
    </section>
  );
}
