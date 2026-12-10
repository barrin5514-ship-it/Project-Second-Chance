import { useId, useState, type FormEvent } from 'react';
import type { Language } from '../i18n/languages';
import { answerQuestion, type Answer } from './askCase';
import { documentTitle, formatDate, shownDate, shownLabel } from './caseFormat';
import type { CaseReviewCopy } from './caseReviewCopy';
import type { CaseReviewData } from './types';

/**
 * A written question about the loaded case. The answer is a selection from the
 * case already on the page (see askCase.ts); no model and no network.
 */
export default function AskBox({ data, copy, lang }: { data: CaseReviewData; copy: CaseReviewCopy; lang: Language }): JSX.Element {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<Answer | null>(null);
  const inputId = useId();
  const titleOf = (id: string) => documentTitle(data, id, lang);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setAnswer(answerQuestion(question, data, lang));
  };

  return (
    <>
      <p>{copy.askHelp}</p>
      <form onSubmit={submit} className="cr-ask">
        <label htmlFor={inputId}>{copy.askLabel}</label>
        <input id={inputId} type="text" value={question} maxLength={300} onChange={(event) => setQuestion(event.target.value)} />
        <button type="submit">{copy.askButton}</button>
      </form>
      <div role="status" className="cr-answer">
        {answer === null ? null : answer.kind === 'none' ? (
          answer.reason === 'empty' ? (
            <p>{copy.askEmpty}</p>
          ) : (
            <>
              <p>{copy.cannotAnswer}</p>
              {answer.reason === 'advice' ? <p>{copy.cannotAnswerAdvice}</p> : null}
            </>
          )
        ) : (
          <>
            <h4>{copy.answerHeading}</h4>
            {answer.issues.length > 0 ? (
              <>
                <p className="cr-label">{copy.answerConcerns}</p>
                {answer.issues.map((issue) => (
                  <div key={issue.id} className="cr-answer-item">
                    <p>
                      <strong>{lang === 'es' ? issue.titleEs : issue.titleEn}</strong>
                    </p>
                    {issue.evidence.map((item, index) => (
                      <blockquote key={index} lang="en">
                        {item.excerpt}
                        <footer>{copy.evidenceFrom(titleOf(item.documentId), item.page)}</footer>
                      </blockquote>
                    ))}
                  </div>
                ))}
              </>
            ) : null}
            {answer.events.length > 0 ? (
              <>
                <p className="cr-label">{copy.answerEvents}</p>
                {answer.events.map((item) => {
                  const date = shownDate(item);
                  return (
                    <div key={item.id} className="cr-answer-item">
                      <p>
                        <strong>{shownLabel(item, lang)}</strong> <span className="cr-badge">{copy.kinds[item.kind].label}</span>{' '}
                        {date === null ? copy.dateNotStated : formatDate(date, lang)}
                      </p>
                      <blockquote lang="en">
                        {item.excerpt}
                        <footer>{copy.evidenceFrom(titleOf(item.documentId), item.page)}</footer>
                      </blockquote>
                    </div>
                  );
                })}
              </>
            ) : null}
            {answer.missing.length > 0 ? (
              <>
                <p className="cr-label">{copy.answerMissing}</p>
                {answer.missing.map((item) => (
                  <div key={item.id} className="cr-answer-item">
                    <p>
                      <strong>{lang === 'es' ? item.titleEs : item.titleEn}</strong>
                    </p>
                    <p>{lang === 'es' ? item.explanationEs : item.explanationEn}</p>
                  </div>
                ))}
              </>
            ) : null}
          </>
        )}
      </div>
    </>
  );
}
