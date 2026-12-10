import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { ExtractionReviewClient } from './extractionClient';
import { subscribeLiveAction } from '../myra/liveJourneyActions';
import { useBrowserSpeech } from '../voice/browserSpeech';
import BrowserSpeechNote from '../voice/BrowserSpeechNote';
import type { Language } from '../i18n/languages';
import { SPEECH_TAGS, useI18n } from '../i18n/useI18n';
import { JOURNEY_COPY, type JourneyCopy } from './journeyCopy';
import {
  MAX_CORRECTION_CHARS,
  type ExtractionLoad,
  type FieldChange,
  type FieldKey,
  type FieldView,
  type PageView,
  type ReadyExtraction,
  type UnknownReason,
  type UnsupportedExtraction,
  type WarningView,
} from './extractionTypes';

export interface DocumentReviewProps {
  client: ExtractionReviewClient;
  caseId: string;
  initialLoad: ExtractionLoad;
  onUpdated?: (extraction: ReadyExtraction) => void;
  /** Set when the results appear because of a user action, so focus is not lost. */
  focusHeadingOnMount?: boolean;
}

/** "2026-03-09" from the date control, as a person would write it. */
function writtenDate(iso: string, lang: Language): string {
  return new Intl.DateTimeFormat(SPEECH_TAGS[lang], { dateStyle: 'long', timeZone: 'UTC' }).format(
    new Date(`${iso}T00:00:00Z`),
  );
}

/** English labels, for wording that is addressed to someone else or not yet translated. */
export const FIELD_LABELS: Record<FieldKey, string> = JOURNEY_COPY.en.fields;

function describeWithheldPage(page: PageView, copy: JourneyCopy['review']): string {
  switch (page.state) {
    case 'image-only':
      return copy.withheldState.imageOnly;
    case 'unsupported':
      return copy.withheldState.unsupported;
    case 'uncertain':
      return copy.withheldState.uncertain;
    default:
      return copy.withheldState.other;
  }
}

function describeWarning(warning: WarningView, copy: JourneyCopy['review']): string | null {
  switch (warning.code) {
    case 'images-not-read':
      return copy.warnings.images(warning.pages);
    case 'annotations-not-extracted':
      return copy.warnings.annotations(warning.pages);
    case 'blank-pages':
      return copy.warnings.blank(warning.pages);
    case 'ambiguous-date':
      return copy.warnings.ambiguousDate;
    case 'invalid-date':
      return copy.warnings.invalidDate;
    case 'field-value-too-long':
    case 'field-unsafe-value':
    case 'bidi-controls':
      return copy.warnings.heldBack;
    default:
      return null;
  }
}

function certaintyCopy(field: FieldView, copy: JourneyCopy['review']): string {
  switch (field.state) {
    case 'extracted':
      return copy.certainty.extracted;
    case 'confirmed':
      return copy.certainty.confirmed;
    case 'corrected':
      return copy.certainty.corrected;
    case 'unknown':
      if (field.originalValue !== null) {
        return copy.certainty.markedAbsent;
      }
      return copy.unknown[field.unknownReason ?? 'not-found'];
  }
}

interface FieldCardProps {
  field: FieldView;
  busy: boolean;
  onChange: (field: FieldView, change: FieldChange) => Promise<boolean>;
  prefill?: ReviewPrefill | null;
}

interface ReviewPrefill {
  field: 'organization-name' | 'case-number' | 'court-name';
  text: string;
  nonce: number;
}

/** The review details Myra can open, fill and save for the person (see myra/assist/forms.ts). */
const ASSIST_FIELD_KEYS: readonly FieldKey[] = ['organization-name', 'case-number', 'court-name'];

