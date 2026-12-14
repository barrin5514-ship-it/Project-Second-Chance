import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useI18n } from '../i18n/useI18n';
import { DRAFT_COPY } from '../saveResume/draftCopy';
import { useJourneyResume } from '../saveResume/useJourneyResume';
import { useSavedDraft } from '../saveResume/useSavedDraft';
import DocumentReview, { FIELD_LABELS } from './DocumentReview';
import { JOURNEY_COPY, type JourneyCopy } from './journeyCopy';
import type { Language } from '../i18n/languages';
import { registerDraftEditor, subscribeLiveAction } from '../myra/liveJourneyActions';
import { SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID, type ExtractionReviewClient } from './extractionClient';
import type { Extraction, FieldView, PageView, ReadyExtraction } from './extractionTypes';
import { DOCUMENT_COPY } from './documentCopy';
import { composeLetter, LETTER_CLOSINGS, needsReason, type CorrectionReason, type DraftOutcome } from './responseLetter';
import type { DemoDocumentSource, OpenedDemoDocument } from './demoDocuments';

export interface EmploymentJourneyProps {
  client: ExtractionReviewClient;
  /** Live dashboard selection; synthetic preview defaults keep the sample ids. */
  caseId?: string;
  documentId?: string;
  /** Signed-in fictional documents. Without them the on-page sample is used. */
  demoDocuments?: DemoDocumentSource | null;
  /** The opened document, held by the dashboard so other screens use it too. */
  opened?: OpenedDemoDocument | null;
  onOpened?: (document: OpenedDemoDocument | null) => void;
  /** Link to the action plan for the opened document. */
  actionPlanLink?: ReactNode;
  /** Offered with the document list: look at a whole practice case instead of one paper. */
  caseReviewLink?: ReactNode;
}

type Step = 1 | 2 | 3 | 4 | 5;

const STEPS: Step[] = [1, 2, 3, 4, 5];

