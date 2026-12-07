import { useEffect, useId, useRef, useState } from 'react';
import { useI18n } from '../i18n/useI18n';
import { DRAFT_COPY } from '../saveResume/draftCopy';
import { useJourneyResume } from '../saveResume/useJourneyResume';
import { useSavedDraft } from '../saveResume/useSavedDraft';
import DocumentReview, { FIELD_LABELS } from './DocumentReview';
import { subscribeLiveAction } from '../myra/liveJourneyActions';
import { SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID, type ExtractionReviewClient } from './extractionClient';
import type { Extraction, FieldView, PageView, ReadyExtraction } from './extractionTypes';

export interface EmploymentJourneyProps {
  client: ExtractionReviewClient;
  /** Live dashboard selection; synthetic preview defaults keep the sample ids. */
  caseId?: string;
  documentId?: string;
}

type Step = 1 | 2 | 3 | 4 | 5;

const STEP_NAMES: Record<Step, string> = {
  1: 'Add the notice',
  2: 'Reading the notice',
  3: 'Look at the evidence',
  4: 'Check and correct',
  5: 'Summary and next steps',
};

const STEPS: Step[] = [1, 2, 3, 4, 5];

function describePage(page: PageView): string {
  switch (page.state) {
    case 'text':
      return 'read';
    case 'blank':
      return 'blank';
    case 'image-only':
      return 'not read (images only, no text recognition)';
    default:
      return 'not read (text could not be read reliably)';
  }
}

function withheldPages(extraction: Extraction): number[] {
  if (extraction.status === 'error') return [];
  return extraction.pages.filter((p) => p.state !== 'text' && p.state !== 'blank').map((p) => p.page);
}

/**
 * Builds a response draft only from details the user has explicitly confirmed
 * or corrected. Never invents a deadline, legal conclusion or fact.
 */
function fieldValue(field: FieldView): string | null {
  return field.state === 'corrected' ? field.correctedValue : field.originalValue;
}

function hasNoticeMarker(fields: readonly FieldView[], key: 'pre-adverse-notice-marker' | 'adverse-notice-marker'): boolean {
  const field = fields.find((item) => item.key === key);
  if (field === undefined || field.state === 'unknown') return false;
  const value = (fieldValue(field) ?? '').trim().toLowerCase();
  if (value.length === 0) return false;
  if (
    value
      .replace(/[^a-z0-9]+/g, ' ')
      .split(' ')
      .some((token) => ['no', 'not', 'none', 'never', 'without', 'neither'].includes(token))
  ) {
    return false;
  }
  const supported = key === 'pre-adverse-notice-marker' ? /pre[\s-]*adverse/.test(value) : /\badverse\b/.test(value);
  if (!supported) return false;
  // Extracted evidence must retain its document source; a user correction is
  // shown as the user's own edit and must still contain supported marker wording.
  return field.state === 'corrected' || field.source !== null;
}

export interface NoticeExplanation {
  readonly kind: 'pre-adverse' | 'adverse' | 'unclear';
  readonly text: string;
}

/**
 * A cautious plain-language explanation of what the readable notice wording may
 * be. It never decides that the notice applies to the user and never calculates
 * a deadline.
 */
export function explainNotice(fields: readonly FieldView[]): NoticeExplanation {
  const preAdverse = hasNoticeMarker(fields, 'pre-adverse-notice-marker');
  const adverse = hasNoticeMarker(fields, 'adverse-notice-marker');
  if (preAdverse && !adverse) {
    return {
      kind: 'pre-adverse',
      text: 'The text that could be read includes a pre-adverse action notice wording. This may mean the employer or background-check company is considering a decision based on a background report and may give you a chance to respond before a final decision. Myra does not decide whether this notice applies to you.',
    };
  }
  if (adverse && !preAdverse) {
    return {
      kind: 'adverse',
      text: 'The text that could be read includes adverse action notice wording. This may mean a decision was made based on a background report. You can ask for information about the report and your options. Myra does not decide whether this notice applies to you.',
    };
  }
  return {
    kind: 'unclear',
    text: 'The notice type is not clear from the text that could be read. Do not assume it is a pre-adverse or adverse action notice. Read the original notice and ask a legal aid organization or qualified lawyer if you need help.',
  };
}

/** Dates written in the notice, or user corrections kept separate from source evidence. */
export function statedNoticeDates(
  fields: readonly FieldView[],
): Array<{ value: string; page: number | null; source: 'document' | 'correction' }> {
  return fields
    .filter((field) => field.key === 'stated-date' && field.state !== 'unknown')
    .map((field) => {
      const correction = field.state === 'corrected';
      return {
        value: (correction ? field.correctedValue : field.originalValue) ?? '',
        page: correction ? null : (field.source?.page ?? null),
        source: correction ? ('correction' as const) : ('document' as const),
      };
    })
    .filter((item) => item.value.trim().length > 0);
}

