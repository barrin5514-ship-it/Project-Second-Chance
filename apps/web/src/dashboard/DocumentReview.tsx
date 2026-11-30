import { useId, useState, type FormEvent } from 'react';
import type { ExtractionReviewClient } from './extractionClient';
import {
  MAX_CORRECTION_CHARS,
  type ExtractionLoad,
  type FieldChange,
  type FieldKey,
  type FieldView,
  type PageView,
  type ReadyExtraction,
  type UnknownReason,
  type WarningView,
} from './extractionTypes';

export interface DocumentReviewProps {
  client: ExtractionReviewClient;
  caseId: string;
  initialLoad: ExtractionLoad;
  onUpdated?: (extraction: ReadyExtraction) => void;
}

export const FIELD_LABELS: Record<FieldKey, string> = {
  'document-type': 'Type of document',
  'pre-adverse-notice-marker': 'Pre-adverse action notice wording',
  'adverse-notice-marker': 'Adverse action notice wording',
  'case-number': 'Case or reference number',
  'court-name': 'Court name',
  'organization-name': 'Organization name',
  'stated-date': 'Date stated in the document',
  'quoted-passage': 'Quoted passage',
};

const UNKNOWN_COPY: Record<UnknownReason, string> = {
  'not-found': 'Not found in the readable text of this document.',
  'not-found-in-extracted-pages':
    'Not found in the pages that could be read. It may be on a page that was not read.',
  'candidates-withheld':
    'Something was found but held back because it could not be shown safely. Please check the document yourself.',
};

const SAFE_LOAD_COPY = {
  loading: 'Loading what Myra found…',
  none: 'This document has not been reviewed yet.',
  stale: 'The saved review no longer matches the document, so it is not shown. Please run the review again.',
  deleted: 'This document is no longer available. Nothing from it is shown.',
  unavailable: 'The results cannot be shown right now. The original document is unchanged.',
} as const;

function describeWithheldPage(page: PageView): string {
  switch (page.state) {
    case 'image-only':
      return 'contains images only (for example, a scan). There is no text recognition, so it was not read.';
    case 'unsupported':
      return 'has text in a format this tool cannot read yet.';
    case 'uncertain':
      return 'has text that could not be read reliably, so it was held back rather than guessed.';
    default:
      return 'was not read.';
  }
}

function pageList(pages: number[]): string {
  return pages.length === 1 ? `page ${pages[0]}` : `pages ${pages.join(', ')}`;
}

function describeWarning(warning: WarningView): string | null {
  switch (warning.code) {
    case 'images-not-read':
      return `Images on ${pageList(warning.pages)} were not read.`;
    case 'annotations-not-extracted':
      return `Notes or stamps added on ${pageList(warning.pages)} were not read.`;
    case 'blank-pages':
      return `${pageList(warning.pages)} appeared blank.`.replace(/^./, (c) => c.toUpperCase());
    case 'ambiguous-date':
      return 'Some dates could be read more than one way (for example 03/04), so they were not converted.';
    case 'invalid-date':
      return 'Some dates are not real calendar dates. They are shown exactly as written.';
    case 'field-value-too-long':
    case 'field-unsafe-value':
    case 'bidi-controls':
      return 'Some text was held back because it could not be shown safely.';
    default:
      return null;
  }
}

function certaintyCopy(field: FieldView): string {
  switch (field.state) {
    case 'extracted':
      return 'Found automatically — not yet checked by you.';
    case 'confirmed':
      return 'You confirmed this.';
    case 'corrected':
      return 'You corrected this.';
    case 'unknown':
      if (field.originalValue !== null) {
        return 'You marked this as not in the document. The original finding is kept for reference.';
      }
      return UNKNOWN_COPY[field.unknownReason ?? 'not-found'];
  }
}

interface FieldCardProps {
  field: FieldView;
  busy: boolean;
  onChange: (field: FieldView, change: FieldChange) => Promise<boolean>;
}

