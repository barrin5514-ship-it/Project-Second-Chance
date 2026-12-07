import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { FIELD_LABELS } from './DocumentReview';
import { JOURNEY_COPY } from './journeyCopy';
import type { Language } from '../i18n/languages';
import { useI18n } from '../i18n/useI18n';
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

const en = {
  failures: {
    conflict: 'This detail was changed somewhere else, so your change was not saved. Please reload the page and try again.',
    deleted: 'This detail or document is no longer available. Nothing was changed.',
    invalid: 'That could not be saved. Check the page number and the text, then try again.',
    limit: 'You have reached the most details that can be saved for this document.',
    unavailable: 'That could not be saved right now. Nothing was changed.',
  } as Record<Extract<ManualMutationResult, { ok: false }>['reason'], string>,
  pageRange: `Enter a page number from 1 to ${MAX_MANUAL_PAGE}.`,
  typeValue: 'Type what the document says.',
  title: 'Type the details yourself',
  intro:
    'What you type is saved as your own statement. It is not checked against the document, and it is not used anywhere until you confirm it.',
  guideMe: 'Guide me through one detail',
  guidedReview: 'Guided entry: review before saving',
  guidedStep: (step: number): string => `Guided entry: step ${step} of 4`,
  whichDetail: 'Which detail do you want to add? Choose one.',
  detail: 'Detail',
  whichPage: `Which page is it on? Enter a page number from 1 to ${MAX_MANUAL_PAGE}.`,
  pageLabel: `Page it is on (1–${MAX_MANUAL_PAGE})`,
  whatExactly: 'What exactly does the document say? Type only what you see.',
  valueLabel: 'What the document says',
  readBack: 'Read this back. If it is right, save it as unconfirmed; you will confirm it separately below.',
  page: 'Page',
  previous: 'Previous question',
  next: 'Next question',
  save: 'Save as unconfirmed',
  cancelGuided: 'Cancel guided entry',
  formLabel: 'Add a detail yourself',
  pendingList: 'Waiting for you to confirm',
  editName: (label: string): string => `Edit ${label}`,
  saveChanges: 'Save changes',
  cancel: 'Cancel',
  notConfirmed: 'Not confirmed — not used anywhere yet',
  confirmName: (label: string): string => `Confirm ${label}`,
  confirm: 'Confirm',
  edit: 'Edit',
  discardName: (label: string): string => `Discard ${label}`,
  discard: 'Discard',
  listFailed: 'The details you typed cannot be shown right now. Nothing was changed.',
  confirmedList: 'Details you provided',
  provenance: MANUAL_PROVENANCE_LABEL as string,
  stopName: (label: string): string => `Stop using ${label}`,
  stop: 'Stop using this',
  none: 'No details you typed are in use.',
  pageSuffix: (page: number): string => `page ${page}`,
};