export function buildResponseDraft(fields: readonly FieldView[]): string | null {  const checked = fields.filter((field) => field.state === 'confirmed' || field.state === 'corrected');
  if (checked.length === 0) return null;
  const lines = checked.map((field) => {
    const value = field.state === 'corrected' ? field.correctedValue : field.originalValue;
    return `- ${FIELD_LABELS[field.key]}: ${value ?? ''}`;
  });
  return [
    'Hello,',
    '',
    'I am writing about the notice I received. These are the details I checked:',
    '',
    ...lines,
    '',
    'Please let me know if you need anything else from me.',
    '',
    '[Your name]',
  ].join('\n');
}

export function ResponseDraft({ fields }: { fields: readonly FieldView[] }): JSX.Element {
  const seed = buildResponseDraft(fields);
  const { lang } = useI18n();
  const copyText = DRAFT_COPY[lang];
  const draft = useSavedDraft(seed);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const headingId = useId();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const { edit } = draft;

  useEffect(
    () =>
      subscribeLiveAction((request) => {
        if (request.action.type !== 'fill-draft-response') return false;
        if (seed === null) return false;
        edit(request.action.text);
        setCopied(false);
        setCopyError(false);
        textareaRef.current?.focus();
        return true;
      }),
    [seed, edit],
  );

  // A saved draft can be reopened even before details are confirmed again.
  if (seed === null && draft.saved === null) {
    return (
      <section className="journey-draft" aria-labelledby={headingId} lang={lang}>
        <h3 id={headingId}>{copyText.heading}</h3>
        <p>{copyText.needsDetail}</p>
      </section>
    );
  }

  const copy = async () => {
    setCopyError(false);
    try {
      await navigator.clipboard.writeText(draft.text);
      setCopied(true);
    } catch {
      setCopyError(true);
    }
  };

  const unsaved = draft.text !== draft.saved?.text;

  return (
    <section className="journey-draft" aria-labelledby={headingId} lang={lang}>
      <h3 id={headingId}>{copyText.heading}</h3>
      <p>{copyText.intro}</p>
      <label>
        {copyText.label}
        <textarea
          ref={textareaRef}
          rows={12}
          maxLength={8000}
          value={draft.text}
          onChange={(event) => {
            draft.edit(event.target.value);
            setCopied(false);
          }}
        />
      </label>
      <p className="journey-save-state" role="status">
        {draft.storage === 'checking' ? copyText.checking : null}
        {draft.storage === 'account' ? (draft.saving ? copyText.saving : unsaved ? copyText.notSaved : copyText.saved) : null}
        {draft.storage === 'signed-out' ? (
          <>
            {copyText.signedOut} <a href="/account">{copyText.signIn}</a>
          </>
        ) : null}
        {draft.storage === 'unavailable' ? copyText.unavailable : null}
      </p>
      {draft.conflict !== null ? (
        <div role="alert" className="review-alert">
          <p>{copyText.conflict}</p>
          <div className="journey-actions">
            <button type="button" onClick={draft.useSaved}>
              {copyText.useSaved}
            </button>
            <button type="button" className="button-quiet" onClick={draft.keepMine}>
              {copyText.keepMine}
            </button>
          </div>
        </div>
      ) : null}
      {draft.failed ? (
        <div role="alert" className="review-alert">
          <p>{copyText.failed}</p>
          <button type="button" className="button-quiet" onClick={draft.retry}>
            {copyText.retry}
          </button>
        </div>
      ) : null}
      <label className="journey-approval">
        <input
          type="checkbox"
          checked={draft.approved || draft.approving}
          onChange={(event) => draft.approve(event.target.checked)}
        />
        {copyText.approval}
      </label>
      <div className="journey-actions">
        <button type="button" disabled={!draft.approved} onClick={() => void copy()}>
          {copyText.copy}
        </button>
        {draft.saved !== null ? (
          <button type="button" className="button-quiet" onClick={draft.remove}>
            {copyText.remove}
          </button>
        ) : null}
      </div>
      {copyError ? (
        <p role="alert" className="review-alert">
          {copyText.copyFailed}
        </p>
      ) : null}
      {copied ? (
        <p role="status" className="review-status">
          {copyText.copied}
        </p>
      ) : null}
      <p className="journey-boundary">{copyText.boundary}</p>
    </section>
  );
}