function FieldCard({ field, busy, onChange }: FieldCardProps): JSX.Element {
  const label = FIELD_LABELS[field.key];
  const inputId = useId();
  const errorId = useId();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState<string | null>(null);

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
      setDraftError('Enter a value, or cancel.');
      return;
    }
    if (value.length > MAX_CORRECTION_CHARS) {
      setDraftError(`Keep it to ${MAX_CORRECTION_CHARS} characters or fewer.`);
      return;
    }
    if (await onChange(field, { state: 'corrected', value })) setEditing(false);
  };

  return (
    <fieldset className={`field-card field-${field.state}`}>
      <legend>{label}</legend>

      {shown !== null ? <p className="field-value">{shown}</p> : <p className="field-value field-empty">Not available</p>}

      <p className="field-certainty">
        <span className={`certainty-badge certainty-${field.state}`} aria-hidden="true" />
        {certaintyCopy(field)}
      </p>

      {field.state === 'corrected' ? (
        <p className="field-original">
          {field.originalValue !== null ? `Originally found: ${field.originalValue}` : 'Originally: not found automatically.'}
        </p>
      ) : null}

      {field.source !== null ? (
        <p className="field-source">
          <span>Found on page {field.source.page}</span>
          <span className="field-excerpt">{`“${field.source.excerpt}”`}</span>
        </p>
      ) : null}

      {field.key === 'stated-date' ? (
        <p className="field-note">
          This is a date written in the document. It is not a deadline, and Myra does not work out deadlines.
        </p>
      ) : null}

      {editing ? (
        <form className="field-edit" onSubmit={submit} noValidate>
          <label htmlFor={inputId}>Corrected {label.toLowerCase()}</label>
          <input
            id={inputId}
            type="text"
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
          <div className="field-actions">
            <button type="submit" disabled={busy}>
              Save correction
            </button>
            <button type="button" className="button-quiet" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="field-actions">
          {field.state === 'unknown' && field.originalValue === null ? (
            <button type="button" disabled={busy} onClick={startEditing}>
              Enter it yourself
            </button>
          ) : (
            <>
              {field.state !== 'confirmed' ? (
                <button type="button" disabled={busy} onClick={() => void onChange(field, { state: 'confirmed' })}>
                  This is correct
                </button>
              ) : null}
              <button type="button" className="button-secondary" disabled={busy} onClick={startEditing}>
                Correct this
              </button>
              {field.state !== 'unknown' ? (
                <button type="button" className="button-quiet" disabled={busy} onClick={() => void onChange(field, { state: 'unknown' })}>
                  Not in this document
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
}: {
  extraction: ReadyExtraction;
  client: ExtractionReviewClient;
  caseId: string;
  onUpdated?: (extraction: ReadyExtraction) => void;
  onReplaced: (extraction: ReadyExtraction) => void;
}): JSX.Element {
  const [busy, setBusy] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const noticeHeadingId = useId();
  const withheld = extraction.pages.filter((p) => p.state !== 'text' && p.state !== 'blank');
  const otherWarnings = extraction.warnings
    .filter((w) => w.code !== 'pages-not-extracted' && w.code !== 'no-usable-text')
    .map(describeWarning)
    .filter((text): text is string => text !== null);

  const change = async (field: FieldView, fieldChange: FieldChange): Promise<boolean> => {
    setBusy(true);
    setProblem(null);
    try {
      const result = await client.updateField(caseId, extraction.id, field.id, fieldChange, extraction.dataVersion);
      if (result.ok) {
        onReplaced(result.extraction);
        onUpdated?.(result.extraction);
        setAnnouncement(`${FIELD_LABELS[field.key]} saved.`);
        return true;
      }
      setProblem(
        result.reason === 'conflict'
          ? 'This review changed since you opened it, so your change was not saved. Reload to see the latest version.'
          : result.reason === 'deleted'
            ? 'This document is no longer available. Your change was not saved.'
            : result.reason === 'invalid'
              ? 'That change could not be saved. Please check the value and try again.'
              : 'Your change could not be saved right now. Please try again.',
      );
      return false;
    } catch {
      setProblem('Your change could not be saved right now. Please try again.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <p className="review-meta">
        <strong>{extraction.documentName}</strong> · {extraction.pages.length}{' '}
        {extraction.pages.length === 1 ? 'page' : 'pages'}
      </p>

      {withheld.length > 0 ? (
        <section className="review-notice" aria-labelledby={noticeHeadingId}>
          <h3 id={noticeHeadingId}>Some pages were not read</h3>
          <ul>
            {withheld.map((page) => (
              <li key={page.page}>{`Page ${page.page} ${describeWithheldPage(page)}`}</li>
            ))}
          </ul>
          <p>
            These pages may still contain important information. Please read them yourself, and use “Enter it
            yourself” for anything that is missing below.
          </p>
        </section>
      ) : (
        <p className="review-complete">Every page with text was read.</p>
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
          <FieldCard key={field.id} field={field} busy={busy} onChange={change} />
        ))}
      </div>
    </>
  );
}

/**
 * Presentational review of one extraction. Every value is a candidate the
 * owner checks; nothing here is a legal finding, a verified deadline or a
 * decision. Stale, deleted and unavailable states never show old content.
 */
export default function DocumentReview({ client, caseId, initialLoad, onUpdated }: DocumentReviewProps): JSX.Element {
  const headingId = useId();
  const [load, setLoad] = useState<ExtractionLoad>(initialLoad);

  let body: JSX.Element;
  if (load.kind !== 'loaded') {
    body = (
      <p role="status" className="review-status">
        {SAFE_LOAD_COPY[load.kind]}
      </p>
    );
  } else if (load.extraction.status === 'error') {
    body = (
      <p role="status" className="review-status">
        This document could not be read this time. The original document is unchanged, and you can try again later.
      </p>
    );
  } else if (load.extraction.status === 'unsupported') {
    body = (
      <>
        <p role="status" className="review-status">
          No readable text was found in this document, so nothing was filled in automatically. This can happen with
          scanned pages; there is no text recognition in this tool.
        </p>
        <p>You can still type the details yourself once manual entry is connected; it is not part of this preview.</p>
      </>
    );
  } else {
    body = (
      <ReadyView
        extraction={load.extraction}
        client={client}
        caseId={caseId}
        onUpdated={onUpdated}
        onReplaced={(extraction) => setLoad({ kind: 'loaded', extraction })}
      />
    );
  }

  return (
    <section className="review" aria-labelledby={headingId}>
      <h2 id={headingId}>Review what Myra found</h2>
      {client.mode === 'ui-only-synthetic' ? (
        <p className="ui-only-label">
          UI-only preview with fictional data. Not connected to a server, and no real records are used.
        </p>
      ) : null}
      <p className="review-intro">
        These are possible details read from the document. Check each one against the page it came from. Nothing here
        is legal advice or a decision about your situation.
      </p>
      {body}
    </section>
  );
}