function FieldCard({ field, busy, onChange, prefill = null }: FieldCardProps): JSX.Element {
  const assistable = ASSIST_FIELD_KEYS.includes(field.key);
  const assistId = (kind: 'field' | 'edit' | 'input'): string | undefined =>
    assistable ? `review.${kind}.${field.key}` : undefined;
  const { lang } = useI18n();
  const copy = JOURNEY_COPY[lang].review;
  const label = JOURNEY_COPY[lang].fields[field.key];
  const inputId = useId();
  const errorId = useId();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState<string | null>(null);
  const editButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (prefill === null || prefill.field !== field.key) return;
    setDraft(prefill.text);
    setDraftError(null);
    setEditing(true);
    // The nonce makes a repeated proposal for the same field reopen/refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill?.nonce]);
  // After a save, cancel or state change the button the user pressed may be
  // gone or disabled; return focus to this field's edit button once the card
  // has re-rendered and is no longer busy, so focus is never dropped.
  const wantsFocus = useRef(false);
  const [, setFocusRequest] = useState(0);
  const requestFocus = () => {
    wantsFocus.current = true;
    setFocusRequest((n) => n + 1);
  };

  useEffect(() => {
    if (wantsFocus.current && !busy && !editing && editButtonRef.current !== null) {
      wantsFocus.current = false;
      editButtonRef.current.focus();
    }
  });

  const shown = field.state === 'corrected' ? field.correctedValue : field.state === 'unknown' ? null : field.originalValue;

  const startEditing = () => {
    setDraft(field.correctedValue ?? field.originalValue ?? '');
    setDraftError(null);
    setEditing(true);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const value = draft.trim();
    if (value.length === 0) {
      setDraftError(copy.enterValue);
      return;
    }
    if (value.length > MAX_CORRECTION_CHARS) {
      setDraftError(copy.tooLong(MAX_CORRECTION_CHARS));
      return;
    }
    if (await onChange(field, { state: 'corrected', value })) {
      setEditing(false);
      requestFocus();
    }
  };

  const cancel = () => {
    setEditing(false);
    requestFocus();
  };

  const changeState = (change: FieldChange) => {
    void onChange(field, change).then((ok) => {
      if (ok) requestFocus();
    });
  };

  return (
    <fieldset
      className={`field-card field-${field.state}`}
      data-myra-control={assistId('field')}
      data-myra-state={assistable ? field.state : undefined}
    >
      <legend>{label}</legend>

      {shown !== null ? <p className="field-value">{shown}</p> : <p className="field-value field-empty">{copy.notAvailable}</p>}

      <p className="field-certainty">
        <span className={`certainty-badge certainty-${field.state}`} aria-hidden="true" />
        {certaintyCopy(field, copy)}
      </p>

      {field.state === 'corrected' ? (
        <p className="field-original">
          {field.originalValue !== null ? copy.originallyFound(field.originalValue) : copy.originallyNone}
        </p>
      ) : null}

      {field.source !== null ? (
        <p className="field-source">
          <span>{copy.foundOnPage(field.source.page)}</span>
          <span className="field-excerpt" lang="en">{`“${field.source.excerpt}”`}</span>
        </p>
      ) : null}

      {field.key === 'stated-date' ? (
        <p className="field-note">{copy.dateNote}</p>
      ) : null}

      {editing ? (
        <form
          className="field-edit"
          onSubmit={submit}
          noValidate
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              cancel();
            }
          }}
        >
          <label htmlFor={inputId}>{copy.correctedLabel(label)}</label>
          <input
            id={inputId}
            type="text"
            data-myra-control={assistId('input')}
            value={draft}
            maxLength={MAX_CORRECTION_CHARS}
            autoFocus
            aria-invalid={draftError !== null}
            aria-describedby={draftError !== null ? errorId : undefined}
            onChange={(event) => setDraft(event.target.value)}
          />
          {draftError !== null ? (
            <p id={errorId} className="field-error">
              {draftError}
            </p>
          ) : null}
          {field.key === 'stated-date' ? (
            <label className="field-calendar">
              {copy.calendar}
              <input
                type="date"
                onChange={(event) => {
                  if (event.target.value !== '') setDraft(writtenDate(event.target.value, lang));
                }}
              />
            </label>
          ) : null}
          <div className="field-actions">
            <button type="submit" disabled={busy} data-myra-control="review.save-correction">
              {copy.saveCorrection}
            </button>
            <button type="button" className="button-quiet" onClick={cancel}>
              {copy.cancel}
            </button>
          </div>
        </form>
      ) : (
        <div className="field-actions">
          {field.state === 'unknown' && field.originalValue === null ? (
            <button ref={editButtonRef} type="button" disabled={busy} data-myra-control={assistId('edit')} onClick={startEditing}>
              {copy.enterYourself}
            </button>
          ) : (
            <>
              {field.state !== 'confirmed' ? (
                <button type="button" disabled={busy} onClick={() => changeState({ state: 'confirmed' })}>
                  {copy.correct}
                </button>
              ) : null}
              <button
                ref={editButtonRef}
                type="button"
                className="button-secondary"
                disabled={busy}
                data-myra-control={assistId('edit')}
                onClick={startEditing}
              >
                {copy.fix}
              </button>
              {field.state !== 'unknown' ? (
                <button type="button" className="button-quiet" disabled={busy} onClick={() => changeState({ state: 'unknown' })}>
                  {copy.absent}
                </button>
              ) : null}
            </>
          )}
        </div>
      )}
    </fieldset>
  );
}

