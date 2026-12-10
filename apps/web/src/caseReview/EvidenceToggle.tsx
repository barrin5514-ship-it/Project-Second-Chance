import { useId } from 'react';
import type { CaseReviewCopy } from './caseReviewCopy';

/**
 * "See the page": a toggle that shows which paper and page something comes
 * from and the exact words on it. The button keeps one name and reports its
 * state with aria-expanded, so a screen reader hears the same control.
 */
export default function EvidenceToggle({
  copy,
  controlId,
  documentTitle,
  page,
  excerpt,
  open,
  onToggle,
}: {
  copy: CaseReviewCopy;
  /** The data-myra-control id Myra may point at. */
  controlId?: string;
  documentTitle: string;
  page: number;
  excerpt: string;
  open: boolean;
  onToggle: () => void;
}): JSX.Element {
  const panelId = useId();
  return (
    <>
      <button
        type="button"
        className="cr-link-button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        data-myra-control={controlId}
        onClick={onToggle}
      >
        {copy.seePage(documentTitle, page)}
      </button>
      {open ? (
        <div id={panelId} role="region" aria-label={copy.evidenceFrom(documentTitle, page)} className="cr-evidence">
          <p className="cr-evidence-heading">{copy.evidenceHeading}</p>
          <blockquote lang="en">{excerpt}</blockquote>
        </div>
      ) : null}
    </>
  );
}
