import { useId } from 'react';
import type { UpgradeInvalidationNotice } from './extractionTypes';

export interface UpgradeNoticeProps {
  notice: UpgradeInvalidationNotice;
  busy?: boolean;
  onRerun: () => void;
  onDismiss: () => void;
}

function reviewedDetails(count: number | null): string {
  if (count === null) return 'any details you checked or corrected';
  return count === 1 ? '1 detail you checked or corrected' : `${count} details you checked or corrected`;
}

/**
 * Extractor-version upgrade warning (owner decision OD-3, review finding
 * F-08). Outdated results are never shown, reviews are not carried over, and
 * the review is re-run only when the user chooses. UI-only: the persisted
 * notice and its API shape are not implemented on the server yet.
 */
export default function UpgradeNotice({ notice, busy = false, onRerun, onDismiss }: UpgradeNoticeProps): JSX.Element {
  const headingId = useId();
  const pending = notice.phase === 'removal-pending';
  const removedWhat =
    notice.reviewedFieldCount === 0 ? 'the earlier results' : `the earlier results and ${reviewedDetails(notice.reviewedFieldCount)}`;

  return (
    <section className="review-notice upgrade-notice" aria-labelledby={headingId}>
      <h3 id={headingId}>Myra&rsquo;s document reader was updated</h3>
      <p>
        The earlier review of this document was made with the older reader. Pages may be read differently now, so the
        earlier review is not shown and cannot be carried over.
      </p>
      {pending ? (
        <p>
          <strong>
            If you run the review again, {removedWhat} will be removed.
          </strong>{' '}
          You would need to check them again.
        </p>
      ) : (
        <p>
          <strong>{removedWhat.replace(/^the/, 'The')} were removed.</strong> You will need to check them again after
          running the review.
        </p>
      )}
      <p>
        Your original document is not changed.{' '}
        {pending ? 'Nothing is removed or re-read until you choose.' : 'Nothing is re-read until you choose.'}
      </p>
      <div className="field-actions">
        {pending ? (
          <button type="button" disabled={busy} onClick={onRerun}>
            Remove the earlier review and run it again
          </button>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={onRerun}>
              Run the review again
            </button>
            <button type="button" className="button-quiet" disabled={busy} onClick={onDismiss}>
              Dismiss this notice
            </button>
          </>
        )}
      </div>
    </section>
  );
}