const COPY: Record<Language, typeof en> = {
  en,
  es: {
    failures: {
      conflict: 'Este dato se cambió en otro lugar, así que su cambio no se guardó. Vuelva a cargar la página e inténtelo de nuevo.',
      deleted: 'Este dato o documento ya no está disponible. No se cambió nada.',
      invalid: 'No se pudo guardar. Revise el número de página y el texto, e inténtelo de nuevo.',
      limit: 'Ya llegó al máximo de datos que se pueden guardar para este documento.',
      unavailable: 'No se pudo guardar ahora. No se cambió nada.',
    },
    pageRange: `Escriba un número de página del 1 al ${MAX_MANUAL_PAGE}.`,
    typeValue: 'Escriba lo que dice el documento.',
    title: 'Escriba usted los datos',
    intro:
      'Lo que usted escriba se guarda como su propia declaración. No se compara con el documento y no se usa en ningún lugar hasta que usted lo confirme.',
    guideMe: 'Guíeme con un dato',
    guidedReview: 'Entrada guiada: revise antes de guardar',
    guidedStep: (step) => `Entrada guiada: paso ${step} de 4`,
    whichDetail: '¿Qué dato quiere agregar? Elija uno.',
    detail: 'Dato',
    whichPage: `¿En qué página está? Escriba un número del 1 al ${MAX_MANUAL_PAGE}.`,
    pageLabel: `Página en la que está (1–${MAX_MANUAL_PAGE})`,
    whatExactly: '¿Qué dice exactamente el documento? Escriba solo lo que ve.',
    valueLabel: 'Lo que dice el documento',
    readBack: 'Léalo de nuevo. Si está bien, guárdelo sin confirmar; después lo confirmará aparte, abajo.',
    page: 'Página',
    previous: 'Pregunta anterior',
    next: 'Siguiente pregunta',
    save: 'Guardar sin confirmar',
    cancelGuided: 'Cancelar la entrada guiada',
    formLabel: 'Agregar usted un dato',
    pendingList: 'Pendiente de su confirmación',
    editName: (label) => `Editar: ${label}`,
    saveChanges: 'Guardar cambios',
    cancel: 'Cancelar',
    notConfirmed: 'Sin confirmar: todavía no se usa en ningún lugar',
    confirmName: (label) => `Confirmar: ${label}`,
    confirm: 'Confirmar',
    edit: 'Editar',
    discardName: (label) => `Descartar: ${label}`,
    discard: 'Descartar',
    listFailed: 'Los datos que escribió no se pueden mostrar ahora. No se cambió nada.',
    confirmedList: 'Datos que usted proporcionó',
    provenance: 'Proporcionado por usted — no verificado de forma independiente',
    stopName: (label) => `Dejar de usar: ${label}`,
    stop: 'Dejar de usar este dato',
    none: 'Ningún dato escrito por usted está en uso.',
    pageSuffix: (page) => `página ${page}`,
  },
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
  const { lang } = useI18n();
  const copy = COPY[lang];
  const labels = JOURNEY_COPY[lang].fields;
  const fieldId = useId();
  const pageId = useId();
  const valueId = useId();
  const [field, setField] = useState<FieldKey>(FIELD_KEYS[0]!);
  const [page, setPage] = useState('');
  const [value, setValue] = useState('');
  const [pending, setPending] = useState<ManualAssertionView[]>([]);
  const [confirmed, setConfirmed] = useState<ManualAssertionView[]>([]);
  const [listFailed, setListFailed] = useState(false);
  const [error, setError] = useState<'pageRange' | 'typeValue' | keyof typeof en.failures | null>(null);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPage, setEditPage] = useState('');
  const [editValue, setEditValue] = useState('');
  const [guided, setGuided] = useState(false);
  const [guidedStep, setGuidedStep] = useState(0);
  const guidedHeadingId = useId();
  const guidedHeadingRef = useRef<HTMLHeadingElement | null>(null);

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

  const checkGuidedValues = (): { pageNumber: number; text: string } | null => {
    const pageNumber = Number(page);
    if (!/^\d{1,2}$/.test(page.trim()) || pageNumber < 1 || pageNumber > MAX_MANUAL_PAGE) {
      setError('pageRange');
      return null;
    }
    const text = value.trim();
    if (text.length === 0) {
      setError('typeValue');
      return null;
    }
    return { pageNumber, text };
  };

  const nextGuided = () => {
    setError(null);
    if (guidedStep === 1) {
      const pageNumber = Number(page);
      if (!/^\d{1,2}$/.test(page.trim()) || pageNumber < 1 || pageNumber > MAX_MANUAL_PAGE) {
        setError('pageRange');
        return;
      }
    }
    if (guidedStep === 2 && value.trim().length === 0) {
      setError('typeValue');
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
      else setError(result.reason);
    } catch {
      setError('unavailable');
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const pageNumber = Number(page);
    if (!/^\d{1,2}$/.test(page.trim()) || pageNumber < 1 || pageNumber > MAX_MANUAL_PAGE) {
      setError('pageRange');
      return;
    }
    const text = value.trim();
    if (text.length === 0) {
      setError('typeValue');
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
      setError('pageRange');
      return;
    }
    const text = editValue.trim();
    if (text.length === 0) {
      setError('typeValue');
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
    `${labels[assertion.fieldId]}: ${assertion.value} (${copy.pageSuffix(assertion.page)})`;

  return (
    <section className="review-notice manual-entry" aria-labelledby={headingId} lang={lang}>
      <h3 id={headingId}>{copy.title}</h3>
      <p>{copy.intro}</p>

      {!guided ? (
        <div className="manual-entry-start">
          <button type="button" className="button-quiet" onClick={startGuided}>
            {copy.guideMe}
          </button>
        </div>
      ) : (
        <section className="manual-entry-guided" aria-labelledby={guidedHeadingId}>
          <h3 id={guidedHeadingId} ref={guidedHeadingRef} tabIndex={-1}>
            {guidedStep === 3 ? copy.guidedReview : copy.guidedStep(guidedStep + 1)}
          </h3>
          {guidedStep === 0 ? (
            <>
              <p>{copy.whichDetail}</p>
              <label htmlFor={fieldId}>{copy.detail}</label>
              <select id={fieldId} value={field} onChange={(event) => setField(event.target.value as FieldKey)}>
                {FIELD_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {labels[key]}
                  </option>
                ))}
              </select>
            </>
          ) : null}
          {guidedStep === 1 ? (
            <>
              <p>{copy.whichPage}</p>
              <label htmlFor={pageId}>{copy.pageLabel}</label>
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
              <p>{copy.whatExactly}</p>
              <label htmlFor={valueId}>{copy.valueLabel}</label>
              <textarea
                id={valueId}
                maxLength={MAX_MANUAL_VALUE_CHARS}
                rows={2}
                value={value}
                onChange={(event) => setValue(event.target.value)}
              />
              <VoiceAnswerButton
                label={labels[field]}
                onText={(text) => setValue(text.slice(0, MAX_MANUAL_VALUE_CHARS))}
                disabled={busy}
              />
            </>
          ) : null}
          {guidedStep === 3 ? (
            <>
              <p>{copy.readBack}</p>
              <dl className="manual-entry-review">
                <dt>{copy.detail}</dt>
                <dd>{labels[field]}</dd>
                <dt>{copy.page}</dt>
                <dd>{page}</dd>
                <dt>{copy.valueLabel}</dt>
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
                {copy.previous}
              </button>
            ) : null}
            {guidedStep < 3 ? (
              <button type="button" disabled={busy} onClick={nextGuided}>
                {copy.next}
              </button>
            ) : (
              <button type="button" disabled={busy} onClick={saveGuided}>
                {copy.save}
              </button>
            )}
            <button type="button" className="button-quiet" disabled={busy} onClick={cancelGuided}>
              {copy.cancelGuided}
            </button>
          </div>
        </section>
      )}

      {!guided ? (
      <form className="manual-entry-form" aria-label={copy.formLabel} onSubmit={submit} noValidate>
        <label htmlFor={fieldId}>{copy.detail}</label>
        <select id={fieldId} value={field} onChange={(event) => setField(event.target.value as FieldKey)}>
          {FIELD_KEYS.map((key) => (
            <option key={key} value={key}>
              {labels[key]}
            </option>
          ))}
        </select>
        <label htmlFor={pageId}>{copy.pageLabel}</label>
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
        <label htmlFor={valueId}>{copy.valueLabel}</label>
        <textarea
          id={valueId}
          maxLength={MAX_MANUAL_VALUE_CHARS}
          rows={2}
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <div className="field-actions">
          <button type="submit" disabled={busy}>
            {copy.save}
          </button>
        </div>
      </form>
      ) : null}

      {error !== null ? (
        <p role="alert" className="review-alert">
          {error === 'pageRange' || error === 'typeValue' ? copy[error] : copy.failures[error]}
        </p>
      ) : null}

      {pending.length > 0 ? (
        <ul className="manual-entry-list" aria-label={copy.pendingList}>
          {pending.map((assertion) => (
            <li key={assertion.id}>
              {editingId === assertion.id ? (
                <form aria-label={copy.editName(labels[assertion.fieldId])} onSubmit={submitEdit} noValidate>
                  <p>{labels[assertion.fieldId]}</p>
                  <label>
                    {copy.pageLabel}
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
                    {copy.valueLabel}
                    <textarea
                      maxLength={MAX_MANUAL_VALUE_CHARS}
                      rows={2}
                      value={editValue}
                      onChange={(event) => setEditValue(event.target.value)}
                    />
                  </label>
                  <div className="field-actions">
                    <button type="submit" disabled={busy}>
                      {copy.saveChanges}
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
                      {copy.cancel}
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <span>{describe(assertion)}</span>{' '}
                  <span className="manual-badge">{copy.notConfirmed}</span>
                  <div className="field-actions">
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={copy.confirmName(labels[assertion.fieldId])}
                      onClick={() => void confirm(assertion)}
                    >
                      {copy.confirm}
                    </button>
                    <button
                      type="button"
                      className="button-secondary"
                      disabled={busy}
                      aria-label={copy.editName(labels[assertion.fieldId])}
                      onClick={() => startEdit(assertion)}
                    >
                      {copy.edit}
                    </button>
                    <button
                      type="button"
                      className="button-quiet"
                      disabled={busy}
                      aria-label={copy.discardName(labels[assertion.fieldId])}
                      onClick={() => void discard(assertion)}
                    >
                      {copy.discard}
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
          {copy.listFailed}
        </p>
      ) : confirmed.length > 0 ? (
        <ul className="manual-entry-list" aria-label={copy.confirmedList}>
          {confirmed.map((assertion) => (
            <li key={assertion.id}>
              <span>{describe(assertion)}</span> <span className="manual-badge">{copy.provenance}</span>
              <div className="field-actions">
                <button
                  type="button"
                  className="button-secondary"
                  disabled={busy}
                  aria-label={copy.stopName(labels[assertion.fieldId])}
                  onClick={() => void revoke(assertion)}
                >
                  {copy.stop}
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="review-status">{copy.none}</p>
      )}
    </section>
  );
}
