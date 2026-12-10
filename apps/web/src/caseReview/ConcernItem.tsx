import type { Language } from '../i18n/languages';
import { safeHttpsUrl } from './caseFormat';
import type { CaseReviewCopy } from './caseReviewCopy';
import EvidenceToggle from './EvidenceToggle';
import type { CaseIssue } from './types';

/**
 * One concern: always "a question for an attorney", never a finding. It shows
 * the exact evidence it rests on, and either a verified official source or the
 * one fixed sentence saying none is available.
 */
export default function ConcernItem({
  issue,
  copy,
  lang,
  titleOf,
  openKeys,
  onToggle,
}: {
  issue: CaseIssue;
  copy: CaseReviewCopy;
  lang: Language;
  titleOf: (documentId: string) => string;
  openKeys: ReadonlySet<string>;
  onToggle: (key: string) => void;
}): JSX.Element {
  const sources =
    issue.citationStatus === 'verified-source'
      ? issue.citations.flatMap((citation) => {
          const href = safeHttpsUrl(citation.officialUrl);
          return href === null ? [] : [{ citation, href }];
        })
      : [];
  return (
    <li
      className="cr-concern"
      data-concern={issue.id}
      data-rule={issue.ruleId}
      data-myra-control={`case.concern.${issue.id}`}
      data-myra-rule={issue.ruleId}
      // The app's own short title for the concern; never the person's words or an excerpt.
      data-myra-label={issue.titleEn}
    >
      <p className="cr-badge cr-badge--question">{copy.concernBadge}</p>
      <h4>{lang === 'es' ? issue.titleEs : issue.titleEn}</h4>
      <p>{lang === 'es' ? issue.explanationEs : issue.explanationEn}</p>
      <div className="cr-concern-evidence">
        <p className="cr-label">{copy.concernWhere}</p>
        {issue.evidence.map((item, index) => {
          const key = `issue:${issue.id}:${index}`;
          return (
            <div key={key} className="cr-evidence-row">
              <EvidenceToggle
                copy={copy}
                {...(index === 0 ? { controlId: `case.evidence.${issue.id}` } : {})}
                documentTitle={titleOf(item.documentId)}
                page={item.page}
                excerpt={item.excerpt}
                open={openKeys.has(key)}
                onToggle={() => onToggle(key)}
              />
            </div>
          );
        })}
      </div>
      {sources.length > 0 ? (
        <div className="cr-sources">
          <p className="cr-label">{copy.sourcesHeading}</p>
          {sources.map(({ citation, href }) => (
            <p key={citation.sourceId}>
              <span className="cr-authority">{citation.authority}</span>{' '}
              <a href={href} target="_blank" rel="noopener noreferrer">
                {copy.openSource(citation.title)}
              </a>
            </p>
          ))}
          <p className="cr-hint">{copy.sourceLimit}</p>
        </div>
      ) : (
        <p className="cr-no-source">{copy.noSource}</p>
      )}
    </li>
  );
}
