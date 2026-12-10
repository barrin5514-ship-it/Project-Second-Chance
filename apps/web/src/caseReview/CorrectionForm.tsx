import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { CaseReviewCopy } from './caseReviewCopy';
import { checkCorrection, LABEL_MAX, NOTE_MAX, WORD_MAX, type CorrectionProblem } from './correctionRules';
import type { CorrectionInput } from './types';

/**
 * Correcting one event. Typing changes nothing: the only thing that sends
 * anything is the Save button. Escape or Cancel closes the form unchanged.
 */
export default function CorrectionForm({
  copy,
  currentDate,
  busy,
  onSave,
  onCancel,
}: {
  copy: CaseReviewCopy;
  /** The date as it is shown now, for a hint. */
  currentDate: string | null;
  busy: boolean;
  onSave: (input: CorrectionInput) => void;
  onCancel: () => void;
}): JSX.Element {
  const [date, setDate] = useState('');
  const [label, setLabel] = useState('');
  const [note, setNote] = useState('');
  const [problems, setProblems] = useState<Partial<Record<'date' | 'label' | 'note' | 'form', CorrectionProblem | 'nothing-to-save'>>>({});
  const dateRef = useRef<HTMLInputElement | null>(null);
  const ids = { date: useId(), label: useId(), note: useId() };

  useEffect(() => {
    dateRef.current?.focus();
  }, []);

  const message = (problem: CorrectionProblem | 'nothing-to-save', max: number): string => {
    switch (problem) {
      case 'too-long':
        return copy.problems.tooLong(max);
      case 'long-word':
        return copy.problems.longWord(WORD_MAX);
      case 'unsafe-characters':
        return copy.problems.unsafeCharacters;
      case 'looks-like-id-number':
        return copy.problems.looksLikeIdNumber;
      case 'bad-date':
        return copy.problems.badDate;
      case 'nothing-to-save':
        return copy.problems.nothingToSave;
    }
  };

  const save = () => {
    const checked = checkCorrection({ date, label, note });
    if (!checked.ok) {
      setProblems(checked.problems);
      return;
    }
    setProblems({});
    onSave(checked.input);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLFieldSetElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onCancel();
    }
  };

  return (
    <fieldset className="cr-form" onKeyDown={onKeyDown}>
      <legend>{copy.correctionHeading}</legend>
      <p>{copy.correctionHelp}</p>
      <div className="cr-field">
        <label htmlFor={ids.date}>{copy.fieldDate}</label>
        <input
          ref={dateRef}
          id={ids.date}
          type="date"
          value={date}
          min="1900-01-01"
          max="2100-12-31"
          aria-invalid={problems.date !== undefined}
          aria-describedby={problems.date === undefined ? undefined : `${ids.date}-err`}
          onChange={(event) => setDate(event.target.value)}
        />
        {currentDate !== null ? <span className="cr-hint">{currentDate}</span> : null}
        {problems.date !== undefined ? (
          <p id={`${ids.date}-err`} className="cr-problem" role="alert">
            {message(problems.date, 0)}
          </p>
        ) : null}
      </div>
      <div className="cr-field">
        <label htmlFor={ids.label}>{copy.fieldLabel}</label>
        <input
          id={ids.label}
          type="text"
          value={label}
          maxLength={LABEL_MAX + 20}
          aria-invalid={problems.label !== undefined}
          aria-describedby={problems.label === undefined ? undefined : `${ids.label}-err`}
          onChange={(event) => setLabel(event.target.value)}
        />
        <span className="cr-hint">{copy.charactersLeft(Math.max(0, LABEL_MAX - label.length))}</span>
        {problems.label !== undefined ? (
          <p id={`${ids.label}-err`} className="cr-problem" role="alert">
            {message(problems.label, LABEL_MAX)}
          </p>
        ) : null}
      </div>
      <div className="cr-field">
        <label htmlFor={ids.note}>{copy.fieldNote}</label>
        <textarea
          id={ids.note}
          rows={3}
          value={note}
          maxLength={NOTE_MAX + 50}
          aria-invalid={problems.note !== undefined}
          aria-describedby={problems.note === undefined ? undefined : `${ids.note}-err`}
          onChange={(event) => setNote(event.target.value)}
        />
        <span className="cr-hint">{copy.charactersLeft(Math.max(0, NOTE_MAX - note.length))}</span>
        {problems.note !== undefined ? (
          <p id={`${ids.note}-err`} className="cr-problem" role="alert">
            {message(problems.note, NOTE_MAX)}
          </p>
        ) : null}
      </div>
      {problems.form !== undefined ? (
        <p className="cr-problem" role="alert">
          {message(problems.form, 0)}
        </p>
      ) : null}
      <div className="cr-actions">
        <button type="button" disabled={busy} onClick={save}>
          {busy ? copy.saving : copy.save}
        </button>
        <button type="button" className="button-quiet" onClick={onCancel}>
          {copy.cancel}
        </button>
      </div>
    </fieldset>
  );
}
