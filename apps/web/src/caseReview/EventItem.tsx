import type { Language } from '../i18n/languages';
import { shownDate, shownLabel, formatDate } from './caseFormat';
import type { CaseReviewCopy } from './caseReviewCopy';
import CorrectionForm from './CorrectionForm';
import EvidenceToggle from './EvidenceToggle';
import type { CaseEvent, CorrectionInput } from './types';

export interface EventItemProps {
  event: CaseEvent;
  copy: CaseReviewCopy;
  lang: Language;
  documentTitle: string;
  evidenceOpen: boolean;
  explained: boolean;
  editing: boolean;
  busy: boolean;
  registerCorrectButton: (id: string, element: HTMLButtonElement | null) => void;
  onToggleEvidence: () => void;
  onToggleExplain: () => void;
  onEdit: () => void;
  onCancelEdit: () => void;
  onSave: (input: CorrectionInput) => void;
  onRestore: () => void;
}

export default function EventItem(props: EventItemProps): JSX.Element {
  const { event, copy, lang, documentTitle } = props;
  const date = shownDate(event);
  const corrected = event.corrected !== null;
  return (
    <li
      className="cr-event"
      data-kind={event.kind}
      data-myra-control={`case.event.${event.id}`}
      data-myra-kind={event.kind}
      data-myra-corrected={corrected ? 'true' : 'false'}
      // A short neutral label from the app's own index; never the person's own words.
      data-myra-label={corrected ? undefined : event.labelEn}
      data-myra-explained={props.explained ? 'true' : 'false'}
    >
      <div className="cr-event-head">
        {date === null ? <span className="cr-date cr-date--none">{copy.dateNotStated}</span> : <time className="cr-date" dateTime={date}>{formatDate(date, lang)}</time>}
        <span className={`cr-badge cr-badge--${event.kind}`}>{copy.kinds[event.kind].label}</span>
        {corrected ? <span className="cr-badge cr-badge--yours">{copy.correctedBadge}</span> : null}
      </div>
      <p className="cr-event-label">{shownLabel(event, lang)}</p>
      <p className="cr-meta">
        <span>{copy.evidenceFrom(documentTitle, event.page)}</span>
        <span className="cr-source">{event.source === 'case-index' ? copy.sourceIndex : copy.sourceExtracted}</span>
      </p>
      {corrected ? (
        <div className="cr-corrected">
          <p>{copy.correctedNote}</p>
          {event.corrected?.note !== undefined ? (
            <p>
              <strong>{copy.yourNote}:</strong> {event.corrected.note}
            </p>
          ) : null}
        </div>
      ) : null}
      <div className="cr-actions">
        <EvidenceToggle
          copy={copy}
          controlId={`case.evidence.${event.id}`}
          documentTitle={documentTitle}
          page={event.page}
          excerpt={event.excerpt}
          open={props.evidenceOpen}
          onToggle={props.onToggleEvidence}
        />
        <button type="button" className="cr-link-button" aria-expanded={props.explained} onClick={props.onToggleExplain} data-case-explain="">
          {copy.explain}
        </button>
        <button
          type="button"
          className="cr-link-button"
          ref={(element) => props.registerCorrectButton(event.id, element)}
          aria-expanded={props.editing}
          onClick={props.onEdit}
        >
          {copy.correct}
        </button>
        {corrected ? (
          <button type="button" className="cr-link-button" disabled={props.busy} onClick={props.onRestore}>
            {copy.restore}
          </button>
        ) : null}
      </div>
      {props.explained ? <p className="cr-plain">{lang === 'es' ? event.plainEs : event.plainEn}</p> : null}
      {props.editing ? (
        <CorrectionForm copy={copy} currentDate={date === null ? null : formatDate(date, lang)} busy={props.busy} onSave={props.onSave} onCancel={props.onCancelEdit} />
      ) : null}
    </li>
  );
}