function ReadyView({
  extraction,
  client,
  caseId,
  onUpdated,
  onReplaced,
  onDeleted,
}: {
  extraction: ReadyExtraction;
  client: ExtractionReviewClient;
  caseId: string;
  onUpdated?: (extraction: ReadyExtraction) => void;
  onReplaced: (extraction: ReadyExtraction) => void;
  /** The document is gone: the parent drops this extraction and every value from it. */
  onDeleted: () => void;
}): JSX.Element {
  const [busy, setBusy] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [prefill, setPrefill] = useState<ReviewPrefill | null>(null);
  const speech = useBrowserSpeech();
  const { lang } = useI18n();
  const copy = JOURNEY_COPY[lang].review;
  const labels = JOURNEY_COPY[lang].fields;
  const noticeHeadingId = useId();
  const speechNoteId = useId();

  const readReview = () => {
    const parts = extraction.fields.map((field) => {
      const value = field.state === 'corrected' ? field.correctedValue : field.originalValue;
      return `${labels[field.key]}: ${value ?? copy.noValueSpoken}. ${certaintyCopy(field, copy)}`;
    });
    speech.speak(copy.spoken(extraction.documentName, parts.join(' ')));
  };

  useEffect(
    () =>
      subscribeLiveAction((request) => {
        const action = request.action;
        if (action.type !== 'prefill-review-correction') return false;
        const target = extraction.fields.find((field) => field.key === action.field);
        if (target === undefined) return false;
        setPrefill({
          field: action.field,
          text: action.text,
          nonce: Date.now(),
        });
        setAnnouncement(copy.proposed(labels[action.field]));
        return true;
      }),
    [extraction.fields, copy, labels],
  );

  const withheld = extraction.pages.filter((p) => p.state !== 'text' && p.state !== 'blank');
  const otherWarnings = extraction.warnings
    .filter((w) => w.code !== 'pages-not-extracted' && w.code !== 'no-usable-text')
    .map((warning) => describeWarning(warning, copy))
    .filter((text): text is string => text !== null);

  const change = async (field: FieldView, fieldChange: FieldChange): Promise<boolean> => {
    setBusy(true);
    setProblem(null);
    try {
      const result = await client.updateField(caseId, extraction.id, field.id, fieldChange, extraction.dataVersion);
      if (result.ok) {
        onReplaced(result.extraction);
        onUpdated?.(result.extraction);
        setAnnouncement(copy.saved(labels[field.key]));
        return true;
      }
      if (result.reason === 'deleted') {
        onDeleted();
        return false;
      }
      setProblem(result.reason === 'conflict' ? copy.conflict : result.reason === 'invalid' ? copy.invalid : copy.failed);
      return false;
    } catch {
      setProblem(copy.failed);
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <p className="review-meta">
        <strong>{extraction.documentName}</strong> · {extraction.pages.length}{' '}
        {copy.pageCount(extraction.pages.length)}
      </p>

      <div className="review-read-controls">
        <button
          type="button"
          data-myra-control="review.read-aloud"
          onClick={readReview}
          disabled={!speech.supported || speech.myraSpeaking}
          aria-describedby={speechNoteId}
        >
          {copy.readAloud}
        </button>
        {speech.speaking ? (
          <button type="button" className="button-quiet" onClick={speech.stop}>
            {copy.stopReading}
          </button>
        ) : null}
        <BrowserSpeechNote id={speechNoteId} className="review-read-note" myraSpeaking={speech.myraSpeaking} />
      </div>

      {withheld.length > 0 ? (
        <section className="review-notice" aria-labelledby={noticeHeadingId}>
          <h3 id={noticeHeadingId}>{copy.somePagesNotRead}</h3>
          <ul>
            {withheld.map((page) => (
              <li key={page.page}>{copy.withheld(page.page, describeWithheldPage(page, copy))}</li>
            ))}
          </ul>
          <p>{copy.withheldAdvice}</p>
        </section>
      ) : (
        <p className="review-complete">{copy.allRead}</p>
      )}

      {otherWarnings.length > 0 ? (
        <ul className="review-warnings">
          {otherWarnings.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      ) : null}

      {problem !== null ? (
        <p role="alert" className="review-alert">
          {problem}
        </p>
      ) : null}
      <p role="status" aria-live="polite" className="visually-hidden">
        {announcement}
      </p>

      <div className="field-list">
        {extraction.fields.map((field) => (
          <FieldCard key={field.id} field={field} busy={busy} onChange={change} prefill={prefill} />
        ))}
      </div>
    </>
  );
}

/**
 * A document with no readable text. Details can still be typed by hand
 * through the separate manual-entry section (F-09, CP-P9); they are the
 * user's own statements and never become extracted fields.
 */
function UnsupportedView({ extraction }: { extraction: UnsupportedExtraction }): JSX.Element {
  const { lang } = useI18n();
  const copy = JOURNEY_COPY[lang].review;
  const withheld = extraction.pages.filter((p) => p.state !== 'text' && p.state !== 'blank');
  return (
    <>
      <p role="status" className="review-status">
        {copy.unsupportedIntro}
      </p>
      {withheld.length > 0 ? (
        <ul className="review-warnings">
          {withheld.map((page) => (
            <li key={page.page}>{copy.withheld(page.page, describeWithheldPage(page, copy))}</li>
          ))}
        </ul>
      ) : null}
      <p className="review-status">{copy.unsupportedManual}</p>
    </>
  );
}

/**
 * Presentational review of one extraction. Every value is a candidate the
 * owner checks; nothing here is a legal finding, a verified deadline or a
 * decision. Stale, deleted and unavailable states never show old content.
 */
export default function DocumentReview({
  client,
  caseId,
  initialLoad,
  onUpdated,
  focusHeadingOnMount = false,
}: DocumentReviewProps): JSX.Element {
  const headingId = useId();
  const { lang } = useI18n();
  const copy = JOURNEY_COPY[lang].review;
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const [load, setLoad] = useState<ExtractionLoad>(initialLoad);
  // Set when a save finds the document deleted: the loaded values are dropped
  // and the user is told why their change vanished.
  const [deletedDuringChange, setDeletedDuringChange] = useState(false);

  useEffect(() => {
    if (focusHeadingOnMount) headingRef.current?.focus();
    // Mount only: later updates keep focus where the user is working.
  }, []);

  useEffect(() => {
    // The control the user pressed is gone with the values; keep focus in the review.
    if (deletedDuringChange) headingRef.current?.focus();
  }, [deletedDuringChange]);

  let body: JSX.Element;
  if (deletedDuringChange) {
    body = (
      <p role="alert" className="review-alert">
        {copy.deletedDuringChange}
      </p>
    );
  } else if (load.kind !== 'loaded') {
    body = (
      <p role="status" className="review-status">
        {copy.load[load.kind]}
      </p>
    );
  } else if (load.extraction.status === 'error') {
    body = (
      <p role="status" className="review-status">
        {copy.errorState}
      </p>
    );
  } else if (load.extraction.status === 'unsupported') {
    body = <UnsupportedView extraction={load.extraction} />;
  } else {
    body = (
      <ReadyView
        extraction={load.extraction}
        client={client}
        caseId={caseId}
        onUpdated={onUpdated}
        onReplaced={(extraction) => setLoad({ kind: 'loaded', extraction })}
        onDeleted={() => {
          setLoad({ kind: 'deleted' });
          setDeletedDuringChange(true);
        }}
      />
    );
  }

  return (
    <section className="review" aria-labelledby={headingId} lang={lang}>
      <h2 id={headingId} ref={headingRef} tabIndex={-1}>
        {copy.heading}
      </h2>
      {client.mode === 'ui-only-synthetic' ? (
        <p className="ui-only-label">{copy.uiOnly}</p>
      ) : null}
      <p className="review-intro">{copy.intro}</p>
      {body}
    </section>
  );
}