/**
 * Guided journey for a fictional employment notice (for example a
 * pre-adverse action notice). UI-only: the sample is synthetic, nothing is
 * uploaded, sent or filed, and no legal decision or deadline is produced.
 */
export default function EmploymentJourney({
  client,
  caseId = SYNTHETIC_CASE_ID,
  documentId = SYNTHETIC_DOCUMENT_ID,
}: EmploymentJourneyProps): JSX.Element {
  const [step, setStep] = useState<Step>(1);
  const [extraction, setExtraction] = useState<Extraction | null>(null);
  const [readProblem, setReadProblem] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const focusedStep = useRef<Step>(1);
  const selectionGeneration = useRef(0);
  const { savedStep, record } = useJourneyResume();

  // Steps 1 and 2 are the start and the wait; neither is a place to return to.
  useEffect(() => {
    if (step >= 3) record(step);
  }, [step, record]);

  // A live case/document switch must not keep facts, drafts or approvals from
  // the previous selection.
  useEffect(() => {
    selectionGeneration.current += 1;
    setStep(1);
    setExtraction(null);
    setReadProblem(null);
    return () => {
      selectionGeneration.current += 1;
    };
  }, [client, caseId, documentId]);

  // Move focus to the new step's heading so keyboard and screen-reader users
  // land on the change. Never on the first render: that would steal focus
  // (a first-render flag is not enough under StrictMode's repeated effects).
  useEffect(() => {
    if (focusedStep.current === step) return;
    focusedStep.current = step;
    headingRef.current?.focus();
  }, [step]);

  const read = async (target: Step = 3) => {
    const generation = selectionGeneration.current;
    setStep(2);
    setReadProblem(null);
    try {
      const load = await client.requestExtraction(caseId, documentId);
      if (generation !== selectionGeneration.current) return;
      if (load.kind === 'loaded') {
        setExtraction(load.extraction);
        setStep(target);
        return;
      }
    } catch {
      if (generation !== selectionGeneration.current) return;
      // Fall through to the safe message below.
    }
    setReadProblem('The sample notice could not be read right now. Nothing was saved.');
  };

  const ready: ReadyExtraction | null = extraction?.status === 'ready' ? extraction : null;
  const back = (to: Step) => () => setStep(to);

  let content: JSX.Element;
  switch (step) {
    case 1:
      content = (
        <>
          <p>
            An employment notice is a letter from an employer or a background-check company, for example a notice
            before or after a decision based on a background report.
          </p>
          <p className="journey-boundary">
            <strong>Fictional sample only.</strong> Real documents cannot be added here. This preview uses an invented
            notice so you can see how the review works.
          </p>
          <button type="button" onClick={() => void read()}>
            Use the fictional sample notice
          </button>
          {savedStep !== null && savedStep >= 3 ? (
            <div className="journey-resume">
              <p>{`You stopped at step ${savedStep} of 5: ${STEP_NAMES[savedStep as Step]}.`}</p>
              <button type="button" className="button-quiet" onClick={() => void read(savedStep as Step)}>
                Continue where you stopped
              </button>
            </div>
          ) : null}
        </>
      );
      break;
    case 2:
      content =
        readProblem === null ? (
          <p role="status" className="journey-processing">
            <span className="journey-spinner" aria-hidden="true" />
            Myra is reading the fictional notice on this device…
          </p>
        ) : (
          <>
            <p role="alert" className="review-alert">
              {readProblem}
            </p>
            <div className="journey-actions">
              <button type="button" onClick={() => void read()}>
                Try again
              </button>
              <button type="button" className="button-quiet" onClick={back(1)}>
                Back
              </button>
            </div>
          </>
        );
      break;
    case 3:
      content = (
        <>
          {extraction !== null && extraction.status !== 'error' ? (
            <ul aria-label="Pages in this document" className="journey-pages">
              {extraction.pages.map((page) => (
                <li key={page.page} className={`page-${page.state}`}>
                  {`Page ${page.page} — ${describePage(page)}`}
                </li>
              ))}
            </ul>
          ) : (
            <p>This document could not be read this time.</p>
          )}
          {ready !== null ? (
            <>
              <h3>What was found</h3>
              <ul className="journey-found">
                {ready.fields
                  .filter((f) => f.source !== null)
                  .map((f) => (
                    <li key={f.id}>
                      {`${FIELD_LABELS[f.key]}: “${f.source!.excerpt}” (page ${f.source!.page})`}
                    </li>
                  ))}
              </ul>
            </>
          ) : null}
          <div className="journey-actions">
            <button type="button" onClick={() => setStep(4)}>
              Continue to check and correct
            </button>
            <button type="button" className="button-quiet" onClick={back(1)}>
              Back
            </button>
          </div>
        </>
      );
      break;
    case 4:
      content = (
        <>
          {extraction !== null ? (
            <DocumentReview
              client={client}
              caseId={caseId}
              initialLoad={{ kind: 'loaded', extraction }}
              onUpdated={setExtraction}
            />
          ) : null}
          <div className="journey-actions">
            <button type="button" onClick={() => setStep(5)}>
              Continue to summary
            </button>
            <button type="button" className="button-quiet" onClick={back(3)}>
              Back
            </button>
          </div>
        </>
      );
      break;
    case 5: {
      const checked = ready?.fields.filter((f) => f.state === 'confirmed' || f.state === 'corrected') ?? [];
      const unchecked = ready?.fields.filter((f) => f.state === 'extracted' || (f.state === 'unknown' && f.originalValue === null)) ?? [];
      const notRead = extraction !== null ? withheldPages(extraction) : [];
      content = (
        <>
          <h3>What this notice may be</h3>
          <p>{explainNotice(ready?.fields ?? []).text}</p>
          <h3>Dates in the notice and your corrections</h3>
          {statedNoticeDates(ready?.fields ?? []).length > 0 ? (
            <ul aria-label="Dates in the notice and your corrections">
              {statedNoticeDates(ready?.fields ?? []).map((date) => (
                <li key={`${date.value}-${date.page ?? 'unknown'}`}>
                  {date.value}
                  {date.source === 'document' && date.page !== null ? ` (page ${date.page})` : ' (your correction)'}
                </li>
              ))}
            </ul>
          ) : (
            <p>No explicit date was found in the pages that could be read. Do not infer one.</p>
          )}
          {statedNoticeDates(ready?.fields ?? []).some((date) => date.source === 'document') ? (
            <p className="journey-boundary">
              Dates marked with a page are written in the notice. Dates marked “your correction” are your own edits.
              Neither is a deadline calculation.
            </p>
          ) : statedNoticeDates(ready?.fields ?? []).length > 0 ? (
            <p className="journey-boundary">
              These are your corrections, not text written in the notice, and not a deadline calculation.
            </p>
          ) : null}

          <h3>Details you checked</h3>
          {checked.length > 0 ? (
            <ul aria-label="Details you checked">
              {checked.map((f) => (
                <li key={f.id}>
                  {`${FIELD_LABELS[f.key]}: ${f.state === 'corrected' ? f.correctedValue : f.originalValue}`}
                  {f.state === 'corrected' ? ' (your correction)' : ' (you confirmed)'}
                </li>
              ))}
            </ul>
          ) : (
            <p>You have not checked any details yet.</p>
          )}
          {unchecked.length > 0 ? (
            <p>
              {unchecked.length === 1 ? '1 detail still needs checking.' : `${unchecked.length} details still need checking.`}
            </p>
          ) : null}
          {notRead.length > 0 ? (
            <p className="review-notice-inline">
              {`${notRead.length === 1 ? 'Page' : 'Pages'} ${notRead.join(', ')} ${notRead.length === 1 ? 'was' : 'were'} not read. Please read ${notRead.length === 1 ? 'it' : 'them'} yourself.`}
            </p>
          ) : null}

          <h3>Possible next steps</h3>
          <ul className="journey-next">
            <li>Read the whole notice yourself, including any pages that were not read.</li>
            <li>Keep the original notice somewhere safe and compare any dates in it against the original.</li>
            <li>If you have questions about what the notice means for you, a legal aid organization or a qualified lawyer can help.</li>
          </ul>
          <ResponseDraft fields={ready?.fields ?? []} />
          <p className="journey-boundary">
            Myra does not decide eligibility or work out deadlines, and nothing has been sent or filed.
          </p>
          <div className="journey-actions">
            <button type="button" className="button-quiet" onClick={back(4)}>
              Back
            </button>
          </div>
        </>
      );
      break;
    }
  }

  return (
    <section className="journey" aria-label="Employment notice journey">
      <ol aria-label="Progress" className="journey-progress">
        {STEPS.map((s) => (
          <li
            key={s}
            aria-current={s === step ? 'step' : undefined}
            className={s < step ? 'is-done' : s === step ? 'is-current' : undefined}
          >
            <span className="journey-progress-number" aria-hidden="true">
              {s}
            </span>
            <span className="journey-progress-name">{STEP_NAMES[s]}</span>
          </li>
        ))}
      </ol>
      <h2 ref={headingRef} tabIndex={-1} className="journey-heading">
        {`Step ${step} of 5: ${STEP_NAMES[step]}`}
      </h2>
      {content}
    </section>
  );
}