function describePage(page: PageView, copy: JourneyCopy['journey']): string {
  switch (page.state) {
    case 'text':
      return copy.pageState.text;
    case 'blank':
      return copy.pageState.blank;
    case 'image-only':
      return copy.pageState.imageOnly;
    default:
      return copy.pageState.unreadable;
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
export function explainNotice(fields: readonly FieldView[], lang: Language = 'en'): NoticeExplanation {
  const explain = JOURNEY_COPY[lang].journey.explain;
  const preAdverse = hasNoticeMarker(fields, 'pre-adverse-notice-marker');
  const adverse = hasNoticeMarker(fields, 'adverse-notice-marker');
  if (preAdverse && !adverse) {
    return {
      kind: 'pre-adverse',
      text: explain['pre-adverse'],
    };
  }
  if (adverse && !preAdverse) {
    return {
      kind: 'adverse',
      text: explain.adverse,
    };
  }
  return {
    kind: 'unclear',
    text: explain.unclear,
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

/** Puts new words in the body: before the closing line or signature, else at the end. */
function addToDraft(draft: string, words: string): string {
  // The old closing line is still found in drafts saved before the letter changed.
  for (const closing of ['Please let me know if you need anything else from me.', ...LETTER_CLOSINGS]) {
    const at = draft.indexOf(closing);
    if (at >= 0) return `${draft.slice(0, at)}${words}\n\n${draft.slice(at)}`;
  }
  return draft.length === 0 ? words : `${draft.replace(/\n+$/, '')}\n\n${words}`;
}

export function ResponseDraft({ fields }: { fields: readonly FieldView[] }): JSX.Element {
  const writable = fields.some((field) => field.state === 'confirmed' || field.state === 'corrected');
  const { lang } = useI18n();
  const copyText = DRAFT_COPY[lang];
  // The box starts empty: the letter is written once the person says why and what for.
  const draft = useSavedDraft(null);
  const [reasons, setReasons] = useState<Record<string, CorrectionReason | undefined>>({});
  const [outcome, setOutcome] = useState<DraftOutcome>();
  const [replacement, setReplacement] = useState<string | null>(null);
  const written = useRef('');
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const headingId = useId();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const { edit } = draft;
  const shown = writable || draft.saved !== null;
  const textRef = useRef(draft.text);
  textRef.current = draft.text;
  // Where the person was in the box, kept across words Myra adds.
  const keepPlace = useRef<{ start: number; end: number; scrollTop: number } | null>(null);
  useLayoutEffect(() => {
    const box = textareaRef.current;
    const place = keepPlace.current;
    if (box === null || place === null) return;
    keepPlace.current = null;
    box.setSelectionRange(place.start, place.end);
    box.scrollTop = place.scrollTop;
  }, [draft.text]);

  useEffect(() => (shown ? registerDraftEditor() : undefined), [shown]);

  useEffect(
    () =>
      subscribeLiveAction((request) => {
        const { action } = request;
        // Words can only be added: nothing Myra proposes replaces the draft.
        if (action.type !== 'add-to-draft' || !shown) return false;
        const next = addToDraft(textRef.current, action.text);
        if (next.length > 8000) return false;
        const box = textareaRef.current;
        if (box !== null) {
          const before = textRef.current;
          let at = 0;
          while (at < before.length && before[at] === next[at]) at += 1;
          // A cursor after the new words moves along with the text it was beside.
          const moved = (position: number) => (position >= at ? position + next.length - before.length : position);
          keepPlace.current = { start: moved(box.selectionStart), end: moved(box.selectionEnd), scrollTop: box.scrollTop };
        }
        textRef.current = next;
        edit(next);
        setCopied(false);
        setCopyError(false);
        // Focus without scrolling the page out from under the person.
        textareaRef.current?.focus({ preventScroll: true });
        return true;
      }),
    [shown, edit],
  );

  // A saved draft can be reopened even before details are confirmed again.
  if (!writable && draft.saved === null) {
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

  const letter = composeLetter(fields, { reasons, outcome }, lang);
  const place = (text: string) => {
    written.current = text;
    textRef.current = text;
    edit(text);
    setReplacement(null);
    setCopied(false);
    setCopyError(false);
  };
  const write = () => {
    if (letter === null) return;
    // Words the person typed or changed are never replaced without asking.
    if (draft.text.trim() !== '' && draft.text !== written.current) setReplacement(letter);
    else place(letter);
  };
  const unsaved = draft.text !== draft.saved?.text;
  const cleared = draft.storage === 'account' && draft.saved !== null && draft.text === '';

  return (
    <section className="journey-draft" aria-labelledby={headingId} lang={lang}>
      <h3 id={headingId}>{copyText.heading}</h3>
      <p>{copyText.intro}</p>
      {writable ? (
        <div className="journey-draft-questions">
          <p>{copyText.writeHint}</p>
          {fields.filter(needsReason).map((field) => (
            <fieldset key={field.id}>
              <legend>
                {copyText.reasonLegend(
                  JOURNEY_COPY[lang].fields[field.key],
                  field.originalValue ?? '',
                  field.correctedValue ?? '',
                )}
              </legend>
              {(['notice-wrong', 'read-wrong'] as const).map((reason) => (
                <label key={reason}>
                  <input
                    type="radio"
                    name={`${headingId}-${field.id}`}
                    checked={reasons[field.id] === reason}
                    onChange={() => setReasons((current) => ({ ...current, [field.id]: reason }))}
                  />
                  {copyText.reasons[reason]}
                </label>
              ))}
            </fieldset>
          ))}
          <fieldset>
            <legend>{copyText.outcomeLegend}</legend>
            {(['correct-records', 'send-copy', 'more-time', 'let-know'] as const).map((choice) => (
              <label key={choice}>
                <input
                  type="radio"
                  name={`${headingId}-outcome`}
                  checked={outcome === choice}
                  onChange={() => setOutcome(choice)}
                />
                {copyText.outcomes[choice]}
              </label>
            ))}
          </fieldset>
          <div className="journey-actions">
            <button type="button" disabled={letter === null} onClick={write}>
              {copyText.write}
            </button>
          </div>
          {replacement !== null ? (
            <div role="alert" className="review-alert">
              <p>{copyText.replaceAsk}</p>
              <div className="journey-actions">
                <button type="button" onClick={() => place(replacement)}>
                  {copyText.replaceYes}
                </button>
                <button type="button" className="button-quiet" onClick={() => setReplacement(null)}>
                  {copyText.replaceNo}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
      <label>
        {copyText.label}
        <textarea
          ref={textareaRef}
          data-myra-control="employment.draft-text"
          rows={12}
          maxLength={8000}
          value={draft.text}
          onChange={(event) => {
            draft.edit(event.target.value);
            setCopied(false);
          }}
        />
      </label>
      <p
        className="journey-save-state"
        role="status"
        data-myra-control="employment.draft-status"
        data-myra-state={
          draft.storage === 'account' ? (draft.saving ? 'saving' : unsaved ? 'not-saved' : 'saved') : draft.storage
        }
      >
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
      {cleared ? (
        <div className="review-alert">
          <p role="status">{copyText.cleared}</p>
          <button type="button" className="button-quiet" onClick={draft.restore}>
            {copyText.restore}
          </button>
        </div>
      ) : null}
      <label className="journey-approval">
        <input
          type="checkbox"
          disabled={draft.text.trim() === ''}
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
  demoDocuments = null,
  opened = null,
  onOpened,
  actionPlanLink,
  caseReviewLink,
}: EmploymentJourneyProps): JSX.Element {
  const [openProblem, setOpenProblem] = useState(false);
  const [opening, setOpening] = useState(false);
  const active = opened ?? { client, caseId, documentId };
  const kind = opened?.kind ?? 'employment-notice';
  const [step, setStep] = useState<Step>(1);
  const [extraction, setExtraction] = useState<Extraction | null>(null);
  const [readProblem, setReadProblem] = useState(false);
  const [serverUnavailable, setServerUnavailable] = useState(false);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const focusedStep = useRef<Step>(1);
  const selectionGeneration = useRef(0);
  const { savedStep, record } = useJourneyResume();
  const { lang } = useI18n();
  const copy = JOURNEY_COPY[lang].journey;
  const labels = JOURNEY_COPY[lang].fields;
  const documentCopy = DOCUMENT_COPY[lang];
  const stepName = (value: Step) => copy.steps[value - 1]!;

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
    setReadProblem(false);
    setServerUnavailable(false);
    return () => {
      selectionGeneration.current += 1;
    };
  }, [client, caseId, documentId]);

  const hadOpened = useRef(opened !== null);
  useEffect(() => {
    if (hadOpened.current && opened === null) {
      selectionGeneration.current += 1;
      setStep(1);
      setExtraction(null);
      setReadProblem(false);
      setServerUnavailable(false);
    }
    hadOpened.current = opened !== null;
  }, [opened]);

  // Move focus to the new step's heading so keyboard and screen-reader users
  // land on the change. Never on the first render: that would steal focus
  // (a first-render flag is not enough under StrictMode's repeated effects).
  useEffect(() => {
    if (focusedStep.current === step) return;
    focusedStep.current = step;
    headingRef.current?.focus();
  }, [step]);

  const read = async (target: Step = 3, from: typeof active = active) => {
    const generation = selectionGeneration.current;
    setStep(2);
    setReadProblem(false);
    setServerUnavailable(false);
    try {
      const load = await from.client.requestExtraction(from.caseId, from.documentId);
      if (generation !== selectionGeneration.current) return;
      if (load.kind === 'loaded') {
        setExtraction(load.extraction);
        setStep(target);
        return;
      }
      if (load.kind === 'not-available-on-server') {
        setServerUnavailable(true);
        return;
      }
    } catch {
      if (generation !== selectionGeneration.current) return;
      // Fall through to the safe message below.
    }
    setReadProblem(true);
  };

  const openDocument = async (id: string, target: Step = 3) => {
    if (demoDocuments === null) return;
    const generation = selectionGeneration.current;
    setOpenProblem(false);
    setOpening(true);
    try {
      const next = await demoDocuments.open(id);
      if (generation !== selectionGeneration.current) return;
      onOpened?.(next);
      await read(target, next);
    } catch {
      if (generation === selectionGeneration.current) setOpenProblem(true);
    } finally {
      setOpening(false);
    }
  };

  const useSample = () => {
    onOpened?.(null);
    void read(3, { client, caseId, documentId });
  };

  const stopped = savedStep !== null && savedStep >= 3 ? (savedStep as Step) : null;

  const ready: ReadyExtraction | null = extraction?.status === 'ready' ? extraction : null;
  const back = (to: Step) => () => setStep(to);

  let content: JSX.Element;
  switch (step) {
    case 1:
      content =
        demoDocuments !== null ? (
          <>
            <p>{documentCopy.about}</p>
            <p className="journey-boundary">
              <strong>{documentCopy.fictionalOnly}</strong> {documentCopy.fictionalOnlyDetail}
            </p>
            {stopped !== null ? <p>{copy.stoppedAt(stopped, stepName(stopped))}</p> : null}
            <ul aria-label={documentCopy.listLabel} className="journey-documents">
              {demoDocuments.documents.map((item) => {
                const title = lang === 'es' ? item.titleEs : item.titleEn;
                return (
                  <li key={item.id}>
                    <h3>{title}</h3>
                    <p>{lang === 'es' ? item.summaryEs : item.summaryEn}</p>
                    <div className="journey-actions">
                      <button
                        type="button"
                        disabled={opening}
                        data-myra-control={`docs.type.${item.kind}`}
                        onClick={() => void openDocument(item.id)}
                      >
                        {documentCopy.open(title)}
                      </button>
                      {stopped !== null ? (
                        <button
                          type="button"
                          className="button-quiet"
                          disabled={opening}
                          onClick={() => void openDocument(item.id, stopped)}
                        >
                          {documentCopy.openAt(title, stopped)}
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
            {caseReviewLink}
            {opening ? <p role="status">{documentCopy.opening}</p> : null}
            {openProblem ? (
              <>
                <p role="alert" className="review-alert">
                  {documentCopy.openProblem}
                </p>
                <button type="button" className="button-quiet" onClick={useSample}>
                  {copy.useSample}
                </button>
              </>
            ) : null}
          </>
        ) : (
          <>
            <p>{copy.about}</p>
            <p className="journey-boundary">
              <strong>{copy.sampleOnly}</strong> {copy.sampleOnlyDetail}
            </p>
            <button type="button" data-myra-control="docs.type.employment-notice" onClick={() => void read()}>
              {copy.useSample}
            </button>
            {stopped !== null ? (
              <div className="journey-resume">
                <p>{copy.stoppedAt(stopped, stepName(stopped))}</p>
                <button type="button" className="button-quiet" onClick={() => void read(stopped)}>
                  {copy.continueSaved}
                </button>
              </div>
            ) : null}
          </>
        );
      break;
    case 2:
      content =
        serverUnavailable ? (
          <>
            <p role="status" className="review-status">
              {copy.notAvailableOnServer}
            </p>
            <div className="journey-actions">
              <button type="button" className="button-quiet" onClick={back(1)}>
                {copy.back}
              </button>
            </div>
          </>
        ) : !readProblem ? (
          <p role="status" className="journey-processing">
            <span className="journey-spinner" aria-hidden="true" />
            {copy.reading}
          </p>
        ) : (
          <>
            <p role="alert" className="review-alert">
              {opened !== null ? documentCopy.readProblem : copy.readProblem}
            </p>
            <div className="journey-actions">
              <button type="button" onClick={() => void read()}>
                {copy.tryAgain}
              </button>
              <button type="button" className="button-quiet" onClick={back(1)}>
                {copy.back}
              </button>
            </div>
          </>
        );
      break;
    case 3:
      content = (
        <>
          {extraction !== null && extraction.status !== 'error' ? (
            <ul aria-label={copy.pagesLabel} className="journey-pages">
              {extraction.pages.map((page) => (
                <li key={page.page} className={`page-${page.state}`}>
                  {copy.page(page.page, describePage(page, copy))}
                </li>
              ))}
            </ul>
          ) : (
            <p>{copy.unreadableNow}</p>
          )}
          {ready !== null ? (
            <>
              <h3>{copy.found}</h3>
              <ul className="journey-found">
                {ready.fields
                  .filter((f) => f.source !== null)
                  .map((f) => (
                    <li key={f.id}>
                      {copy.foundItem(labels[f.key], f.source!.excerpt, f.source!.page)}
                    </li>
                  ))}
              </ul>
            </>
          ) : null}
          <div className="journey-actions">
            <button type="button" data-myra-control="journey.next" onClick={() => setStep(4)}>
              {copy.toReview}
            </button>
            <button type="button" className="button-quiet" data-myra-control="journey.back" onClick={back(1)}>
              {copy.back}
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
              client={active.client}
              caseId={active.caseId}
              initialLoad={{ kind: 'loaded', extraction }}
              onUpdated={setExtraction}
            />
          ) : null}
          <div className="journey-actions">
            <button type="button" data-myra-control="journey.next" onClick={() => setStep(5)}>
              {copy.toSummary}
            </button>
            <button type="button" className="button-quiet" data-myra-control="journey.back" onClick={back(3)}>
              {copy.back}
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
          <h3>{kind === 'employment-notice' ? copy.mayBe : documentCopy.mayBe}</h3>
          <p>{kind === 'employment-notice' ? explainNotice(ready?.fields ?? [], lang).text : documentCopy.explain[kind]}</p>
          <h3>{copy.dates}</h3>
          {statedNoticeDates(ready?.fields ?? []).length > 0 ? (
            <ul aria-label={copy.dates}>
              {statedNoticeDates(ready?.fields ?? []).map((date) => (
                <li key={`${date.value}-${date.page ?? 'unknown'}`}>
                  {date.value}
                  {date.source === 'document' && date.page !== null ? copy.onPage(date.page) : copy.yourCorrection}
                </li>
              ))}
            </ul>
          ) : (
            <p>{copy.noDate}</p>
          )}
          {statedNoticeDates(ready?.fields ?? []).some((date) => date.source === 'document') ? (
            <p className="journey-boundary">{copy.datesBoundary}</p>
          ) : statedNoticeDates(ready?.fields ?? []).length > 0 ? (
            <p className="journey-boundary">{copy.correctionsBoundary}</p>
          ) : null}

          <h3>{copy.checked}</h3>
          {checked.length > 0 ? (
            <ul aria-label={copy.checked}>
              {checked.map((f) => (
                <li key={f.id}>
                  {`${labels[f.key]}: ${f.state === 'corrected' ? f.correctedValue : f.originalValue}`}
                  {f.state === 'corrected' ? copy.yourCorrection : copy.youConfirmed}
                </li>
              ))}
            </ul>
          ) : (
            <p>{copy.noneChecked}</p>
          )}
          {unchecked.length > 0 ? (
            <p>{copy.needChecking(unchecked.length)}</p>
          ) : null}
          {notRead.length > 0 ? (
            <p className="review-notice-inline">{copy.notRead(notRead)}</p>
          ) : null}

          <h3>{copy.nextSteps}</h3>
          <ul className="journey-next">
            {(kind === 'employment-notice' ? copy.next : documentCopy.next[kind]).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          {actionPlanLink}
          {kind === 'employment-notice' ? (
            <>
              {copy.letterLanguage !== '' ? <p className="journey-boundary">{copy.letterLanguage}</p> : null}
              <ResponseDraft fields={ready?.fields ?? []} />
            </>
          ) : null}
          <p className="journey-boundary">{copy.boundary}</p>
          <div className="journey-actions">
            <button type="button" className="button-quiet" data-myra-control="journey.back" onClick={back(4)}>
              {copy.back}
            </button>
          </div>
        </>
      );
      break;
    }
  }

  return (
    <section
      className="journey"
      aria-label={kind === 'employment-notice' ? copy.regionLabel : documentCopy.regionLabel}
      lang={lang}
      data-myra-control="journey.step"
      data-myra-state={`step-${step}`}
    >
      <ol aria-label={copy.progressLabel} className="journey-progress">
        {STEPS.map((s) => (
          <li
            key={s}
            aria-current={s === step ? 'step' : undefined}
            className={s < step ? 'is-done' : s === step ? 'is-current' : undefined}
          >
            <span className="journey-progress-number" aria-hidden="true">
              {s}
            </span>
            <span className="journey-progress-name">{stepName(s)}</span>
          </li>
        ))}
      </ol>
      <h2 ref={headingRef} tabIndex={-1} className="journey-heading">
        {copy.heading(step, stepName(step))}
      </h2>
      {content}
    </section>
  );
}
